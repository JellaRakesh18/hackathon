import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response } from 'express';
import cors from 'cors';
import {
  AlertNotification,
  Coordinates,
  DeliveryOrder,
  Emergency,
  EmergencyType,
  InventoryItem,
  LiveWeatherTelemetry,
  ReliefRequest,
  SeverityLevel,
  SosReport,
  SosStatus,
  Supplier,
  SupplyCategory,
  UserRole,
} from '../shared/types.js';
import { store } from './store.js';
import {
  deleteRecordFromSupabase,
  getSupabaseStatus,
  lookupSosReportInSupabase,
  persistPublicSosToSupabase,
  supabaseWriter,
} from './supabaseClient.js';
import {
  AuthenticatedRequest,
  authenticateRequest,
  checkOtpRateLimit,
  createApiRateLimiter,
  createScopedClient,
  getPublicAuthConfig,
  releaseOtpCooldown,
  requireRoles,
  validatePhoneNumber,
} from './authMiddleware.js';
import { CITY_COORDINATES, computeStockStatus } from './seedData.js';
import { getKnownCategories, resolveCityCoordinates, runMultiAgentSwarm } from './agentEngine.js';

const VALID_EMERGENCY_TYPES: EmergencyType[] = [
  'Flood',
  'Cyclone',
  'Earthquake',
  'Fire',
  'Medical Emergency',
  'Road accident',
  'Building damage',
  'Missing-person report',
  'Other',
];
const VALID_SEVERITIES: SeverityLevel[] = ['Low', 'Medium', 'High', 'Critical'];
const VALID_EMERGENCY_STATUSES = ['Active', 'Responding', 'Contained', 'Resolved'] as const;
const VALID_DELIVERY_STATUSES = ['Scheduled', 'Dispatched', 'In Transit', 'Delivered', 'Delayed'] as const;
const VALID_SOS_STATUSES: SosStatus[] = ['Submitted', 'Under Review', 'Verified', 'Assigned', 'Resolved'];

const geocodeRateLimiter = createApiRateLimiter('map-geocode', 30, 60 * 1000);
const swarmRateLimiter = createApiRateLimiter('agent-swarm', 20, 60 * 1000);
const sosRateLimiter = createApiRateLimiter('public-sos', 10, 5 * 60 * 1000);

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.disable('x-powered-by');
app.use(cors({ origin: true, credentials: true }));
app.use((_req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(async (_req: Request, _res: Response, next) => {
  try {
    await store.ensureHydrated();
  } catch {
    // Non-fatal: continue with seeded/local state
  }
  next();
});
app.use('/api', (_req: Request, res: Response, next) => {
  const origJson = res.json.bind(res);
  res.json = ((body?: unknown) => {
    const pending = store.getPendingSync();
    if (pending) {
      void pending.finally(() => origJson(body));
      return res;
    }
    return origJson(body);
  }) as Response['json'];
  next();
});

function createNotification(
  category: AlertNotification['category'],
  severity: SeverityLevel,
  title: string,
  message: string
): AlertNotification {
  return {
    id: `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    category,
    severity,
    title,
    message,
    timestamp: new Date().toISOString(),
    read: false,
    isSimulated: true,
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  const supa = getSupabaseStatus();
  res.json({
    ok: true,
    service: 'RescueNet AI API',
    persistence: supa.configured ? supa.mode : 'Persistent JSON Store',
    supabase: {
      ...supa,
      hydrated: store.isSupabaseHydrated(),
    },
    aiMode: process.env.OPENAI_API_KEY ? 'Hybrid LLM + Rule-Based Swarm' : 'Deterministic Rule-Based Swarm',
    mapMode: process.env.MAPTILER_API_KEY ? 'Authenticated Satellite Proxy' : 'Esri World Imagery (Satellite)',
  });
});

app.get('/api/supabase/status', authenticateRequest, (_req: Request, res: Response) => {
  res.json({
    ...getSupabaseStatus(),
    hydrated: store.isSupabaseHydrated(),
  });
});

// ---------------- SUPABASE AUTH & USER ROLE MANAGEMENT ----------------
app.get('/api/auth/config', (_req: Request, res: Response) => {
  res.json(getPublicAuthConfig());
});

app.get('/api/auth/phone-status', async (_req: Request, res: Response) => {
  const cfg = getPublicAuthConfig();
  if (!cfg.configured || !cfg.supabaseUrl || !cfg.publishableKey) {
    res.json({
      configured: false,
      phoneEnabled: false,
      smsProvider: null,
      checkedAt: new Date().toISOString(),
    });
    return;
  }

  try {
    const resp = await fetch(`${cfg.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: cfg.publishableKey },
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        external?: { phone?: boolean };
        sms_provider?: string;
        phone_autoconfirm?: boolean;
      };
      res.json({
        configured: true,
        phoneEnabled: Boolean(data.external?.phone),
        smsProvider: data.sms_provider || null,
        phoneAutoconfirm: Boolean(data.phone_autoconfirm),
        checkedAt: new Date().toISOString(),
      });
      return;
    }
  } catch {
    // Fallback below
  }

  res.json({
    configured: true,
    phoneEnabled: false,
    smsProvider: null,
    checkedAt: new Date().toISOString(),
  });
});

app.post('/api/auth/otp-release', (req: Request, res: Response) => {
  const { phone } = req.body || {};
  const validation = validatePhoneNumber(String(phone || ''));
  if (validation.valid) {
    releaseOtpCooldown(validation.formatted);
  }
  res.json({ ok: true });
});

app.post('/api/auth/otp-preflight', (req: Request, res: Response) => {
  const { phone } = req.body || {};
  const validation = validatePhoneNumber(String(phone || ''));
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const rateCheck = checkOtpRateLimit(validation.formatted, clientIp);
  if (!rateCheck.allowed) {
    store.update((draft) => {
      draft.auditLogs.unshift({
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: 'Viewer',
        action: 'OTP_RATE_LIMITED',
        target: `****${validation.formatted.slice(-4)}`,
        details: `Rate limit triggered for phone ending ${validation.formatted.slice(-4)}.`,
      });
      draft.auditLogs = draft.auditLogs.slice(0, 80);
    });
    res.status(429).json({
      error: rateCheck.error,
      retryAfterSeconds: rateCheck.retryAfterSeconds ?? 60,
    });
    return;
  }

  res.json({ ok: true, formattedPhone: validation.formatted });
});

app.post('/api/auth/profile', authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const { fullName } = req.body || {};
  const cleaned = String(fullName || '').trim();
  if (cleaned.length < 2 || cleaned.length > 80) {
    res.status(400).json({ error: 'Full Name must be between 2 and 80 characters.' });
    return;
  }

  const user = req.authUser!;
  const profileClient = supabaseWriter || createScopedClient(user.accessToken);
  if (supabaseWriter) {
    await supabaseWriter.from('user_profiles').upsert(
      {
        id: user.id,
        email: user.email || user.phone || '',
        phone: user.phone || '',
        full_name: cleaned,
        role: user.role,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } else if (profileClient) {
    await profileClient
      .from('user_profiles')
      .update({
        full_name: cleaned,
        phone: user.phone || '',
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);
  }

  store.update((draft) => {
    draft.auditLogs.unshift({
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorRole: user.role,
      action: 'USER_PROFILE_COMPLETED',
      target: user.phone || user.email || user.id,
      details: `Operator profile saved for ${cleaned} (${user.role}).`,
    });
    draft.auditLogs = draft.auditLogs.slice(0, 80);
  });

  res.json({
    user: {
      ...user,
      fullName: cleaned,
      needsProfile: false,
    },
  });
});

app.get('/api/auth/me', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.authUser });
});

