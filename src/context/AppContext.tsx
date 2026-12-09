import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppStateSnapshot, LanguageCode, UserRole } from '../../shared/types';
import { api } from '../services/api';

export type NavPage =
  | 'dashboard'
  | 'map'
  | 'planner'
  | 'agents'
  | 'emergencies'
  | 'sos'
  | 'fleet'
  | 'inventory'
  | 'suppliers'
  | 'requests'
  | 'risk'
  | 'simulation'
  | 'analytics'
  | 'notifications'
  | 'twin';

const VALID_PAGES: NavPage[] = [
  'dashboard',
  'map',
  'planner',
  'agents',
  'emergencies',
  'sos',
  'fleet',
  'inventory',
  'suppliers',
  'requests',
  'risk',
  'simulation',
  'analytics',
  'notifications',
  'twin',
];

function pageFromPathname(pathname: string): NavPage {
  const clean = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!clean) return 'dashboard';
  if ((VALID_PAGES as string[]).includes(clean)) return clean as NavPage;
  return 'dashboard';
}

const OFFLINE_CACHE_KEY = 'rescuenet_cached_state_v1';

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
  role: UserRole;
  setRole: (role: UserRole) => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  isOnline: boolean;
  lastSyncedAt: string | null;
  isCachedOffline: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppStateSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePage, setActivePageState] = useState<NavPage>(() =>
    pageFromPathname(window.location.pathname)
  );
  const [liveTickerEnabled, setLiveTickerEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [role, setRole] = useState<UserRole>('Administrator');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isCachedOffline, setIsCachedOffline] = useState(false);

  const setActivePage = useCallback((page: NavPage) => {
    setActivePageState(page);
    const targetPath = page === 'dashboard' ? '/' : `/${page}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ page }, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActivePageState(pageFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
      setIsOnline(true);
      setIsCachedOffline(false);
      setLastSyncedAt(new Date().toISOString());
      try {
        localStorage.setItem(
          OFFLINE_CACHE_KEY,
          JSON.stringify({ snapshot, savedAt: new Date().toISOString() })
        );
      } catch {
        // Ignore quota errors
      }
    } catch (err) {
      setIsOnline(false);
      const cached = localStorage.getItem(OFFLINE_CACHE_KEY);
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as { snapshot: AppStateSnapshot; savedAt: string };
          setState(parsed.snapshot);
          setLastSyncedAt(parsed.savedAt);
          setIsCachedOffline(true);
          setError(null);
        } catch {
          setError(err instanceof Error ? err.message : 'Unable to reach RescueNet API');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach RescueNet API');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      refreshState();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setIsCachedOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshState]);

  const tickVehicles = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const next = await api.tickVehicles();
      setState(next);
      setIsOnline(true);
      setIsCachedOffline(false);
      setLastSyncedAt(new Date().toISOString());
    } catch {
      setIsOnline(false);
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
    if (role !== 'Administrator' && role !== 'Emergency Operator') {
      pushToast({
        title: 'Permission Restricted',
        message: 'Only Administrator or Emergency Operator can reset dataset.',
        tone: 'warning',
      });
      return;
    }
    const fresh = await api.resetState();
    setState(fresh);
    setLastSyncedAt(new Date().toISOString());
    pushToast({
      title: 'Demo Data Reset',
      message: 'Restored Vijayawada Flood & South India emergency simulation seed.',
      tone: 'info',
    });
  }, [pushToast, role]);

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
        role,
        setRole,
        language,
        setLanguage,
        isOnline,
        lastSyncedAt,
        isCachedOffline,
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
