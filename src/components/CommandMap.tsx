import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { AppStateSnapshot } from '../../shared/types';
import { Layers, LocateFixed } from 'lucide-react';

interface CommandMapProps {
  state: AppStateSnapshot;
  heightClass?: string;
  focusCoords?: { lat: number; lng: number; zoom?: number } | null;
}

interface MapConfigResponse {
  mode: 'authenticated-proxy' | 'free-demo';
  provider: string;
  tileUrl: string;
  referenceUrl: string | null;
  attribution: string;
  keyConfigured: boolean;
}

const DEFAULT_FALLBACK_CONFIG: MapConfigResponse = {
  mode: 'free-demo',
  provider: 'Esri World Imagery (Satellite)',
  tileUrl:
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  referenceUrl:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  attribution:
    'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community | Simulated Overlay',
  keyConfigured: false,
};

const DEFAULT_CENTER: [number, number] = [15.45, 79.2];
const DEFAULT_ZOOM = 6;

// Offline-resilient South India coastal & regional corridor outline
const SOUTH_INDIA_CORRIDORS: Array<Array<[number, number]>> = [
  // East coast reference curve (Chennai -> Nellore -> Vijayawada -> Kakinada)
  [
    [12.6, 80.2],
    [13.08, 80.29],
    [13.7, 80.25],
    [14.45, 80.15],
    [15.5, 80.18],
    [16.0, 80.75],
    [16.5, 81.15],
    [17.0, 82.25],
  ],
  // Primary NH-65 / NH-16 / NH-44 tactical backbone
  [
    [17.385, 78.4867], // Hyderabad
    [16.5062, 80.648], // Vijayawada
    [16.3067, 80.4365], // Guntur
    [13.0827, 80.2707], // Chennai
    [12.9716, 77.5946], // Bengaluru
    [14.6819, 77.6006], // Anantapur
    [17.385, 78.4867], // Hyderabad
  ],
];