app.get(
  '/api/users',
  authenticateRequest,
  requireRoles('Administrator'),
  async (req: AuthenticatedRequest, res: Response) => {
    const client = supabaseWriter || createScopedClient(req.authUser!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Supabase client unavailable.' });
      return;
    }
    const { data, error } = await client
      .from('user_profiles')
      .select('id, email, phone, full_name, role, created_at')
      .order('created_at', { ascending: true });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({
      users: (data || []).map((u) => ({
        id: u.id,
        email: u.email,
        phone: u.phone || undefined,
        fullName: u.full_name,
        role: u.role,
        createdAt: u.created_at,
      })),
    });
  }
);

app.patch(
  '/api/users/:id/role',
  authenticateRequest,
  requireRoles('Administrator'),
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { role } = req.body || {};
    const validRoles: UserRole[] = [
      'Administrator',
      'Emergency Operator',
      'Logistics Manager',
      'Viewer',
    ];
    if (!validRoles.includes(role)) {
      res.status(400).json({ error: 'Invalid role specified.' });
      return;
    }
    if (id === req.authUser!.id && role !== 'Administrator') {
      res.status(400).json({ error: 'Administrators cannot demote their own active session.' });
      return;
    }

    const client = supabaseWriter || createScopedClient(req.authUser!.accessToken);
    if (!client) {
      res.status(503).json({ error: 'Supabase client unavailable.' });
      return;
    }

    const { data, error } = await client
      .from('user_profiles')
      .update({ role, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, email, full_name, role')
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const actorIdent = req.authUser!.phone || req.authUser!.email || req.authUser!.id;
    const targetIdent = data.email || data.full_name || id;
    store.update((draft) => {
      draft.auditLogs.unshift({
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: req.authUser!.role,
        action: 'USER_ROLE_UPDATED',
        target: targetIdent,
        details: `${actorIdent} changed role of ${targetIdent} to ${role}.`,
      });
      draft.auditLogs = draft.auditLogs.slice(0, 80);
    });

    res.json({
      user: {
        id: data.id,
        email: data.email,
        fullName: data.full_name,
        role: data.role,
      },
    });
  }
);

// ---------------- SECURE MAP TILE CONFIG & PROXY ----------------
app.get('/api/map/config', (_req: Request, res: Response) => {
  const hasMaptiler = Boolean(process.env.MAPTILER_API_KEY);

  const modes = {
    satellite: {
      provider: hasMaptiler ? 'MapTiler Satellite Hybrid (Proxy)' : 'Esri World Imagery (Satellite)',
      tileUrl: hasMaptiler
        ? '/api/map/tiles/{z}/{x}/{y}'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      referenceUrl: null as string | null,
      attribution: hasMaptiler
        ? '&copy; MapTiler &copy; OpenStreetMap contributors | Simulated Overlay'
        : 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community | Simulated Overlay',
    },
    street: {
      provider: 'Esri World Street Map (Normal)',
      tileUrl:
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      referenceUrl: null as string | null,
      attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom | Simulated Overlay',
    },
    hybrid: {
      provider: hasMaptiler ? 'MapTiler Satellite Hybrid (Proxy)' : 'Esri World Imagery + Places & Roads (Hybrid)',
      tileUrl: hasMaptiler
        ? '/api/map/tiles/{z}/{x}/{y}'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      referenceUrl: hasMaptiler
        ? null
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics &amp; GIS User Community | Simulated Overlay',
    },
  };

  res.json({
    mode: hasMaptiler ? 'authenticated-proxy' : 'free-demo',
    provider: modes.hybrid.provider,
    tileUrl: modes.hybrid.tileUrl,
    referenceUrl: modes.hybrid.referenceUrl,
    attribution: modes.hybrid.attribution,
    modes,
    requiresKey: false,
    keyConfigured: hasMaptiler,
  });
});

app.get('/api/map/geocode', geocodeRateLimiter, async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    res.status(400).json({ error: 'Query must be at least 2 characters.' });
    return;
  }

  const localMatches = Object.entries(CITY_COORDINATES)
    .filter(([city]) => city.toLowerCase().includes(q.toLowerCase()))
    .map(([city, coords]) => ({
      displayName: `${city}, India (Local Hub)`,
      lat: coords.lat,
      lng: coords.lng,
      source: 'Local Regional Index',
    }));

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(q)}`;
    const upstream = await fetch(url, {
      headers: { 'User-Agent': 'RescueNetAI-EmergencyCommand/1.0' },
    });
    if (upstream.ok) {
      const json = (await upstream.json()) as Array<{ display_name: string; lat: string; lon: string }>;
      const remote = json.map((item) => ({
        displayName: item.display_name,
        lat: Number(item.lat),
        lng: Number(item.lon),
        source: 'OpenStreetMap Nominatim (Live)',
      }));
      res.json({ results: remote.length > 0 ? remote : localMatches });
      return;
    }
  } catch {
    // Fallback to local hub index
  }

  res.json({ results: localMatches });
});

app.get('/api/map/tiles/:z/:x/:y', async (req: Request, res: Response) => {
  const { z, x, y } = req.params;
  if (!/^\d+$/.test(z) || !/^\d+$/.test(x) || !/^\d+$/.test(y)) {
    res.status(400).json({ error: 'Invalid tile coordinates.' });
    return;
  }

  const maptilerKey = process.env.MAPTILER_API_KEY;
  if (!maptilerKey) {
    res.status(404).json({ error: 'No backend satellite API key configured. Use Esri World Imagery mode.' });
    return;
  }

  const upstreamUrl = `https://api.maptiler.com/maps/hybrid/256/${z}/${x}/${y}.jpg?key=${encodeURIComponent(maptilerKey)}`;

  try {
    const upstream = await fetch(upstreamUrl);
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: `Upstream map tile error (${upstream.status})` });
      return;
    }
    const contentType = upstream.headers.get('content-type') || 'image/png';
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
  } catch {
    res.status(502).json({ error: 'Failed to proxy upstream map tile.' });
  }
});

function maskPhone(val: string): string {
  if (!val) return '';
  return val.length > 4 ? `****-${val.slice(-4)}` : '****';
}

app.get('/api/state', authenticateRequest, (req: AuthenticatedRequest, res: Response) => {
  const s = store.getState();
  if (req.authUser?.role === 'Viewer') {
    res.json({
      ...s,
      vehicles: s.vehicles.map((v) => ({ ...v, driverPhone: maskPhone(v.driverPhone) })),
      suppliers: s.suppliers.map((sup) => ({
        ...sup,
        contactPhone: maskPhone(sup.contactPhone),
        contactEmail: 'restricted@viewer.redacted',
      })),
      reliefRequests: s.reliefRequests.map((r) => ({ ...r, contactPhone: maskPhone(r.contactPhone) })),
      facilities: (s.facilities || []).map((f) => ({ ...f, contact: maskPhone(f.contact) })),
    });
    return;
  }
  res.json(s);
});

app.post(
  '/api/reset',
  authenticateRequest,
  requireRoles('Administrator'),
  (req: AuthenticatedRequest, res: Response) => {
    const fresh = store.resetToSeed();
    store.update((draft) => {
      draft.auditLogs.unshift({
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: req.authUser!.role,
        action: 'DEMO_DATA_RESET',
        target: 'SYSTEM',
        details: `${req.authUser!.email} reset demonstration dataset.`,
      });
    });
    res.json(fresh);
  }
);

