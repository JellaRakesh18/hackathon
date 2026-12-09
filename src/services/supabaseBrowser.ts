import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

export async function getSupabaseBrowserClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  if (initPromise) return initPromise;

  initPromise = fetch('/api/auth/config')
    .then((res) => (res.ok ? res.json() : null))
    .then((cfg: { configured?: boolean; supabaseUrl?: string; publishableKey?: string } | null) => {
      if (!cfg?.configured || !cfg.supabaseUrl || !cfg.publishableKey) {
        return null;
      }
      cachedClient = createClient(cfg.supabaseUrl, cfg.publishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      return cachedClient;
    })
    .catch(() => null);

  return initPromise;
}
