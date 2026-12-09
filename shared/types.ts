export type EmergencyType =
  | 'Flood'
  | 'Cyclone'
  | 'Earthquake'
  | 'Fire'
  | 'Medical Emergency'
  | 'Road accident'
  | 'Building damage'
  | 'Missing-person report'
  | 'Other';

export type SeverityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type EmergencyStatus = 'Active' | 'Responding' | 'Contained' | 'Resolved';

export type SupplyCategory =
  | 'Food packets'
  | 'Drinking water'
  | 'First-aid kits'
  | 'Medicines'
  | 'Blankets'
  | 'Clothing'
  | 'Rescue equipment';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Emergency {
  id: string;
  title: string;
  type: EmergencyType;
  location: string;
  coordinates: Coordinates;
  severity: SeverityLevel;
  peopleAffected: number;
  requiredSupplies: Array<{ item: SupplyCategory; quantity: number }>;
  description: string;
  status: EmergencyStatus;
  reportedAt: string;
  assignedOperator?: string;
  assignedVehicleCode?: string;
  timeline?: IncidentTimelineEvent[];
  aiResponsePlan?: MissionPlan | null;
  isSimulated: boolean;
}

export interface IncidentTimelineEvent {
  id: string;
  stage:
    | 'Emergency Reported'
    | 'Report Verified'
    | 'Mission Created'
    | 'Resources Allocated'
    | 'Vehicle Dispatched'
    | 'Response Completed'
    | 'Incident Closed';
  timestamp: string;
  actor: string;
  notes: string;
}

export type StockStatus = 'Optimal' | 'Low Stock' | 'Critical Shortage';

export interface InventoryItem {
  id: string;
  name: string;
  category: SupplyCategory;
  quantity: number;
  requiredQuantity?: number;
  allocatedQuantity?: number;
  unit: string;
  minThreshold: number;
  expiryDate?: string;
  supplierId: string;
  supplierName: string;
  warehouseLocation: string;
  coordinates: Coordinates;
  status: StockStatus;
  lastUpdated: string;
  isSimulated: boolean;
}

export type SupplierAvailability = 'Available' | 'Limited' | 'Unavailable';

export interface Supplier {
  id: string;
  name: string;
  location: string;
  coordinates: Coordinates;
  products: Array<{ category: SupplyCategory; stockQuantity: number; unit: string }>;
  contactPhone: string;
  contactEmail: string;
  availability: SupplierAvailability;
  leadTimeHours: number;
  isSimulated: boolean;
}

export type VehicleStatus = 'Available' | 'Assigned' | 'Delivering' | 'Maintenance';

export interface Vehicle {
  id: string;
  code: string;
  type: 'Heavy Relief Truck' | '4x4 Ambulance' | 'Rescue Boat Carrier' | 'Refrigerated Van' | 'Supply Helicopter';
  driverName: string;
  driverPhone: string;
  currentLocation: string;
  coordinates: Coordinates;
  capacityKg: number;
  assignedDeliveryId: string | null;
  assignedRouteName: string | null;
  status: VehicleStatus;
  etaMinutes: number | null;
  fuelPercent: number;
  isSimulated: boolean;
}

export type RequestStatus = 'Pending' | 'Approved' | 'Assigned' | 'Rejected' | 'Fulfilled';

export interface ReliefRequest {
  id: string;
  campName: string;
  location: string;
  coordinates: Coordinates;
  requiredSupplies: Array<{ item: SupplyCategory; quantity: number }>;
  priority: SeverityLevel;
  contactName: string;
  contactPhone: string;
  status: RequestStatus;
  assignedVehicleId?: string | null;
  createdAt: string;
  notes?: string;
  isSimulated: boolean;
}

export type DeliveryStatus = 'Scheduled' | 'Dispatched' | 'In Transit' | 'Delayed' | 'Delivered';

