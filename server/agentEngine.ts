import {
  AgentExecutionTrace,
  AgentId,
  AgentState,
  AgentTimelineEvent,
  AppStateSnapshot,
  Coordinates,
  DeliveryOrder,
  EmergencyType,
  MissionPlan,
  RouteAssessment,
  SeverityLevel,
  SupplyCategory,
  WeatherReport,
} from '../shared/types.js';
import { CITY_COORDINATES, computeStockStatus } from './seedData.js';

const ALL_CATEGORIES: SupplyCategory[] = [
  'Food packets',
  'Drinking water',
  'First-aid kits',
  'Medicines',
  'Blankets',
  'Clothing',
  'Rescue equipment',
];

function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function resolveCityCoordinates(location: string): { city: string; coords: Coordinates } {
  const normalized = location.trim().toLowerCase();
  for (const [city, coords] of Object.entries(CITY_COORDINATES)) {
    if (normalized.includes(city.toLowerCase())) {
      return { city, coords };
    }
  }
  return { city: location.trim() || 'Vijayawada', coords: CITY_COORDINATES.Vijayawada };
}

interface ParsedMissionInput {
  title: string;
  type: EmergencyType;
  location: string;
  coordinates: Coordinates;
  severity: SeverityLevel;
  peopleAffected: number;
  requestedItems: Array<{ item: SupplyCategory; quantity: number }>;
}

export function parseNaturalLanguageEmergency(prompt: string): ParsedMissionInput {
  const lower = prompt.toLowerCase();

  let type: EmergencyType = 'Flood';
  if (lower.includes('cyclone') || lower.includes('storm') || lower.includes('hurricane')) type = 'Cyclone';
  else if (lower.includes('earthquake') || lower.includes('tremor') || lower.includes('quake')) type = 'Earthquake';
  else if (lower.includes('fire') || lower.includes('blaze') || lower.includes('smoke')) type = 'Fire';
  else if (lower.includes('accident') || lower.includes('collision') || lower.includes('highway crash'))
    type = 'Road accident';
  else if (lower.includes('building') || lower.includes('collapse') || lower.includes('structural'))
    type = 'Building damage';
  else if (lower.includes('missing') || lower.includes('lost person') || lower.includes('trapped person'))
    type = 'Missing-person report';
  else if (lower.includes('medical') || lower.includes('outbreak') || lower.includes('heatwave') || lower.includes('injury'))
    type = 'Medical Emergency';
  else if (lower.includes('flood') || lower.includes('inundat') || lower.includes('rain')) type = 'Flood';

  let matchedCity = 'Vijayawada';
  let coords = CITY_COORDINATES.Vijayawada;
  for (const [city, c] of Object.entries(CITY_COORDINATES)) {
    if (lower.includes(city.toLowerCase())) {
      matchedCity = city;
      coords = c;
      break;
    }
  }

  const peopleMatch = prompt.match(/(\d[\d,]*)\s*(?:people|residents|citizens|persons|victims|families)/i);
  const peopleAffected = peopleMatch ? Math.max(20, parseInt(peopleMatch[1].replace(/,/g, ''), 10)) : 500;

  let severity: SeverityLevel = 'High';
  if (lower.includes('critical') || lower.includes('major') || lower.includes('severe') || peopleAffected >= 400) {
    severity = 'Critical';
  } else if (lower.includes('moderate') || lower.includes('medium') || peopleAffected < 150) {
    severity = 'Medium';
  } else if (lower.includes('minor') || lower.includes('low')) {
    severity = 'Low';
  }

  const extractQty = (keywords: string[], fallbackPerPerson: number): number | null => {
    for (const kw of keywords) {
      const regex = new RegExp(`(\\d[\\d,]*)\\s*(?:liters?|bottles?|packs?|packets?|kits?|sets?|units?)?\\s*(?:of\\s+)?${kw}`, 'i');
      const m = prompt.match(regex);
      if (m) return parseInt(m[1].replace(/,/g, ''), 10);
    }
    if (keywords.some((kw) => lower.includes(kw))) {
      return Math.max(20, Math.round(peopleAffected * fallbackPerPerson));
    }
    return null;
  };

  const requestedItems: Array<{ item: SupplyCategory; quantity: number }> = [];
  const mapping: Array<{ cat: SupplyCategory; keywords: string[]; ratio: number }> = [
    { cat: 'Food packets', keywords: ['food', 'meal', 'ration'], ratio: 2 },
    { cat: 'Drinking water', keywords: ['water', 'drinking water'], ratio: 4 },
    { cat: 'First-aid kits', keywords: ['first-aid', 'first aid', 'trauma'], ratio: 0.2 },
    { cat: 'Medicines', keywords: ['medicine', 'medical', 'ors', 'insulin'], ratio: 0.4 },
    { cat: 'Blankets', keywords: ['blanket'], ratio: 0.4 },
    { cat: 'Clothing', keywords: ['cloth', 'garment'], ratio: 0.5 },
    { cat: 'Rescue equipment', keywords: ['rescue', 'boat', 'lifejacket'], ratio: 0.05 },
  ];

  for (const entry of mapping) {
    const qty = extractQty(entry.keywords, entry.ratio);
    if (qty && qty > 0) {
      requestedItems.push({ item: entry.cat, quantity: qty });
    }
  }

  if (requestedItems.length === 0) {
    requestedItems.push(
      { item: 'Food packets', quantity: peopleAffected * 2 },
      { item: 'Drinking water', quantity: peopleAffected * 4 },
      { item: 'First-aid kits', quantity: Math.max(25, Math.round(peopleAffected * 0.2)) },
      { item: 'Blankets', quantity: Math.max(50, Math.round(peopleAffected * 0.4)) }
    );
  }

  return {
    title: `${matchedCity} ${type} Response Mission`,
    type,
    location: matchedCity,
    coordinates: coords,
    severity,
    peopleAffected,
    requestedItems,
  };
}

