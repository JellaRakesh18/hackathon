import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AgentState,
  AgentTimelineEvent,
  AlertNotification,
  AppStateSnapshot,
  DeliveryOrder,
  Emergency,
  InventoryItem,
  ReliefRequest,
  Supplier,
  Vehicle,
  WeatherReport,
} from '../shared/types.js';

const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
const publishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim() ||
  '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

const readKey = serviceRoleKey || publishableKey;

export const supabaseReader: SupabaseClient | null =
  supabaseUrl && readKey
    ? createClient(supabaseUrl, readKey, { auth: { persistSession: false } })
    : null;

export const supabaseWriter: SupabaseClient | null =
  supabaseUrl && serviceRoleKey
    ? createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })
    : null;

export function getSupabaseStatus() {
  const projectRef = supabaseUrl.match(/^https:\/\/([^.]+)\.supabase\.co/)?.[1] || null;
  const rlsWriteReady = Boolean(supabaseReader);
  return {
    configured: Boolean(supabaseUrl && readKey),
    projectRef,
    url: supabaseUrl || null,
    readEnabled: Boolean(supabaseReader),
    writeEnabled: Boolean(supabaseWriter) || rlsWriteReady,
    serviceRoleConfigured: Boolean(supabaseWriter),
    mode: supabaseWriter
      ? 'Supabase Postgres (Service-Role Read/Write Sync)'
      : rlsWriteReady
      ? 'Supabase Postgres (Live Read + Authenticated RLS Write Sync)'
      : 'Local JSON Store Only',
  };
}

