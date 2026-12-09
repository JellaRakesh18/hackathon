import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Building2,
  ClipboardList,
  Compass,
  Database,
  Menu,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { NavPage, useApp } from '../context/AppContext';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }>; badgeKey?: string }> = [
  { id: 'dashboard', label: 'Command Dashboard', icon: Activity },
  { id: 'agents', label: 'AI Agent Swarm', icon: Bot },
  { id: 'planner', label: 'AI Mission Planner', icon: Sparkles },
  { id: 'emergencies', label: 'Emergencies', icon: ShieldAlert, badgeKey: 'emergencies' },
  { id: 'inventory', label: 'Supply Inventory', icon: Boxes, badgeKey: 'lowStock' },
  { id: 'suppliers', label: 'Suppliers', icon: Building2 },
  { id: 'fleet', label: 'Fleet & Vehicles', icon: Truck },
  { id: 'requests', label: 'Relief Requests', icon: ClipboardList, badgeKey: 'pendingRequests' },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'notifications', label: 'Notification Centre', icon: Bell, badgeKey: 'unreadAlerts' },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activePage,
    setActivePage,
    liveTickerEnabled,
    setLiveTickerEnabled,
    resetDemoData,
    tickVehicles,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [supaInfo, setSupaInfo] = useState<{ configured: boolean; projectRef: string | null; writeEnabled: boolean } | null>(null);

  useEffect(() => {
    fetch('/api/supabase/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setSupaInfo(data);
      })
      .catch(() => {});
  }, []);

  const getBadgeCount = (key?: string): number => {
    if (!state || !key) return 0;
    if (key === 'emergencies') {
      return state.emergencies.filter((e) => e.status === 'Active' || e.status === 'Responding').length;
    }
    if (key === 'lowStock') {
      return state.inventory.filter((i) => i.status !== 'Optimal').length;
    }
    if (key === 'pendingRequests') {
      return state.reliefRequests.filter((r) => r.status === 'Pending').length;
    }
    if (key === 'unreadAlerts') {
      return state.notifications.filter((n) => !n.read).length;
    }
    return 0;
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-cyan-500/15">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
            <Compass className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">RescueNet AI</h1>
            <p className="text-[11px] text-cyan-300/80 font-medium">PS-02 Logistics Swarm</p>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-slate-400 leading-relaxed">
          When Every Second Matters, AI Coordinates Every Move.
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          const count = getBadgeCount(item.badgeKey);
          return (
            <button
              key={item.id}
              onClick={() => {
                setActivePage(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? 'bg-gradient-to-r from-cyan-500/20 to-blue-600/20 text-cyan-200 border border-cyan-400/35 shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                {item.label}
              </span>
              {count > 0 && (
                <span
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${
                    item.badgeKey === 'unreadAlerts' || item.badgeKey === 'emergencies'
                      ? 'bg-red-500/25 text-red-300 border border-red-500/40'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-cyan-500/15 space-y-2 bg-slate-950/40">
        {supaInfo?.configured && (
          <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-200 flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">
              Supabase: <b>{supaInfo.projectRef}</b> ({supaInfo.writeEnabled ? 'R/W' : 'Read'})
            </span>
          </div>
        )}
        <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200/90 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>Simulation Mode: Fictional Indian corridor demo dataset.</span>
        </div>
        <button
          onClick={resetDemoData}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700 transition"
        >
          <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
          Reset Demo Dataset
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#060b16] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 bg-[#080f20]/95 border-r border-cyan-500/15 z-30">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-xs bg-[#080f20] border-r border-cyan-500/20 h-full z-10">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white bg-slate-800/60"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {navContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-68 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 backdrop-blur-md bg-[#060b16]/85 border-b border-cyan-500/15 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-200"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Emergency Operations Centre
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Autonomous Emergency Response & Supply Chain Logistics Swarm (Simulated Environment)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLiveTickerEnabled(!liveTickerEnabled)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                liveTickerEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-slate-800/80 text-slate-400 border-slate-700'
              }`}
              title="Toggle simulated GPS vehicle movement ticker"
            >
              {liveTickerEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {liveTickerEnabled ? 'Sim Telemetry: Live' : 'Sim Telemetry: Paused'}
            </button>

            <button
              onClick={tickVehicles}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-cyan-500/15 text-cyan-200 border border-cyan-500/30 hover:bg-cyan-500/25 transition"
            >
              Step Fleet GPS
            </button>

            <button
              onClick={() => setActivePage('planner')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/20 hover:brightness-110 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Run AI Planner
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