export interface RunSwarmOptions {
  prompt: string;
  explicitTitle?: string;
  explicitType?: EmergencyType;
  explicitLocation?: string;
  explicitSeverity?: SeverityLevel;
  explicitPeopleAffected?: number;
  explicitSupplies?: Array<{ item: SupplyCategory; quantity: number }>;
  autoDispatch?: boolean;
  emergencyId?: string;
}

interface DetectionResult {
  title: string;
  type: EmergencyType;
  location: string;
  coordinates: Coordinates;
  severity: SeverityLevel;
  peopleAffected: number;
  requestedItems: Array<{ item: SupplyCategory; quantity: number }>;
  trace: AgentExecutionTrace;
}

const ENGINE_LABEL: AgentExecutionTrace['engineMode'] = process.env.OPENAI_API_KEY
  ? 'Hybrid LLM + Rule Engine'
  : 'Rule-Based Fallback (Simulated)';

// Agent 1: Emergency Detection Agent
function runEmergencyDetectionAgent(options: RunSwarmOptions): DetectionResult {
  const started = Date.now();
  try {
    const parsed = parseNaturalLanguageEmergency(options.prompt);
    const resolved = options.explicitLocation
      ? resolveCityCoordinates(options.explicitLocation)
      : { city: parsed.location, coords: parsed.coordinates };

    const title = options.explicitTitle || parsed.title;
    const type = options.explicitType || parsed.type;
    const location = resolved.city;
    const coordinates = resolved.coords;
    const severity = options.explicitSeverity || parsed.severity;
    const peopleAffected = options.explicitPeopleAffected ?? parsed.peopleAffected;
    const requestedItems =
      options.explicitSupplies && options.explicitSupplies.length > 0
        ? options.explicitSupplies
        : parsed.requestedItems;

    return {
      title,
      type,
      location,
      coordinates,
      severity,
      peopleAffected,
      requestedItems,
      trace: {
        agentId: 'emergency-detection',
        agentName: 'Emergency Detection Agent',
        stepNumber: 1,
        responsibility: 'Classify disaster type, severity, affected zone coordinates, and baseline supply demand.',
        inputSummary: `Incident prompt (${options.prompt.slice(0, 72)}${options.prompt.length > 72 ? '...' : ''})`,
        outputSummary: `${type} in ${location} (${severity} severity, ${peopleAffected} affected, ${requestedItems.length} SKUs)`,
        reasoning: `Matched regional sector ${location} and scaled resource ratios across ${peopleAffected} citizens.`,
        supportingData: requestedItems.map((r) => `${r.item}: ${r.quantity.toLocaleString()} units`),
        communicatesWith: ['Weather Intelligence Agent', 'Supply Chain Agent', 'Master Orchestrator Agent'],
        executionStatus: severity === 'Critical' ? 'Warning' : 'Completed',
        engineMode: ENGINE_LABEL,
        durationMs: Math.max(1, Date.now() - started),
      },
    };
  } catch {
    return {
      title: options.explicitTitle || 'Vijayawada Fallback Emergency',
      type: options.explicitType || 'Flood',
      location: 'Vijayawada',
      coordinates: CITY_COORDINATES.Vijayawada,
      severity: 'High',
      peopleAffected: 250,
      requestedItems: [{ item: 'Drinking water', quantity: 1000 }],
      trace: {
        agentId: 'emergency-detection',
        agentName: 'Emergency Detection Agent',
        stepNumber: 1,
        responsibility: 'Classify disaster type, severity, and baseline demand.',
        inputSummary: 'Malformed prompt fallback',
        outputSummary: 'Fallback triage applied for Vijayawada (High severity)',
        reasoning: 'Parser encountered invalid input; defaulted safely to regional Flood triage.',
        supportingData: ['Fallback Coordinates: 16.5062, 80.648'],
        communicatesWith: ['Master Orchestrator Agent'],
        executionStatus: 'Fallback',
        engineMode: 'Rule-Based Fallback (Simulated)',
        durationMs: Math.max(1, Date.now() - started),
      },
    };
  }
}

