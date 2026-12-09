import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  Globe2,
  Layers,
  LocateFixed,
  Maximize2,
  Minimize2,
  Search,
} from 'lucide-react';
import { AppStateSnapshot, Coordinates, MapMode } from '../../shared/types';
import { api } from '../services/api';

export interface SelectedMapEntity {
  id: string;
  title: string;
  category: string;
  location: string;
  coordinates: Coordinates;
  status: string;
  severity?: string;
  assignedResources?: string;
  details: string;
}

export const GIS_LAYER_META = [
  ['emergencies', 'Emergencies', 'bg-red-500'],
  ['criticalOnly', 'Critical Alerts', 'bg-rose-600'],
  ['floodZones', 'Flood Zones', 'bg-orange-500'],
  ['cycloneZones', 'Cyclone Watch', 'bg-amber-400'],
  ['camps', 'Relief Camps', 'bg-purple-500'],
  ['hospitals', 'Hospitals', 'bg-pink-500'],
  ['shelters', 'Shelters', 'bg-indigo-400'],
  ['suppliers', 'Warehouses', 'bg-sky-500'],
  ['vehicles', 'Vehicles', 'bg-emerald-500'],
  ['distribution', 'Distribution', 'bg-teal-400'],
  ['routes', 'Active Routes', 'bg-cyan-400'],
  ['weather', 'Weather Info', 'bg-blue-400'],
] as const;

export type GisLayerKey = (typeof GIS_LAYER_META)[number][0];

interface CommandMapProps {
  state: AppStateSnapshot;
  heightClass?: string;
  focusCoords?: { lat: number; lng: number; zoom?: number } | null;
  fullPageMode?: boolean;
  onMapClick?: (coords: Coordinates) => void;
  highlightedRouteWaypoints?: Coordinates[] | null;
  externalLayers?: Record<GisLayerKey, boolean>;
  externalMapMode?: MapMode;
  onExternalMapModeChange?: (mode: MapMode) => void;
  hideInlineLayerStrip?: boolean;
  onSelectMarker?: (entity: SelectedMapEntity) => void;
}

interface ModeTileConfig {
  provider: string;
  tileUrl: string;
  referenceUrl: string | null;
  attribution: string;
}

interface MapConfigResponse {
  mode: 'authenticated-proxy' | 'free-demo';
  provider: string;
  modes?: Record<MapMode, ModeTileConfig>;
}

const DEFAULT_MODES: Record<MapMode, ModeTileConfig> = {
  satellite: {
    provider: 'Esri World Imagery (Satellite)',
    tileUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    referenceUrl: null,
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community | Simulated Overlay',
  },
  street: {
    provider: 'Esri World Street Map (Normal)',
    tileUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    referenceUrl: null,
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom | Simulated Overlay',
  },
  hybrid: {
    provider: 'Esri World Imagery + Places (Hybrid)',
    tileUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    referenceUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics &amp; GIS User Community | Simulated Overlay',
  },
};

const INDIA_CENTER: [number, number] = [20.5, 79.0];
const INDIA_ZOOM = 5;
const CORRIDOR_CENTER: [number, number] = [15.45, 79.2];
const CORRIDOR_ZOOM = 6;

