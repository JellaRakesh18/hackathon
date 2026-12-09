import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response } from 'express';
import cors from 'cors';
import {
  AlertNotification,
  DeliveryOrder,
  Emergency,
  InventoryItem,
  ReliefRequest,
  SeverityLevel,
  Supplier,
  SupplyCategory,
} from '../shared/types.js';
import { store } from './store.js';
import { getSupabaseStatus, supabaseWriter } from './supabaseClient.js';
import { CITY_COORDINATES, computeStockStatus } from './seedData.js';
import { resolveCityCoordinates, runMultiAgentSwarm } from './agentEngine.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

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
    mapMode: process.env.MAPTILER_API_KEY || process.env.CARTO_API_KEY ? 'Authenticated Proxy' : 'Free Keyless Demo Basemap',
  });
});

app.get('/api/supabase/status', (_req: Request, res: Response) => {
  res.json({
    ...getSupabaseStatus(),
    hydrated: store.isSupabaseHydrated(),
  });
});

// ---------------- SECURE MAP TILE CONFIG & PROXY ----------------
app.get('/api/map/config', (_req: Request, res: Response) => {
  const hasMaptiler = Boolean(process.env.MAPTILER_API_KEY);
  const hasCarto = Boolean(process.env.CARTO_API_KEY);

  if (hasMaptiler || hasCarto) {
    res.json({
      mode: 'authenticated-proxy',
      provider: hasMaptiler ? 'MapTiler Dark (Backend Proxy)' : 'CARTO DarkMatter (Backend Proxy)',
      tileUrl: '/api/map/tiles/{z}/{x}/{y}',
      referenceUrl: null,
      attribution: hasMaptiler
        ? '&copy; MapTiler &copy; OpenStreetMap contributors | Simulated Overlay'
        : '&copy; CARTO &copy; OpenStreetMap contributors | Simulated Overlay',
      requiresKey: false,
      keyConfigured: true,
    });
    return;
  }

  // Free keyless demo option: Esri World Dark Gray Canvas + Reference labels
  res.json({
    mode: 'free-demo',
    provider: 'Esri World Dark Gray Canvas (Free Demo)',
    tileUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    referenceUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin | Simulated Emergency Overlay',
    requiresKey: false,
    keyConfigured: false,
  });
});

