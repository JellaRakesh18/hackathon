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
  CloudLightning,
  Compass,
  Database,
  FlaskConical,
  Globe,
  Layers3,
  LogOut,
  Map as MapIcon,
  Menu,
  Pause,
  Play,
  RadioTower,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  Truck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { LanguageCode } from '../../shared/types';
import { NavPage, useApp } from '../context/AppContext';
import { TRANSLATIONS } from '../i18n/translations';
import { api } from '../services/api';

const NAV_ITEMS: Array<{
  id: NavPage;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: string;
}> = [
  { id: 'dashboard', icon: Activity },
  { id: 'map', icon: MapIcon },
  { id: 'planner', icon: Sparkles },
  { id: 'agents', icon: Bot },
  { id: 'emergencies', icon: ShieldAlert, badgeKey: 'emergencies' },
  { id: 'sos', icon: RadioTower, badgeKey: 'sos' },
  { id: 'fleet', icon: Truck },
  { id: 'inventory', icon: Boxes, badgeKey: 'lowStock' },
  { id: 'suppliers', icon: Building2 },
  { id: 'requests', icon: ClipboardList, badgeKey: 'pendingRequests' },
  { id: 'risk', icon: CloudLightning },
  { id: 'simulation', icon: FlaskConical },
  { id: 'analytics', icon: BarChart3 },
  { id: 'notifications', icon: Bell, badgeKey: 'unreadAlerts' },
  { id: 'twin', icon: Layers3 },
  { id: 'users', icon: Users },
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
    role,
    sessionUser,
    signOut,
    language,
    setLanguage,
    isOnline,
    isCachedOffline,
    lastSyncedAt,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [supaInfo, setSupaInfo] = useState<{
    configured: boolean;
    projectRef: string | null;
    writeEnabled: boolean;
  } | null>(null);

  const t = TRANSLATIONS[language];

  useEffect(() => {
    if (!sessionUser) return;
    api
      .getSupabaseStatus()
      .then((data) => {
        if (data) setSupaInfo(data);
      })
      .catch(() => {});
  }, [sessionUser]);

  const getBadgeCount = (key?: string): number => {
    if (!state || !key) return 0;
    if (key === 'emergencies') {
      return state.emergencies.filter((e) => e.status === 'Active' || e.status === 'Responding').length;
    }
    if (key === 'sos') {
      return (state.sosReports || []).filter((s) => s.status === 'Submitted' || s.status === 'Under Review').length;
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
      <div className="p-4 border-b border-cyan-500/15">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
            <Compass className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">RescueNet AI</h1>
            <p className="text-[11px] text-cyan-300/80 font-medium">PS-02 Logistics Swarm</p>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] text-slate-400 leading-relaxed">{t.subtitle}</p>
      </div>

      <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {NAV_ITEMS.filter((item) => item.id !== 'users' || role === 'Administrator').map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          const count = getBadgeCount(item.badgeKey);
          const label = t.nav[item.id] || item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActivePage(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-all ${
                active
                  ? 'bg-gradient-to-r from-cyan-500/20 to-blue-600/20 text-cyan-200 border border-cyan-400/35 shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span className="truncate">{label}</span>
              </span>
              {count > 0 && (
                <span
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${
                    item.badgeKey === 'unreadAlerts' ||
                    item.badgeKey === 'emergencies' ||
                    item.badgeKey === 'sos'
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
          <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-200 flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">
              Supabase: <b>{supaInfo.projectRef}</b>
            </span>
          </div>
        )}
        <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200/90 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>Simulation Mode: Fictional & live feeds clearly separated.</span>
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
        <header className="sticky top-0 z-20 backdrop-blur-md bg-[#060b16]/90 border-b border-cyan-500/15 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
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
                <span
                  className={`inline-flex h-2 w-2 rounded-full ${
                    isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  {t.commandCenter}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  {isOnline ? (
                    <Wifi className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <WifiOff className="w-3 h-3 text-amber-400" />
                  )}
                  {isCachedOffline ? 'Offline Cached Mode' : isOnline ? 'Synced' : 'Reconnecting'}
                </span>
                {lastSyncedAt && (
                  <span className="hidden sm:inline">
                    • Last sync {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Selector */}
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900 border border-slate-700 text-xs">
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="bg-transparent text-slate-200 text-xs focus:outline-none cursor-pointer"
                aria-label="Language"
              >
                <option value="en" className="bg-slate-900">English</option>
                <option value="te" className="bg-slate-900">తెలుగు</option>
                <option value="hi" className="bg-slate-900">हिन्दी</option>
              </select>
            </div>

            {/* Verified Role & User Badge */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border border-purple-500/30 text-xs">
              <Shield className="w-3.5 h-3.5 text-purple-400" />
              <span className="text-slate-200 font-medium hidden sm:inline">
                {sessionUser?.fullName || sessionUser?.phone || sessionUser?.email}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[10px] font-semibold">
                {role}
              </span>
            </div>

            <button
              onClick={signOut}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-red-500/15 hover:bg-red-500/25 text-red-200 border border-red-500/30 transition"
              title="Sign out of RescueNet AI"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>

            <button
              onClick={() => setLiveTickerEnabled(!liveTickerEnabled)}
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition ${
                liveTickerEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-slate-800/80 text-slate-400 border-slate-700'
              }`}
            >
              {liveTickerEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {liveTickerEnabled ? 'Sim GPS: Live' : 'Sim GPS: Paused'}
            </button>

            <button
              onClick={tickVehicles}
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-cyan-500/15 text-cyan-200 border border-cyan-500/30 hover:bg-cyan-500/25 transition"
            >
              Step GPS
            </button>

            <button
              onClick={() => setActivePage('map')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/35 transition"
            >
              <MapIcon className="w-3.5 h-3.5 text-cyan-400" />
              Full Map
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5 max-w-[1640px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