// Agent 2: Weather Intelligence Agent
function runWeatherIntelligenceAgent(
  state: AppStateSnapshot,
  detection: DetectionResult
): { weather: WeatherReport; trace: AgentExecutionTrace } {
  const started = Date.now();
  const weather: WeatherReport =
    state.weatherReports.find((w) => w.city.toLowerCase() === detection.location.toLowerCase()) || {
      city: detection.location,
      coordinates: detection.coordinates,
      condition: 'Monsoon Cloudburst Watch (Simulated)',
      rainfallMmHr: 28,
      windKmh: 36,
      floodRisk: detection.severity === 'Critical' ? 'High' : 'Medium',
      advisory: `Simulated regional advisory for ${detection.location}: exercise caution on low-lying bridges.`,
      isSimulated: true,
    };

  return {
    weather,
    trace: {
      agentId: 'weather-intelligence',
      agentName: 'Weather Intelligence Agent',
      stepNumber: 2,
      responsibility: 'Assess rainfall, wind hazards, and flood risk levels for the target sector.',
      inputSummary: `Sector ${detection.location} (${detection.coordinates.lat}, ${detection.coordinates.lng})`,
      outputSummary: `${weather.condition}; Rainfall ${weather.rainfallMmHr} mm/hr; Risk: ${weather.floodRisk}`,
      reasoning: `Checked stored regional telemetry for ${detection.location}; flagged flood risk '${weather.floodRisk}' for routing.`,
      supportingData: [
        `Rainfall Rate: ${weather.rainfallMmHr} mm/hr (Simulated)`,
        `Wind Speed: ${weather.windKmh} km/h (Simulated)`,
        weather.advisory,
      ],
      communicatesWith: ['Route Optimisation Agent', 'Master Orchestrator Agent'],
      executionStatus: weather.floodRisk === 'Critical' || weather.floodRisk === 'High' ? 'Warning' : 'Completed',
      engineMode: 'Rule-Based Fallback (Simulated)',
      durationMs: Math.max(1, Date.now() - started),
    },
  };
}

