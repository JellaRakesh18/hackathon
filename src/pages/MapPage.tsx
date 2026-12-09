import React, { useState } from 'react';
import { ArrowLeft, Compass, ShieldAlert, Truck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CommandMap } from '../components/CommandMap';

const INDIA_SECTORS = [
  { name: 'All India View', lat: 20.5, lng: 79.0, zoom: 5 },
  { name: 'Vijayawada (Critical)', lat: 16.5062, lng: 80.648, zoom: 11 },
  { name: 'Hyderabad Hub', lat: 17.385, lng: 78.4867, zoom: 11 },
  { name: 'Chennai Coast', lat: 13.0827, lng: 80.2707, zoom: 11 },
  { name: 'Bengaluru Aero-Med', lat: 12.9716, lng: 77.5946, zoom: 11 },
  { name: 'Anantapur', lat: 14.6819, lng: 77.6006, zoom: 11 },
];

export const MapPage: React.FC = () => {
  const { state, setActivePage } = useApp();
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number; zoom?: number } | null>(
    null
  );

  if (!state) return null;

  const activeEmergencies = state.emergencies.filter((e) => e.status !== 'Resolved').length;
  const activeVehicles = state.vehicles.filter(
    (v) => v.status === 'Delivering' || v.status === 'Assigned'
  ).length;

  return (
    <div className="space-y-3">
      {/* Compact Command Strip */}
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
            <h2 className="text-sm sm:text-base font-bold text-white">
              National GIS Satellite Command Map
            </h2>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-300 pl-2 border-l border-slate-700">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
              {activeEmergencies} Active Incidents
            </span>
            <span className="inline-flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-emerald-400" />
              {activeVehicles} Active Vehicles
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {INDIA_SECTORS.map((sec) => (
            <button
              key={sec.name}
              onClick={() => setFocusCoords({ lat: sec.lat, lng: sec.lng, zoom: sec.zoom })}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-900/90 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-200 border border-slate-700 hover:border-cyan-500/40 transition"
            >
              {sec.name}
            </button>
          ))}
        </div>
      </div>

      {/* Full-Viewport GIS Satellite Map */}
      <CommandMap
        state={state}
        fullPageMode={true}
        heightClass="h-[calc(100vh-235px)] min-h-[540px]"
        focusCoords={focusCoords}
      />
    </div>
  );
};