export interface DeliveryOrder {
  id: string;
  emergencyId?: string;
  reliefRequestId?: string;
  destinationName: string;
  destinationCoords: Coordinates;
  originName: string;
  originCoords: Coordinates;
  waypoints: Coordinates[];
  vehicleId: string;
  vehicleCode: string;
  cargoSummary: string;
  items: Array<{ item: SupplyCategory; quantity: number }>;
  status: DeliveryStatus;
  progressPercent: number;
  etaMinutes: number;
  routeStatus: 'Clear (Simulated)' | 'Weather Caution (Simulated)' | 'Detour Required (Simulated)';
  routeWarning?: string;
  createdAt: string;
  updatedAt: string;
  isSimulated: boolean;
}

export type AgentId =
  | 'emergency-detection'
  | 'weather-intelligence'
  | 'supply-chain'
  | 'route-optimisation'
  | 'resource-allocation'
  | 'delivery-coordination'
  | 'master-orchestrator';

export type AgentStatus = 'Idle' | 'Analyzing' | 'Active' | 'Completed' | 'Warning';

export interface AgentState {
  id: AgentId;
  name: string;
  role: string;
  status: AgentStatus;
  currentTask: string;
  lastActivity: string;
  outputSummary: string;
  confidenceScore: number;
  metricsLabel: string;
  metricsValue: string;
  responsibility?: string;
  lastInputSummary?: string;
  lastReasoning?: string;
}

export interface AgentExecutionTrace {
  agentId: AgentId;
  agentName: string;
  stepNumber: number;
  responsibility: string;
  inputSummary: string;
  outputSummary: string;
  reasoning: string;
  supportingData: string[];
  communicatesWith: string[];
  executionStatus: 'Completed' | 'Warning' | 'Fallback';
  engineMode: 'Rule-Based Fallback (Simulated)' | 'Hybrid LLM + Rule Engine';
  durationMs: number;
}

export interface AgentTimelineEvent {
  id: string;
  timestamp: string;
  agentId: AgentId;
  agentName: string;
  phase: string;
  message: string;
  status: 'info' | 'success' | 'warning' | 'critical';
  isSimulated: boolean;
}

export interface WeatherReport {
  city: string;
  coordinates: Coordinates;
  condition: string;
  rainfallMmHr: number;
  windKmh: number;
  floodRisk: SeverityLevel;
  advisory: string;
  isSimulated: boolean;
}

export interface RouteAssessment {
  routeName: string;
  from: string;
  to: string;
  distanceKm: number;
  estimatedMinutes: number;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Blocked';
  advisory: string;
  verificationNote: string;
  alternativeRoute?: string;
  waypoints: Coordinates[];
  isSimulated: boolean;
}

export interface MissionPlan {
  id: string;
  prompt: string;
  generatedAt: string;
  mode: 'Deterministic Rule-Based Swarm' | 'Hybrid LLM + Rule-Based Swarm';
  isSimulated: boolean;
  emergencySummary: {
    title: string;
    type: EmergencyType;
    location: string;
    coordinates: Coordinates;
    severity: SeverityLevel;
    peopleAffected: number;
    weatherAdvisory: string;
  };
  requiredResources: Array<{
    item: SupplyCategory;
    requestedQty: number;
    availableQty: number;
    allocatedQty: number;
    shortfallQty: number;
    priority: 'Critical' | 'High' | 'Standard';
  }>;
  recommendedSuppliers: Array<{
    supplierId: string;
    supplierName: string;
    location: string;
    itemsSupplied: string;
    distanceKm: number;
    leadTimeHours: number;
  }>;
  vehicleAllocation: Array<{
    vehicleId: string;
    vehicleCode: string;
    vehicleType: string;
    driverName: string;
    assignedCargo: string;
    origin: string;
    destination: string;
    etaMinutes: number;
  }>;
  routeRecommendations: RouteAssessment[];
  estimatedDeliverySchedule: Array<{
    wave: string;
    etaWindow: string;
    deliverables: string;
    assignedUnit: string;
  }>;
  agentDecisionLog: AgentTimelineEvent[];
  agentExecutionTraces?: AgentExecutionTrace[];
  deduplicationNote?: string;
  finalResponsePlan: string[];
  dispatchedDeliveryIds?: string[];
}