// ---------------- EMERGENCIES ----------------
app.get('/api/emergencies', authenticateRequest, (_req: Request, res: Response) => {
  res.json(store.getState().emergencies);
});

app.post(
  '/api/emergencies',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator'),
  (req: AuthenticatedRequest, res: Response) => {
  const { title, type, location, severity, peopleAffected, requiredSupplies, description, autoDispatch } = req.body || {};
  if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 140) {
    res.status(400).json({ error: 'Emergency title must be between 3 and 140 characters.' });
    return;
  }
  if (!location || typeof location !== 'string' || location.trim().length < 2 || location.trim().length > 100) {
    res.status(400).json({ error: 'Location must be between 2 and 100 characters.' });
    return;
  }
  const normalizedType: EmergencyType = VALID_EMERGENCY_TYPES.includes(type) ? type : 'Flood';
  const normalizedSeverity: SeverityLevel = VALID_SEVERITIES.includes(severity) ? severity : 'High';
  const affected = Number(peopleAffected);
  if (!Number.isFinite(affected) || affected <= 0 || affected > 1000000) {
    res.status(400).json({ error: 'Number of people affected must be between 1 and 1,000,000.' });
    return;
  }
  if (autoDispatch && req.authUser?.role === 'Emergency Operator') {
    res.status(403).json({
      error: 'Emergency Operators can log incidents & generate AI plans, but automated fleet dispatch requires Administrator or Logistics Manager approval.',
    });
    return;
  }

  const { city, coords } = resolveCityCoordinates(location);
  const id = `EMG-${Math.floor(210 + Math.random() * 780)}`;
  const validCategories = getKnownCategories();
  const suppliesList: Array<{ item: SupplyCategory; quantity: number }> = Array.isArray(requiredSupplies)
    ? requiredSupplies
        .filter((s) => s && validCategories.includes(s.item) && Number(s.quantity) > 0)
        .map((s) => ({
          item: s.item,
          quantity: Math.round(Number(s.quantity)),
        }))
    : [];

  let generatedPlan = null;
  const actorIdent = req.authUser!.phone || req.authUser!.email || req.authUser!.fullName;
  const updatedState = store.update((draft) => {
    const newEmergency: Emergency = {
      id,
      title: title.trim(),
      type: normalizedType,
      location: city,
      coordinates: coords,
      severity: normalizedSeverity,
      peopleAffected: Math.round(affected),
      requiredSupplies: suppliesList,
      description: String(description || '').trim().slice(0, 800) || 'Reported via RescueNet Command Console (Simulated).',
      status: 'Active',
      reportedAt: new Date().toISOString(),
      assignedOperator: `${req.authUser!.fullName} (${req.authUser!.role})`,
      timeline: [
        {
          id: `${id}-T1`,
          stage: 'Emergency Reported',
          timestamp: new Date().toISOString(),
          actor: actorIdent,
          notes: `Logged ${normalizedType} incident in ${city} (${Math.round(affected)} affected).`,
        },
        {
          id: `${id}-T2`,
          stage: 'Mission Created',
          timestamp: new Date().toISOString(),
          actor: '7-Agent AI Swarm',
          notes: 'Automated AI triage & supply recommendation generated (awaiting authorized dispatch confirmation).',
        },
      ],
      isSimulated: true,
    };

    generatedPlan = runMultiAgentSwarm(draft, {
      prompt: `${newEmergency.type} emergency "${newEmergency.title}" in ${city} affecting ${newEmergency.peopleAffected} people. ${newEmergency.description}`,
      explicitTitle: newEmergency.title,
      explicitType: newEmergency.type,
      explicitLocation: city,
      explicitSeverity: newEmergency.severity,
      explicitPeopleAffected: newEmergency.peopleAffected,
      explicitSupplies: suppliesList,
      autoDispatch: Boolean(autoDispatch),
      emergencyId: id,
    });

    newEmergency.aiResponsePlan = generatedPlan;
    if (autoDispatch && generatedPlan.dispatchedDeliveryIds && generatedPlan.dispatchedDeliveryIds.length > 0) {
      newEmergency.status = 'Responding';
      newEmergency.assignedVehicleCode = generatedPlan.vehicleAllocation[0]?.vehicleCode;
      newEmergency.timeline?.push({
        id: `${id}-T3`,
        stage: 'Vehicle Dispatched',
        timestamp: new Date().toISOString(),
        actor: `${req.authUser!.fullName} (${req.authUser!.role})`,
        notes: `Authorized simulated convoy ${generatedPlan.dispatchedDeliveryIds.join(', ')}.`,
      });
    }
    draft.emergencies.unshift(newEmergency);
    draft.notifications.unshift(
      createNotification(
        'Emergency',
        newEmergency.severity,
        `New ${newEmergency.severity} Emergency: ${newEmergency.title}`,
        `${city} (${newEmergency.peopleAffected} affected). Multi-agent swarm generated response plan ${generatedPlan.id}.`
      )
    );
    draft.auditLogs.unshift({
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorRole: req.authUser!.role,
      action: 'EMERGENCY_REPORTED',
      target: id,
      details: `${actorIdent} reported ${newEmergency.severity} ${newEmergency.type} in ${city}.`,
    });
  });

  res.status(201).json({
    emergency: updatedState.emergencies[0],
    plan: generatedPlan,
    state: updatedState,
  });
});

app.post(
  '/api/emergencies/:id/authorize-dispatch',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const s = store.getState();
    const targetEmg = s.emergencies.find((e) => e.id === id);
    if (!targetEmg) {
      res.status(404).json({ error: `Emergency ${id} not found.` });
      return;
    }

    let generatedPlan = null;
    const actorIdent = req.authUser!.phone || req.authUser!.email || req.authUser!.fullName;
    const next = store.update((draft) => {
      const em = draft.emergencies.find((e) => e.id === id);
      if (!em) return;

      generatedPlan = runMultiAgentSwarm(draft, {
        prompt: `${em.type} emergency "${em.title}" in ${em.location} affecting ${em.peopleAffected} people. ${em.description}`,
        explicitTitle: em.title,
        explicitType: em.type,
        explicitLocation: em.location,
        explicitSeverity: em.severity,
        explicitPeopleAffected: em.peopleAffected,
        explicitSupplies: em.requiredSupplies,
        autoDispatch: true,
        emergencyId: id,
      });

      em.aiResponsePlan = generatedPlan;
      if (generatedPlan.dispatchedDeliveryIds && generatedPlan.dispatchedDeliveryIds.length > 0) {
        em.status = 'Responding';
        em.assignedVehicleCode = generatedPlan.vehicleAllocation[0]?.vehicleCode;
        em.timeline = em.timeline || [];
        em.timeline.push({
          id: `${id}-T${em.timeline.length + 1}`,
          stage: 'Vehicle Dispatched',
          timestamp: new Date().toISOString(),
          actor: `${req.authUser!.fullName} (${req.authUser!.role})`,
          notes: `Authorized simulated convoy ${generatedPlan.dispatchedDeliveryIds.join(', ')}.`,
        });
      }

      draft.auditLogs.unshift({
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: req.authUser!.role,
        action: 'EMERGENCY_DISPATCH_AUTHORIZED',
        target: id,
        details: `${actorIdent} authorized simulated dispatch for ${em.title} (${em.location}).`,
      });
    });

    res.json({ plan: generatedPlan, state: next });
  }
);

