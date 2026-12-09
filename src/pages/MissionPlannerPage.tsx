import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Navigation,
  Package,
  Play,
  ShieldCheck,
  Sparkles,
  Truck,
  Warehouse,
} from 'lucide-react';
import { MissionPlan } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { TRANSLATIONS } from '../i18n/translations';
import { api } from '../services/api';

const PRESET_PROMPTS = [
  {
    label: 'Vijayawada Flood Demo (500 People)',
    text: 'A flood emergency has occurred in Vijayawada. 500 people need 1000 food packets, 2000 drinking water bottles, 100 first-aid kits, and 200 blankets.',
  },
  {
    label: 'Chennai Cyclone Surge (320 People)',
    text: 'A severe cyclone storm surge has impacted coastal wards in Chennai. 320 people require rescue equipment, 800 food packets, and 150 blankets.',
  },
  {
    label: 'Anantapur Heatwave Medical (200 People)',
    text: 'Critical medical emergency and dehydration cluster in Anantapur. 200 residents need 1000 drinking water bottles and 250 medicines.',
  },
];

export const MissionPlannerPage: React.FC = () => {
  const { state, setState, pushToast, role, language } = useApp();
  const [prompt, setPrompt] = useState(PRESET_PROMPTS[0].text);
  const [autoDispatch, setAutoDispatch] = useState(false);
  const [running, setRunning] = useState(false);
  const [plan, setPlan] = useState<MissionPlan | null>(state?.lastSimulationPlan || null);
  const t = TRANSLATIONS[language];

  const canDispatch = role === 'Administrator' || role === 'Logistics Manager';

  const handleAuthorizeDispatch = async () => {
    if (!canDispatch) {
      pushToast({
        title: 'Authorization Required',
        message: 'Fleet dispatch requires Administrator or Logistics Manager approval.',
        tone: 'warning',
      });
      return;
    }
    setRunning(true);
    try {
      const res = await api.runSwarmSimulation({ prompt, autoDispatch: true });
      await api.logAudit({
        actorRole: role,
        action: 'MISSION_PLAN_APPROVED',
        target: res.plan.id,
        details: `Authorized AI dispatch for ${res.plan.emergencySummary.location}.`,
      });
      setState(res.state);
      setPlan(res.plan);
      pushToast({
        title: 'Human Approval Recorded & Dispatched',
        message: `${role} authorized fleet dispatch for ${res.plan.emergencySummary.location}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ title: 'Approval Failed', message: String(err), tone: 'error' });
    } finally {
      setRunning(false);
    }
  };

  const handleRunSimulation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim() || prompt.trim().length < 8) {
      pushToast({
        title: 'Input Required',
        message: 'Describe the emergency scenario (at least 8 characters).',
        tone: 'warning',
      });
      return;
    }

    setRunning(true);
    try {
      const res = await api.runSwarmSimulation({ prompt, autoDispatch });
      setState(res.state);
      setPlan(res.plan);
      pushToast({
        title: 'AI Mission Plan Ready',
        message: `${res.plan.mode} completed for ${res.plan.emergencySummary.location}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Simulation Error',
        message: err instanceof Error ? err.message : 'Failed to run simulation.',
        tone: 'error',
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Input Console */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6 border-cyan-500/25">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">AI Mission Planner</h2>
              <p className="text-xs text-slate-400">
                Natural-language emergency parser & 7-agent logistics simulator (Rule-Based Swarm fallback active when external LLM keys are not configured)
              </p>
            </div>
          </div>
          <StatusBadge label="Simulated Logistics Engine" tone="medium" />
        </div>

        <form onSubmit={handleRunSimulation} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Load Scenario Preset:</span>
            {PRESET_PROMPTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setPrompt(preset.text)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-900/80 hover:bg-cyan-500/20 text-cyan-200 border border-slate-700 hover:border-cyan-500/40 transition"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Describe the emergency (location, disaster type, affected population, required supplies)..."
            className="w-full rounded-xl bg-slate-950/80 border border-slate-700 focus:border-cyan-400 focus:outline-none px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoDispatch}
                onChange={(e) => setAutoDispatch(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
              />
              Auto-dispatch available vehicles & deduct allocated stock in simulation state
            </label>

            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/25 hover:brightness-110 transition disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              {running ? 'Running AI Emergency Simulation...' : 'Run AI Emergency Simulation'}
            </button>
          </div>
        </form>
      </div>

      {/* Structured 8-Section Result */}
      {plan && (
        <div className="space-y-5">
          {/* Disclaimer Banner */}
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <b>Simulation & Verification Notice ({plan.mode}):</b> Generated at{' '}
              {new Date(plan.generatedAt).toLocaleString()}. Weather advisories, stock allocations, and road corridor estimates are simulated. Never treat unverified simulated routes as live cleared roads without ground confirmation.
            </div>
          </div>

          {/* 1. Emergency Summary */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-bold text-white">1. Emergency Summary</h3>
              <StatusBadge label={plan.emergencySummary.severity} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <span className="text-slate-400 block">Mission Title</span>
                <span className="text-white font-semibold mt-1 block">{plan.emergencySummary.title}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <span className="text-slate-400 block">Disaster Type & City</span>
                <span className="text-cyan-300 font-semibold mt-1 block">
                  {plan.emergencySummary.type} • {plan.emergencySummary.location}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <span className="text-slate-400 block">Estimated People Affected</span>
                <span className="text-orange-300 font-bold text-base mt-0.5 block">
                  {plan.emergencySummary.peopleAffected.toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <span className="text-slate-400 block">Simulated Weather Advisory</span>
                <span className="text-slate-200 mt-1 block">{plan.emergencySummary.weatherAdvisory}</span>
              </div>
            </div>
          </div>

          {/* 2. Required Resources & 3. Recommended Suppliers */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Package className="w-4 h-4 text-cyan-400" />
                <h3 className="text-base font-bold text-white">2. Required Resources</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3">Supply Category</th>
                      <th className="py-2 px-2">Requested</th>
                      <th className="py-2 px-2">Available</th>
                      <th className="py-2 px-2">Allocated</th>
                      <th className="py-2 pl-2">Priority</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {plan.requiredResources.map((r) => (
                      <tr key={r.item}>
                        <td className="py-2.5 pr-3 font-medium text-white">{r.item}</td>
                        <td className="py-2.5 px-2 text-slate-300">{r.requestedQty.toLocaleString()}</td>
                        <td className="py-2.5 px-2 text-slate-300">{r.availableQty.toLocaleString()}</td>
                        <td className="py-2.5 px-2">
                          <span className="text-emerald-300 font-semibold">{r.allocatedQty.toLocaleString()}</span>
                          {r.shortfallQty > 0 && (
                            <span className="text-red-400 ml-1">(-{r.shortfallQty})</span>
                          )}
                        </td>
                        <td className="py-2.5 pl-2">
                          <StatusBadge label={r.priority} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Warehouse className="w-4 h-4 text-cyan-400" />
                <h3 className="text-base font-bold text-white">3. Recommended Suppliers</h3>
              </div>
              <div className="space-y-2.5">
                {plan.recommendedSuppliers.map((sup) => (
                  <div key={sup.supplierId} className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{sup.supplierName}</span>
                      <span className="text-cyan-300 font-mono-code">
                        {sup.distanceKm} km • Lead {sup.leadTimeHours}h
                      </span>
                    </div>
                    <p className="text-slate-400 mt-1">Hub: {sup.location}</p>
                    <p className="text-emerald-300 mt-1">Allocation: {sup.itemsSupplied}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Vehicle Allocation & 5. Route Recommendations */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Truck className="w-4 h-4 text-cyan-400" />
                <h3 className="text-base font-bold text-white">4. Vehicle Allocation</h3>
              </div>
              <div className="space-y-2.5">
                {plan.vehicleAllocation.map((v) => (
                  <div key={v.vehicleId} className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-300">
                        {v.vehicleCode} • {v.vehicleType}
                      </span>
                      <StatusBadge label={`ETA ~${v.etaMinutes}m (Sim)`} tone="info" />
                    </div>
                    <p className="text-slate-300 mt-1">
                      Driver: {v.driverName} • Route: {v.origin} &rarr; {v.destination}
                    </p>
                    <p className="text-slate-400 mt-1">Cargo: {v.assignedCargo}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Navigation className="w-4 h-4 text-cyan-400" />
                <h3 className="text-base font-bold text-white">5. Route Recommendations (Simulated)</h3>
              </div>
              <div className="space-y-2.5">
                {plan.routeRecommendations.map((route, i) => (
                  <div key={i} className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{route.routeName}</span>
                      <StatusBadge label={`${route.riskLevel} Risk`} />
                    </div>
                    <p className="text-slate-300">
                      Distance: {route.distanceKm} km • Est. Drive Time: {route.estimatedMinutes} mins
                    </p>
                    <p className="text-slate-400">{route.advisory}</p>
                    {route.alternativeRoute && (
                      <p className="text-cyan-300">Alternative: {route.alternativeRoute}</p>
                    )}
                    <p className="text-[11px] text-amber-300/90 bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20">
                      {route.verificationNote}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 6. Estimated Delivery Schedule & 7. Agent Decision Log */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Clock className="w-4 h-4 text-cyan-400" />
                <h3 className="text-base font-bold text-white">6. Estimated Delivery Schedule</h3>
              </div>
              <div className="space-y-2.5">
                {plan.estimatedDeliverySchedule.map((item, i) => (
                  <div key={i} className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{item.wave}</span>
                      <span className="font-mono-code text-cyan-300">{item.etaWindow}</span>
                    </div>
                    <p className="text-slate-300 mt-1">Unit: {item.assignedUnit}</p>
                    <p className="text-slate-400 mt-0.5">Payload: {item.deliverables}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-base font-bold text-white">7. Agent Decision Log &amp; Reasoning</h3>
                </div>
                <StatusBadge label={plan.mode} tone="info" />
              </div>
              {plan.deduplicationNote && (
                <div className="mb-2.5 px-3 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-[11px] text-cyan-200">
                  {plan.deduplicationNote}
                </div>
              )}
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
                {plan.agentExecutionTraces && plan.agentExecutionTraces.length > 0
                  ? plan.agentExecutionTraces.map((tr) => (
                      <div key={tr.agentId} className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-cyan-300">
                            Step {tr.stepNumber}: {tr.agentName}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge label={tr.executionStatus} />
                            <span className="text-[10px] font-mono-code text-slate-500">{tr.durationMs}ms</span>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          <b>Input:</b> {tr.inputSummary}
                        </p>
                        <p className="text-slate-200">
                          <b>Output:</b> {tr.outputSummary}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          <b>Reasoning:</b> {tr.reasoning}
                        </p>
                        <p className="text-[10px] text-amber-300/80">Engine: {tr.engineMode}</p>
                      </div>
                    ))
                  : plan.agentDecisionLog.map((log) => (
                      <div key={log.id} className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-cyan-300">{log.agentName}</span>
                          <span className="text-[10px] text-slate-500">{log.phase}</span>
                        </div>
                        <p className="text-slate-300 mt-1">{log.message}</p>
                      </div>
                    ))}
              </div>
            </div>
          </div>

          {/* 8. Final Response Plan */}
          <div className="glass-panel rounded-2xl p-5 border-emerald-500/30 bg-gradient-to-r from-slate-900/90 via-emerald-950/15 to-slate-900/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white">8. Final Response Plan & Human Approval Gate</h3>
              </div>
              {(!plan.dispatchedDeliveryIds || plan.dispatchedDeliveryIds.length === 0) ? (
                <button
                  onClick={handleAuthorizeDispatch}
                  disabled={running || !canDispatch}
                  title={canDispatch ? 'Authorize simulated convoy dispatch' : 'Requires Administrator or Logistics Manager role'}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/20 hover:brightness-110 disabled:opacity-40 transition"
                >
                  {canDispatch
                    ? `Authorize & Dispatch Fleet (${role})`
                    : `Dispatch Locked (${role})`}
                </button>
              ) : (
                <StatusBadge
                  label={`Approved & Dispatched (${plan.dispatchedDeliveryIds.join(', ')})`}
                  tone="success"
                />
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {plan.finalResponsePlan.map((step, i) => (
                <div key={i} className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-200 leading-relaxed">
                  {step}
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-cyan-500/25 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-cyan-300">
                  Draft Multilingual Public Alert ({t.langLabel}) — Requires Operator Approval
                </span>
                <StatusBadge label="Not Sent Automatically" tone="medium" />
              </div>
              <p className="text-slate-200">{t.alerts.evacuationTemplate}</p>
              <p className="text-slate-400">{t.alerts.dispatchTemplate}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