export const CommandMap: React.FC<CommandMapProps> = ({
  state,
  heightClass = 'h-[470px]',
  focusCoords = null,
  fullPageMode = false,
  onMapClick,
  highlightedRouteWaypoints = null,
  externalLayers,
  externalMapMode,
  onExternalMapModeChange,
  hideInlineLayerStrip = false,
  onSelectMarker,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerGroupRef = useRef<L.LayerGroup | null>(null);

  const [modesConfig, setModesConfig] = useState<Record<MapMode, ModeTileConfig>>(DEFAULT_MODES);
  const [internalMapMode, setInternalMapMode] = useState<MapMode>('hybrid');
  const mapMode = externalMapMode ?? internalMapMode;
  const setMapMode = onExternalMapModeChange ?? setInternalMapMode;
  const [clusterEnabled, setClusterEnabled] = useState(false);
  const [showLayerPanel, setShowLayerPanel] = useState(fullPageMode && !hideInlineLayerStrip);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<Coordinates>({ lat: 16.5062, lng: 80.648 });
  const [currentZoom, setCurrentZoom] = useState(fullPageMode ? INDIA_ZOOM : CORRIDOR_ZOOM);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchPin, setSearchPin] = useState<{ name: string; lat: number; lng: number } | null>(null);

  const [internalLayers, setInternalLayers] = useState<Record<GisLayerKey, boolean>>({
    emergencies: true,
    criticalOnly: true,
    floodZones: true,
    cycloneZones: true,
    camps: true,
    hospitals: true,
    shelters: true,
    suppliers: true,
    vehicles: true,
    distribution: true,
    routes: true,
    weather: fullPageMode,
  });
  const layers = externalLayers ?? internalLayers;

  useEffect(() => {
    let active = true;
    fetch('/api/map/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: MapConfigResponse | null) => {
        if (active && cfg?.modes) {
          setModesConfig(cfg.modes);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: fullPageMode ? INDIA_CENTER : CORRIDOR_CENTER,
      zoom: fullPageMode ? INDIA_ZOOM : CORRIDOR_ZOOM,
      zoomControl: true,
    });

    const tileGroup = L.layerGroup().addTo(map);
    const group = L.layerGroup().addTo(map);

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoords({
        lat: Number(e.latlng.lat.toFixed(4)),
        lng: Number(e.latlng.lng.toFixed(4)),
      });
    });

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClick) {
        onMapClick({
          lat: Number(e.latlng.lat.toFixed(4)),
          lng: Number(e.latlng.lng.toFixed(4)),
        });
      }
    });

    mapRef.current = map;
    tileLayerGroupRef.current = tileGroup;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerGroupRef.current = null;
      layerGroupRef.current = null;
    };
  }, [fullPageMode, onMapClick]);

  // Ensure Leaflet recalculates size when toggling fullscreen
  useEffect(() => {
    const timer = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 180);
    return () => clearTimeout(timer);
  }, [isFullscreen, heightClass]);

  useEffect(() => {
    const tileGroup = tileLayerGroupRef.current;
    if (!tileGroup) return;
    tileGroup.clearLayers();

    const activeCfg = modesConfig[mapMode] || DEFAULT_MODES[mapMode];
    L.tileLayer(activeCfg.tileUrl, {
      attribution: activeCfg.attribution,
      maxNativeZoom: 17,
      maxZoom: 19,
    }).addTo(tileGroup);

    if (activeCfg.referenceUrl) {
      L.tileLayer(activeCfg.referenceUrl, {
        maxNativeZoom: 17,
        maxZoom: 19,
        opacity: 0.94,
      }).addTo(tileGroup);
    }
  }, [mapMode, modesConfig]);

  useEffect(() => {
    if (!mapRef.current || !focusCoords) return;
    mapRef.current.flyTo([focusCoords.lat, focusCoords.lng], focusCoords.zoom ?? 10, {
      duration: 1.0,
    });
  }, [focusCoords]);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    const makeDivIcon = (html: string, size = 26) =>
      L.divIcon({
        html,
        className: 'custom-rescuenet-marker',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

    // Optional spatial clustering bucket when zoomed out
    const shouldCluster = clusterEnabled && currentZoom < 9;
    const clusterBuckets = new Map<string, { lat: number; lng: number; items: string[] }>();

    const registerOrRenderMarker = (
      lat: number,
      lng: number,
      summary: string,
      renderFn: () => void
    ) => {
      if (!shouldCluster) {
        renderFn();
        return;
      }
      const key = `${Math.round(lat * 4)}:${Math.round(lng * 4)}`;
      const existing = clusterBuckets.get(key);
      if (existing) {
        existing.items.push(summary);
      } else {
        clusterBuckets.set(key, { lat, lng, items: [summary] });
      }
    };

    // 1. Flood Zones
    if (layers.floodZones) {
      state.emergencies
        .filter((e) => e.type === 'Flood')
        .forEach((em) => {
          L.circle([em.coordinates.lat, em.coordinates.lng], {
            radius: em.severity === 'Critical' ? 28000 : 18000,
            color: '#ef4444',
            weight: 1.5,
            fillColor: '#ef4444',
            fillOpacity: 0.18,
            dashArray: '5 5',
          })
            .bindPopup(
              `<div><b style="color:#fca5a5;">Flood Impact Zone (Simulated)</b><br/>${em.location} • ${em.peopleAffected} affected</div>`
            )
            .addTo(group);
        });
    }

    // 2. Cyclone Monitoring
    if (layers.cycloneZones) {
      state.emergencies
        .filter((e) => e.type === 'Cyclone')
        .forEach((em) => {
          L.circle([em.coordinates.lat, em.coordinates.lng], {
            radius: 42000,
            color: '#f59e0b',
            weight: 1.8,
            fillColor: '#f59e0b',
            fillOpacity: 0.14,
            dashArray: '8 6',
          })
            .bindPopup(
              `<div><b style="color:#fcd34d;">Cyclone Monitoring Sector (Simulated)</b><br/>${em.location} • ${em.title}</div>`
            )
            .addTo(group);
        });
    }

    // 3. Road Closures / Hazards
    state.roadClosures?.forEach((rc) => {
      const icon = makeDivIcon(
        `<div style="width:20px;height:20px;border-radius:4px;background:${rc.status === 'Blocked' ? '#dc2626' : '#f97316'};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:900;">&times;</div>`,
        20
      );
      L.marker([rc.coordinates.lat, rc.coordinates.lng], { icon })
        .bindPopup(
          `<div style="min-width:200px"><b style="color:#fca5a5;">${rc.roadName}</b><br/>Status: <b>${rc.status}</b> (${rc.dataType})<br/><span style="font-size:11px;color:#cbd5e1;">${rc.reason}</span></div>`
        )
        .addTo(group);
    });

    // 4. Active Routes & Smart Planned Route Highlight
    if (layers.routes) {
      state.deliveries.forEach((del) => {
        if (del.waypoints.length < 2) return;
        const color =
          del.status === 'Delivered'
            ? '#10b981'
            : del.routeStatus.includes('Detour')
            ? '#f97316'
            : '#22d3ee';
        const poly = L.polyline(
          del.waypoints.map((w) => [w.lat, w.lng] as [number, number]),
          {
            color,
            weight: del.status === 'Delivered' ? 2 : 3.5,
            opacity: del.status === 'Delivered' ? 0.5 : 0.9,
            dashArray: del.status === 'Delivered' ? '4 6' : '8 6',
          }
        ).bindPopup(
          `<div><b style="color:#67e8f9;">Route ${del.id} (${del.vehicleCode})</b><br/>${del.originName} &rarr; ${del.destinationName}<br/>Status: ${del.status} (${del.progressPercent}%)</div>`
        );
        poly.on('click', () => {
          onSelectMarker?.({
            id: del.id,
            title: `Route ${del.id} (${del.vehicleCode})`,
            category: 'Active Route',
            location: `${del.originName} -> ${del.destinationName}`,
            coordinates: del.destinationCoords,
            status: `${del.status} (${del.progressPercent}%)`,
            assignedResources: del.cargoSummary,
            details: `${del.routeStatus}${del.routeWarning ? ` — ${del.routeWarning}` : ''}`,
          });
        });
        poly.addTo(group);
      });
    }

    if (highlightedRouteWaypoints && highlightedRouteWaypoints.length >= 2) {
      L.polyline(
        highlightedRouteWaypoints.map((w) => [w.lat, w.lng] as [number, number]),
        { color: '#facc15', weight: 4.5, opacity: 0.95 }
      )
        .bindPopup('<b>Planned Smart Emergency Route</b>')
        .addTo(group);
    }

    // 5. Warehouses / Suppliers
    if (layers.suppliers) {
      state.suppliers.forEach((sup) => {
        registerOrRenderMarker(sup.coordinates.lat, sup.coordinates.lng, `Warehouse: ${sup.name}`, () => {
          const icon = makeDivIcon(
            `<div style="width:24px;height:24px;border-radius:6px;background:rgba(14,165,233,0.92);border:2px solid #bae6fd;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;box-shadow:0 0 12px rgba(14,165,233,0.6);">W</div>`,
            24
          );
          const m = L.marker([sup.coordinates.lat, sup.coordinates.lng], { icon }).bindPopup(
            `<div style="min-width:210px"><b style="color:#38bdf8;">${sup.name}</b><br/>ID: ${sup.id} • ${sup.location}<br/>Coords: ${sup.coordinates.lat}, ${sup.coordinates.lng}<br/>Status: <b>${sup.availability}</b><br/>Stock: ${sup.products.map((p) => `${p.category} (${p.stockQuantity})`).join(', ')}</div>`
          );
          m.on('click', () => {
            onSelectMarker?.({
              id: sup.id,
              title: sup.name,
              category: 'Warehouse / Supplier',
              location: sup.location,
              coordinates: sup.coordinates,
              status: sup.availability,
              assignedResources: sup.products.map((p) => `${p.category}: ${p.stockQuantity} ${p.unit}`).join(', '),
              details: `Lead time ${sup.leadTimeHours}h • Contact ${sup.contactPhone}`,
            });
          });
          m.addTo(group);
        });
      });
    }

    // 6. Facilities: Hospitals, Shelters, Supply Distribution Centers
    state.facilities?.forEach((fac) => {
      const show =
        (fac.kind === 'Hospital' && layers.hospitals) ||
        (fac.kind === 'Shelter' && layers.shelters) ||
        (fac.kind === 'Distribution Center' && layers.distribution);
      if (!show) return;

      const badge = fac.kind === 'Hospital' ? 'H' : fac.kind === 'Shelter' ? 'S' : 'D';
      const color =
        fac.kind === 'Hospital'
          ? '#ec4899'
          : fac.kind === 'Shelter'
          ? '#6366f1'
          : '#14b8a6';

      registerOrRenderMarker(fac.coordinates.lat, fac.coordinates.lng, `${fac.kind}: ${fac.name}`, () => {
        const icon = makeDivIcon(
          `<div style="width:22px;height:22px;border-radius:6px;background:${color};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:800;">${badge}</div>`,
          22
        );
        const m = L.marker([fac.coordinates.lat, fac.coordinates.lng], { icon }).bindPopup(
          `<div style="min-width:210px"><b style="color:#f0abfc;">${fac.name}</b><br/>ID: ${fac.id} • ${fac.kind} (${fac.city})<br/>Coords: ${fac.coordinates.lat}, ${fac.coordinates.lng}<br/>Status: <b>${fac.status}</b> • Occupancy: ${fac.occupied}/${fac.capacity}</div>`
        );
        m.on('click', () => {
          onSelectMarker?.({
            id: fac.id,
            title: fac.name,
            category: fac.kind,
            location: fac.city,
            coordinates: fac.coordinates,
            status: fac.status,
            assignedResources: `Occupancy ${fac.occupied}/${fac.capacity}`,
            details: `Contact: ${fac.contact}`,
          });
        });
        m.addTo(group);
      });
    });

    // 7. Relief Camps
    if (layers.camps) {
      state.reliefRequests.forEach((req) => {
        registerOrRenderMarker(req.coordinates.lat, req.coordinates.lng, `Camp: ${req.campName}`, () => {
          const icon = makeDivIcon(
            `<div style="width:22px;height:22px;border-radius:999px;background:rgba(168,85,247,0.94);border:2px solid #e9d5ff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">C</div>`,
            22
          );
          const m = L.marker([req.coordinates.lat, req.coordinates.lng], { icon }).bindPopup(
            `<div style="min-width:210px"><b style="color:#d8b4fe;">${req.campName}</b><br/>ID: ${req.id} • ${req.location}<br/>Coords: ${req.coordinates.lat}, ${req.coordinates.lng}<br/>Priority: <b>${req.priority}</b> • Status: <b>${req.status}</b><br/>Needs: ${req.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ')}</div>`
          );
          m.on('click', () => {
            onSelectMarker?.({
              id: req.id,
              title: req.campName,
              category: 'Relief Camp',
              location: req.location,
              coordinates: req.coordinates,
              status: req.status,
              severity: req.priority,
              assignedResources: req.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', '),
              details: `Contact: ${req.contactName} (${req.contactPhone})`,
            });
          });
          m.addTo(group);
        });
      });
    }

    // 8. Emergencies & Critical Emergencies
    if (layers.emergencies || layers.criticalOnly) {
      state.emergencies.forEach((em) => {
        const isCrit = em.severity === 'Critical';
        if (!layers.emergencies && !(layers.criticalOnly && isCrit)) return;
        const bg = isCrit ? '#ef4444' : em.severity === 'High' ? '#f97316' : '#eab308';

        registerOrRenderMarker(em.coordinates.lat, em.coordinates.lng, `Emergency: ${em.title}`, () => {
          const icon = makeDivIcon(
            `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
              <span style="position:absolute;inset:0;border-radius:999px;background:${bg};opacity:0.45;" class="animate-pulse-ring"></span>
              <span style="position:relative;width:20px;height:20px;border-radius:999px;background:${bg};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;">!</span>
            </div>`,
            28
          );
          const m = L.marker([em.coordinates.lat, em.coordinates.lng], { icon }).bindPopup(
            `<div style="min-width:220px"><b style="color:#fca5a5;">${em.title}</b><br/>ID: ${em.id} • ${em.type} (${em.location})<br/>Coords: ${em.coordinates.lat}, ${em.coordinates.lng}<br/>Severity: <b>${em.severity}</b> • Status: <b>${em.status}</b><br/>Affected: ${em.peopleAffected} • Units: ${em.assignedVehicleCode || 'Pending'}<br/>Resources: ${em.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ')}</div>`
          );
          m.on('click', () => {
            onSelectMarker?.({
              id: em.id,
              title: em.title,
              category: `Emergency (${em.type})`,
              location: em.location,
              coordinates: em.coordinates,
              status: em.status,
              severity: em.severity,
              assignedResources:
                em.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ') || 'Pending',
              details: `${em.peopleAffected} affected • Unit: ${em.assignedVehicleCode || 'Pending'} • ${em.description}`,
            });
          });
          m.addTo(group);
        });
      });
    }

    // 9. Emergency Vehicles
    if (layers.vehicles) {
      state.vehicles.forEach((veh) => {
        const bg =
          veh.status === 'Delivering'
            ? '#10b981'
            : veh.status === 'Assigned'
            ? '#06b6d4'
            : veh.status === 'Maintenance'
            ? '#f59e0b'
            : '#64748b';
        registerOrRenderMarker(veh.coordinates.lat, veh.coordinates.lng, `Vehicle: ${veh.code}`, () => {
          const icon = makeDivIcon(
            `<div style="width:26px;height:26px;border-radius:999px;background:${bg};border:2px solid #ecfeff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:800;box-shadow:0 0 12px ${bg};">V</div>`,
            26
          );
          const m = L.marker([veh.coordinates.lat, veh.coordinates.lng], { icon }).bindPopup(
            `<div style="min-width:210px"><b style="color:#6ee7b7;">${veh.code} • ${veh.type}</b><br/>Driver: ${veh.driverName}<br/>Coords: ${veh.coordinates.lat}, ${veh.coordinates.lng}<br/>Status: <b>${veh.status}</b>${veh.etaMinutes !== null ? ` • ETA ${veh.etaMinutes}m` : ''}<br/>Mission: ${veh.assignedDeliveryId || 'Standby'}</div>`
          );
          m.on('click', () => {
            onSelectMarker?.({
              id: veh.code,
              title: `${veh.code} — ${veh.type}`,
              category: 'Emergency Vehicle (Sim GPS)',
              location: veh.currentLocation,
              coordinates: veh.coordinates,
              status: veh.status,
              assignedResources: veh.assignedRouteName || 'Standby',
              details: `Driver: ${veh.driverName} • Mission: ${veh.assignedDeliveryId || 'None'}${veh.etaMinutes !== null ? ` • ETA ${veh.etaMinutes}m` : ''}`,
            });
          });
          m.addTo(group);
        });
      });
    }

    // 10. Weather Info Markers
    if (layers.weather) {
      state.weatherReports.forEach((w) => {
        const icon = makeDivIcon(
          `<div style="padding:2px 6px;border-radius:999px;background:rgba(15,23,42,0.92);border:1px solid #38bdf8;color:#7dd3fc;font-size:10px;font-weight:700;white-space:nowrap;">${w.rainfallMmHr}mm</div>`,
          42
        );
        L.marker([w.coordinates.lat + 0.12, w.coordinates.lng + 0.12], { icon })
          .bindPopup(
            `<div><b style="color:#38bdf8;">${w.city} Weather (Simulated)</b><br/>${w.condition}<br/>Rain: ${w.rainfallMmHr} mm/hr • Wind: ${w.windKmh} km/h</div>`
          )
          .addTo(group);
      });
    }

    // Render Cluster Badges if enabled
    if (shouldCluster) {
      clusterBuckets.forEach((bucket) => {
        const icon = makeDivIcon(
          `<div style="width:32px;height:32px;border-radius:999px;background:rgba(6,182,212,0.92);border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:800;box-shadow:0 0 14px rgba(6,182,212,0.7);">${bucket.items.length}</div>`,
          32
        );
        const marker = L.marker([bucket.lat, bucket.lng], { icon });
        marker.bindPopup(
          `<div style="max-height:160px;overflow:auto;"><b>Cluster (${bucket.items.length} units)</b><br/>${bucket.items.join('<br/>')}</div>`
        );
        marker.on('click', () => {
          map.flyTo([bucket.lat, bucket.lng], 10, { duration: 0.7 });
        });
        marker.addTo(group);
      });
    }

    // Search Pin
    if (searchPin) {
      const icon = makeDivIcon(
        `<div style="width:26px;height:26px;border-radius:999px;background:#facc15;border:2px solid #1e293b;display:flex;align-items:center;justify-content:center;color:#0f172a;font-size:12px;font-weight:900;">&#9733;</div>`,
        26
      );
      L.marker([searchPin.lat, searchPin.lng], { icon })
        .bindPopup(`<b>Search Result</b><br/>${searchPin.name}<br/>(${searchPin.lat.toFixed(4)}, ${searchPin.lng.toFixed(4)})`)
        .addTo(group)
        .openPopup();
    }
  }, [state, layers, clusterEnabled, currentZoom, highlightedRouteWaypoints, searchPin]);

  const toggleLayer = (key: GisLayerKey) => {
    setInternalLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetCenter = () => {
    mapRef.current?.flyTo(
      fullPageMode ? INDIA_CENTER : CORRIDOR_CENTER,
      fullPageMode ? INDIA_ZOOM : CORRIDOR_ZOOM,
      { duration: 0.8 }
    );
  };

  const handleToggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    } else if (wrapperRef.current.requestFullscreen) {
      await wrapperRef.current.requestFullscreen().catch(() => {
        setIsFullscreen((prev) => !prev);
      });
      setIsFullscreen(true);
    } else {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await api.geocodeLocation(searchQuery.trim());
      const first = res.results[0];
      if (first) {
        setSearchPin({ name: first.displayName, lat: first.lat, lng: first.lng });
        mapRef.current?.flyTo([first.lat, first.lng], 11, { duration: 1.0 });
      }
    } catch {
      // Ignore search failure
    } finally {
      setSearching(false);
    }
  };

  const activeProvider = modesConfig[mapMode]?.provider || DEFAULT_MODES[mapMode].provider;

  return (
    <div
      ref={wrapperRef}
      className={`glass-panel rounded-2xl overflow-hidden flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-[9998] rounded-none' : ''
      }`}
    >
      {/* Top Toolbar */}
      <div className="px-4 py-3 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-2 bg-slate-950/70">
        <div className="flex flex-wrap items-center gap-2">
          <Globe2 className="w-4 h-4 text-cyan-400" />
          <span className="text-sm font-semibold text-slate-100">
            Regional Logistics & Hazard GIS Map
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
            Simulated Operational Overlay
          </span>
        </div>

        {/* Map Mode Switcher + Search + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearch} className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city or location..."
              className="pl-8 pr-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white w-44 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              className="ml-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-cyan-200 border border-slate-700"
            >
              {searching ? '...' : 'Go'}
            </button>
          </form>

          {/* 3 Map Modes */}
          <div className="inline-flex rounded-lg bg-slate-900 p-0.5 border border-slate-700">
            {(
              [
                ['satellite', 'Satellite'],
                ['street', 'Street'],
                ['hybrid', 'Hybrid'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                onClick={() => setMapMode(m)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                  mapMode === m
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setClusterEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
              clusterEnabled
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                : 'bg-slate-900 text-slate-400 border-slate-700'
            }`}
          >
            Cluster {clusterEnabled ? 'On' : 'Off'}
          </button>

          <button
            onClick={() => setShowLayerPanel((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            Layers
          </button>

          <button
            onClick={resetCenter}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 transition"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            Reset View
          </button>

          <button
            onClick={handleToggleFullscreen}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            title="Toggle full-screen map"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Collapsible 12 GIS Layers Strip */}
      {showLayerPanel && !hideInlineLayerStrip && (
        <div className="px-4 py-2.5 border-b border-cyan-500/10 bg-slate-950/60 flex flex-wrap items-center gap-1.5">
          {GIS_LAYER_META.map(([key, label, dot]) => (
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
        </div>
      )}

      {/* Map Canvas */}
      <div className={`relative w-full ${isFullscreen ? 'flex-1' : heightClass}`}>
        <div ref={containerRef} className="w-full h-full z-0" />
        {/* Live Coordinates Overlay */}
        <div className="absolute bottom-3 left-3 z-[400] px-2.5 py-1 rounded-lg bg-slate-950/85 border border-cyan-500/30 text-[11px] font-mono-code text-cyan-200 flex items-center gap-1.5 pointer-events-none">
          <Crosshair className="w-3 h-3 text-cyan-400" />
          {cursorCoords.lat.toFixed(4)}, {cursorCoords.lng.toFixed(4)} • Z{currentZoom}
        </div>
      </div>

      {/* Legend & Provider Footer */}
      <div className="px-4 py-2 bg-slate-950/80 border-t border-cyan-500/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Emergency (!)</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" /> Warehouse (W)</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" /> Camp (C)</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-pink-500 inline-block" /> Hospital (H)</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" /> Shelter (S)</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Vehicle (V)</span>
        </div>
        <span className="text-slate-500">
          Verified Imagery: {activeProvider} • Operational Overlay: Simulated Data
        </span>
      </div>
    </div>
  );
};
