import {
  AppStateSnapshot,
  DeliveryStatus,
  EmergencyStatus,
  EmergencyType,
  MissionPlan,
  RequestStatus,
  SeverityLevel,
  SupplierAvailability,
  SupplyCategory,
  VehicleStatus,
} from '../../shared/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getState: () => request<AppStateSnapshot>('/api/state'),
  resetState: () => request<AppStateSnapshot>('/api/reset', { method: 'POST' }),

  createEmergency: (payload: {
    title: string;
    type: EmergencyType;
    location: string;
    severity: SeverityLevel;
    peopleAffected: number;
    requiredSupplies: Array<{ item: SupplyCategory; quantity: number }>;
    description: string;
    autoDispatch?: boolean;
  }) => request<{ emergency: unknown; plan: MissionPlan; state: AppStateSnapshot }>('/api/emergencies', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  updateEmergency: (id: string, patch: { status?: EmergencyStatus; severity?: SeverityLevel }) =>
    request<AppStateSnapshot>(`/api/emergencies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteEmergency: (id: string) =>
    request<AppStateSnapshot>(`/api/emergencies/${id}`, { method: 'DELETE' }),

  addInventory: (payload: {
    name: string;
    category: SupplyCategory;
    quantity: number;
    unit: string;
    minThreshold: number;
    supplierId: string;
    warehouseLocation: string;
  }) =>
    request<AppStateSnapshot>('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateInventoryStock: (id: string, quantity: number, minThreshold?: number) =>
    request<AppStateSnapshot>(`/api/inventory/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity, minThreshold }),
    }),

  deleteInventory: (id: string) =>
    request<AppStateSnapshot>(`/api/inventory/${id}`, { method: 'DELETE' }),

  addSupplier: (payload: {
    name: string;
    location: string;
    products: Array<{ category: SupplyCategory; stockQuantity: number; unit: string }>;
    contactPhone: string;
    contactEmail: string;
    availability: SupplierAvailability;
    leadTimeHours: number;
  }) =>
    request<AppStateSnapshot>('/api/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSupplier: (
    id: string,
    patch: {
      availability?: SupplierAvailability;
      products?: Array<{ category: SupplyCategory; stockQuantity: number; unit: string }>;
    }
  ) =>
    request<AppStateSnapshot>(`/api/suppliers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  addVehicle: (payload: {
    code: string;
    type: string;
    driverName: string;
    driverPhone: string;
    currentLocation: string;
    capacityKg: number;
  }) =>
    request<AppStateSnapshot>('/api/vehicles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateVehicleStatus: (id: string, status: VehicleStatus, currentLocation?: string) =>
    request<AppStateSnapshot>(`/api/vehicles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, currentLocation }),
    }),

  tickVehicles: () => request<AppStateSnapshot>('/api/vehicles/tick', { method: 'POST' }),

  createReliefRequest: (payload: {
    campName: string;
    location: string;
    requiredSupplies: Array<{ item: SupplyCategory; quantity: number }>;
    priority: SeverityLevel;
    contactName: string;
    contactPhone: string;
    notes?: string;
  }) =>
    request<AppStateSnapshot>('/api/relief-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateReliefRequest: (id: string, status: RequestStatus, vehicleId?: string) =>
    request<AppStateSnapshot>(`/api/relief-requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, vehicleId }),
    }),

  updateDelivery: (id: string, status: DeliveryStatus, progressPercent?: number) =>
    request<AppStateSnapshot>(`/api/deliveries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, progressPercent }),
    }),

  runSwarmSimulation: (payload: { prompt?: string; scenario?: string; autoDispatch?: boolean }) =>
    request<{ plan: MissionPlan; state: AppStateSnapshot }>('/api/agents/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markNotificationRead: (id: string) =>
    request<AppStateSnapshot>(`/api/notifications/${id}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: () =>
    request<AppStateSnapshot>('/api/notifications/read-all', { method: 'POST' }),
};
