import React, { useState } from 'react';
import { AlertTriangle, Navigation, Plus, Route, Truck } from 'lucide-react';
import { Coordinates, DeliveryStatus, VehicleStatus } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { CommandMap } from '../components/CommandMap';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

type FleetFilter = 'All' | 'Available' | 'Assigned' | 'In Transit' | 'Maintenance';

export const FleetPage: React.FC = () => {
  const { state, setState, pushToast, tickVehicles, role } = useApp();
  const [filter, setFilter] = useState<FleetFilter>('All');

  // Smart Route Planner state
  const [originCity, setOriginCity] = useState('Hyderabad');
  const [destinationCity, setDestinationCity] = useState('Vijayawada');
  const [routeVehicleId, setRouteVehicleId] = useState('');
  const [routeResult, setRouteResult] = useState<{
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
  } | null>(null);
  const [planningRoute, setPlanningRoute] = useState(false);

  // Add vehicle form
  const [code, setCode] = useState('');
  const [type, setType] = useState('Heavy Relief Truck');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('+91 98480 55410');
  const [currentLocation, setCurrentLocation] = useState('Hyderabad');
  const [capacityKg, setCapacityKg] = useState(7000);

  if (!state) return null;

  const filteredVehicles = state.vehicles.filter((v) => {
    if (filter === 'All') return true;
    if (filter === 'In Transit') return v.status === 'Delivering';
    return v.status === filter;
  });

  const availableVehicles = state.vehicles.filter((v) => v.status === 'Available');

  const handlePlanSmartRoute = async () => {
    setPlanningRoute(true);
    try {
      const res = await api.planSmartRoute({
        originCity,
        destinationCity,
        vehicleId: routeVehicleId || availableVehicles[0]?.id,
      });
      setRouteResult(res);
      pushToast({
        title: 'Smart Route Calculated',
        message: `${res.primaryRoute.name} (~${res.primaryRoute.distanceKm} km, ${res.primaryRoute.estimatedMinutes}m)`,
        tone: 'info',
      });
    } catch (err) {
      pushToast({ title: 'Route Error', message: String(err), tone: 'error' });
    } finally {
      setPlanningRoute(false);
    }
  };

  const handleDispatchSmartRoute = async () => {
    if (role === 'Viewer') {
      pushToast({ title: 'Permission Denied', message: 'Viewer role cannot dispatch vehicles.', tone: 'warning' });
      return;
    }
    try {
      const next = await api.dispatchSmartRoute({
        originCity,
        destinationCity,
        vehicleId: routeVehicleId || availableVehicles[0]?.id,
        cargoSummary: `Priority Relief Dispatch (${originCity} -> ${destinationCity})`,
        actorRole: role,
      });
      setState(next);
      pushToast({
        title: 'Route Dispatched',
        message: `Authorized convoy dispatch from ${originCity} to ${destinationCity}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ title: 'Dispatch Failed', message: String(err), tone: 'error' });
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !driverName.trim()) return;
    try {
      const next = await api.addVehicle({
        code,
        type,
        driverName,
        driverPhone,
        currentLocation,
        capacityKg,
      });
      setState(next);
      setCode('');
      setDriverName('');
      pushToast({ title: 'Vehicle Registered', message: `${code.toUpperCase()} added to fleet.`, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Error', message: String(err), tone: 'error' });
    }
  };

  const handleVehicleStatus = async (id: string, status: VehicleStatus) => {
    try {
      const next = await api.updateVehicleStatus(id, status);
      setState(next);
      pushToast({ title: 'Vehicle Updated', message: `Fleet unit ${id} marked ${status}.`, tone: 'info' });
    } catch (err) {
      pushToast({ title: 'Error', message: String(err), tone: 'error' });
    }
  };

  const handleDeliveryStatus = async (id: string, status: DeliveryStatus) => {
    try {
      const next = await api.updateDelivery(id, status);
      setState(next);
      pushToast({ title: 'Delivery Updated', message: `Order ${id} set to ${status}.`, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Error', message: String(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Truck className="w-5 h-5 text-cyan-400" />
            Fleet GPS Tracking & Smart Route Planner
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Simulated GPS telemetry ready for real hardware integration + closure-aware emergency routing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Available', 'Assigned', 'In Transit', 'Maintenance'] as FleetFilter[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                filter === tab
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                  : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            onClick={tickVehicles}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/30"
          >
            <Navigation className="w-3.5 h-3.5" />
            Advance Simulated GPS
          </button>
        </div>
      </div>

      {/* Smart Emergency Route Planner */}
      <div className="glass-panel rounded-2xl p-5 border-cyan-500/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Route className="w-5 h-5 text-cyan-400" />
            <h3 className="text-base font-bold text-white">Smart Emergency Route Planner</h3>
          </div>
          <StatusBadge label="Avoids Blocked & Hazardous Roads" tone="info" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-slate-300 font-medium mb-1">Starting Warehouse / Hub</label>
            <select
              value={originCity}
              onChange={(e) => setOriginCity(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            >
              {['Hyderabad', 'Guntur', 'Chennai', 'Bengaluru', 'Anantapur', 'Vijayawada'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-300 font-medium mb-1">Emergency Destination</label>
            <select
              value={destinationCity}
              onChange={(e) => setDestinationCity(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            >
              {['Vijayawada', 'Chennai', 'Hyderabad', 'Anantapur', 'Bengaluru', 'Guntur'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-300 font-medium mb-1">Available Vehicle</label>
            <select
              value={routeVehicleId || availableVehicles[0]?.id || ''}
              onChange={(e) => setRouteVehicleId(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            >
              {availableVehicles.length === 0 ? (
                <option value="">No standby vehicle</option>
              ) : (
                availableVehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.code} ({v.type})</option>
                ))
              )}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              onClick={handlePlanSmartRoute}
              disabled={planningRoute}
              className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-500/35 hover:bg-cyan-500/30 transition"
            >
              {planningRoute ? 'Calculating...' : 'Calculate Route'}
            </button>
            <button
              onClick={handleDispatchSmartRoute}
              disabled={!routeResult || availableVehicles.length === 0 || role === 'Viewer'}
              className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:brightness-110 disabled:opacity-40 transition"
            >
              Dispatch
            </button>
          </div>
        </div>

        {routeResult && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-800">
            <div className="p-3 rounded-xl bg-slate-900/75 border border-cyan-500/30">
              <div className="font-semibold text-cyan-300">{routeResult.primaryRoute.name}</div>
              <div className="mt-1 text-slate-200">
                Distance: <b>{routeResult.primaryRoute.distanceKm} km</b> • Est. Time:{' '}
                <b>{routeResult.primaryRoute.estimatedMinutes} mins</b>
              </div>
              <div className="mt-1.5">
                <StatusBadge label={routeResult.primaryRoute.status} tone="success" />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
              <div className="font-semibold text-white">Alternative Route Options</div>
              {routeResult.alternativeRoutes.map((alt, i) => (
                <div key={i} className="mt-1 text-slate-300">
                  {alt.name} ({alt.distanceKm} km, ~{alt.estimatedMinutes}m) — <span className="text-slate-400">{alt.note}</span>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl bg-slate-900/75 border border-orange-500/30">
              <div className="font-semibold text-orange-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Closures / Hazards Avoided
              </div>
              {routeResult.closuresDetected.length === 0 ? (
                <p className="mt-1 text-slate-400">No simulated road closures detected along destination sector.</p>
              ) : (
                routeResult.closuresDetected.map((c) => (
                  <p key={c.id} className="mt-1 text-slate-300">
                    <b>{c.roadName}</b> [{c.status}]: {c.reason}
                  </p>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Satellite Map displaying live simulated vehicle movement & planned route */}
      <CommandMap
        state={state}
        heightClass="h-[380px]"
        highlightedRouteWaypoints={routeResult?.primaryRoute.waypoints || null}
      />

      {/* Vehicles Table + Add Vehicle Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-4">
            Fleet Roster ({filteredVehicles.length} vehicles)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">Vehicle ID / Type</th>
                  <th className="py-2 px-2">Driver</th>
                  <th className="py-2 px-2">Location (Sim GPS)</th>
                  <th className="py-2 px-2">Assigned Mission</th>
                  <th className="py-2 px-2">Status & ETA</th>
                  <th className="py-2 pl-2 text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredVehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-3">
                      <div className="font-mono-code font-bold text-cyan-300">{v.code}</div>
                      <div className="text-[11px] text-slate-400">{v.type}</div>
                    </td>
                    <td className="py-3 px-2">
                      <div className="text-white">{v.driverName}</div>
                      <div className="text-[11px] text-slate-400">{v.driverPhone}</div>
                    </td>
                    <td className="py-3 px-2">
                      <div className="text-slate-200">{v.currentLocation}</div>
                      <div className="text-[10px] font-mono-code text-slate-500">
                        {v.coordinates.lat}, {v.coordinates.lng}
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      {v.assignedDeliveryId ? (
                        <div>
                          <span className="font-mono-code text-cyan-300">{v.assignedDeliveryId}</span>
                          <div className="text-[11px] text-slate-400">{v.assignedRouteName}</div>
                        </div>
                      ) : (
                        <span className="text-slate-500">Standby</span>
                      )}
                    </td>
                    <td className="py-3 px-2">
                      <StatusBadge label={v.status} pulse={v.status === 'Delivering'} />
                      {v.etaMinutes !== null && (
                        <div className="text-[11px] text-emerald-300 mt-1">ETA ~{v.etaMinutes}m</div>
                      )}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <select
                        value={v.status}
                        onChange={(e) => handleVehicleStatus(v.id, e.target.value as VehicleStatus)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-200"
                      >
                        {(['Available', 'Assigned', 'Delivering', 'Maintenance'] as VehicleStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-4 glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-4">Add Relief Vehicle</h3>
          <form onSubmit={handleAddVehicle} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Vehicle Code *</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g., RN-TRK-18"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Vehicle Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option>Heavy Relief Truck</option>
                <option>4x4 Ambulance</option>
                <option>Rescue Boat Carrier</option>
                <option>Refrigerated Van</option>
                <option>Supply Helicopter</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Driver Name *</label>
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="e.g., Ravi Verma"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Base City</label>
                <select
                  value={currentLocation}
                  onChange={(e) => setCurrentLocation(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {['Hyderabad', 'Vijayawada', 'Chennai', 'Bengaluru', 'Anantapur'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Capacity (kg)</label>
                <input
                  type="number"
                  min={500}
                  value={capacityKg}
                  onChange={(e) => setCapacityKg(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 transition flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Register Fleet Unit
            </button>
          </form>
        </div>
      </div>

      {/* Delivery Orders Management */}
      <div className="glass-panel rounded-2xl p-5">
        <h3 className="text-base font-bold text-white mb-4">Delivery Orders & Progress Controls</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.deliveries.map((del) => (
            <div key={del.id} className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code font-bold text-cyan-300">
                  {del.id} • {del.vehicleCode}
                </span>
                <StatusBadge label={del.status} />
              </div>
              <p className="text-white font-medium">
                {del.originName} &rarr; {del.destinationName}
              </p>
              <p className="text-slate-400">Cargo: {del.cargoSummary}</p>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800">
                <span className="text-slate-300">Progress: {del.progressPercent}%</span>
                <div className="flex items-center gap-1.5">
                  {(['In Transit', 'Delayed', 'Delivered'] as DeliveryStatus[]).map((st) => (
                    <button
                      key={st}
                      onClick={() => handleDeliveryStatus(del.id, st)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition ${
                        del.status === st
                          ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                          : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