app.get('/api/map/tiles/:z/:x/:y', async (req: Request, res: Response) => {
  const { z, x, y } = req.params;
  if (!/^\d+$/.test(z) || !/^\d+$/.test(x) || !/^\d+$/.test(y)) {
    res.status(400).json({ error: 'Invalid tile coordinates.' });
    return;
  }

  const maptilerKey = process.env.MAPTILER_API_KEY;
  const cartoKey = process.env.CARTO_API_KEY;
  let upstreamUrl = '';

  if (maptilerKey) {
    upstreamUrl = `https://api.maptiler.com/maps/dataviz-dark/256/${z}/${x}/${y}.png?key=${encodeURIComponent(maptilerKey)}`;
  } else if (cartoKey) {
    upstreamUrl = `https://a.basemaps.cartocdn.com/dark_all/${z}/${x}/${y}.png?api_key=${encodeURIComponent(cartoKey)}`;
  } else {
    res.status(404).json({ error: 'No backend map API key configured. Use free demo tile mode.' });
    return;
  }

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

app.get('/api/state', (_req: Request, res: Response) => {
  res.json(store.getState());
});

app.post('/api/reset', (_req: Request, res: Response) => {
  const fresh = store.resetToSeed();
  res.json(fresh);
});

// ---------------- EMERGENCIES ----------------
app.get('/api/emergencies', (_req: Request, res: Response) => {
  res.json(store.getState().emergencies);
});

app.post('/api/emergencies', (req: Request, res: Response) => {
  const { title, type, location, severity, peopleAffected, requiredSupplies, description, autoDispatch } = req.body || {};
  if (!title || typeof title !== 'string' || title.trim().length < 3) {
    res.status(400).json({ error: 'Emergency title must be at least 3 characters.' });
    return;
  }
  if (!location || typeof location !== 'string') {
    res.status(400).json({ error: 'Location is required.' });
    return;
  }
  const affected = Number(peopleAffected);
  if (!Number.isFinite(affected) || affected <= 0) {
    res.status(400).json({ error: 'Number of people affected must be a positive number.' });
    return;
  }

  const { city, coords } = resolveCityCoordinates(location);
  const id = `EMG-${Math.floor(210 + Math.random() * 780)}`;
  const suppliesList: Array<{ item: SupplyCategory; quantity: number }> = Array.isArray(requiredSupplies)
    ? requiredSupplies.filter((s) => s && s.item && Number(s.quantity) > 0).map((s) => ({
        item: s.item,
        quantity: Number(s.quantity),
      }))
    : [];

  let generatedPlan = null;
  const updatedState = store.update((draft) => {
    const newEmergency: Emergency = {
      id,
      title: title.trim(),
      type: type || 'Flood',
      location: city,
      coordinates: coords,
      severity: severity || 'High',
      peopleAffected: affected,
      requiredSupplies: suppliesList,
      description: description?.trim() || 'Reported via RescueNet Command Console (Simulated).',
      status: 'Active',
      reportedAt: new Date().toISOString(),
      isSimulated: true,
    };

    generatedPlan = runMultiAgentSwarm(draft, {
      prompt: `${newEmergency.type} emergency "${newEmergency.title}" in ${city} affecting ${affected} people. ${newEmergency.description}`,
      explicitTitle: newEmergency.title,
      explicitType: newEmergency.type,
      explicitLocation: city,
      explicitSeverity: newEmergency.severity,
      explicitPeopleAffected: affected,
      explicitSupplies: suppliesList,
      autoDispatch: Boolean(autoDispatch),
      emergencyId: id,
    });

    newEmergency.aiResponsePlan = generatedPlan;
    if (autoDispatch && generatedPlan.dispatchedDeliveryIds && generatedPlan.dispatchedDeliveryIds.length > 0) {
      newEmergency.status = 'Responding';
    }
    draft.emergencies.unshift(newEmergency);
    draft.notifications.unshift(
      createNotification(
        'Emergency',
        newEmergency.severity,
        `New ${newEmergency.severity} Emergency: ${newEmergency.title}`,
        `${city} (${affected} affected). Multi-agent swarm generated response plan ${generatedPlan.id}.`
      )
    );
  });

  res.status(201).json({
    emergency: updatedState.emergencies[0],
    plan: generatedPlan,
    state: updatedState,
  });
});

app.patch('/api/emergencies/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const { status, severity } = req.body || {};
  let found = false;

  const next = store.update((draft) => {
    const target = draft.emergencies.find((e) => e.id === id);
    if (!target) return;
    found = true;
    if (status) target.status = status;
    if (severity) target.severity = severity;
  });

  if (!found) {
    res.status(404).json({ error: `Emergency ${id} not found.` });
    return;
  }
  res.json(next);
});

app.delete('/api/emergencies/:id', (req: Request, res: Response) => {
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
  if (supabaseWriter) {
    void supabaseWriter.from('emergencies').delete().eq('id', id);
  }
  res.json(next);
});

// ---------------- INVENTORY ----------------
app.get('/api/inventory', (_req: Request, res: Response) => {
  res.json(store.getState().inventory);
});

app.post('/api/inventory', (req: Request, res: Response) => {
  const { name, category, quantity, unit, minThreshold, supplierId, warehouseLocation } = req.body || {};
  if (!name || !category || !warehouseLocation) {
    res.status(400).json({ error: 'Product name, category, and warehouse location are required.' });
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

app.patch('/api/inventory/:id', (req: Request, res: Response) => {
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

app.delete('/api/inventory/:id', (req: Request, res: Response) => {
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
  if (supabaseWriter) {
    void supabaseWriter.from('inventory_items').delete().eq('id', id);
  }
  res.json(next);
});

// ---------------- SUPPLIERS ----------------
app.get('/api/suppliers', (_req: Request, res: Response) => {
  res.json(store.getState().suppliers);
});

app.post('/api/suppliers', (req: Request, res: Response) => {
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

app.patch('/api/suppliers/:id', (req: Request, res: Response) => {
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
app.get('/api/vehicles', (_req: Request, res: Response) => {
  res.json(store.getState().vehicles);
});

app.post('/api/vehicles', (req: Request, res: Response) => {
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

app.patch('/api/vehicles/:id', (req: Request, res: Response) => {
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
app.post('/api/vehicles/tick', (_req: Request, res: Response) => {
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
app.get('/api/relief-requests', (_req: Request, res: Response) => {
  res.json(store.getState().reliefRequests);
});

app.post('/api/relief-requests', (req: Request, res: Response) => {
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

app.patch('/api/relief-requests/:id', (req: Request, res: Response) => {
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
app.get('/api/deliveries', (_req: Request, res: Response) => {
  res.json(store.getState().deliveries);
});

app.patch('/api/deliveries/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const { status, progressPercent } = req.body || {};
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
app.post('/api/agents/simulate', (req: Request, res: Response) => {
  const { prompt, autoDispatch, scenario } = req.body || {};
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
app.get('/api/analytics', (_req: Request, res: Response) => {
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
app.patch('/api/notifications/:id/read', (req: Request, res: Response) => {
  const { id } = req.params;
  const next = store.update((draft) => {
    const n = draft.notifications.find((item) => item.id === id);
    if (n) n.read = true;
  });
  res.json(next);
});

app.post('/api/notifications/read-all', (_req: Request, res: Response) => {
  const next = store.update((draft) => {
    for (const n of draft.notifications) n.read = true;
  });
  res.json(next);
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');

if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (req: Request, res: Response) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ error: 'API route not found.' });
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[RescueNet AI] Command API running on http://localhost:${PORT}`);
});
