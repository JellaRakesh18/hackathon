import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppStateSnapshot, AuthUserProfile, LanguageCode, UserRole } from '../../shared/types';
import { api, setAuthTokenProvider } from '../services/api';
import { getSupabaseBrowserClient } from '../services/supabaseBrowser';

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
  | 'twin'
  | 'users';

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
  'users',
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
  authLoading: boolean;
  sessionUser: AuthUserProfile | null;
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
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  isOnline: boolean;
  lastSyncedAt: string | null;
  isCachedOffline: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppStateSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionUser, setSessionUser] = useState<AuthUserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activePage, setActivePageState] = useState<NavPage>(() =>
    pageFromPathname(window.location.pathname)
  );
  const [liveTickerEnabled, setLiveTickerEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isCachedOffline, setIsCachedOffline] = useState(false);

  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    setAuthTokenProvider(() => accessTokenRef.current);
  }, []);

  const role: UserRole = sessionUser?.role || 'Viewer';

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
    if (!accessTokenRef.current) return;
    setLoading(true);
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

  const refreshProfile = useCallback(async () => {
    if (!accessTokenRef.current) {
      setSessionUser(null);
      return;
    }
    try {
      const res = await api.getMe();
      setSessionUser(res.user);
      await refreshState();
    } catch {
      accessTokenRef.current = null;
      setSessionUser(null);
      setState(null);
    }
  }, [refreshState]);

  // Restore & listen to Supabase Auth persistent session
  useEffect(() => {
    let subscription: { unsubscribe: () => void } | null = null;
    let active = true;

    getSupabaseBrowserClient().then(async (client) => {
      if (!active) return;
      if (!client) {
        setAuthLoading(false);
        setError('Supabase Auth is not configured on the backend.');
        return;
      }

      const { data } = await client.auth.getSession();
      if (data.session?.access_token) {
        accessTokenRef.current = data.session.access_token;
        await refreshProfile();
      }
      if (active) setAuthLoading(false);

      const authListener = client.auth.onAuthStateChange(async (_event, session) => {
        accessTokenRef.current = session?.access_token || null;
        if (session?.access_token) {
          await refreshProfile();
        } else {
          setSessionUser(null);
          setState(null);
        }
      });
      subscription = authListener.data.subscription;
    });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [refreshProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const client = await getSupabaseBrowserClient();
      if (!client) throw new Error('Supabase Auth client unavailable.');
      const { data, error: authErr } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) throw new Error(authErr.message);
      accessTokenRef.current = data.session?.access_token || null;
      await refreshProfile();
      pushToast({
        title: 'Authenticated',
        message: `Signed in as ${email.trim()}.`,
        tone: 'success',
      });
    },
    [pushToast, refreshProfile]
  );

  const signUp = useCallback(
    async (email: string, password: string, fullName: string) => {
      const client = await getSupabaseBrowserClient();
      if (!client) throw new Error('Supabase Auth client unavailable.');
      const { data, error: authErr } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
        },
      });
      if (authErr) throw new Error(authErr.message);
      if (data.session?.access_token) {
        accessTokenRef.current = data.session.access_token;
        await refreshProfile();
        pushToast({
          title: 'Account Created',
          message: `Signed in as ${email.trim()}.`,
          tone: 'success',
        });
        return { needsEmailConfirmation: false };
      }
      return { needsEmailConfirmation: true };
    },
    [pushToast, refreshProfile]
  );

  const signOut = useCallback(async () => {
    const client = await getSupabaseBrowserClient();
    if (client) {
      await client.auth.signOut();
    }
    accessTokenRef.current = null;
    setSessionUser(null);
    setState(null);
    pushToast({
      title: 'Signed Out',
      message: 'Session cleared securely.',
      tone: 'info',
    });
  }, [pushToast]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (accessTokenRef.current) refreshState();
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
    if (!navigator.onLine || !accessTokenRef.current) return;
    if (role !== 'Administrator' && role !== 'Logistics Manager') return;
    try {
      const next = await api.tickVehicles();
      setState(next);
      setIsOnline(true);
      setIsCachedOffline(false);
      setLastSyncedAt(new Date().toISOString());
    } catch {
      // Ignore transient ticker error
    }
  }, [role]);

  useEffect(() => {
    if (!liveTickerEnabled || !sessionUser) return;
    if (role !== 'Administrator' && role !== 'Logistics Manager') return;
    const timer = setInterval(() => {
      tickVehicles();
    }, 6500);
    return () => clearInterval(timer);
  }, [liveTickerEnabled, sessionUser, role, tickVehicles]);

  const resetDemoData = useCallback(async () => {
    if (role !== 'Administrator') {
      pushToast({
        title: 'Permission Restricted',
        message: 'Only Administrator can reset the demonstration dataset.',
        tone: 'warning',
      });
      return;
    }
    try {
      const fresh = await api.resetState();
      setState(fresh);
      setLastSyncedAt(new Date().toISOString());
      pushToast({
        title: 'Demo Data Reset',
        message: 'Restored Vijayawada Flood & South India emergency simulation seed.',
        tone: 'info',
      });
    } catch (err) {
      pushToast({ title: 'Reset Failed', message: String(err), tone: 'error' });
    }
  }, [pushToast, role]);

  return (
    <AppContext.Provider
      value={{
        state,
        loading,
        authLoading,
        sessionUser,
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
        language,
        setLanguage,
        isOnline,
        lastSyncedAt,
        isCachedOffline,
        signIn,
        signUp,
        signOut,
        refreshProfile,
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
