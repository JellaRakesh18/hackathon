import React, { useState } from 'react';
import {
  CheckCircle2,
  Filter,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import {
  EmergencyStatus,
  EmergencyType,
  MissionPlan,
  SeverityLevel,
  SupplyCategory,
} from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const EMERGENCY_TYPES: EmergencyType[] = [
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

const SEVERITIES: SeverityLevel[] = ['Low', 'Medium', 'High', 'Critical'];

const SUPPLY_OPTIONS: SupplyCategory[] = [
  'Food packets',
  'Drinking water',
  'First-aid kits',
  'Medicines',
  'Blankets',
  'Clothing',
  'Rescue equipment',
];

export const EmergenciesPage: React.FC = () => {
  const { state, setState, pushToast, role } = useApp();

  const canReport = role === 'Administrator' || role === 'Emergency Operator';
  const canDispatch = role === 'Administrator' || role === 'Logistics Manager';
  const canDelete = role === 'Administrator';

  const [title, setTitle] = useState('');
  const [type, setType] = useState<EmergencyType>('Flood');
  const [location, setLocation] = useState('Vijayawada');
  const [severity, setSeverity] = useState<SeverityLevel>('Critical');
  const [peopleAffected, setPeopleAffected] = useState(250);
  const [selectedSupply, setSelectedSupply] = useState<SupplyCategory>('Drinking water');
  const [supplyQty, setSupplyQty] = useState(1000);
  const [requiredSupplies, setRequiredSupplies] = useState<Array<{ item: SupplyCategory; quantity: number }>>([
    { item: 'Food packets', quantity: 500 },
    { item: 'Drinking water', quantity: 1000 },
  ]);
  const [description, setDescription] = useState('');
  const [autoDispatch, setAutoDispatch] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authorizingId, setAuthorizingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<EmergencyStatus | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [latestPlan, setLatestPlan] = useState<MissionPlan | null>(null);

  if (!state) return null;

  const filteredEmergencies = state.emergencies.filter((em) => {
    const matchStatus = statusFilter === 'All' || em.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      em.title.toLowerCase().includes(q) ||
      em.location.toLowerCase().includes(q) ||
      em.id.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const addSupplyLine = () => {
    if (supplyQty <= 0) return;
    setRequiredSupplies((prev) => {
      const idx = prev.findIndex((p) => p.item === selectedSupply);
      if (idx >= 0) {
        const clone = [...prev];
        clone[idx] = { item: selectedSupply, quantity: clone[idx].quantity + supplyQty };
        return clone;
      }
      return [...prev, { item: selectedSupply, quantity: supplyQty }];
    });
  };

  const removeSupplyLine = (item: SupplyCategory) => {
    setRequiredSupplies((prev) => prev.filter((p) => p.item !== item));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      pushToast({ title: 'Validation Error', message: 'Enter an emergency title (3+ chars).', tone: 'warning' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createEmergency({
        title,
        type,
        location,
        severity,
        peopleAffected,
        requiredSupplies,
        description,
        autoDispatch,
      });
      setState(res.state);
      setLatestPlan(res.plan);
      setTitle('');
      setDescription('');
      pushToast({
        title: 'Emergency Logged & Swarm Triggered',
        message: `AI agents analyzed ${location} incident and generated response plan ${res.plan.id}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Submission Failed',
        message: err instanceof Error ? err.message : 'Unable to create emergency.',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, status: EmergencyStatus) => {
    try {
      const next = await api.updateEmergency(id, { status });
      setState(next);
      pushToast({ title: 'Status Updated', message: `Emergency ${id} marked ${status}.`, tone: 'info' });
    } catch (err) {
      pushToast({ title: 'Update Failed', message: String(err), tone: 'error' });
    }
  };

  const handleAuthorizeDispatch = async (id: string) => {
    setAuthorizingId(id);
    try {
      const res = await api.authorizeEmergencyDispatch(id);
      setState(res.state);
      if (res.plan) setLatestPlan(res.plan);
      pushToast({
        title: 'Dispatch Authorized',
        message: `Authorized simulated convoy dispatch for emergency ${id}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Authorization Failed',
        message: err instanceof Error ? err.message : 'Unable to authorize dispatch.',
        tone: 'error',
      });
    } finally {
      setAuthorizingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const next = await api.deleteEmergency(id);
      setState(next);
      pushToast({ title: 'Record Removed', message: `Deleted emergency ${id}.`, tone: 'info' });
    } catch (err) {
      pushToast({ title: 'Delete Failed', message: String(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Emergency Reporting Form */}
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2.5 mb-4">
            <ShieldAlert className="w-5 h-5 text-red-400" />
            <div>
              <h2 className="text-lg font-bold text-white">Report New Emergency</h2>
              <p className="text-xs text-slate-400">Triggers simulated 7-agent AI swarm response automatically</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Emergency Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Godavari Tributary Embankment Breach"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Emergency Type</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as EmergencyType)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  {EMERGENCY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Location (City/Sector)</label>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  {['Vijayawada', 'Hyderabad', 'Chennai', 'Bengaluru', 'Anantapur', 'Guntur', 'Eluru'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">People Affected</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={peopleAffected}
                  onChange={(e) => setPeopleAffected(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Required Supplies</label>
              <div className="flex gap-2">
                <select
                  value={selectedSupply}
                  onChange={(e) => setSelectedSupply(e.target.value as SupplyCategory)}
                  className="flex-1 rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {SUPPLY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={10}
                  value={supplyQty}
                  onChange={(e) => setSupplyQty(Number(e.target.value))}
                  className="w-24 rounded-xl bg-slate-950/80 border border-slate-700 px-2.5 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={addSupplyLine}
                  className="px-3 py-2 rounded-xl bg-cyan-500/20 text-cyan-200 border border-cyan-500/35 hover:bg-cyan-500/30"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {requiredSupplies.map((s) => (
                  <span
                    key={s.item}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700"
                  >
                    {s.quantity} {s.item}
                    <button type="button" onClick={() => removeSupplyLine(s.item)} className="text-red-400 hover:text-red-300">
                      &times;
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Additional Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Road conditions, shelter access, medical urgency..."
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>

            {canDispatch && (
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoDispatch}
                  onChange={(e) => setAutoDispatch(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900 text-cyan-500"
                />
                Explicitly authorize fleet dispatch immediately upon submission
              </label>
            )}
            {!canDispatch && (
              <p className="text-[11px] text-amber-300/90 bg-amber-500/10 px-2.5 py-1.5 rounded-lg border border-amber-500/20">
                AI plans require Administrator or Logistics Manager confirmation before dispatching fleet vehicles.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !canReport}
              title={canReport ? 'Log emergency and generate AI plan' : 'Requires Administrator or Emergency Operator role'}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-red-500 to-orange-600 text-white shadow-lg shadow-red-500/20 hover:brightness-110 transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {submitting ? 'Triggering AI Swarm...' : canReport ? 'Submit Emergency & Generate AI Plan' : `Reporting Locked (${role})`}
            </button>
          </form>
        </div>

        {/* Active Emergencies List + Latest Generated Plan */}
        <div className="xl:col-span-7 space-y-6">
          {latestPlan && (
            <div className="glass-panel rounded-2xl p-5 border-emerald-500/35">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-sm font-bold text-white">
                    AI Recommended Actions — {latestPlan.emergencySummary.title}
                  </h3>
                </div>
                <StatusBadge label={latestPlan.mode} tone="info" />
              </div>
              <div className="space-y-1.5 text-xs text-slate-200 mt-2">
                {latestPlan.finalResponsePlan.map((step, idx) => (
                  <p key={idx} className="p-2 rounded-lg bg-slate-900/75 border border-slate-800">
                    {step}
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-base font-bold text-white">
                Registered Emergencies ({filteredEmergencies.length} / {state.emergencies.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search emergencies..."
                    className="pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white w-40 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div className="inline-flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5 text-cyan-400" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as EmergencyStatus | 'All')}
                    aria-label="Filter registered emergencies by status"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="All">All Statuses</option>
                    {(['Active', 'Responding', 'Contained', 'Resolved'] as EmergencyStatus[]).map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <StatusBadge label="Simulated Incidents" tone="medium" />
              </div>
            </div>

            {filteredEmergencies.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-900/60 border border-dashed border-slate-700 text-center text-xs text-slate-400">
                No emergencies match your current search or status filter.
              </div>
            ) : (
            <div className="space-y-3">
              {filteredEmergencies.map((em) => (
                <div key={em.id} className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-code text-xs text-cyan-400">{em.id}</span>
                        <h4 className="text-sm font-bold text-white">{em.title}</h4>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {em.type} • {em.location} • Reported {new Date(em.reportedAt).toLocaleTimeString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label={em.severity} />
                      <StatusBadge label={em.status} pulse={em.status === 'Active'} />
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{em.description}</p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span>Operator: <b className="text-slate-200">{em.assignedOperator || 'Duty Desk'}</b></span>
                    <span>•</span>
                    <span>Assigned Unit: <b className="text-cyan-300">{em.assignedVehicleCode || 'Pending Assignment'}</b></span>
                  </div>

                  {em.timeline && em.timeline.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400 block">
                        Incident Audit Timeline
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {em.timeline.map((step) => (
                          <div
                            key={step.id}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px]"
                            title={step.notes}
                          >
                            <span className="text-emerald-300 font-medium">{step.stage}</span>
                            <span className="text-slate-500 ml-1.5">
                              {new Date(step.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-orange-400" />
                        {em.peopleAffected.toLocaleString()} affected
                      </span>
                      <span className="text-slate-400">
                        Needs: {em.requiredSupplies.map((s) => `${s.quantity} ${s.item}`).join(', ') || 'TBD'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {em.status !== 'Resolved' && !em.assignedVehicleCode && (
                        <button
                          type="button"
                          onClick={() => handleAuthorizeDispatch(em.id)}
                          disabled={!canDispatch || authorizingId === em.id}
                          title={canDispatch ? 'Human confirmation to dispatch fleet convoy' : 'Requires Administrator or Logistics Manager'}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/30 disabled:opacity-40 transition"
                        >
                          <Truck className="w-3 h-3" />
                          {authorizingId === em.id ? 'Dispatching...' : 'Authorize Dispatch'}
                        </button>
                      )}
                      <select
                        value={em.status}
                        disabled={!canReport}
                        onChange={(e) => handleStatusChange(em.id, e.target.value as EmergencyStatus)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-200 disabled:opacity-50"
                      >
                        {(['Active', 'Responding', 'Contained', 'Resolved'] as EmergencyStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      {confirmDeleteId === em.id ? (
                        <div className="inline-flex items-center gap-1 bg-red-500/15 border border-red-500/40 rounded-lg px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              void handleDelete(em.id);
                              setConfirmDeleteId(null);
                            }}
                            className="text-[11px] font-semibold text-red-300 hover:text-red-200"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] text-slate-400 hover:text-white ml-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(em.id)}
                          disabled={!canDelete}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 transition"
                          title={canDelete ? 'Delete emergency record' : 'Administrator role required to delete'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
