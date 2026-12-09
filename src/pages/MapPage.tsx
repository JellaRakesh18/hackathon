import React, { useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Filter,
  Layers,
  MapPin,
  Navigation,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { EmergencyStatus, EmergencyType, MapMode } from '../../shared/types';
import { useApp } from '../context/AppContext';
import {
  CommandMap,
  GIS_LAYER_META,
  GisLayerKey,
  SelectedMapEntity,
} from '../components/CommandMap';
import { StatusBadge } from '../components/StatusBadge';

const INDIA_SECTORS = [
  { name: 'All India', lat: 20.5, lng: 79.0, zoom: 5 },
  { name: 'Vijayawada', lat: 16.5062, lng: 80.648, zoom: 11 },
  { name: 'Hyderabad', lat: 17.385, lng: 78.4867, zoom: 11 },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707, zoom: 11 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, zoom: 11 },
  { name: 'Anantapur', lat: 14.6819, lng: 77.6006, zoom: 11 },
];

export const MapPage: React.FC = () => {
  const { state, setActivePage, refreshState, pushToast } = useApp();
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number; zoom?: number } | null>(
    null
  );
  const [mapMode, setMapMode] = useState<MapMode>('hybrid');
  const [showInspector, setShowInspector] = useState(true);
  const [selectedEntity, setSelectedEntity] = useState<SelectedMapEntity | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<EmergencyType | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<EmergencyStatus | 'All'>('All');
  const [entitySearch, setEntitySearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [layers, setLayers] = useState<Record<GisLayerKey, boolean>>({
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
    weather: true,
  });

  if (!state) return null;

  const toggleLayer = (key: GisLayerKey) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredEmergencies = state.emergencies.filter((em) => {
    const matchCat = categoryFilter === 'All' || em.type === categoryFilter;
    const matchStatus = statusFilter === 'All' || em.status === statusFilter;
    const q = entitySearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      em.title.toLowerCase().includes(q) ||
      em.location.toLowerCase().includes(q) ||
      em.id.toLowerCase().includes(q);
    return matchCat && matchStatus && matchSearch;
  });

  const filteredVehicles = state.vehicles.filter((v) => {
    const q = entitySearch.trim().toLowerCase();
    return (
      !q ||
      v.code.toLowerCase().includes(q) ||
      v.currentLocation.toLowerCase().includes(q) ||
      v.driverName.toLowerCase().includes(q)
    );
  });

  const filteredMapState = {
    ...state,
    emergencies: filteredEmergencies,
  };

  const handleRefreshMap = async () => {
    setRefreshing(true);
    try {
      await refreshState();
      pushToast({
        title: 'GIS Telemetry Refreshed',
        message: 'Reloaded incidents, vehicles, facilities, and route state from backend.',
        tone: 'info',
      });
    } finally {
      setRefreshing(false);
    }
  };

  const activeEmergencies = filteredEmergencies.filter((e) => e.status !== 'Resolved').length;
  const activeVehicles = state.vehicles.filter(
    (v) => v.status === 'Delivering' || v.status === 'Assigned'
  ).length;

  return (
    <div className="space-y-3">
      {/* TOP BAR */}
      <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setActivePage('dashboard')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border border-cyan-500/30 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Dashboard
          </button>

          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">MAP — National GIS Command</h2>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-300 pl-2 border-l border-slate-700">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
              {activeEmergencies} Active Incidents
            </span>
            <span className="inline-flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-emerald-400" />
              {activeVehicles} Active Fleet
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {INDIA_SECTORS.map((sec) => (
              <button
                key={sec.name}
                onClick={() => setFocusCoords({ lat: sec.lat, lng: sec.lng, zoom: sec.zoom })}
                className="px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-900/90 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-200 border border-slate-700 transition"
              >
                {sec.name}
              </button>
            ))}
          </div>

          <button
            onClick={handleRefreshMap}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 transition disabled:opacity-60"
            title="Refresh map telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={() => setShowInspector((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-700"
          >
            {showInspector ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Inspector</span>
          </button>
        </div>
      </div>

      {/* 3-REGION GIS WORKSPACE: LEFT MAP PANEL | MAIN SATELLITE MAP | RIGHT INSPECTOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* LEFT MAP PANEL: GIS LAYERS */}
        <aside className="lg:col-span-2 glass-panel rounded-2xl p-3 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center gap-2 pb-2 mb-2.5 border-b border-slate-800">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                GIS Layers
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
              {GIS_LAYER_META.map(([key, label, dot]) => (
                <button
                  key={key}
                  onClick={() => toggleLayer(key)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition text-left ${
                    layers[key]
                      ? 'bg-slate-800/90 text-slate-100 border-cyan-500/35'
                      : 'bg-slate-900/40 text-slate-500 border-slate-800/80'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dot} ${layers[key] ? '' : 'opacity-30'}`} />
                    <span className="truncate">{label}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
              <Filter className="w-3.5 h-3.5 text-cyan-400" />
              Incident Filters
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as EmergencyType | 'All')}
              aria-label="Filter map incidents by category"
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-200"
            >
              <option value="All">All Categories</option>
              {(['Flood', 'Cyclone', 'Earthquake', 'Fire', 'Medical Emergency', 'Other'] as EmergencyType[]).map(
                (t) => (
                  <option key={t} value={t}>{t}</option>
                )
              )}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as EmergencyStatus | 'All')}
              aria-label="Filter map incidents by status"
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-200"
            >
              <option value="All">All Statuses</option>
              {(['Active', 'Responding', 'Contained', 'Resolved'] as EmergencyStatus[]).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={entitySearch}
                onChange={(e) => setEntitySearch(e.target.value)}
                placeholder="Filter incidents/fleet..."
                className="w-full pl-7 pr-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400">
            Click any marker or route on the satellite map to inspect coordinates &amp; simulated resources.
          </div>
        </aside>

        {/* MAIN AREA: FULL SATELLITE MAP */}
        <div className={showInspector ? 'lg:col-span-7' : 'lg:col-span-10'}>
          <CommandMap
            state={filteredMapState}
            fullPageMode={true}
            heightClass="h-[calc(100vh-235px)] min-h-[540px]"
            focusCoords={focusCoords}
            externalLayers={layers}
            externalMapMode={mapMode}
            onExternalMapModeChange={setMapMode}
            hideInlineLayerStrip={true}
            onSelectMarker={setSelectedEntity}
          />
        </div>

        {/* OPTIONAL RIGHT INFORMATION PANEL */}
        {showInspector && (
          <aside className="lg:col-span-3 glass-panel rounded-2xl p-3.5 flex flex-col gap-3 max-h-[calc(100vh-165px)] overflow-y-auto">
            {/* Selected Marker Details */}
            <div className="space-y-2 pb-3 border-b border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> Selected Entity
                </span>
                {selectedEntity && <StatusBadge label={selectedEntity.status} />}
              </div>

              {selectedEntity ? (
                <div className="p-3 rounded-xl bg-slate-900/80 border border-cyan-500/25 space-y-1.5 text-xs">
                  <div className="font-bold text-white">{selectedEntity.title}</div>
                  <div className="text-[11px] text-cyan-300">
                    {selectedEntity.id} • {selectedEntity.category}
                  </div>
                  <div className="text-slate-300">Location: {selectedEntity.location}</div>
                  <div className="font-mono-code text-[11px] text-slate-400">
                    {selectedEntity.coordinates.lat}, {selectedEntity.coordinates.lng}
                  </div>
                  {selectedEntity.severity && (
                    <div className="pt-0.5">
                      <StatusBadge label={`Severity: ${selectedEntity.severity}`} />
                    </div>
                  )}
                  {selectedEntity.assignedResources && (
                    <div className="text-emerald-300 text-[11px] pt-1">
                      Resources: {selectedEntity.assignedResources}
                    </div>
                  )}
                  <p className="text-slate-400 text-[11px] leading-relaxed">{selectedEntity.details}</p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-900/50 border border-dashed border-slate-700 text-[11px] text-slate-400">
                  Select an emergency, vehicle, warehouse, camp, or route marker on the map to inspect details here.
                </div>
              )}
            </div>

            {/* Live Fleet GPS Quick-Track */}
            <div className="space-y-2 pb-3 border-b border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5" /> Fleet GPS Telemetry (Sim)
              </span>
              <div className="space-y-1.5">
                {filteredVehicles.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => {
                      setFocusCoords({ lat: v.coordinates.lat, lng: v.coordinates.lng, zoom: 11 });
                      setSelectedEntity({
                        id: v.code,
                        title: `${v.code} — ${v.type}`,
                        category: 'Emergency Vehicle (Sim GPS)',
                        location: v.currentLocation,
                        coordinates: v.coordinates,
                        status: v.status,
                        assignedResources: v.assignedRouteName || 'Standby',
                        details: `Driver: ${v.driverName} • Mission: ${v.assignedDeliveryId || 'None'}`,
                      });
                    }}
                    className="w-full p-2 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-slate-800 text-left text-[11px] transition flex items-center justify-between gap-2"
                  >
                    <div className="truncate">
                      <span className="font-mono-code font-bold text-cyan-300">{v.code}</span>
                      <span className="text-slate-400 ml-1.5 truncate">{v.currentLocation}</span>
                    </div>
                    <StatusBadge label={v.status} />
                  </button>
                ))}
              </div>
            </div>

            {/* Active Routes Summary */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Active Corridors ({state.deliveries.length})
                </span>
                <button
                  onClick={() => setActivePage('fleet')}
                  className="text-[11px] text-cyan-400 hover:underline"
                >
                  Route Planner &rarr;
                </button>
              </div>
              <div className="space-y-1.5">
                {state.deliveries.slice(0, 4).map((d) => (
                  <button
                    key={d.id}
                    onClick={() =>
                      setFocusCoords({
                        lat: d.destinationCoords.lat,
                        lng: d.destinationCoords.lng,
                        zoom: 9,
                      })
                    }
                    className="w-full p-2 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-slate-800 text-left text-[11px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-code text-cyan-300">{d.id} ({d.vehicleCode})</span>
                      <span className="text-emerald-300">{d.progressPercent}%</span>
                    </div>
                    <div className="text-slate-400 truncate mt-0.5">{d.destinationName}</div>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