export async function loadSnapshotFromSupabase(): Promise<Partial<AppStateSnapshot> | null> {
  if (!supabaseReader) return null;

  try {
    const [
      supRes,
      invRes,
      emgRes,
      vehRes,
      reqRes,
      delRes,
      agRes,
      tlRes,
      wthRes,
      notifRes,
    ] = await Promise.all([
      supabaseReader.from('suppliers').select('*'),
      supabaseReader.from('inventory_items').select('*'),
      supabaseReader.from('emergencies').select('*').order('reported_at', { ascending: false }),
      supabaseReader.from('vehicles').select('*'),
      supabaseReader.from('relief_requests').select('*').order('created_at', { ascending: false }),
      supabaseReader.from('deliveries').select('*').order('created_at', { ascending: false }),
      supabaseReader.from('agent_states').select('*'),
      supabaseReader.from('agent_timeline').select('*').order('timestamp', { ascending: false }).limit(60),
      supabaseReader.from('weather_reports').select('*'),
      supabaseReader.from('notifications').select('*').order('timestamp', { ascending: false }).limit(60),
    ]);

    const firstError =
      supRes.error ||
      invRes.error ||
      emgRes.error ||
      vehRes.error ||
      reqRes.error ||
      delRes.error ||
      agRes.error ||
      tlRes.error ||
      wthRes.error ||
      notifRes.error;

    if (firstError) {
      console.warn('[RescueNet Supabase] Read error:', firstError.message);
      return null;
    }

    if (!emgRes.data?.length && !supRes.data?.length) {
      return null;
    }

    const suppliers: Supplier[] = (supRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      location: r.location,
      coordinates: r.coordinates,
      products: r.products,
      contactPhone: r.contact_phone,
      contactEmail: r.contact_email,
      availability: r.availability,
      leadTimeHours: r.lead_time_hours,
      isSimulated: r.is_simulated,
    }));

    const inventory: InventoryItem[] = (invRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      quantity: r.quantity,
      unit: r.unit,
      minThreshold: r.min_threshold,
      supplierId: r.supplier_id,
      supplierName: r.supplier_name,
      warehouseLocation: r.warehouse_location,
      coordinates: r.coordinates,
      status: r.status,
      lastUpdated: r.last_updated,
      isSimulated: r.is_simulated,
    }));

    const emergencies: Emergency[] = (emgRes.data || []).map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      location: r.location,
      coordinates: r.coordinates,
      severity: r.severity,
      peopleAffected: r.people_affected,
      requiredSupplies: r.required_supplies,
      description: r.description,
      status: r.status,
      reportedAt: r.reported_at,
      aiResponsePlan: r.ai_response_plan,
      isSimulated: r.is_simulated,
    }));

    const vehicles: Vehicle[] = (vehRes.data || []).map((r) => ({
      id: r.id,
      code: r.code,
      type: r.type,
      driverName: r.driver_name,
      driverPhone: r.driver_phone,
      currentLocation: r.current_location,
      coordinates: r.coordinates,
      capacityKg: r.capacity_kg,
      assignedDeliveryId: r.assigned_delivery_id,
      assignedRouteName: r.assigned_route_name,
      status: r.status,
      etaMinutes: r.eta_minutes,
      fuelPercent: r.fuel_percent,
      isSimulated: r.is_simulated,
    }));

    const reliefRequests: ReliefRequest[] = (reqRes.data || []).map((r) => ({
      id: r.id,
      campName: r.camp_name,
      location: r.location,
      coordinates: r.coordinates,
      requiredSupplies: r.required_supplies,
      priority: r.priority,
      contactName: r.contact_name,
      contactPhone: r.contact_phone,
      status: r.status,
      assignedVehicleId: r.assigned_vehicle_id,
      createdAt: r.created_at,
      notes: r.notes || undefined,
      isSimulated: r.is_simulated,
    }));

    const deliveries: DeliveryOrder[] = (delRes.data || []).map((r) => ({
      id: r.id,
      emergencyId: r.emergency_id || undefined,
      reliefRequestId: r.relief_request_id || undefined,
      destinationName: r.destination_name,
      destinationCoords: r.destination_coords,
      originName: r.origin_name,
      originCoords: r.origin_coords,
      waypoints: r.waypoints,
      vehicleId: r.vehicle_id,
      vehicleCode: r.vehicle_code,
      cargoSummary: r.cargo_summary,
      items: r.items,
      status: r.status,
      progressPercent: r.progress_percent,
      etaMinutes: r.eta_minutes,
      routeStatus: r.route_status,
      routeWarning: r.route_warning || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      isSimulated: r.is_simulated,
    }));

    const agents: AgentState[] = (agRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      status: r.status,
      currentTask: r.current_task,
      lastActivity: r.last_activity,
      outputSummary: r.output_summary,
      confidenceScore: r.confidence_score,
      metricsLabel: r.metrics_label,
      metricsValue: r.metrics_value,
    }));

    const agentTimeline: AgentTimelineEvent[] = (tlRes.data || []).map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      agentId: r.agent_id,
      agentName: r.agent_name,
      phase: r.phase,
      message: r.message,
      status: r.status,
      isSimulated: r.is_simulated,
    }));

    const weatherReports: WeatherReport[] = (wthRes.data || []).map((r) => ({
      city: r.city,
      coordinates: r.coordinates,
      condition: r.condition,
      rainfallMmHr: r.rainfall_mm_hr,
      windKmh: r.wind_kmh,
      floodRisk: r.flood_risk,
      advisory: r.advisory,
      isSimulated: r.is_simulated,
    }));

    const notifications: AlertNotification[] = (notifRes.data || []).map((r) => ({
      id: r.id,
      category: r.category,
      severity: r.severity,
      title: r.title,
      message: r.message,
      timestamp: r.timestamp,
      read: r.read,
      isSimulated: r.is_simulated,
    }));

    return {
      suppliers,
      inventory,
      emergencies,
      vehicles,
      reliefRequests,
      deliveries,
      agents,
      agentTimeline,
      weatherReports,
      notifications,
    };
  } catch (err) {
    console.warn('[RescueNet Supabase] Failed to hydrate snapshot:', err);
    return null;
  }
}

