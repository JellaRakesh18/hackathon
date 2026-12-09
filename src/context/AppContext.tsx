import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppStateSnapshot } from '../../shared/types';
import { api } from '../services/api';

export type NavPage =
  | 'dashboard'
  | 'agents'
  | 'emergencies'
  | 'planner'
  | 'inventory'
  | 'suppliers'
  | 'fleet'
  | 'requests'
  | 'analytics'
  | 'notifications';

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppContextValue {
  state: AppStateSnapshot | null;
  loading: boolean;
  error: string | null;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  setState: React.Dispatch<React.SetStateAction<AppStateSnapshot | null>>;
  refreshState: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  tickVehicles: () => Promise<void>;
  liveTickerEnabled: boolean;
  setLiveTickerEnabled: (enabled: boolean) => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppStateSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [liveTickerEnabled, setLiveTickerEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
      setTimeout(() => {
        dismissToast(id);
      }, 4500);
    },
    [dismissToast]
  );

  const refreshState = useCallback(async () => {
    try {
      const snapshot = await api.getState();
      setState(snapshot);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach RescueNet API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  const tickVehicles = useCallback(async () => {
    try {
      const next = await api.tickVehicles();
      setState(next);
    } catch {
      // Ignore transient polling failures
    }
  }, []);

  useEffect(() => {
    if (!liveTickerEnabled) return;
    const timer = setInterval(() => {
      tickVehicles();
    }, 6500);
    return () => clearInterval(timer);
  }, [liveTickerEnabled, tickVehicles]);

  const resetDemoData = useCallback(async () => {
    const fresh = await api.resetState();
    setState(fresh);
    pushToast({
      title: 'Demo Data Reset',
      message: 'Restored Vijayawada Flood & South India emergency simulation seed.',
      tone: 'info',
    });
  }, [pushToast]);

  return (
    <AppContext.Provider
      value={{
        state,
        loading,
        error,
        activePage,
        setActivePage,
        setState,
        refreshState,
        resetDemoData,
        tickVehicles,
        liveTickerEnabled,
        setLiveTickerEnabled,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
