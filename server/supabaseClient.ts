import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AgentState,
  AgentTimelineEvent,
  AlertNotification,
  AppStateSnapshot,
  AuditLogEntry,
  DeliveryOrder,
  DistributionLogEntry,
  Emergency,
  FacilityNode,
  InventoryItem,
  ReliefRequest,
  RoadClosure,
  SosReport,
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

let lastSyncError: string | null = null;
let lastSyncedAt: string | null = null;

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
    lastSyncedAt,
    lastSyncError,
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
      facRes,
      closureRes,
      sosRes,
      distRes,
      auditRes,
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
      supabaseReader.from('facilities').select('*'),
      supabaseReader.from('road_closures').select('*').order('reported_at', { ascending: false }),
      supabaseReader.from('sos_reports').select('*').order('submitted_at', { ascending: false }).limit(50),
      supabaseReader.from('distribution_history').select('*').order('timestamp', { ascending: false }).limit(80),
      supabaseReader.from('audit_logs').select('*').order('timestamp', { ascending: false }).limit(80),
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
      assignedOperator: r.assigned_operator || undefined,
      assignedVehicleCode: r.assigned_vehicle_code || undefined,
      timeline: Array.isArray(r.timeline) && r.timeline.length > 0 ? r.timeline : undefined,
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
      acknowledged: Boolean(r.acknowledged),
      acknowledgedBy: r.acknowledged_by || undefined,
      isSimulated: r.is_simulated,
    }));

    const facilities: FacilityNode[] | undefined =
      !facRes.error && facRes.data && facRes.data.length > 0
        ? facRes.data.map((f) => ({
            id: f.id,
            name: f.name,
            kind: f.kind,
            city: f.city,
            coordinates: f.coordinates,
            capacity: f.capacity,
            occupied: f.occupied,
            status: f.status,
            contact: f.contact,
            isSimulated: f.is_simulated,
          }))
        : undefined;

    const roadClosures: RoadClosure[] | undefined =
      !closureRes.error && closureRes.data && closureRes.data.length > 0
        ? closureRes.data.map((c) => ({
            id: c.id,
            roadName: c.road_name,
            city: c.city,
            coordinates: c.coordinates,
            status: c.status,
            reason: c.reason,
            dataType: c.data_type,
            reportedAt: c.reported_at,
          }))
        : undefined;

    const sosReports: SosReport[] | undefined =
      !sosRes.error && sosRes.data && sosRes.data.length > 0
        ? sosRes.data.map((s) => ({
            id: s.id,
            category: s.category,
            severity: s.severity || 'High',
            location: s.location,
            coordinates: s.coordinates,
            description: s.description,
            peopleAffected: s.people_affected,
            attachmentName: s.attachment_name || undefined,
            attachmentDataUrl: s.attachment_url || undefined,
            contactProvided: s.contact_provided,
            contactMasked: s.contact_masked || undefined,
            status: s.status,
            possibleDuplicateOf: s.possible_duplicate_of || null,
            verifiedBy: s.verified_by || undefined,
            assignedEmergencyId: s.assigned_emergency_id || undefined,
            submittedAt: s.submitted_at,
            isSimulated: s.is_simulated,
          }))
        : undefined;

    const distributionHistory: DistributionLogEntry[] | undefined =
      !distRes.error && distRes.data && distRes.data.length > 0
        ? distRes.data.map((d) => ({
            id: d.id,
            itemName: d.item_name,
            category: d.category,
            quantity: d.quantity,
            fromWarehouse: d.from_warehouse,
            toDestination: d.to_destination,
            timestamp: d.timestamp,
            vehicleCode: d.vehicle_code,
            isSimulated: d.is_simulated,
          }))
        : undefined;

    const auditLogs: AuditLogEntry[] | undefined =
      !auditRes.error && auditRes.data && auditRes.data.length > 0
        ? auditRes.data.map((a) => ({
            id: a.id,
            timestamp: a.timestamp,
            actorRole: a.actor_role,
            action: a.action,
            target: a.target,
            details: a.details,
          }))
        : undefined;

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
      ...(facilities ? { facilities } : {}),
      ...(roadClosures ? { roadClosures } : {}),
      ...(sosReports ? { sosReports } : {}),
      ...(distributionHistory ? { distributionHistory } : {}),
      ...(auditLogs ? { auditLogs } : {}),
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
    const ops: Array<{ table: string; promise: PromiseLike<{ error: { message?: string; code?: string } | null }> }> = [
      {
        table: 'suppliers',
        promise: writer.from('suppliers').upsert(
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
      },
      {
        table: 'inventory_items',
        promise: writer.from('inventory_items').upsert(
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
      },
      {
        table: 'emergencies',
        promise: writer.from('emergencies').upsert(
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
          assigned_operator: e.assignedOperator || '',
          assigned_vehicle_code: e.assignedVehicleCode || '',
          timeline: e.timeline || [],
          ai_response_plan: e.aiResponsePlan ?? null,
          is_simulated: e.isSimulated,
        }))
      ),
      },
      {
        table: 'vehicles',
        promise: writer.from('vehicles').upsert(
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
      },
      {
        table: 'relief_requests',
        promise: writer.from('relief_requests').upsert(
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
      },
      {
        table: 'deliveries',
        promise: writer.from('deliveries').upsert(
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
      },
      {
        table: 'agent_states',
        promise: writer.from('agent_states').upsert(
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
      },
      {
        table: 'agent_timeline',
        promise: writer.from('agent_timeline').upsert(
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
      },
      {
        table: 'notifications',
        promise: writer.from('notifications').upsert(
        state.notifications.slice(0, 30).map((n) => ({
          id: n.id,
          category: n.category,
          severity: n.severity,
          title: n.title,
          message: n.message,
          timestamp: n.timestamp,
          read: n.read,
          acknowledged: Boolean(n.acknowledged),
          acknowledged_by: n.acknowledgedBy ?? null,
          is_simulated: n.isSimulated,
        }))
      ),
      },
      {
        table: 'facilities',
        promise: writer.from('facilities').upsert(
        (state.facilities || []).map((f) => ({
          id: f.id,
          name: f.name,
          kind: f.kind,
          city: f.city,
          coordinates: f.coordinates,
          capacity: f.capacity,
          occupied: f.occupied,
          status: f.status,
          contact: f.contact,
          is_simulated: f.isSimulated,
        }))
      ),
      },
      {
        table: 'road_closures',
        promise: writer.from('road_closures').upsert(
        (state.roadClosures || []).map((c) => ({
          id: c.id,
          road_name: c.roadName,
          city: c.city,
          coordinates: c.coordinates,
          status: c.status,
          reason: c.reason,
          data_type: c.dataType,
          reported_at: c.reportedAt,
        }))
      ),
      },
      {
        table: 'sos_reports',
        promise: writer.from('sos_reports').upsert(
        (state.sosReports || []).slice(0, 50).map((s) => ({
          id: s.id,
          category: s.category,
          severity: s.severity || 'High',
          location: s.location,
          coordinates: s.coordinates,
          description: s.description,
          people_affected: s.peopleAffected,
          attachment_name: s.attachmentName ?? null,
          attachment_url: s.attachmentDataUrl ?? null,
          contact_provided: s.contactProvided,
          contact_masked: s.contactMasked ?? null,
          status: s.status,
          possible_duplicate_of: s.possibleDuplicateOf ?? null,
          verified_by: s.verifiedBy ?? null,
          assigned_emergency_id: s.assignedEmergencyId ?? null,
          submitted_at: s.submittedAt,
          is_simulated: s.isSimulated,
        }))
      ),
      },
      {
        table: 'distribution_history',
        promise: writer.from('distribution_history').upsert(
        (state.distributionHistory || []).slice(0, 60).map((d) => ({
          id: d.id,
          item_name: d.itemName,
          category: d.category,
          quantity: d.quantity,
          from_warehouse: d.fromWarehouse,
          to_destination: d.toDestination,
          timestamp: d.timestamp,
          vehicle_code: d.vehicleCode,
          is_simulated: d.isSimulated,
        }))
      ),
      },
      {
        table: 'audit_logs',
        promise: writer.from('audit_logs').upsert(
        (state.auditLogs || []).slice(0, 60).map((a) => ({
          id: a.id,
          timestamp: a.timestamp,
          actor_role: a.actorRole,
          action: a.action,
          target: a.target,
          details: a.details,
        }))
      ),
      },
    ];

    const settled = await Promise.allSettled(ops.map((op) => op.promise));
    const unexpectedErrors: string[] = [];
    let successCount = 0;

    settled.forEach((res, idx) => {
      const table = ops[idx].table;
      if (res.status === 'rejected') {
        unexpectedErrors.push(`${table}: ${String(res.reason)}`);
        return;
      }
      if (res.value?.error) {
        const code = res.value.error.code || '';
        const msg = res.value.error.message || 'Unknown DB error';
        // When syncing via user-scoped RLS without service_role, role-restricted tables may return 42501
        if (code !== '42501' && !msg.toLowerCase().includes('row-level security')) {
          unexpectedErrors.push(`${table}: ${msg}`);
        }
      } else {
        successCount++;
      }
    });

    if (successCount > 0) {
      lastSyncedAt = new Date().toISOString();
    }
    if (unexpectedErrors.length > 0) {
      lastSyncError = unexpectedErrors[0];
      console.warn('[RescueNet Supabase] Partial sync warnings:', unexpectedErrors.join(' | '));
    } else if (successCount > 0) {
      lastSyncError = null;
    }
  } catch (err) {
    lastSyncError = err instanceof Error ? err.message : 'Unknown Supabase sync error';
    console.warn('[RescueNet Supabase] Cloud sync failed (local JSON mirror intact):', lastSyncError);
  }
}

export async function deleteRecordFromSupabase(
  table: 'emergencies' | 'inventory_items' | 'suppliers' | 'vehicles' | 'sos_reports',
  id: string,
  accessToken?: string
): Promise<{ ok: boolean; error?: string }> {
  const writer =
    supabaseWriter ||
    (accessToken && supabaseUrl && publishableKey
      ? createClient(supabaseUrl, publishableKey, {
          auth: { persistSession: false },
          global: { headers: { Authorization: `Bearer ${accessToken}` } },
        })
      : null);

  if (!writer) return { ok: true };

  const { error } = await writer.from(table).delete().eq('id', id);
  if (error) {
    lastSyncError = `${table}.delete(${id}): ${error.message}`;
    console.warn('[RescueNet Supabase] Delete failed:', lastSyncError);
    return { ok: false, error: error.message };
  }
  lastSyncedAt = new Date().toISOString();
  lastSyncError = null;
  return { ok: true };
}

export async function persistPublicSosToSupabase(sos: SosReport): Promise<{ ok: boolean; error?: string }> {
  const client = supabaseWriter || supabaseReader;
  if (!client) return { ok: true };

  const { error } = await client.from('sos_reports').insert({
    id: sos.id,
    category: sos.category,
    severity: sos.severity || 'High',
    location: sos.location,
    coordinates: sos.coordinates,
    description: sos.description,
    people_affected: sos.peopleAffected,
    attachment_name: sos.attachmentName ?? null,
    attachment_url: sos.attachmentDataUrl ?? null,
    contact_provided: sos.contactProvided,
    contact_masked: sos.contactMasked ?? null,
    status: 'Submitted',
    possible_duplicate_of: sos.possibleDuplicateOf ?? null,
    verified_by: null,
    assigned_emergency_id: null,
    submitted_at: sos.submittedAt,
    is_simulated: sos.isSimulated,
  });

  if (error) {
    lastSyncError = `sos_reports.insert: ${error.message}`;
    console.warn('[RescueNet Supabase] Public SOS persist failed:', lastSyncError);
    return { ok: false, error: error.message };
  }
  lastSyncedAt = new Date().toISOString();
  return { ok: true };
}

export async function lookupSosReportInSupabase(id: string): Promise<SosReport | null> {
  const client = supabaseWriter || supabaseReader;
  if (!client) return null;
  const { data, error } = await client.from('sos_reports').select('*').eq('id', id).maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id,
    category: data.category,
    severity: data.severity || 'High',
    location: data.location,
    coordinates: data.coordinates,
    description: data.description,
    peopleAffected: data.people_affected,
    attachmentName: data.attachment_name || undefined,
    contactProvided: data.contact_provided,
    status: data.status,
    possibleDuplicateOf: data.possible_duplicate_of || null,
    verifiedBy: data.verified_by || undefined,
    assignedEmergencyId: data.assigned_emergency_id || undefined,
    submittedAt: data.submitted_at,
    isSimulated: data.is_simulated,
  };
}
