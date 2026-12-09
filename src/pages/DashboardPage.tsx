import React, { useState } from 'react';
import {
  AlertOctagon,
  Bot,
  Boxes,
  CheckCircle2,
  ClipboardList,
  CloudRain,
  PlayCircle,
  ShieldAlert,
  Truck,
  Wind,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { CommandMap } from '../components/CommandMap';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

export const DashboardPage: React.FC = () => {
  const { state, setState, setActivePage, pushToast } = useApp();
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [runningDemo, setRunningDemo] = useState(false);

  if (!state) return null;

  const activeEmergenciesCount = state.emergencies.filter((e) => e.status !== 'Resolved').length;
  const totalSupplyUnits = state.inventory.reduce((sum, i) => sum + i.quantity, 0);
  const activeVehiclesCount = state.vehicles.filter(
    (v) => v.status === 'Delivering' || v.status === 'Assigned'
  ).length;
  const pendingRequestsCount = state.reliefRequests.filter((r) => r.status === 'Pending').length;
  const successfulDeliveriesCount = state.deliveries.filter((d) => d.status === 'Delivered').length;
  const activeAgentsCount = state.agents.filter((a) => a.status !== 'Idle').length;

  const kpis = [
    {
      label: 'Total Active Emergencies',
      value: activeEmergenciesCount,
      sub: `${state.emergencies.filter((e) => e.severity === 'Critical').length} critical severity`,
      icon: ShieldAlert,
      accent: 'from-red-500/20 to-orange-500/10 border-red-500/30 text-red-400',
      page: 'emergencies' as const,
    },
    {
      label: 'Available Relief Supplies',
      value: totalSupplyUnits.toLocaleString(),
      sub: `${state.inventory.filter((i) => i.status !== 'Optimal').length} SKUs need restock`,
      icon: Boxes,
      accent: 'from-cyan-500/20 to-blue-500/10 border-cyan-500/30 text-cyan-400',
      page: 'inventory' as const,
    },
    {
      label: 'Active Delivery Vehicles',
      value: `${activeVehiclesCount} / ${state.vehicles.length}`,
      sub: `${state.vehicles.filter((v) => v.status === 'Available').length} ready on standby`,
      icon: Truck,
      accent: 'from-blue-500/20 to-indigo-500/10 border-blue-500/30 text-blue-400',
      page: 'fleet' as const,
    },
    {
      label: 'Pending Relief Requests',
      value: pendingRequestsCount,
      sub: `${state.reliefRequests.length} total camp requests`,
      icon: ClipboardList,
      accent: 'from-amber-500/20 to-orange-500/10 border-amber-500/30 text-amber-400',
      page: 'requests' as const,
    },
    {
      label: 'Successful Deliveries',
      value: successfulDeliveriesCount,
      sub: `${state.deliveries.filter((d) => d.status !== 'Delivered').length} active in pipeline`,
      icon: CheckCircle2,
      accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/30 text-emerald-400',
      page: 'fleet' as const,
    },
    {
      label: 'AI Agents Currently Working',
      value: `${activeAgentsCount} / ${state.agents.length}`,
      sub: 'Multi-agent swarm aligned',
      icon: Bot,
      accent: 'from-purple-500/20 to-cyan-500/10 border-purple-500/30 text-purple-300',
      page: 'agents' as const,
    },
  ];

  const categoryChartData = Array.from(
    state.inventory.reduce((map, item) => {
      map.set(item.category, (map.get(item.category) || 0) + item.quantity);
      return map;
    }, new Map<string, number>())
  ).map(([category, quantity]) => ({
    category: category.replace(' packets', '').replace(' equipment', ''),
    quantity,
  }));

  const handleLaunchVijayawadaDemo = async () => {
    setRunningDemo(true);
    try {
      const res = await api.runSwarmSimulation({ scenario: 'vijayawada-demo', autoDispatch: false });
      setState(res.state);
      setFocusCoords({ lat: 16.5062, lng: 80.648, zoom: 8 });
      pushToast({
        title: 'Vijayawada Swarm Demo Executed',
        message: 'All 7 AI agents analyzed the scenario & prepared a consensus plan (awaiting human dispatch approval).',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Simulation Failed',
        message: err instanceof Error ? err.message : 'Unable to execute simulation.',
        tone: 'error',
      });
    } finally {
      setRunningDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-cyan-500/25">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Command Overview — South India Logistics Swarm
            </h2>
            <StatusBadge label="Simulated Demonstration Data" tone="medium" />
          </div>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Coordinating emergencies, warehouses, and autonomous AI logistics across Hyderabad, Vijayawada, Chennai, Bengaluru, and Anantapur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleLaunchVijayawadaDemo}
            disabled={runningDemo}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-orange-500 to-red-600 text-white shadow-lg shadow-red-500/20 hover:brightness-110 transition disabled:opacity-60"
          >
            <PlayCircle className="w-4 h-4" />
            {runningDemo ? 'Running 7-Agent Swarm...' : 'Trigger Vijayawada Flood Demo'}
          </button>
          <button
            onClick={() => setActivePage('emergencies')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border border-cyan-500/30 transition"
          >
            <AlertOctagon className="w-4 h-4 text-red-400" />
            Report Emergency
          </button>
        </div>
      </div>

      {/* 6 Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => setActivePage(kpi.page)}
              className="glass-panel glass-panel-hover rounded-2xl p-4 text-left flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 leading-snug">{kpi.label}</span>
                <div className={`p-2 rounded-xl bg-gradient-to-br border ${kpi.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <div className="text-2xl font-bold text-white tracking-tight">{kpi.value}</div>
                <div className="text-[11px] text-slate-400 mt-1">{kpi.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* City Focus Pills + Interactive Map */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Quick Focus Sector:</span>
          {[
            { name: 'Vijayawada (Flood Zone)', lat: 16.5062, lng: 80.648, zoom: 10 },
            { name: 'Hyderabad (Supply Hub)', lat: 17.385, lng: 78.4867, zoom: 10 },
            { name: 'Chennai (Cyclone Watch)', lat: 13.0827, lng: 80.2707, zoom: 10 },
            { name: 'Bengaluru (Aero-Med)', lat: 12.9716, lng: 77.5946, zoom: 10 },
            { name: 'Anantapur (Shelter Hub)', lat: 14.6819, lng: 77.6006, zoom: 10 },
          ].map((city) => (
            <button
              key={city.name}
              onClick={() => setFocusCoords({ lat: city.lat, lng: city.lng, zoom: city.zoom })}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-900/80 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-200 border border-slate-700/80 hover:border-cyan-500/40 transition"
            >
              {city.name}
            </button>
          ))}
        </div>

        <CommandMap state={state} focusCoords={focusCoords} />
      </div>

      {/* Middle Grid: Active Convoys + Simulated Weather Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Active Deliveries */}
        <div className="xl:col-span-2 glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-white">Active Delivery Corridors (Simulated)</h3>
              <p className="text-xs text-slate-400">Real-time simulated convoy progression & route advisories</p>
            </div>
            <button
              onClick={() => setActivePage('fleet')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Open Fleet Control &rarr;
            </button>
          </div>

          <div className="space-y-3">
            {state.deliveries.slice(0, 4).map((del) => (
              <div
                key={del.id}
                className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 hover:border-cyan-500/30 transition"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-xs font-semibold text-cyan-300">{del.id}</span>
                    <span className="text-xs font-medium text-white">
                      {del.originName} &rarr; {del.destinationName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={del.routeStatus} />
                    <StatusBadge label={del.status} pulse={del.status === 'In Transit'} />
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Unit: <b className="text-slate-200">{del.vehicleCode}</b> • Cargo: {del.cargoSummary}
                  </span>
                  <span>{del.status === 'Delivered' ? 'Arrived' : `ETA ${del.etaMinutes} mins (Sim)`}</span>
                </div>

                <div className="mt-2.5 w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      del.status === 'Delivered' ? 'bg-emerald-500' : 'bg-gradient-to-r from-cyan-400 to-blue-500'
                    }`}
                    style={{ width: `${del.progressPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Simulated Weather Intelligence */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CloudRain className="w-4 h-4 text-cyan-400" />
              <h3 className="text-base font-semibold text-white">Weather Risk Feed (Simulated)</h3>
            </div>
            <StatusBadge label="Simulated" tone="medium" />
          </div>

          <div className="space-y-2.5 flex-1">
            {state.weatherReports.map((w) => (
              <div key={w.city} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{w.city}</span>
                  <StatusBadge label={`${w.floodRisk} Risk`} />
                </div>
                <p className="text-xs text-cyan-200/90 mt-1">{w.condition}</p>
                <div className="mt-1.5 flex items-center gap-4 text-[11px] text-slate-400">
                  <span>Rain: {w.rainfallMmHr} mm/hr</span>
                  <span className="flex items-center gap-1">
                    <Wind className="w-3 h-3" /> {w.windKmh} km/h
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Supply Stock Chart + Recent Swarm Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-white">Regional Stock Availability by Category</h3>
              <p className="text-xs text-slate-400">Combined simulated inventory across all depots</p>
            </div>
            <button
              onClick={() => setActivePage('analytics')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Full Analytics &rarr;
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: 'rgba(56,189,248,0.35)',
                    borderRadius: '10px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="quantity" fill="#06b6d4" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-white">AI Swarm Consensus Timeline</h3>
              <p className="text-xs text-slate-400">Latest autonomous agent coordination actions</p>
            </div>
            <button
              onClick={() => setActivePage('agents')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Agent Control Centre &rarr;
            </button>
          </div>
          <div className="space-y-2.5 overflow-y-auto max-h-64 pr-1">
            {state.agentTimeline.slice(0, 6).map((ev) => (
              <div key={ev.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800/90">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-cyan-300">{ev.agentName}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{ev.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