export const CommandMap: React.FC<CommandMapProps> = ({
  state,
  heightClass = 'h-[470px]',
  focusCoords = null,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const [mapConfig, setMapConfig] = useState<MapConfigResponse>(DEFAULT_FALLBACK_CONFIG);

  const [layers, setLayers] = useState({
    emergencies: true,
    floodZones: true,
    camps: true,
    suppliers: true,
    vehicles: true,
    routes: true,
  });

  useEffect(() => {
    let active = true;
    fetch('/api/map/config')
      .then((res) => (res.ok ? res.json() : DEFAULT_FALLBACK_CONFIG))
      .then((cfg: MapConfigResponse) => {
        if (active && cfg?.tileUrl) setMapConfig(cfg);
      })
      .catch(() => {
        // Keep free-demo Esri fallback
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
    });

    const tileGroup = L.layerGroup().addTo(map);
    const baseGridPane = map.createPane('offlineGridPane');
    baseGridPane.style.zIndex = '190';

    // Subtle regional corridor & city label overlay (visible only if tiles are unreachable offline)
    SOUTH_INDIA_CORRIDORS.forEach((coords, idx) => {
      L.polyline(coords, {
        pane: 'offlineGridPane',
        color: idx === 0 ? '#1e3a5f' : '#164e63',
        weight: idx === 0 ? 2 : 1,
        opacity: 0.45,
        dashArray: idx === 0 ? undefined : '4 8',
      }).addTo(map);
    });

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    tileLayerGroupRef.current = tileGroup;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerGroupRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const tileGroup = tileLayerGroupRef.current;
    if (!tileGroup) return;
    tileGroup.clearLayers();

    L.tileLayer(mapConfig.tileUrl, {
      attribution: mapConfig.attribution,
      maxNativeZoom: 17,
      maxZoom: 19,
    }).addTo(tileGroup);

    if (mapConfig.referenceUrl) {
      L.tileLayer(mapConfig.referenceUrl, {
        maxNativeZoom: 17,
        maxZoom: 19,
        opacity: 0.92,
      }).addTo(tileGroup);
    }
  }, [mapConfig]);

  useEffect(() => {
    if (!mapRef.current || !focusCoords) return;
    mapRef.current.flyTo([focusCoords.lat, focusCoords.lng], focusCoords.zoom ?? 9, {
      duration: 1.0,
    });
  }, [focusCoords]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const makeDivIcon = (html: string, size = 26) =>
      L.divIcon({
        html,
        className: 'custom-rescuenet-marker',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

    // 1. Flood-affected areas
    if (layers.floodZones) {
      state.emergencies
        .filter((e) => e.type === 'Flood' || e.type === 'Cyclone')
        .forEach((em) => {
          const circle = L.circle([em.coordinates.lat, em.coordinates.lng], {
            radius: em.severity === 'Critical' ? 28000 : 18000,
            color: em.severity === 'Critical' ? '#ef4444' : '#f97316',
            weight: 1.5,
            fillColor: em.severity === 'Critical' ? '#ef4444' : '#f97316',
            fillOpacity: 0.16,
            dashArray: '5 5',
          });
          circle.bindPopup(
            `<div style="min-width:190px">
              <div style="font-weight:700;color:#fca5a5;">${em.type} Impact Zone (Simulated)</div>
              <div style="font-size:12px;margin-top:4px;">${em.location} — ${em.peopleAffected} affected</div>
            </div>`
          );
          circle.addTo(group);
        });
    }

    // 2. Planned delivery routes
    if (layers.routes) {
      state.deliveries.forEach((del) => {
        if (del.waypoints.length < 2) return;
        const color =
          del.status === 'Delivered'
            ? '#10b981'
            : del.routeStatus.includes('Detour')
            ? '#f97316'
            : '#22d3ee';
        const line = L.polyline(
          del.waypoints.map((w) => [w.lat, w.lng] as [number, number]),
          {
            color,
            weight: del.status === 'Delivered' ? 2 : 3.5,
            opacity: del.status === 'Delivered' ? 0.45 : 0.85,
            dashArray: del.status === 'Delivered' ? '4 6' : '8 6',
          }
        );
        line.bindPopup(
          `<div style="min-width:210px">
            <div style="font-weight:700;color:#67e8f9;">Route ${del.id} (${del.vehicleCode})</div>
            <div style="font-size:12px;margin-top:4px;">${del.originName} &rarr; ${del.destinationName}</div>
            <div style="font-size:11px;color:#fbbf24;margin-top:4px;">${del.routeStatus}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px;">Progress: ${del.progressPercent}% | ETA: ${del.etaMinutes}m</div>
          </div>`
        );
        line.addTo(group);
      });
    }

    // 3. Suppliers & Warehouses
    if (layers.suppliers) {
      state.suppliers.forEach((sup) => {
        const icon = makeDivIcon(
          `<div style="width:24px;height:24px;border-radius:6px;background:rgba(14,165,233,0.9);border:2px solid #bae6fd;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;box-shadow:0 0 12px rgba(14,165,233,0.5);">W</div>`,
          24
        );
        const marker = L.marker([sup.coordinates.lat, sup.coordinates.lng], { icon });
        marker.bindPopup(
          `<div style="min-width:200px">
            <div style="font-weight:700;color:#38bdf8;">${sup.name}</div>
            <div style="font-size:12px;color:#cbd5e1;">Warehouse / Supplier • ${sup.location}</div>
            <div style="font-size:11px;margin-top:4px;">Status: <b>${sup.availability}</b> (Lead: ${sup.leadTimeHours}h)</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:3px;">${sup.products.map((p) => `${p.category}: ${p.stockQuantity}`).join(' • ')}</div>
          </div>`
        );
        marker.addTo(group);
      });
    }

    // 4. Relief Camps
    if (layers.camps) {
      state.reliefRequests.forEach((req) => {
        const icon = makeDivIcon(
          `<div style="width:22px;height:22px;border-radius:999px;background:rgba(168,85,247,0.92);border:2px solid #e9d5ff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;box-shadow:0 0 10px rgba(168,85,247,0.5);">C</div>`,
          22
        );
        const marker = L.marker([req.coordinates.lat, req.coordinates.lng], { icon });
        marker.bindPopup(
          `<div style="min-width:200px">
            <div style="font-weight:700;color:#d8b4fe;">${req.campName}</div>
            <div style="font-size:12px;color:#cbd5e1;">Relief Camp • ${req.location}</div>
            <div style="font-size:11px;margin-top:4px;">Priority: <b>${req.priority}</b> • Status: <b>${req.status}</b></div>
            <div style="font-size:11px;color:#94a3b8;margin-top:3px;">Needs: ${req.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ')}</div>
          </div>`
        );
        marker.addTo(group);
      });
    }

    // 5. Emergency Locations
    if (layers.emergencies) {
      state.emergencies.forEach((em) => {
        const bg = em.severity === 'Critical' ? '#ef4444' : em.severity === 'High' ? '#f97316' : '#eab308';
        const icon = makeDivIcon(
          `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:0;border-radius:999px;background:${bg};opacity:0.45;" class="animate-pulse-ring"></span>
            <span style="position:relative;width:20px;height:20px;border-radius:999px;background:${bg};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;">!</span>
          </div>`,
          28
        );
        const marker = L.marker([em.coordinates.lat, em.coordinates.lng], { icon });
        marker.bindPopup(
          `<div style="min-width:210px">
            <div style="font-weight:700;color:#fca5a5;">${em.title}</div>
            <div style="font-size:12px;color:#e2e8f0;margin-top:2px;">${em.type} • ${em.location} (${em.severity})</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:4px;">People Affected: <b>${em.peopleAffected}</b> • Status: ${em.status}</div>
            <div style="font-size:10px;color:#fbbf24;margin-top:4px;">Simulated Emergency Report</div>
          </div>`
        );
        marker.addTo(group);
      });
    }

    // 6. Delivery Vehicles (Simulated GPS)
    if (layers.vehicles) {
      state.vehicles.forEach((veh) => {
        const bg =
          veh.status === 'Delivering'
            ? '#10b981'
            : veh.status === 'Assigned'
            ? '#06b6d4'
            : '#64748b';
        const icon = makeDivIcon(
          `<div style="width:26px;height:26px;border-radius:999px;background:${bg};border:2px solid #ecfeff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:800;box-shadow:0 0 12px ${bg};">V</div>`,
          26
        );
        const marker = L.marker([veh.coordinates.lat, veh.coordinates.lng], { icon });
        marker.bindPopup(
          `<div style="min-width:200px">
            <div style="font-weight:700;color:#6ee7b7;">${veh.code} • ${veh.type}</div>
            <div style="font-size:12px;color:#cbd5e1;">Driver: ${veh.driverName}</div>
            <div style="font-size:11px;margin-top:4px;">Status: <b>${veh.status}</b>${veh.etaMinutes !== null ? ` • ETA ${veh.etaMinutes}m` : ''}</div>
            <div style="font-size:10px;color:#94a3b8;margin-top:2px;">Simulated Telemetry (${veh.coordinates.lat}, ${veh.coordinates.lng})</div>
          </div>`
        );
        marker.addTo(group);
      });
    }
  }, [state, layers]);

  const toggleLayer = (key: keyof typeof layers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetCenter = () => {
    mapRef.current?.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.8 });
  };

  return (
    <div className="glass-panel rounded-2xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-2 bg-slate-950/50">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-400" />
          <span className="text-sm font-semibold text-slate-100">
            Regional Logistics & Hazard Map
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
            Simulated Coordinates & Routes
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['emergencies', 'Emergencies', 'bg-red-500'],
              ['floodZones', 'Flood Zones', 'bg-orange-500'],
              ['camps', 'Relief Camps', 'bg-purple-500'],
              ['suppliers', 'Warehouses', 'bg-sky-500'],
              ['vehicles', 'Vehicles', 'bg-emerald-500'],
              ['routes', 'Routes', 'bg-cyan-400'],
            ] as const
          ).map(([key, label, dot]) => (
            <button
              key={key}
              onClick={() => toggleLayer(key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                layers[key]
                  ? 'bg-slate-800/90 text-slate-100 border-cyan-500/35'
                  : 'bg-slate-900/40 text-slate-500 border-slate-800'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${dot} ${layers[key] ? '' : 'opacity-30'}`} />
              {label}
            </button>
          ))}
          <button
            onClick={resetCenter}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 transition"
            title="Reset map view to South India corridor"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            Reset View
          </button>
        </div>
      </div>

      <div className={`relative w-full ${heightClass}`}>
        <div ref={containerRef} className="w-full h-full z-0" />
      </div>

      <div className="px-4 py-2 bg-slate-950/70 border-t border-cyan-500/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Emergency (!)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" /> Warehouse / Supplier (W)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" /> Relief Camp (C)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Active Fleet (V)
          </span>
        </div>
        <span className="text-slate-500">
          Map Provider: {mapConfig.provider} • Telemetry: Simulated
        </span>
      </div>
    </div>
  );
};
