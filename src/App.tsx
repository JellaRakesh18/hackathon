import React, { Suspense, lazy, useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/ToastContainer';
import { LoginPage } from './pages/LoginPage';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })));
const AgentsPage = lazy(() => import('./pages/AgentsPage').then((m) => ({ default: m.AgentsPage })));
const MissionPlannerPage = lazy(() =>
  import('./pages/MissionPlannerPage').then((m) => ({ default: m.MissionPlannerPage }))
);
const EmergenciesPage = lazy(() =>
  import('./pages/EmergenciesPage').then((m) => ({ default: m.EmergenciesPage }))
);
const SosPortalPage = lazy(() => import('./pages/SosPortalPage').then((m) => ({ default: m.SosPortalPage })));
const InventoryPage = lazy(() => import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const SuppliersPage = lazy(() => import('./pages/SuppliersPage').then((m) => ({ default: m.SuppliersPage })));
const FleetPage = lazy(() => import('./pages/FleetPage').then((m) => ({ default: m.FleetPage })));
const ReliefRequestsPage = lazy(() =>
  import('./pages/ReliefRequestsPage').then((m) => ({ default: m.ReliefRequestsPage }))
);
const WeatherRiskPage = lazy(() =>
  import('./pages/WeatherRiskPage').then((m) => ({ default: m.WeatherRiskPage }))
);
const SimulationPage = lazy(() =>
  import('./pages/SimulationPage').then((m) => ({ default: m.SimulationPage }))
);
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const DigitalTwinPage = lazy(() =>
  import('./pages/DigitalTwinPage').then((m) => ({ default: m.DigitalTwinPage }))
);
const UsersAdminPage = lazy(() =>
  import('./pages/UsersAdminPage').then((m) => ({ default: m.UsersAdminPage }))
);

const CompleteProfileView: React.FC = () => {
  const { sessionUser, completePhoneProfile, signOut } = useApp();
  const [fullName, setFullName] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await completePhoneProfile(fullName);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060b16] text-slate-100 flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 border-cyan-500/30">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
            <UserCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Complete Operator Profile</h2>
            <p className="text-xs text-cyan-300 font-mono-code">
              {sessionUser?.phone || sessionUser?.email}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Your mobile number is verified. Enter your Full Name to finish registration and enter the RescueNet AI dashboard.
        </p>

        <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 text-[11px] text-slate-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Assigned Role: <b>{sessionUser?.role || 'Viewer'}</b></span>
        </div>

        {err && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name *</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Rakesh Jella"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 transition disabled:opacity-60"
          >
            {saving ? 'Saving Profile...' : 'Continue to Dashboard'}
          </button>

          <button
            type="button"
            onClick={signOut}
            className="w-full py-2 rounded-xl text-xs text-slate-400 hover:text-white"
          >
            Sign Out
          </button>
        </form>
      </div>
    </div>
  );
};

const AppContent: React.FC = () => {
  const { activePage, authLoading, loading, error, sessionUser, state, refreshState } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#060b16] flex flex-col items-center justify-center gap-3 text-slate-200">
        <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
        <p className="text-sm font-medium tracking-wide">Verifying RescueNet AI Session...</p>
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    );
  }

  if (sessionUser.needsProfile) {
    return (
      <>
        <CompleteProfileView />
        <ToastContainer />
      </>
    );
  }

  if (loading && !state) {
    return (
      <div className="min-h-screen bg-[#060b16] flex flex-col items-center justify-center gap-3 text-slate-200">
        <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
        <p className="text-sm font-medium tracking-wide">Loading RescueNet AI Command Swarm...</p>
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="min-h-screen bg-[#060b16] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="glass-panel rounded-2xl p-6 max-w-md space-y-3 border-red-500/35">
          <h2 className="text-lg font-bold text-red-300">Backend Connection Unavailable</h2>
          <p className="text-xs text-slate-300">{error}</p>
          <button
            onClick={refreshState}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-500 text-white hover:brightness-110"
          >
            <RefreshCw className="w-4 h-4" /> Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'map':
        return <MapPage />;
      case 'agents':
        return <AgentsPage />;
      case 'planner':
        return <MissionPlannerPage />;
      case 'emergencies':
        return <EmergenciesPage />;
      case 'sos':
        return <SosPortalPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'fleet':
        return <FleetPage />;
      case 'requests':
        return <ReliefRequestsPage />;
      case 'risk':
        return <WeatherRiskPage />;
      case 'simulation':
        return <SimulationPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'twin':
        return <DigitalTwinPage />;
      case 'users':
        return <UsersAdminPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <Layout>
      <Suspense
        fallback={
          <div className="min-h-[360px] flex flex-col items-center justify-center gap-3 text-slate-300">
            <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
            <span className="text-xs font-medium tracking-wide">Loading RescueNet AI Module...</span>
          </div>
        }
      >
        {renderPage()}
      </Suspense>
      <ToastContainer />
    </Layout>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;
