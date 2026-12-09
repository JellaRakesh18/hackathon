import React, { useState } from 'react';
import { Navigation, Plus, Truck } from 'lucide-react';
import { DeliveryStatus, VehicleStatus } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { CommandMap } from '../components/CommandMap';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

type FleetFilter = 'All' | 'Available' | 'Assigned' | 'Delivering';

export const FleetPage: React.FC = () => {
  const { state, setState, pushToast, tickVehicles } = useApp();
  const [filter, setFilter] = useState<FleetFilter>('All');

  // Add vehicle form
  const [code, setCode] = useState('');
  const [type, setType] = useState('Heavy Relief Truck');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('+91 98480 55410');
  const [currentLocation, setCurrentLocation] = useState('Hyderabad');
  const [capacityKg, setCapacityKg] = useState(7000);

  if (!state) return null;

  const filteredVehicles = state.vehicles.filter((v) =>
    filter === 'All' ? true : v.status === filter
  );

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
            Vehicle & Fleet Tracking (Simulated GPS)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Animated simulated convoy positions along South India relief corridors
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Available', 'Assigned', 'Delivering'] as FleetFilter[]).map((tab) => (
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

      {/* Map displaying live simulated vehicle movement */}
      <CommandMap state={state} heightClass="h-[380px]" />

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
                  <th className="py-2 px-2">Assigned Delivery</th>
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
