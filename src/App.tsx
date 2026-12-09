import React, { useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/ToastContainer';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MapPage } from './pages/MapPage';
import { AgentsPage } from './pages/AgentsPage';
import { MissionPlannerPage } from './pages/MissionPlannerPage';
import { EmergenciesPage } from './pages/EmergenciesPage';
import { SosPortalPage } from './pages/SosPortalPage';
import { InventoryPage } from './pages/InventoryPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { FleetPage } from './pages/FleetPage';
import { ReliefRequestsPage } from './pages/ReliefRequestsPage';
import { WeatherRiskPage } from './pages/WeatherRiskPage';
import { SimulationPage } from './pages/SimulationPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { DigitalTwinPage } from './pages/DigitalTwinPage';
import { UsersAdminPage } from './pages/UsersAdminPage';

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
      {renderPage()}
      <ToastContainer />
    </Layout>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
