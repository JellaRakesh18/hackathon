export type EmergencyType =
  | 'Flood'
  | 'Cyclone'
  | 'Earthquake'
  | 'Fire'
  | 'Medical Emergency'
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
  aiResponsePlan?: MissionPlan | null;
  isSimulated: boolean;
}

export type StockStatus = 'Optimal' | 'Low Stock' | 'Critical Shortage';

export interface InventoryItem {
  id: string;
  name: string;
  category: SupplyCategory;
  quantity: number;
  unit: string;
  minThreshold: number;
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
  | 'AI Swarm';

export interface AlertNotification {
  id: string;
  category: NotificationCategory;
  severity: SeverityLevel;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  isSimulated: boolean;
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
  lastSimulationPlan: MissionPlan | null;
  simulationNotice: string;
}
