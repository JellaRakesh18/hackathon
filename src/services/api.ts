import {
  AppStateSnapshot,
  AuthUserProfile,
  Coordinates,
  DeliveryStatus,
  EmergencyStatus,
  EmergencyType,
  LiveWeatherTelemetry,
  MissionPlan,
  RequestStatus,
  SeverityLevel,
  SosStatus,
  SupplierAvailability,
  SupplyCategory,
  UserRole,
  VehicleStatus,
} from '../../shared/types';

let tokenProvider: () => string | null = () => null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthTokenProvider(fn: () => string | null) {
  tokenProvider = fn;
}

export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = tokenProvider();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token && unauthorizedHandler) {
    unauthorizedHandler();
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getAuthConfig: () =>
    request<{ configured: boolean; supabaseUrl: string | null; publishableKey: string | null }>(
      '/api/auth/config'
    ),
  getPhoneAuthStatus: () =>
    request<{
      configured: boolean;
      phoneEnabled: boolean;
      smsProvider: string | null;
      phoneAutoconfirm?: boolean;
      checkedAt: string;
    }>('/api/auth/phone-status'),
  otpPreflight: (phone: string) =>
    request<{ ok: boolean; formattedPhone: string }>('/api/auth/otp-preflight', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  releaseOtpCooldown: (phone: string) =>
    request<{ ok: boolean }>('/api/auth/otp-release', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  saveProfile: (fullName: string) =>
    request<{ user: AuthUserProfile }>('/api/auth/profile', {
      method: 'POST',
      body: JSON.stringify({ fullName }),
    }),
  getMe: () => request<{ user: AuthUserProfile }>('/api/auth/me'),
  getSupabaseStatus: () =>
    request<{ configured: boolean; projectRef: string | null; writeEnabled: boolean }>(
      '/api/supabase/status'
    ),
  getUsers: () => request<{ users: AuthUserProfile[] }>('/api/users'),
  updateUserRole: (id: string, role: UserRole) =>
    request<{ user: AuthUserProfile }>(`/api/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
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

  authorizeEmergencyDispatch: (id: string) =>
    request<{ plan: MissionPlan | null; state: AppStateSnapshot }>(`/api/emergencies/${id}/authorize-dispatch`, {
      method: 'POST',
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

  ackNotification: (id: string, actorRole: UserRole) =>
    request<AppStateSnapshot>(`/api/notifications/${id}/ack`, {
      method: 'PATCH',
      body: JSON.stringify({ actorRole }),
    }),

  geocodeLocation: (q: string) =>
    request<{
      results: Array<{ displayName: string; lat: number; lng: number; source: string }>;
    }>(`/api/map/geocode?q=${encodeURIComponent(q)}`),

  getLiveWeather: () =>
    request<{ reports: LiveWeatherTelemetry[]; fetchedAt: string }>('/api/weather/live'),

  planSmartRoute: (payload: {
    originCity: string;
    destinationCity: string;
    vehicleId?: string;
  }) =>
    request<{
      primaryRoute: {
        name: string;
        distanceKm: number;
        estimatedMinutes: number;
        status: string;
        avoidsClosures: string[];
        waypoints: Coordinates[];
      };
      alternativeRoutes: Array<{
        name: string;
        distanceKm: number;
        estimatedMinutes: number;
        note: string;
      }>;
      closuresDetected: Array<{ id: string; roadName: string; status: string; reason: string }>;
    }>('/api/routes/plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  dispatchSmartRoute: (payload: {
    originCity: string;
    destinationCity: string;
    vehicleId?: string;
    cargoSummary?: string;
    actorRole: UserRole;
  }) =>
    request<AppStateSnapshot>('/api/routes/dispatch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitSos: (payload: {
    category: EmergencyType;
    severity?: SeverityLevel;
    location: string;
    coordinates?: Coordinates;
    description: string;
    peopleAffected: number;
    contact?: string;
    attachmentName?: string;
    attachmentDataUrl?: string;
  }) =>
    request<{ sos: unknown; state: AppStateSnapshot }>('/api/sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  trackSos: (id: string) =>
    request<{
      id: string;
      category: EmergencyType;
      severity: SeverityLevel;
      location: string;
      status: SosStatus;
      possibleDuplicateOf: string | null;
      assignedEmergencyId: string | null;
      attachmentName: string | null;
      submittedAt: string;
      isSimulated: boolean;
    }>(`/api/sos/track/${encodeURIComponent(id)}`),

  updateSos: (
    id: string,
    payload: { status?: SosStatus; actorRole: UserRole; promoteToEmergency?: boolean }
  ) =>
    request<AppStateSnapshot>(`/api/sos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  logAudit: (payload: { actorRole: UserRole; action: string; target: string; details: string }) =>
    request<AppStateSnapshot>('/api/audit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
