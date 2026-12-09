import React, { useState } from 'react';
import { Check, ClipboardList, Plus, Truck, X } from 'lucide-react';
import { SeverityLevel, SupplyCategory } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const SUPPLIES: SupplyCategory[] = [
  'Food packets',
  'Drinking water',
  'First-aid kits',
  'Medicines',
  'Blankets',
  'Clothing',
  'Rescue equipment',
];

export const ReliefRequestsPage: React.FC = () => {
  const { state, setState, pushToast } = useApp();

  const [campName, setCampName] = useState('');
  const [location, setLocation] = useState('Vijayawada');
  const [supplyItem, setSupplyItem] = useState<SupplyCategory>('Food packets');
  const [quantity, setQuantity] = useState(500);
  const [priority, setPriority] = useState<SeverityLevel>('Critical');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('+91 866 245 9911');
  const [notes, setNotes] = useState('');
  const [selectedVehicleMap, setSelectedVehicleMap] = useState<Record<string, string>>({});

  if (!state) return null;

  const availableVehicles = state.vehicles.filter((v) => v.status === 'Available');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campName.trim()) return;
    try {
      const next = await api.createReliefRequest({
        campName,
        location,
        requiredSupplies: [{ item: supplyItem, quantity }],
        priority,
        contactName,
        contactPhone,
        notes,
      });
      setState(next);
      setCampName('');
      setContactName('');
      setNotes('');
      pushToast({
        title: 'Relief Request Submitted',
        message: `${campName} request added to command queue.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ title: 'Submission Failed', message: String(err), tone: 'error' });
    }
  };

  const handleAction = async (id: string, status: 'Approved' | 'Rejected' | 'Assigned', vehicleId?: string) => {
    try {
      const next = await api.updateReliefRequest(id, status, vehicleId);
      setState(next);
      pushToast({
        title: `Request ${status}`,
        message:
          status === 'Assigned'
            ? `Vehicle assigned and simulated delivery order created for ${id}.`
            : `Relief request ${id} marked ${status}.`,
        tone: status === 'Rejected' ? 'warning' : 'success',
      });
    } catch (err) {
      pushToast({ title: 'Action Failed', message: String(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Submit Camp Request */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <ClipboardList className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-lg font-bold text-white">Submit Camp Relief Request</h2>
              <p className="text-xs text-slate-400">For shelters & affected communities</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Camp Name *</label>
              <input
                type="text"
                required
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                placeholder="e.g., Patamata High School Shelter"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">City / Zone</label>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {['Vijayawada', 'Hyderabad', 'Chennai', 'Bengaluru', 'Anantapur', 'Guntur'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as SeverityLevel)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Required Supply</label>
                <select
                  value={supplyItem}
                  onChange={(e) => setSupplyItem(e.target.value as SupplyCategory)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {SUPPLIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Quantity</label>
                <input
                  type="number"
                  min={10}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Contact Officer</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Officer name"
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Contact Phone *</label>
                <input
                  type="text"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Access instructions, camp population..."
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 transition flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Submit Relief Request
            </button>
          </form>
        </div>

        {/* Admin Queue */}
        <div className="xl:col-span-8 glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-white">
              Relief Camp Queue ({state.reliefRequests.length})
            </h3>
            <StatusBadge label={`${availableVehicles.length} Standby Vehicles`} tone="info" />
          </div>

          <div className="space-y-3">
            {state.reliefRequests.map((req) => (
              <div key={req.id} className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code text-cyan-400">{req.id}</span>
                      <h4 className="text-sm font-bold text-white">{req.campName}</h4>
                    </div>
                    <p className="text-slate-400 mt-0.5">
                      {req.location} • Contact: {req.contactName} ({req.contactPhone})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={req.priority} />
                    <StatusBadge label={req.status} />
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 text-slate-200">
                  Requested Supplies:{' '}
                  <b className="text-cyan-300">
                    {req.requiredSupplies.map((s) => `${s.quantity.toLocaleString()} ${s.item}`).join(' • ')}
                  </b>
                  {req.notes && <p className="text-slate-400 mt-1">{req.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAction(req.id, 'Approved')}
                      disabled={req.status === 'Approved' || req.status === 'Assigned' || req.status === 'Fulfilled'}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => handleAction(req.id, 'Rejected')}
                      disabled={req.status === 'Rejected' || req.status === 'Fulfilled'}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/15 text-red-300 border border-red-500/35 hover:bg-red-500/25 disabled:opacity-40"
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>

                  {req.status !== 'Rejected' && req.status !== 'Fulfilled' && (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedVehicleMap[req.id] || availableVehicles[0]?.id || ''}
                        onChange={(e) =>
                          setSelectedVehicleMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-200"
                      >
                        {availableVehicles.length === 0 ? (
                          <option value="">No standby vehicle</option>
                        ) : (
                          availableVehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.code} ({v.currentLocation})
                            </option>
                          ))
                        )}
                      </select>
                      <button
                        onClick={() =>
                          handleAction(
                            req.id,
                            'Assigned',
                            selectedVehicleMap[req.id] || availableVehicles[0]?.id
                          )
                        }
                        disabled={availableVehicles.length === 0 || req.status === 'Assigned'}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-500/35 hover:bg-cyan-500/30 disabled:opacity-40"
                      >
                        <Truck className="w-3.5 h-3.5" /> Assign & Dispatch
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