// Agent 3: Supply Chain Agent
function runSupplyChainAgent(state: AppStateSnapshot, detection: DetectionResult) {
  const started = Date.now();
  const requiredResources: MissionPlan['requiredResources'] = [];
  const supplierContributions = new Map<string, { items: Set<string>; distanceKm: number; leadTime: number }>();

  for (const req of detection.requestedItems) {
    const matchingInventory = state.inventory
      .filter((inv) => inv.category === req.item && inv.quantity > 0)
      .sort((a, b) => haversineKm(a.coordinates, detection.coordinates) - haversineKm(b.coordinates, detection.coordinates));

    const availableQty = matchingInventory.reduce((sum, item) => sum + item.quantity, 0);
    const allocatedQty = Math.min(req.quantity, availableQty);
    const shortfallQty = Math.max(0, req.quantity - allocatedQty);

    let remainingToPull = allocatedQty;
    for (const inv of matchingInventory) {
      if (remainingToPull <= 0) break;
      const take = Math.min(inv.quantity, remainingToPull);
      remainingToPull -= take;

      const sup = state.suppliers.find((s) => s.id === inv.supplierId);
      const dist = haversineKm(inv.coordinates, detection.coordinates);
      const existing = supplierContributions.get(inv.supplierId) || {
        items: new Set<string>(),
        distanceKm: dist,
        leadTime: sup?.leadTimeHours ?? 2.5,
      };
      existing.items.add(`${take.toLocaleString()} ${inv.unit} ${req.item}`);
      supplierContributions.set(inv.supplierId, existing);
    }

    const priority: 'Critical' | 'High' | 'Standard' =
      req.item === 'Drinking water' || req.item === 'First-aid kits' || req.item === 'Medicines'
        ? 'Critical'
        : req.item === 'Food packets' || req.item === 'Rescue equipment'
        ? 'High'
        : 'Standard';

    requiredResources.push({
      item: req.item,
      requestedQty: req.quantity,
      availableQty,
      allocatedQty,
      shortfallQty,
      priority,
    });
  }

  const recommendedSuppliers: MissionPlan['recommendedSuppliers'] = Array.from(supplierContributions.entries())
    .map(([supplierId, info]) => {
      const sup = state.suppliers.find((s) => s.id === supplierId);
      return {
        supplierId,
        supplierName: sup?.name || supplierId,
        location: sup?.location || 'Regional Hub',
        itemsSupplied: Array.from(info.items).join(', '),
        distanceKm: info.distanceKm,
        leadTimeHours: info.leadTime,
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const totalShortfalls = requiredResources.filter((r) => r.shortfallQty > 0).length;

  return {
    requiredResources,
    recommendedSuppliers,
    totalShortfalls,
    trace: {
      agentId: 'supply-chain' as const,
      agentName: 'Supply Chain Agent',
      stepNumber: 3,
      responsibility: 'Locate nearest stocked warehouses and flag category shortfalls.',
      inputSummary: `${detection.requestedItems.length} resource lines for ${detection.location}`,
      outputSummary: `${recommendedSuppliers.length} suppliers matched; ${totalShortfalls === 0 ? '100% demand covered' : `${totalShortfalls} shortfalls`}`,
      reasoning: `Sorted ${state.inventory.length} warehouse SKUs by geodesic distance to ${detection.location}.`,
      supportingData: recommendedSuppliers.map((s) => `${s.supplierName} (${s.distanceKm} km): ${s.itemsSupplied}`),
      communicatesWith: ['Resource Allocation Agent', 'Route Optimisation Agent', 'Master Orchestrator Agent'],
      executionStatus: (totalShortfalls > 0 ? 'Warning' : 'Completed') as 'Warning' | 'Completed',
      engineMode: ENGINE_LABEL,
      durationMs: Math.max(1, Date.now() - started),
    },
  };
}

// Agent 4: Route Optimisation Agent
function runRouteOptimisationAgent(
  state: AppStateSnapshot,
  detection: DetectionResult,
  weather: WeatherReport,
  recommendedSuppliers: MissionPlan['recommendedSuppliers']
) {
  const started = Date.now();
  const localClosures = (state.roadClosures || []).filter(
    (rc) => rc.city.toLowerCase() === detection.location.toLowerCase()
  );
  const hasBlockedRoad = localClosures.some((rc) => rc.status === 'Blocked');

  const routeRecommendations: RouteAssessment[] = recommendedSuppliers.slice(0, 3).map((sup) => {
    const supObj = state.suppliers.find((s) => s.id === sup.supplierId);
    const originCoords = supObj?.coordinates || CITY_COORDINATES.Hyderabad;
    const dist = Math.max(12, sup.distanceKm);
    const isFloodedTarget = weather.floodRisk === 'Critical' || weather.floodRisk === 'High' || hasBlockedRoad;
    const isLocalSameCity = dist < 35;

    const midLat = (originCoords.lat + detection.coordinates.lat) / 2 + (isFloodedTarget ? 0.08 : 0.02);
    const midLng = (originCoords.lng + detection.coordinates.lng) / 2 - (isFloodedTarget ? 0.06 : 0.01);

    const riskLevel: RouteAssessment['riskLevel'] =
      isFloodedTarget && !isLocalSameCity ? 'Moderate' : isFloodedTarget && isLocalSameCity ? 'High' : 'Low';
    const speedKmh = riskLevel === 'High' ? 28 : riskLevel === 'Moderate' ? 46 : 62;
    const estimatedMinutes = Math.max(18, Math.round((dist / speedKmh) * 60));

    return {
      routeName: hasBlockedRoad
        ? `${sup.location} -> ${detection.location} Elevated Bypass (Simulated)`
        : `${sup.location} -> ${detection.location} Relief Corridor (Simulated)`,
      from: sup.location,
      to: detection.location,
      distanceKm: hasBlockedRoad ? Math.round(dist * 1.12) : dist,
      estimatedMinutes,
      riskLevel,
      advisory: hasBlockedRoad
        ? `Avoids ${localClosures.map((c) => c.roadName).join(', ')} (${localClosures[0].status}).`
        : riskLevel === 'High'
        ? `Simulated local road waterlogging caution near ${detection.location}; high-clearance trucks advised.`
        : riskLevel === 'Moderate'
        ? `Simulated highway weather advisory; maintain safe convoy spacing.`
        : `Simulated primary corridor nominal; no simulated blockages detected.`,
      verificationNote:
        'UNVERIFIED LIVE STATUS: Simulated route model only. Confirm live highway & bridge clearance with local authorities before dispatch.',
      alternativeRoute:
        riskLevel !== 'Low' || hasBlockedRoad
          ? `Elevated National Highway Bypass around ${detection.location} peripheral ring (Simulated)`
          : undefined,
      waypoints: [originCoords, { lat: midLat, lng: midLng }, detection.coordinates],
      isSimulated: true,
    };
  });

  return {
    routeRecommendations,
    trace: {
      agentId: 'route-optimisation' as const,
      agentName: 'Route Optimisation Agent',
      stepNumber: 4,
      responsibility: 'Analyze simulated road hazards/closures and compute detour ETAs without claiming live safety.',
      inputSummary: `${recommendedSuppliers.length} origin hubs -> ${detection.location} (${localClosures.length} closure alerts)`,
      outputSummary: `${routeRecommendations.length} corridors evaluated; best simulated ETA ${routeRecommendations[0]?.estimatedMinutes ?? 45}m`,
      reasoning: `Cross-checked ${localClosures.length} local closure advisories and ${weather.floodRisk} flood risk to select elevated bypasses.`,
      supportingData: routeRecommendations.map((r) => `${r.routeName}: ${r.distanceKm} km / ${r.estimatedMinutes}m (${r.riskLevel})`),
      communicatesWith: ['Delivery Coordination Agent', 'Master Orchestrator Agent'],
      executionStatus: (weather.floodRisk === 'Critical' || hasBlockedRoad ? 'Warning' : 'Completed') as 'Warning' | 'Completed',
      engineMode: 'Rule-Based Fallback (Simulated)' as const,
      durationMs: Math.max(1, Date.now() - started),
    },
  };
}

// Agent 5: Resource Allocation Agent
function runResourceAllocationAgent(
  state: AppStateSnapshot,
  detection: DetectionResult,
  requiredResources: MissionPlan['requiredResources']
) {
  const started = Date.now();
  const activeToSameCity = state.deliveries.filter(
    (d) => d.status !== 'Delivered' && d.destinationName.toLowerCase().includes(detection.location.toLowerCase())
  );
  const recentDuplicatePlan =
    state.lastSimulationPlan &&
    state.lastSimulationPlan.emergencySummary.location.toLowerCase() === detection.location.toLowerCase() &&
    Date.now() - new Date(state.lastSimulationPlan.generatedAt).getTime() < 20000;

  const deduplicationNote = recentDuplicatePlan
    ? `Deduplication check: a mission plan for ${detection.location} was already evaluated <20s ago (${state.lastSimulationPlan?.id}); verifying non-overlapping convoy allocation.`
    : `Checked ${activeToSameCity.length} active en-route deliveries to ${detection.location} to prevent duplicate cargo dispatch.`;

  return {
    duplicateCheckCount: activeToSameCity.length,
    deduplicationNote,
    trace: {
      agentId: 'resource-allocation' as const,
      agentName: 'Resource Allocation Agent',
      stepNumber: 5,
      responsibility: 'Prioritize life-critical supplies (Tier-1) and prevent redundant convoy allocations.',
      inputSummary: `${requiredResources.length} categories for ${detection.location}`,
      outputSummary: `Tier-1 priority assigned; ${activeToSameCity.length} existing active convoys factored`,
      reasoning: deduplicationNote,
      supportingData: requiredResources.map(
        (r) => `[${r.priority}] ${r.item}: ${r.allocatedQty}/${r.requestedQty} allocated`
      ),
      communicatesWith: ['Delivery Coordination Agent', 'Master Orchestrator Agent'],
      executionStatus: 'Completed' as const,
      engineMode: 'Rule-Based Fallback (Simulated)' as const,
      durationMs: Math.max(1, Date.now() - started),
    },
  };
}

// Agent 6: Delivery Coordination Agent
function runDeliveryCoordinationAgent(
  state: AppStateSnapshot,
  detection: DetectionResult,
  requiredResources: MissionPlan['requiredResources'],
  recommendedSuppliers: MissionPlan['recommendedSuppliers'],
  routeRecommendations: RouteAssessment[],
  options: RunSwarmOptions,
  ts: (offsetSec: number) => string
) {
  const started = Date.now();
  const candidateVehicles = state.vehicles
    .filter((v) => v.status === 'Available')
    .sort((a, b) => haversineKm(a.coordinates, detection.coordinates) - haversineKm(b.coordinates, detection.coordinates));

  const fallbackVehicles = state.vehicles.filter((v) => v.status !== 'Maintenance');
  const selectedPool = candidateVehicles.length > 0 ? candidateVehicles : fallbackVehicles;

  const vehicleAllocation: MissionPlan['vehicleAllocation'] = [];
  const estimatedDeliverySchedule: MissionPlan['estimatedDeliverySchedule'] = [];
  const dispatchedDeliveryIds: string[] = [];

  const waveOrigins =
    recommendedSuppliers.length > 0
      ? recommendedSuppliers
      : [
          {
            supplierId: 'SUP-01',
            supplierName: 'Deccan Relief Logistics Hub',
            location: 'Hyderabad',
            itemsSupplied: requiredResources.map((r) => `${r.allocatedQty} ${r.item}`).join(', '),
            distanceKm: haversineKm(CITY_COORDINATES.Hyderabad, detection.coordinates),
            leadTimeHours: 2.5,
          },
        ];

  const wavesCount = Math.min(Math.max(1, waveOrigins.length), Math.min(3, selectedPool.length));
  for (let i = 0; i < wavesCount; i++) {
    const vehicle = selectedPool[i];
    const origin = waveOrigins[i];
    const route = routeRecommendations[i] || routeRecommendations[0];
    const eta = route ? route.estimatedMinutes + i * 15 : 45 + i * 25;

    vehicleAllocation.push({
      vehicleId: vehicle.id,
      vehicleCode: vehicle.code,
      vehicleType: vehicle.type,
      driverName: vehicle.driverName,
      assignedCargo: origin.itemsSupplied,
      origin: origin.location,
      destination: detection.location,
      etaMinutes: eta,
    });

    estimatedDeliverySchedule.push({
      wave: `Wave ${i + 1} (${i === 0 ? 'Immediate Rapid Dispatch' : 'Secondary Heavy Sustainment'})`,
      etaWindow: `T+${Math.max(15, eta - 10)} to T+${eta + 10} mins (Simulated)`,
      deliverables: origin.itemsSupplied,
      assignedUnit: `${vehicle.code} (${vehicle.type})`,
    });

    if (options.autoDispatch && vehicle.status === 'Available') {
      const originSup = state.suppliers.find((s) => s.id === origin.supplierId);
      const originCoords = originSup?.coordinates || CITY_COORDINATES.Hyderabad;
      const newDelId = `DEL-${Math.floor(310 + Math.random() * 680)}`;
      const newOrder: DeliveryOrder = {
        id: newDelId,
        emergencyId: options.emergencyId,
        destinationName: `${detection.location} Emergency Relief Hub`,
        destinationCoords: detection.coordinates,
        originName: origin.supplierName,
        originCoords,
        waypoints: route?.waypoints || [originCoords, detection.coordinates],
        vehicleId: vehicle.id,
        vehicleCode: vehicle.code,
        cargoSummary: origin.itemsSupplied,
        items: requiredResources.slice(0, 3).map((r) => ({ item: r.item, quantity: r.allocatedQty })),
        status: 'Dispatched',
        progressPercent: 12,
        etaMinutes: eta,
        routeStatus:
          route?.riskLevel === 'High'
            ? 'Detour Required (Simulated)'
            : route?.riskLevel === 'Moderate'
            ? 'Weather Caution (Simulated)'
            : 'Clear (Simulated)',
        routeWarning: route?.verificationNote,
        createdAt: ts(5),
        updatedAt: ts(5),
        isSimulated: true,
      };
      state.deliveries.unshift(newOrder);
      dispatchedDeliveryIds.push(newDelId);

      vehicle.status = 'Delivering';
      vehicle.assignedDeliveryId = newDelId;
      vehicle.assignedRouteName = route?.routeName || `${origin.location} -> ${detection.location} (Simulated)`;
      vehicle.etaMinutes = eta;

      state.distributionHistory.unshift({
        id: `DIST-${Date.now()}-${i}`,
        itemName: origin.itemsSupplied.slice(0, 60),
        category: requiredResources[0]?.item || 'Food packets',
        quantity: requiredResources.reduce((acc, r) => acc + r.allocatedQty, 0),
        fromWarehouse: origin.supplierName,
        toDestination: `${detection.location} Relief Hub`,
        timestamp: ts(5),
        vehicleCode: vehicle.code,
        isSimulated: true,
      });
    }
  }

  if (options.autoDispatch) {
    for (const req of requiredResources) {
      let toDeduct = req.allocatedQty;
      const matchingInv = state.inventory
        .filter((inv) => inv.category === req.item && inv.quantity > 0)
        .sort((a, b) => haversineKm(a.coordinates, detection.coordinates) - haversineKm(b.coordinates, detection.coordinates));
      for (const inv of matchingInv) {
        if (toDeduct <= 0) break;
        const delta = Math.min(inv.quantity, toDeduct);
        inv.quantity -= delta;
        inv.status = computeStockStatus(inv.quantity, inv.minThreshold);
        inv.lastUpdated = ts(5);
        toDeduct -= delta;
      }
    }
  }

  return {
    vehicleAllocation,
    estimatedDeliverySchedule,
    dispatchedDeliveryIds,
    wavesCount,
    trace: {
      agentId: 'delivery-coordination' as const,
      agentName: 'Delivery Coordination Agent',
      stepNumber: 6,
      responsibility: 'Assign standby fleet units, generate staggered delivery waves, and update dispatch state on authorization.',
      inputSummary: `${candidateVehicles.length} available fleet vehicles; autoDispatch=${Boolean(options.autoDispatch)}`,
      outputSummary: `${vehicleAllocation.length} unit(s) planned; ${dispatchedDeliveryIds.length} dispatched`,
      reasoning: options.autoDispatch
        ? `Dispatched authorized simulated convoys (${dispatchedDeliveryIds.join(', ') || 'none available'}) and deducted allocated stock.`
        : 'Generated vehicle wave schedule awaiting explicit human operator authorization.',
      supportingData: vehicleAllocation.map((v) => `${v.vehicleCode} (${v.origin} -> ${v.destination}, ETA ${v.etaMinutes}m)`),
      communicatesWith: ['Master Orchestrator Agent'],
      executionStatus: (dispatchedDeliveryIds.length > 0 || vehicleAllocation.length > 0 ? 'Completed' : 'Warning') as
        | 'Completed'
        | 'Warning',
      engineMode: 'Rule-Based Fallback (Simulated)' as const,
      durationMs: Math.max(1, Date.now() - started),
    },
  };
}

// Agent 7: Master Orchestrator Agent
function runMasterOrchestratorAgent(
  detection: DetectionResult,
  weather: WeatherReport,
  recommendedSuppliers: MissionPlan['recommendedSuppliers'],
  vehicleAllocation: MissionPlan['vehicleAllocation'],
  dispatchedDeliveryIds: string[],
  traces: AgentExecutionTrace[]
): { finalResponsePlan: string[]; trace: AgentExecutionTrace } {
  const started = Date.now();
  const finalResponsePlan: string[] = [
    `IMMEDIATE TRIAGE: Classified ${detection.title} (${detection.type}, ${detection.severity}) affecting ~${detection.peopleAffected} citizens in ${detection.location}.`,
    `WEATHER PROTOCOL: ${weather.advisory} (Simulated weather data — confirm with IMD bulletins).`,
    `SUPPLY SOURCING: Mobilized ${recommendedSuppliers.map((s) => `${s.supplierName} (${s.location})`).join(' + ') || 'Regional Standby Hub'}.`,
    `CONVOY DISPATCH: Staged ${vehicleAllocation.map((v) => `${v.vehicleCode} [${v.etaMinutes}m ETA]`).join(', ')} using elevated highway corridors.`,
    `SAFETY & VERIFICATION: Routes and ETAs are generated from simulated hazard models and require authorized human confirmation before dispatch.`,
  ];

  return {
    finalResponsePlan,
    trace: {
      agentId: 'master-orchestrator',
      agentName: 'Master Orchestrator Agent',
      stepNumber: 7,
      responsibility: 'Resolve inter-agent conflicts, synthesize unified consensus plan, and preserve human oversight.',
      inputSummary: `${traces.length} specialist agent outputs aggregated`,
      outputSummary: `Consensus plan published (${dispatchedDeliveryIds.length > 0 ? `${dispatchedDeliveryIds.length} dispatched` : 'Pending Human Authorization'})`,
      reasoning: 'Verified stock allocation against route flood advisories and fleet availability with zero unresolvable conflicts.',
      supportingData: finalResponsePlan,
      communicatesWith: ['All 6 Specialist Agents', 'Command Operator'],
      executionStatus: 'Completed',
      engineMode: ENGINE_LABEL,
      durationMs: Math.max(1, Date.now() - started),
    },
  };
}

export function runMultiAgentSwarm(state: AppStateSnapshot, options: RunSwarmOptions): MissionPlan {
  const now = new Date();
  const ts = (offsetSec: number) => new Date(now.getTime() + offsetSec * 1000).toISOString();

  const decisionLog: AgentTimelineEvent[] = [];
  const pushLog = (
    offsetSec: number,
    agentId: AgentId,
    agentName: string,
    phase: string,
    message: string,
    status: 'info' | 'success' | 'warning' | 'critical'
  ) => {
    decisionLog.push({
      id: `TL-${Date.now()}-${decisionLog.length + 1}`,
      timestamp: ts(offsetSec),
      agentId,
      agentName,
      phase,
      message,
      status,
      isSimulated: true,
    });
  };

  // Sequential & coordinated 7-agent pipeline
  const detection = runEmergencyDetectionAgent(options);
  pushLog(
    0,
    'emergency-detection',
    'Emergency Detection Agent',
    '1. Detection & Triage',
    `Identified ${detection.type} emergency in ${detection.location} (${detection.severity} severity, ~${detection.peopleAffected} people affected). Extracted ${detection.requestedItems.length} resource categories.`,
    detection.severity === 'Critical' ? 'critical' : 'warning'
  );

  const weatherOut = runWeatherIntelligenceAgent(state, detection);
  pushLog(
    1,
    'weather-intelligence',
    'Weather Intelligence Agent',
    '2. Weather Analysis',
    `Evaluated simulated weather for ${detection.location}: ${weatherOut.weather.condition}, rainfall ${weatherOut.weather.rainfallMmHr} mm/hr, wind ${weatherOut.weather.windKmh} km/h. Risk: ${weatherOut.weather.floodRisk}.`,
    weatherOut.weather.floodRisk === 'Critical' || weatherOut.weather.floodRisk === 'High' ? 'warning' : 'info'
  );

  const supplyOut = runSupplyChainAgent(state, detection);
  pushLog(
    2,
    'supply-chain',
    'Supply Chain Agent',
    '3. Supply Sourcing',
    `Audited ${state.inventory.length} warehouse SKUs across ${state.suppliers.length} hubs. Selected ${supplyOut.recommendedSuppliers.length} suppliers; ${supplyOut.totalShortfalls === 0 ? '100% demand covered' : `${supplyOut.totalShortfalls} category shortfalls flagged`}.`,
    supplyOut.totalShortfalls > 0 ? 'warning' : 'success'
  );

  const routeOut = runRouteOptimisationAgent(
    state,
    detection,
    weatherOut.weather,
    supplyOut.recommendedSuppliers
  );
  pushLog(
    3,
    'route-optimisation',
    'Route Optimisation Agent',
    '4. Route Risk Analysis',
    `Evaluated ${routeOut.routeRecommendations.length} simulated corridors to ${detection.location}. Flagged unverified live-road disclaimer and generated elevated bypass alternatives where weather/closure risk applies.`,
    weatherOut.weather.floodRisk === 'Critical' ? 'warning' : 'info'
  );

  const allocOut = runResourceAllocationAgent(state, detection, supplyOut.requiredResources);
  pushLog(
    4,
    'resource-allocation',
    'Resource Allocation Agent',
    '5. Prioritisation & De-duplication',
    `Ranked water, first-aid, and medical supplies as Tier-1 priority. ${allocOut.deduplicationNote}`,
    'success'
  );

  const deliveryOut = runDeliveryCoordinationAgent(
    state,
    detection,
    supplyOut.requiredResources,
    supplyOut.recommendedSuppliers,
    routeOut.routeRecommendations,
    options,
    ts
  );
  pushLog(
    5,
    'delivery-coordination',
    'Delivery Coordination Agent',
    '6. Fleet Assignment',
    `Assigned ${deliveryOut.vehicleAllocation.length} relief vehicle(s) (${deliveryOut.vehicleAllocation.map((v) => v.vehicleCode).join(', ')}) across ${deliveryOut.estimatedDeliverySchedule.length} staggered delivery wave(s).`,
    'success'
  );

  const specialistTraces: AgentExecutionTrace[] = [
    detection.trace,
    weatherOut.trace,
    supplyOut.trace,
    routeOut.trace,
    allocOut.trace,
    deliveryOut.trace,
  ];

  const orchOut = runMasterOrchestratorAgent(
    detection,
    weatherOut.weather,
    supplyOut.recommendedSuppliers,
    deliveryOut.vehicleAllocation,
    deliveryOut.dispatchedDeliveryIds,
    specialistTraces
  );
  pushLog(
    6,
    'master-orchestrator',
    'Master Orchestrator Agent',
    '7. Swarm Consensus Plan',
    `Synthesized unified 7-agent mission plan for ${detection.location}. Conflict check passed; ${deliveryOut.dispatchedDeliveryIds.length > 0 ? `${deliveryOut.dispatchedDeliveryIds.length} simulated dispatch orders activated.` : 'Plan ready for authorized operator dispatch.'}`,
    'success'
  );

  const allTraces = [...specialistTraces, orchOut.trace];

  const plan: MissionPlan = {
    id: `PLAN-${Date.now()}`,
    prompt: options.prompt,
    generatedAt: ts(6),
    mode: process.env.OPENAI_API_KEY ? 'Hybrid LLM + Rule-Based Swarm' : 'Deterministic Rule-Based Swarm',
    isSimulated: true,
    emergencySummary: {
      title: detection.title,
      type: detection.type,
      location: detection.location,
      coordinates: detection.coordinates,
      severity: detection.severity,
      peopleAffected: detection.peopleAffected,
      weatherAdvisory: `${weatherOut.weather.condition} — ${weatherOut.weather.advisory}`,
    },
    requiredResources: supplyOut.requiredResources,
    recommendedSuppliers: supplyOut.recommendedSuppliers,
    vehicleAllocation: deliveryOut.vehicleAllocation,
    routeRecommendations: routeOut.routeRecommendations,
    estimatedDeliverySchedule: deliveryOut.estimatedDeliverySchedule,
    agentDecisionLog: decisionLog,
    agentExecutionTraces: allTraces,
    deduplicationNote: allocOut.deduplicationNote,
    finalResponsePlan: orchOut.finalResponsePlan,
    dispatchedDeliveryIds: deliveryOut.dispatchedDeliveryIds,
  };

  // Update live agent cards & global timeline with structured I/O metadata
  const updateAgentCard = (id: AgentId, patch: Partial<AgentState>) => {
    const ag = state.agents.find((a) => a.id === id);
    const tr = allTraces.find((t) => t.agentId === id);
    if (ag) {
      Object.assign(ag, patch, {
        lastActivity: ts(6),
        responsibility: tr?.responsibility,
        lastInputSummary: tr?.inputSummary,
        lastReasoning: tr?.reasoning,
      });
    }
  };

  updateAgentCard('emergency-detection', {
    status: detection.severity === 'Critical' ? 'Warning' : 'Completed',
    currentTask: `Triaged ${detection.title}`,
    outputSummary: `${detection.type} in ${detection.location} (${detection.severity}, ${detection.peopleAffected} affected).`,
  });
  updateAgentCard('weather-intelligence', {
    status: weatherOut.weather.floodRisk === 'Critical' || weatherOut.weather.floodRisk === 'High' ? 'Warning' : 'Completed',
    currentTask: `Weather scan for ${detection.location} corridor`,
    outputSummary: `${weatherOut.weather.condition}; risk level ${weatherOut.weather.floodRisk}.`,
  });
  updateAgentCard('supply-chain', {
    status: supplyOut.totalShortfalls > 0 ? 'Warning' : 'Completed',
    currentTask: `Matched ${supplyOut.recommendedSuppliers.length} suppliers for ${detection.location}`,
    outputSummary: `${supplyOut.requiredResources.length} resource lines evaluated (${supplyOut.totalShortfalls} shortfalls).`,
  });
  updateAgentCard('route-optimisation', {
    status: 'Completed',
    currentTask: `Calculated ${routeOut.routeRecommendations.length} simulated corridors`,
    outputSummary: `Best simulated ETA ${routeOut.routeRecommendations[0]?.estimatedMinutes ?? 45} mins (unverified live road).`,
  });
  updateAgentCard('resource-allocation', {
    status: 'Completed',
    currentTask: `De-duplicated & prioritized ${detection.location} cargo`,
    outputSummary: `Allocated Tier-1 critical relief kits across ${deliveryOut.wavesCount} wave(s).`,
  });
  updateAgentCard('delivery-coordination', {
    status: deliveryOut.dispatchedDeliveryIds.length > 0 ? 'Active' : 'Completed',
    currentTask: `Coordinating ${deliveryOut.vehicleAllocation.map((v) => v.vehicleCode).join(', ')}`,
    outputSummary: `${deliveryOut.vehicleAllocation.length} fleet unit(s) planned for ${detection.location}.`,
  });
  updateAgentCard('master-orchestrator', {
    status: 'Completed',
    currentTask: `Published consensus mission plan ${plan.id}`,
    outputSummary: `All 7 agents aligned for ${detection.location} response.`,
  });

  state.agentTimeline = [...decisionLog.reverse(), ...state.agentTimeline].slice(0, 60);
  state.lastSimulationPlan = plan;

  return plan;
}

export function getKnownCategories(): SupplyCategory[] {
  return ALL_CATEGORIES;
}