app.patch(
  '/api/emergencies/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator'),
  (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { status, severity } = req.body || {};
  if (status !== undefined && !VALID_EMERGENCY_STATUSES.includes(status)) {
    res.status(400).json({ error: `Invalid emergency status '${status}'.` });
    return;
  }
  if (severity !== undefined && !VALID_SEVERITIES.includes(severity)) {
    res.status(400).json({ error: `Invalid emergency severity '${severity}'.` });
    return;
  }
  let found = false;

  const next = store.update((draft) => {
    const target = draft.emergencies.find((e) => e.id === id);
    if (!target) return;
    found = true;
    if (status) {
      target.status = status;
      target.timeline = target.timeline || [];
      target.timeline.push({
        id: `${id}-T${target.timeline.length + 1}`,
        stage:
          status === 'Resolved'
            ? 'Incident Closed'
            : status === 'Contained'
            ? 'Response Completed'
            : status === 'Responding'
            ? 'Vehicle Dispatched'
            : 'Report Verified',
        timestamp: new Date().toISOString(),
        actor: 'Authorized Operator',
        notes: `Incident status updated to ${status}.`,
      });
    }
    if (severity) target.severity = severity;
  });

  if (!found) {
    res.status(404).json({ error: `Emergency ${id} not found.` });
    return;
  }
  res.json(next);
});

app.delete(
  '/api/emergencies/:id',
  authenticateRequest,
  requireRoles('Administrator'),
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    let removed = false;
    const next = store.update((draft) => {
      const before = draft.emergencies.length;
      draft.emergencies = draft.emergencies.filter((e) => e.id !== id);
      removed = draft.emergencies.length < before;
    });
    if (!removed) {
      res.status(404).json({ error: `Emergency ${id} not found.` });
      return;
    }
    await deleteRecordFromSupabase('emergencies', id, req.authUser!.accessToken);
    res.json(next);
  }
);

// ---------------- INVENTORY ----------------
app.get('/api/inventory', authenticateRequest, (_req: Request, res: Response) => {
  res.json(store.getState().inventory);
});

app.post(
  '/api/inventory',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { name, category, quantity, unit, minThreshold, supplierId, warehouseLocation } = req.body || {};
  if (!name || !category || !warehouseLocation) {
    res.status(400).json({ error: 'Product name, category, and warehouse location are required.' });
    return;
  }
  if (!getKnownCategories().includes(category)) {
    res.status(400).json({ error: `Invalid supply category '${category}'.` });
    return;
  }
  const qty = Number(quantity);
  const threshold = Number(minThreshold) || 200;
  if (!Number.isFinite(qty) || qty < 0) {
    res.status(400).json({ error: 'Quantity must be zero or positive.' });
    return;
  }

  const next = store.update((draft) => {
    const supplier = draft.suppliers.find((s) => s.id === supplierId) || draft.suppliers[0];
    const { coords } = resolveCityCoordinates(warehouseLocation);
    const status = computeStockStatus(qty, threshold);
    const item: InventoryItem = {
      id: `INV-${Math.floor(120 + Math.random() * 870)}`,
      name: String(name).trim(),
      category,
      quantity: qty,
      unit: unit || 'units',
      minThreshold: threshold,
      supplierId: supplier?.id || 'SUP-01',
      supplierName: supplier?.name || 'Regional Depot',
      warehouseLocation: String(warehouseLocation).trim(),
      coordinates: coords,
      status,
      lastUpdated: new Date().toISOString(),
      isSimulated: true,
    };
    draft.inventory.unshift(item);

    if (status !== 'Optimal') {
      draft.notifications.unshift(
        createNotification(
          'Supply Shortage',
          status === 'Critical Shortage' ? 'Critical' : 'High',
          `${status}: ${item.name}`,
          `${item.warehouseLocation} only has ${qty} ${item.unit} (threshold ${threshold}).`
        )
      );
    }
  });

  res.status(201).json(next);
});

app.patch(
  '/api/inventory/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { quantity, minThreshold } = req.body || {};
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty < 0) {
    res.status(400).json({ error: 'Valid non-negative quantity is required.' });
    return;
  }

  let found = false;
  const next = store.update((draft) => {
    const item = draft.inventory.find((i) => i.id === id);
    if (!item) return;
    found = true;
    item.quantity = qty;
    if (minThreshold !== undefined && Number.isFinite(Number(minThreshold))) {
      item.minThreshold = Number(minThreshold);
    }
    item.status = computeStockStatus(item.quantity, item.minThreshold);
    item.lastUpdated = new Date().toISOString();

    if (item.status === 'Critical Shortage') {
      draft.notifications.unshift(
        createNotification(
          'Supply Shortage',
          'Critical',
          `Critical Shortage: ${item.name}`,
          `Stock at ${item.warehouseLocation} dropped to ${item.quantity} ${item.unit}.`
        )
      );
    }
  });

  if (!found) {
    res.status(404).json({ error: `Inventory item ${id} not found.` });
    return;
  }
  res.json(next);
});

app.delete(
  '/api/inventory/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    let removed = false;
    const next = store.update((draft) => {
      const before = draft.inventory.length;
      draft.inventory = draft.inventory.filter((i) => i.id !== id);
      removed = draft.inventory.length < before;
    });
    if (!removed) {
      res.status(404).json({ error: `Inventory item ${id} not found.` });
      return;
    }
    await deleteRecordFromSupabase('inventory_items', id, req.authUser!.accessToken);
    res.json(next);
  }
);

// ---------------- SUPPLIERS ----------------
app.get('/api/suppliers', authenticateRequest, (_req: Request, res: Response) => {
  res.json(store.getState().suppliers);
});

app.post(
  '/api/suppliers',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { name, location, products, contactPhone, contactEmail, availability, leadTimeHours } = req.body || {};
  if (!name || !location || !contactPhone) {
    res.status(400).json({ error: 'Supplier name, location, and contact phone are required.' });
    return;
  }

  const next = store.update((draft) => {
    const { city, coords } = resolveCityCoordinates(location);
    const supplier: Supplier = {
      id: `SUP-${Math.floor(10 + Math.random() * 89)}`,
      name: String(name).trim(),
      location: city,
      coordinates: coords,
      products: Array.isArray(products) && products.length > 0
        ? products
        : [{ category: 'Food packets', stockQuantity: 1000, unit: 'packets' }],
      contactPhone: String(contactPhone).trim(),
      contactEmail: contactEmail?.trim() || 'ops@supplier.example.in',
      availability: availability || 'Available',
      leadTimeHours: Number(leadTimeHours) || 3,
      isSimulated: true,
    };
    draft.suppliers.unshift(supplier);
  });

  res.status(201).json(next);
});

app.patch(
  '/api/suppliers/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { availability, products } = req.body || {};
  let found = false;

  const next = store.update((draft) => {
    const sup = draft.suppliers.find((s) => s.id === id);
    if (!sup) return;
    found = true;
    if (availability) sup.availability = availability;
    if (Array.isArray(products)) sup.products = products;
  });

  if (!found) {
    res.status(404).json({ error: `Supplier ${id} not found.` });
    return;
  }
  res.json(next);
});

// ---------------- VEHICLES & FLEET ----------------
app.get('/api/vehicles', authenticateRequest, (_req: Request, res: Response) => {
  res.json(store.getState().vehicles);
});

