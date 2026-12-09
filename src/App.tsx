import React from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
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