export async function syncSnapshotToSupabase(
  state: AppStateSnapshot,
  accessToken?: string
): Promise<void> {
  const writer =
    supabaseWriter ||
    (accessToken && supabaseUrl && publishableKey
      ? createClient(supabaseUrl, publishableKey, {
          auth: { persistSession: false },
          global: { headers: { Authorization: `Bearer ${accessToken}` } },
        })
      : null);

  if (!writer) return;

  try {
    await Promise.allSettled([
      writer.from('suppliers').upsert(
        state.suppliers.map((s) => ({
          id: s.id,
          name: s.name,
          location: s.location,
          coordinates: s.coordinates,
          products: s.products,
          contact_phone: s.contactPhone,
          contact_email: s.contactEmail,
          availability: s.availability,
          lead_time_hours: s.leadTimeHours,
          is_simulated: s.isSimulated,
        }))
      ),
      writer.from('inventory_items').upsert(
        state.inventory.map((i) => ({
          id: i.id,
          name: i.name,
          category: i.category,
          quantity: i.quantity,
          unit: i.unit,
          min_threshold: i.minThreshold,
          supplier_id: i.supplierId,
          supplier_name: i.supplierName,
          warehouse_location: i.warehouseLocation,
          coordinates: i.coordinates,
          status: i.status,
          last_updated: i.lastUpdated,
          is_simulated: i.isSimulated,
        }))
      ),
      writer.from('emergencies').upsert(
        state.emergencies.map((e) => ({
          id: e.id,
          title: e.title,
          type: e.type,
          location: e.location,
          coordinates: e.coordinates,
          severity: e.severity,
          people_affected: e.peopleAffected,
          required_supplies: e.requiredSupplies,
          description: e.description,
          status: e.status,
          reported_at: e.reportedAt,
          ai_response_plan: e.aiResponsePlan ?? null,
          is_simulated: e.isSimulated,
        }))
      ),
      writer.from('vehicles').upsert(
        state.vehicles.map((v) => ({
          id: v.id,
          code: v.code,
          type: v.type,
          driver_name: v.driverName,
          driver_phone: v.driverPhone,
          current_location: v.currentLocation,
          coordinates: v.coordinates,
          capacity_kg: v.capacityKg,
          assigned_delivery_id: v.assignedDeliveryId,
          assigned_route_name: v.assignedRouteName,
          status: v.status,
          eta_minutes: v.etaMinutes,
          fuel_percent: v.fuelPercent,
          is_simulated: v.isSimulated,
        }))
      ),
      writer.from('relief_requests').upsert(
        state.reliefRequests.map((r) => ({
          id: r.id,
          camp_name: r.campName,
          location: r.location,
          coordinates: r.coordinates,
          required_supplies: r.requiredSupplies,
          priority: r.priority,
          contact_name: r.contactName,
          contact_phone: r.contactPhone,
          status: r.status,
          assigned_vehicle_id: r.assignedVehicleId ?? null,
          created_at: r.createdAt,
          notes: r.notes ?? null,
          is_simulated: r.isSimulated,
        }))
      ),
      writer.from('deliveries').upsert(
        state.deliveries.map((d) => ({
          id: d.id,
          emergency_id: d.emergencyId ?? null,
          relief_request_id: d.reliefRequestId ?? null,
          destination_name: d.destinationName,
          destination_coords: d.destinationCoords,
          origin_name: d.originName,
          origin_coords: d.originCoords,
          waypoints: d.waypoints,
          vehicle_id: d.vehicleId,
          vehicle_code: d.vehicleCode,
          cargo_summary: d.cargoSummary,
          items: d.items,
          status: d.status,
          progress_percent: d.progressPercent,
          eta_minutes: d.etaMinutes,
          route_status: d.routeStatus,
          route_warning: d.routeWarning ?? null,
          created_at: d.createdAt,
          updated_at: d.updatedAt,
          is_simulated: d.isSimulated,
        }))
      ),
      writer.from('agent_states').upsert(
        state.agents.map((a) => ({
          id: a.id,
          name: a.name,
          role: a.role,
          status: a.status,
          current_task: a.currentTask,
          last_activity: a.lastActivity,
          output_summary: a.outputSummary,
          confidence_score: a.confidenceScore,
          metrics_label: a.metricsLabel,
          metrics_value: a.metricsValue,
        }))
      ),
      writer.from('agent_timeline').upsert(
        state.agentTimeline.slice(0, 30).map((t) => ({
          id: t.id,
          timestamp: t.timestamp,
          agent_id: t.agentId,
          agent_name: t.agentName,
          phase: t.phase,
          message: t.message,
          status: t.status,
          is_simulated: t.isSimulated,
        }))
      ),
      writer.from('notifications').upsert(
        state.notifications.slice(0, 30).map((n) => ({
          id: n.id,
          category: n.category,
          severity: n.severity,
          title: n.title,
          message: n.message,
          timestamp: n.timestamp,
          read: n.read,
          is_simulated: n.isSimulated,
        }))
      ),
    ]);
  } catch (err) {
    console.warn('[RescueNet Supabase] Cloud sync failed (local JSON mirror intact):', err);
  }
}