app.post(
  '/api/vehicles',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { code, type, driverName, driverPhone, currentLocation, capacityKg } = req.body || {};
  if (!code || !driverName || !currentLocation) {
    res.status(400).json({ error: 'Vehicle code, driver name, and current location are required.' });
    return;
  }

  const next = store.update((draft) => {
    const { city, coords } = resolveCityCoordinates(currentLocation);
    draft.vehicles.unshift({
      id: `VEH-${Math.floor(15 + Math.random() * 80)}`,
      code: String(code).trim().toUpperCase(),
      type: type || 'Heavy Relief Truck',
      driverName: String(driverName).trim(),
      driverPhone: driverPhone?.trim() || '+91 98480 00000',
      currentLocation: city,
      coordinates: coords,
      capacityKg: Number(capacityKg) || 6000,
      assignedDeliveryId: null,
      assignedRouteName: null,
      status: 'Available',
      etaMinutes: null,
      fuelPercent: 94,
      isSimulated: true,
    });
  });

  res.status(201).json(next);
});

app.patch(
  '/api/vehicles/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { status, currentLocation } = req.body || {};
  let found = false;

  const next = store.update((draft) => {
    const veh = draft.vehicles.find((v) => v.id === id);
    if (!veh) return;
    found = true;
    if (status) veh.status = status;
    if (currentLocation) {
      const { city, coords } = resolveCityCoordinates(currentLocation);
      veh.currentLocation = city;
      veh.coordinates = coords;
    }
    if (status === 'Available') {
      veh.assignedDeliveryId = null;
      veh.assignedRouteName = null;
      veh.etaMinutes = null;
    }
  });

  if (!found) {
    res.status(404).json({ error: `Vehicle ${id} not found.` });
    return;
  }
  res.json(next);
});

// Advance simulated GPS telemetry along active delivery waypoints
app.post(
  '/api/vehicles/tick',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (_req: AuthenticatedRequest, res: Response) => {
  const next = store.update((draft) => {
    for (const del of draft.deliveries) {
      if (del.status === 'Delivered') continue;
      if (del.status === 'Scheduled' || del.status === 'Dispatched') {
        del.status = 'In Transit';
      }
      del.progressPercent = Math.min(100, del.progressPercent + 14);
      del.etaMinutes = Math.max(0, Math.round(del.etaMinutes * (1 - 0.16)));
      del.updatedAt = new Date().toISOString();

      const vehicle = draft.vehicles.find((v) => v.id === del.vehicleId);
      if (vehicle) {
        const t = del.progressPercent / 100;
        const pts = del.waypoints;
        if (pts.length >= 2) {
          const scaled = t * (pts.length - 1);
          const idx = Math.min(pts.length - 2, Math.floor(scaled));
          const frac = scaled - idx;
          vehicle.coordinates = {
            lat: Number((pts[idx].lat + (pts[idx + 1].lat - pts[idx].lat) * frac).toFixed(4)),
            lng: Number((pts[idx].lng + (pts[idx + 1].lng - pts[idx].lng) * frac).toFixed(4)),
          };
        }
        vehicle.etaMinutes = del.etaMinutes;

        if (del.progressPercent >= 100) {
          del.status = 'Delivered';
          del.etaMinutes = 0;
          vehicle.status = 'Available';
          vehicle.currentLocation = del.destinationName;
          vehicle.coordinates = del.destinationCoords;
          vehicle.assignedDeliveryId = null;
          vehicle.assignedRouteName = null;
          vehicle.etaMinutes = null;

          if (del.reliefRequestId) {
            const req = draft.reliefRequests.find((r) => r.id === del.reliefRequestId);
            if (req) req.status = 'Fulfilled';
          }

          draft.notifications.unshift(
            createNotification(
              'Delivery Completed',
              'Low',
              `Delivery Completed: ${del.id} (Simulated)`,
              `${vehicle.code} arrived at ${del.destinationName} with ${del.cargoSummary}.`
            )
          );
        }
      }
    }
  });

  res.json(next);
});

// ---------------- RELIEF REQUESTS ----------------
app.get('/api/relief-requests', authenticateRequest, (_req: Request, res: Response) => {
  res.json(store.getState().reliefRequests);
});

app.post(
  '/api/relief-requests',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { campName, location, requiredSupplies, priority, contactName, contactPhone, notes } = req.body || {};
  if (!campName || !location || !contactPhone) {
    res.status(400).json({ error: 'Camp name, location, and contact phone are required.' });
    return;
  }

  const next = store.update((draft) => {
    const { city, coords } = resolveCityCoordinates(location);
    const request: ReliefRequest = {
      id: `REQ-${Math.floor(410 + Math.random() * 580)}`,
      campName: String(campName).trim(),
      location: city,
      coordinates: coords,
      requiredSupplies: Array.isArray(requiredSupplies) && requiredSupplies.length > 0
        ? requiredSupplies
        : [{ item: 'Food packets', quantity: 300 }],
      priority: priority || 'High',
      contactName: contactName?.trim() || 'Camp Coordinator',
      contactPhone: String(contactPhone).trim(),
      status: 'Pending',
      createdAt: new Date().toISOString(),
      notes: notes?.trim(),
      isSimulated: true,
    };
    draft.reliefRequests.unshift(request);
    draft.notifications.unshift(
      createNotification(
        'Relief Request',
        request.priority,
        `New Relief Request: ${request.campName}`,
        `${city} camp requested ${request.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ')}.`
      )
    );
  });

  res.status(201).json(next);
});

app.patch(
  '/api/relief-requests/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { status, vehicleId } = req.body || {};
  let found = false;

  const next = store.update((draft) => {
    const reqObj = draft.reliefRequests.find((r) => r.id === id);
    if (!reqObj) return;
    found = true;

    if (status) reqObj.status = status;

    if (status === 'Assigned' || vehicleId) {
      const vehicle =
        draft.vehicles.find((v) => v.id === vehicleId) ||
        draft.vehicles.find((v) => v.status === 'Available');

      if (vehicle) {
        reqObj.status = 'Assigned';
        reqObj.assignedVehicleId = vehicle.id;

        const delId = `DEL-${Math.floor(310 + Math.random() * 680)}`;
        const originCoords = vehicle.coordinates;
        const order: DeliveryOrder = {
          id: delId,
          reliefRequestId: reqObj.id,
          destinationName: reqObj.campName,
          destinationCoords: reqObj.coordinates,
          originName: vehicle.currentLocation,
          originCoords,
          waypoints: [
            originCoords,
            {
              lat: (originCoords.lat + reqObj.coordinates.lat) / 2 + 0.03,
              lng: (originCoords.lng + reqObj.coordinates.lng) / 2 - 0.03,
            },
            reqObj.coordinates,
          ],
          vehicleId: vehicle.id,
          vehicleCode: vehicle.code,
          cargoSummary: reqObj.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', '),
          items: reqObj.requiredSupplies,
          status: 'Dispatched',
          progressPercent: 15,
          etaMinutes: 42,
          routeStatus: 'Clear (Simulated)',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          isSimulated: true,
        };
        draft.deliveries.unshift(order);
        vehicle.status = 'Delivering';
        vehicle.assignedDeliveryId = delId;
        vehicle.assignedRouteName = `Camp Dispatch -> ${reqObj.location} (Simulated)`;
        vehicle.etaMinutes = 42;
      }
    }
  });

  if (!found) {
    res.status(404).json({ error: `Relief request ${id} not found.` });
    return;
  }
  res.json(next);
});

// ---------------- DELIVERIES ----------------
app.get('/api/deliveries', authenticateRequest, (_req: Request, res: Response) => {
  res.json(store.getState().deliveries);
});