export type NotificationCategory =
  | 'Emergency'
  | 'Supply Shortage'
  | 'Vehicle Delay'
  | 'Relief Request'
  | 'Delivery Completed'
  | 'Route Warning'
  | 'AI Swarm'
  | 'SOS Report'
  | 'Weather Alert';

export interface AlertNotification {
  id: string;
  category: NotificationCategory;
  severity: SeverityLevel;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  acknowledged?: boolean;
  acknowledgedBy?: string;
  isSimulated: boolean;
}

export type MapMode = 'satellite' | 'street' | 'hybrid';
export type UserRole = 'Administrator' | 'Emergency Operator' | 'Logistics Manager' | 'Viewer';
export type LanguageCode = 'en' | 'te' | 'hi';

export interface AuthUserProfile {
  id: string;
  email: string;
  phone?: string;
  fullName: string;
  role: UserRole;
  needsProfile?: boolean;
  createdAt?: string;
}

export type FacilityKind = 'Hospital' | 'Shelter' | 'Distribution Center';

export interface FacilityNode {
  id: string;
  name: string;
  kind: FacilityKind;
  city: string;
  coordinates: Coordinates;
  capacity: number;
  occupied: number;
  status: 'Operational' | 'Near Capacity' | 'Standby';
  contact: string;
  isSimulated: boolean;
}

export interface RoadClosure {
  id: string;
  roadName: string;
  city: string;
  coordinates: Coordinates;
  status: 'Blocked' | 'Hazardous';
  reason: string;
  dataType: 'Verified Closure (Demo Feed)' | 'Simulated Hazard';
  reportedAt: string;
}

export type SosStatus = 'Submitted' | 'Under Review' | 'Verified' | 'Assigned' | 'Resolved';

export interface SosReport {
  id: string;
  category: EmergencyType;
  severity?: SeverityLevel;
  location: string;
  coordinates: Coordinates;
  description: string;
  peopleAffected: number;
  attachmentName?: string;
  attachmentDataUrl?: string;
  contactProvided: boolean;
  contactMasked?: string;
  status: SosStatus;
  possibleDuplicateOf?: string | null;
  verifiedBy?: string;
  assignedEmergencyId?: string;
  submittedAt: string;
  isSimulated: boolean;
}

export interface DistributionLogEntry {
  id: string;
  itemName: string;
  category: SupplyCategory;
  quantity: number;
  fromWarehouse: string;
  toDestination: string;
  timestamp: string;
  vehicleCode: string;
  isSimulated: boolean;
}

export interface LiveWeatherTelemetry {
  city: string;
  coordinates: Coordinates;
  temperatureC: number;
  precipitationMm: number;
  windSpeedKmh: number;
  elevationM: number;
  conditionLabel: string;
  past48hRainMm: number;
  cycloneAdvisory: string;
  waterLevelStatus: string;
  dataSource: 'Open-Meteo Live Forecast API' | 'Simulated Weather Fallback';
  isLiveVerified: boolean;
  lastUpdated: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  action: string;
  target: string;
  details: string;
}

export interface AppStateSnapshot {
  emergencies: Emergency[];
  inventory: InventoryItem[];
  suppliers: Supplier[];
  vehicles: Vehicle[];
  reliefRequests: ReliefRequest[];
  deliveries: DeliveryOrder[];
  agents: AgentState[];
  agentTimeline: AgentTimelineEvent[];
  weatherReports: WeatherReport[];
  notifications: AlertNotification[];
  facilities: FacilityNode[];
  roadClosures: RoadClosure[];
  sosReports: SosReport[];
  distributionHistory: DistributionLogEntry[];
  auditLogs: AuditLogEntry[];
  lastSimulationPlan: MissionPlan | null;
  simulationNotice: string;
}