app.patch(
  '/api/deliveries/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { status, progressPercent } = req.body || {};
  if (status !== undefined && !VALID_DELIVERY_STATUSES.includes(status)) {
    res.status(400).json({ error: `Invalid delivery status '${status}'.` });
    return;
  }
  let found = false;

  const next = store.update((draft) => {
    const del = draft.deliveries.find((d) => d.id === id);
    if (!del) return;
    found = true;
    if (status) del.status = status;
    if (progressPercent !== undefined) del.progressPercent = Math.max(0, Math.min(100, Number(progressPercent)));
    del.updatedAt = new Date().toISOString();

    if (del.status === 'Delivered') {
      del.progressPercent = 100;
      del.etaMinutes = 0;
      const veh = draft.vehicles.find((v) => v.id === del.vehicleId);
      if (veh) {
        veh.status = 'Available';
        veh.assignedDeliveryId = null;
        veh.assignedRouteName = null;
        veh.etaMinutes = null;
        veh.coordinates = del.destinationCoords;
        veh.currentLocation = del.destinationName;
      }
      draft.notifications.unshift(
        createNotification(
          'Delivery Completed',
          'Low',
          `Delivery ${del.id} Marked Delivered`,
          `${del.vehicleCode} completed delivery to ${del.destinationName}.`
        )
      );
    } else if (del.status === 'Delayed') {
      draft.notifications.unshift(
        createNotification(
          'Vehicle Delay',
          'High',
          `Vehicle Delay Alert: ${del.vehicleCode}`,
          `Delivery ${del.id} to ${del.destinationName} experienced a simulated corridor delay.`
        )
      );
    }
  });

  if (!found) {
    res.status(404).json({ error: `Delivery ${id} not found.` });
    return;
  }
  res.json(next);
});

// ---------------- AI AGENT SWARM SIMULATION ----------------
app.post(
  '/api/agents/simulate',
  swarmRateLimiter,
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
    const { prompt, autoDispatch, scenario } = req.body || {};
    if (autoDispatch && req.authUser?.role === 'Emergency Operator') {
      res.status(403).json({
        error: 'Emergency Operators can generate plans, but fleet dispatch requires Administrator or Logistics Manager approval.',
      });
      return;
    }
  const effectivePrompt =
    scenario === 'vijayawada-demo'
      ? 'A major flood emergency has occurred in Vijayawada. 500 people require immediate assistance with 1000 food packets, 2000 drinking water bottles, 100 first-aid kits, and 200 blankets.'
      : String(prompt || '').trim();

  if (effectivePrompt.length < 8) {
    res.status(400).json({ error: 'Please enter a descriptive emergency scenario (at least 8 characters).' });
    return;
  }

  let plan = null;
  const next = store.update((draft) => {
    plan = runMultiAgentSwarm(draft, {
      prompt: effectivePrompt,
      autoDispatch: Boolean(autoDispatch),
    });

    draft.notifications.unshift(
      createNotification(
        'AI Swarm',
        plan.emergencySummary.severity,
        `AI Mission Plan Generated: ${plan.emergencySummary.location}`,
        `7-agent consensus plan ${plan.id} completed (${plan.mode}).${autoDispatch ? ' Convoys dispatched.' : ''}`
      )
    );
  });

  res.json({ plan, state: next });
});

// ---------------- ANALYTICS ----------------
app.get('/api/analytics', authenticateRequest, (_req: Request, res: Response) => {
  const s = store.getState();
  const byTypeMap = new Map<string, number>();
  for (const e of s.emergencies) {
    byTypeMap.set(e.type, (byTypeMap.get(e.type) || 0) + 1);
  }
  const emergenciesByType = Array.from(byTypeMap.entries()).map(([type, count]) => ({ type, count }));

  const deliveredCount = s.deliveries.filter((d) => d.status === 'Delivered').length;
  const totalDeliveries = s.deliveries.length || 1;
  const deliverySuccessRate = Math.round((deliveredCount / totalDeliveries) * 100);

  res.json({
    emergenciesByType,
    deliverySuccessRate,
    totalEmergencies: s.emergencies.length,
    totalVehicles: s.vehicles.length,
    activeVehicles: s.vehicles.filter((v) => v.status === 'Delivering' || v.status === 'Assigned').length,
    availableStockUnits: s.inventory.reduce((sum, i) => sum + i.quantity, 0),
    citiesCovered: Object.keys(CITY_COORDINATES).length,
    isSimulated: true,
  });
});

// ---------------- NOTIFICATIONS ----------------
app.patch(
  '/api/notifications/:id/read',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator', 'Logistics Manager'),
  (req: Request, res: Response) => {
  const { id } = req.params;
  const next = store.update((draft) => {
    const n = draft.notifications.find((item) => item.id === id);
    if (n) n.read = true;
  });
  res.json(next);
});

app.post(
  '/api/notifications/read-all',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator', 'Logistics Manager'),
  (_req: Request, res: Response) => {
  const next = store.update((draft) => {
    for (const n of draft.notifications) n.read = true;
  });
  res.json(next);
});

app.patch(
  '/api/notifications/:id/ack',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const next = store.update((draft) => {
      const n = draft.notifications.find((item) => item.id === id);
      if (n) {
        n.read = true;
        n.acknowledged = true;
        n.acknowledgedBy = `${req.authUser!.email} (${req.authUser!.role})`;
      }
    });
    res.json(next);
  }
);

// ---------------- LIVE & HISTORICAL WEATHER (OPEN-METEO) ----------------
function describeWmoCode(code: number): string {
  if (code >= 95) return 'Thunderstorm / Squall';
  if (code >= 80) return 'Heavy Rain Showers';
  if (code >= 61) return 'Moderate / Steady Rain';
  if (code >= 51) return 'Light Drizzle';
  if (code >= 45) return 'Fog / Low Visibility';
  if (code >= 2) return 'Partly / Mostly Cloudy';
  return 'Clear / Fair Sky';
}

app.get('/api/weather/live', authenticateRequest, async (_req: Request, res: Response) => {
  const cities = ['Vijayawada', 'Hyderabad', 'Chennai', 'Bengaluru', 'Anantapur'];
  const s = store.getState();

  const results: LiveWeatherTelemetry[] = await Promise.all(
    cities.map(async (city) => {
      const coords = CITY_COORDINATES[city];
      const sim = s.weatherReports.find((w) => w.city === city);
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current=temperature_2m,precipitation,wind_speed_10m,weather_code&hourly=precipitation&past_days=2&forecast_days=1`;
        const resp = await fetch(url);
        if (resp.ok) {
          const data = (await resp.json()) as {
            elevation?: number;
            current?: {
              time: string;
              temperature_2m: number;
              precipitation: number;
              wind_speed_10m: number;
              weather_code: number;
            };
            hourly?: { precipitation?: number[] };
          };
          const rainArr = data.hourly?.precipitation || [];
          const past48hRainMm = Number(
            rainArr.slice(0, 48).reduce((acc, v) => acc + (Number(v) || 0), 0).toFixed(1)
          );
          return {
            city,
            coordinates: coords,
            temperatureC: data.current?.temperature_2m ?? 28,
            precipitationMm: data.current?.precipitation ?? 0,
            windSpeedKmh: data.current?.wind_speed_10m ?? 10,
            elevationM: data.elevation ?? 40,
            conditionLabel: describeWmoCode(data.current?.weather_code ?? 1),
            past48hRainMm,
            cycloneAdvisory: sim?.advisory || 'Simulated advisory: Nominal coastal monitoring.',
            waterLevelStatus:
              city === 'Vijayawada'
                ? 'Simulated River Alert: Prakasam Barrage caution level'
                : 'Simulated Basin Level: Normal',
            dataSource: 'Open-Meteo Live Forecast API',
            isLiveVerified: true,
            lastUpdated: new Date().toISOString(),
          };
        }
      } catch {
        // Fallback below
      }

      return {
        city,
        coordinates: coords,
        temperatureC: city === 'Anantapur' ? 37.5 : 29.0,
        precipitationMm: sim?.rainfallMmHr ?? 0,
        windSpeedKmh: sim?.windKmh ?? 18,
        elevationM: 45,
        conditionLabel: sim?.condition || 'Simulated Conditions',
        past48hRainMm: (sim?.rainfallMmHr ?? 5) * 2.5,
        cycloneAdvisory: sim?.advisory || 'Simulated fallback advisory.',
        waterLevelStatus: 'Simulated Basin Telemetry',
        dataSource: 'Simulated Weather Fallback',
        isLiveVerified: false,
        lastUpdated: new Date().toISOString(),
      };
    })
  );

  res.json({
    reports: results,
    fetchedAt: new Date().toISOString(),
  });
});

// ---------------- SMART ROUTE PLANNER ----------------
function distKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.max(8, Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 1.18));
}

app.post(
  '/api/routes/plan',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator', 'Logistics Manager'),
  (req: Request, res: Response) => {
  const { originCity, destinationCity, vehicleId } = req.body || {};
  const s = store.getState();
  const origin = resolveCityCoordinates(String(originCity || 'Hyderabad'));
  const dest = resolveCityCoordinates(String(destinationCity || 'Vijayawada'));
  const vehicle = s.vehicles.find((v) => v.id === vehicleId) || s.vehicles.find((v) => v.status === 'Available');

  const baseKm = distKm(origin.coords, dest.coords);
  const closures = s.roadClosures.filter(
    (rc) =>
      rc.city.toLowerCase() === dest.city.toLowerCase() ||
      rc.city.toLowerCase() === origin.city.toLowerCase()
  );
  const hasBlocked = closures.some((c) => c.status === 'Blocked');
  const hasHazard = closures.some((c) => c.status === 'Hazardous');

  const directWaypoints: Coordinates[] = [
    origin.coords,
    {
      lat: Number(((origin.coords.lat + dest.coords.lat) / 2).toFixed(4)),
      lng: Number(((origin.coords.lng + dest.coords.lng) / 2).toFixed(4)),
    },
    dest.coords,
  ];

  const bypassWaypoints: Coordinates[] = [
    origin.coords,
    {
      lat: Number(((origin.coords.lat + dest.coords.lat) / 2 + 0.14).toFixed(4)),
      lng: Number(((origin.coords.lng + dest.coords.lng) / 2 - 0.16).toFixed(4)),
    },
    dest.coords,
  ];

  res.json({
    primaryRoute: {
      name: hasBlocked
        ? `Elevated Peripheral Bypass: ${origin.city} -> ${dest.city} (Detour)`
        : `Direct Highway Corridor: ${origin.city} -> ${dest.city}`,
      distanceKm: hasBlocked ? Math.round(baseKm * 1.12) : baseKm,
      estimatedMinutes: Math.round(((hasBlocked ? baseKm * 1.12 : baseKm) / (hasHazard ? 44 : 58)) * 60),
      status: hasBlocked ? 'Planned (Bypass Avoiding Blocked Road)' : 'Planned',
      avoidsClosures: closures.map((c) => `${c.roadName} (${c.status})`),
      waypoints: hasBlocked ? bypassWaypoints : directWaypoints,
    },
    alternativeRoutes: [
      {
        name: `Secondary Outer Ring Spur (${origin.city} -> ${dest.city})`,
        distanceKm: Math.round(baseKm * 1.22),
        estimatedMinutes: Math.round(((baseKm * 1.22) / 50) * 60),
        note: 'All-weather highway backup corridor (Simulated route estimate).',
      },
    ],
    closuresDetected: closures,
    assignedVehicle: vehicle || null,
  });
});

app.post(
  '/api/routes/dispatch',
  authenticateRequest,
  requireRoles('Administrator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
    const { originCity, destinationCity, vehicleId, cargoSummary } = req.body || {};
    const actorRole = req.authUser!.role;
  const origin = resolveCityCoordinates(String(originCity || 'Hyderabad'));
  const dest = resolveCityCoordinates(String(destinationCity || 'Vijayawada'));

  const next = store.update((draft) => {
    const vehicle =
      draft.vehicles.find((v) => v.id === vehicleId) ||
      draft.vehicles.find((v) => v.status === 'Available');
    if (!vehicle) return;

    const baseKm = distKm(origin.coords, dest.coords);
    const delId = `DEL-${Math.floor(320 + Math.random() * 670)}`;
    const eta = Math.round((baseKm / 50) * 60);

    const newOrder: DeliveryOrder = {
      id: delId,
      destinationName: `${dest.city} Emergency Sector`,
      destinationCoords: dest.coords,
      originName: `${origin.city} Logistics Hub`,
      originCoords: origin.coords,
      waypoints: [
        origin.coords,
        {
          lat: Number(((origin.coords.lat + dest.coords.lat) / 2 + 0.1).toFixed(4)),
          lng: Number(((origin.coords.lng + dest.coords.lng) / 2 - 0.1).toFixed(4)),
        },
        dest.coords,
      ],
      vehicleId: vehicle.id,
      vehicleCode: vehicle.code,
      cargoSummary: cargoSummary || 'Emergency Relief Supplies (Route Planner)',
      items: [{ item: 'Food packets', quantity: 400 }],
      status: 'Dispatched',
      progressPercent: 10,
      etaMinutes: eta,
      routeStatus: 'Clear (Simulated)',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isSimulated: true,
    };

    draft.deliveries.unshift(newOrder);
    vehicle.status = 'Delivering';
    vehicle.assignedDeliveryId = delId;
    vehicle.assignedRouteName = `${origin.city} -> ${dest.city} Smart Route`;
    vehicle.etaMinutes = eta;

    draft.auditLogs.unshift({
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorRole: (actorRole as UserRole) || 'Logistics Manager',
      action: 'SMART_ROUTE_DISPATCH',
      target: delId,
      details: `Dispatched ${vehicle.code} from ${origin.city} to ${dest.city} (~${baseKm} km).`,
    });
  });

  res.status(201).json(next);
});

// ---------------- PUBLIC SOS REPORTING & TRACKING ----------------
app.get('/api/sos/track/:id', sosRateLimiter, async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim().toUpperCase();
  if (!/^SOS-\d{3,8}$/.test(id)) {
    res.status(400).json({ error: 'Enter a valid SOS Report ID (e.g. SOS-912).' });
    return;
  }

  const memMatch = store.getState().sosReports.find((s) => s.id.toUpperCase() === id);
  const found = memMatch || (await lookupSosReportInSupabase(id));
  if (!found) {
    res.status(404).json({ error: `SOS Report ${id} was not found.` });
    return;
  }

  res.json({
    id: found.id,
    category: found.category,
    severity: found.severity || 'High',
    location: found.location,
    status: found.status,
    possibleDuplicateOf: found.possibleDuplicateOf || null,
    assignedEmergencyId: found.assignedEmergencyId || null,
    attachmentName: found.attachmentName || null,
    submittedAt: found.submittedAt,
    isSimulated: found.isSimulated,
  });
});

app.post('/api/sos', sosRateLimiter, async (req: Request, res: Response) => {
  const { category, severity, location, coordinates, description, peopleAffected, contact, attachmentName, attachmentDataUrl } = req.body || {};
  if (!location || typeof location !== 'string' || location.trim().length < 2 || !description || typeof description !== 'string' || description.trim().length < 5) {
    res.status(400).json({ error: 'Location (2+ chars) and description (5+ chars) are required for SOS submission.' });
    return;
  }
  const normalizedCategory: EmergencyType = VALID_EMERGENCY_TYPES.includes(category) ? category : 'Flood';
  const normalizedSeverity: SeverityLevel = VALID_SEVERITIES.includes(severity) ? severity : 'High';
  const affectedCount = Number(peopleAffected) || 1;
  if (!Number.isFinite(affectedCount) || affectedCount < 1 || affectedCount > 100000) {
    res.status(400).json({ error: 'People affected must be between 1 and 100,000.' });
    return;
  }

  let safeAttachmentUrl: string | undefined;
  let safeAttachmentName: string | undefined;
  if (attachmentDataUrl) {
    const rawUrl = String(attachmentDataUrl).trim();
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(rawUrl) || rawUrl.length > 650000) {
      res.status(400).json({ error: 'Image attachment must be PNG, JPEG, or WebP under ~450 KB.' });
      return;
    }
    safeAttachmentUrl = rawUrl;
    safeAttachmentName = String(attachmentName || 'evidence-image').trim().slice(0, 120);
  }

  const resolved = resolveCityCoordinates(String(location));
  const validCoords =
    coordinates &&
    typeof coordinates.lat === 'number' &&
    typeof coordinates.lng === 'number' &&
    coordinates.lat >= -90 &&
    coordinates.lat <= 90 &&
    coordinates.lng >= -180 &&
    coordinates.lng <= 180;
  const coords: Coordinates = validCoords ? coordinates : resolved.coords;

  const rawContact = String(contact || '').trim();
  const masked = rawContact
    ? rawContact.length > 4
      ? `${rawContact.slice(0, 3)}****${rawContact.slice(-4)}`
      : '****'
    : undefined;

  let createdSos: SosReport | null = null;
  const next = store.update((draft) => {
    const duplicate =
      draft.emergencies.find((e) => distKm(e.coordinates, coords) < 25) ||
      draft.sosReports.find((s) => distKm(s.coordinates, coords) < 15);

    createdSos = {
      id: `SOS-${Math.floor(910 + Math.random() * 880)}`,
      category: normalizedCategory,
      severity: normalizedSeverity,
      location: String(location).trim().slice(0, 120),
      coordinates: coords,
      description: String(description).trim().slice(0, 600),
      peopleAffected: Math.round(affectedCount),
      attachmentName: safeAttachmentName,
      attachmentDataUrl: safeAttachmentUrl,
      contactProvided: Boolean(rawContact),
      contactMasked: masked,
      status: 'Submitted',
      possibleDuplicateOf: duplicate ? duplicate.id : null,
      submittedAt: new Date().toISOString(),
      isSimulated: true,
    };

    draft.sosReports.unshift(createdSos);
    draft.notifications.unshift(
      createNotification(
        'SOS Report',
        normalizedSeverity,
        `Unverified SOS Received: ${createdSos.id}`,
        `${createdSos.category} (${normalizedSeverity}) near ${createdSos.location} (${createdSos.peopleAffected} people). Requires operator verification.`
      )
    );
  });

  if (createdSos) {
    const persistRes = await persistPublicSosToSupabase(createdSos);
    if (!persistRes.ok) {
      res.status(502).json({
        error: `SOS database persistence failed: ${persistRes.error || 'Database unavailable'}`,
      });
      return;
    }
  }
  res.status(201).json({ sos: createdSos, state: next });
});

app.patch(
  '/api/sos/:id',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator'),
  (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { status, promoteToEmergency } = req.body || {};
    if (status !== undefined && !VALID_SOS_STATUSES.includes(status)) {
      res.status(400).json({ error: `Invalid SOS status '${status}'.` });
      return;
    }
    const actorRole = req.authUser!.role;

  let found = false;
  const next = store.update((draft) => {
    const sos = draft.sosReports.find((r) => r.id === id);
    if (!sos) return;
    found = true;

    if (status) sos.status = status;
    if (status === 'Verified' || status === 'Assigned') {
      sos.verifiedBy = actorRole || 'Emergency Operator';
    }

    if (promoteToEmergency && !sos.assignedEmergencyId) {
      const emgId = `EMG-${Math.floor(250 + Math.random() * 700)}`;
      sos.assignedEmergencyId = emgId;
      sos.status = 'Assigned';
      draft.emergencies.unshift({
        id: emgId,
        title: `Verified SOS: ${sos.category} (${sos.location})`,
        type: sos.category,
        location: sos.location,
        coordinates: sos.coordinates,
        severity: sos.peopleAffected >= 50 ? 'Critical' : 'High',
        peopleAffected: sos.peopleAffected,
        requiredSupplies: [
          { item: 'Drinking water', quantity: sos.peopleAffected * 3 },
          { item: 'Food packets', quantity: sos.peopleAffected * 2 },
        ],
        description: `Promoted from verified SOS ${sos.id}: ${sos.description}`,
        status: 'Active',
        reportedAt: sos.submittedAt,
        assignedOperator: actorRole || 'Emergency Operator',
        timeline: [
          {
            id: `${emgId}-T1`,
            stage: 'Emergency Reported',
            timestamp: sos.submittedAt,
            actor: 'Public SOS Portal',
            notes: `Submitted as ${sos.id}.`,
          },
          {
            id: `${emgId}-T2`,
            stage: 'Report Verified',
            timestamp: new Date().toISOString(),
            actor: actorRole || 'Emergency Operator',
            notes: 'SOS verified by duty operator and promoted to active incident.',
          },
        ],
        isSimulated: true,
      });
    }

    draft.auditLogs.unshift({
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorRole: (actorRole as UserRole) || 'Emergency Operator',
      action: promoteToEmergency ? 'SOS_PROMOTED_TO_EMERGENCY' : 'SOS_STATUS_UPDATED',
      target: id,
      details: `SOS ${id} status -> ${sos.status}.`,
    });
  });

  if (!found) {
    res.status(404).json({ error: `SOS report ${id} not found.` });
    return;
  }
  res.json(next);
});

// ---------------- AUDIT LOGGING ----------------
app.post(
  '/api/audit',
  authenticateRequest,
  requireRoles('Administrator', 'Emergency Operator', 'Logistics Manager'),
  (req: AuthenticatedRequest, res: Response) => {
    const { action, target, details } = req.body || {};
    const next = store.update((draft) => {
      draft.auditLogs.unshift({
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: req.authUser!.role,
        action: String(action || 'ACTION'),
        target: String(target || 'SYSTEM'),
        details: `${req.authUser!.phone || req.authUser!.email || req.authUser!.id}: ${String(details || '')}`,
      });
      draft.auditLogs = draft.auditLogs.slice(0, 80);
    });
    res.json(next);
  }
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');

if (!process.env.VERCEL && fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (req: Request, res: Response) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ error: 'API route not found.' });
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (!process.env.VERCEL && isMainEntry) {
  app.listen(PORT, () => {
    console.log(`[RescueNet AI] Command API running on http://localhost:${PORT}`);
  });
}

export default app;
