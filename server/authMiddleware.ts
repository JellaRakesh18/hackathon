import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { NextFunction, Request, Response } from 'express';
import { AuthUserProfile, UserRole } from '../shared/types.js';
import { supabaseReader, supabaseWriter } from './supabaseClient.js';
import { store } from './store.js';

const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
const publishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim() ||
  '';

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUserProfile & { accessToken: string };
}

export function createScopedClient(accessToken: string): SupabaseClient | null {
  if (!supabaseUrl || !publishableKey) return null;
  return createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function getPublicAuthConfig() {
  return {
    configured: Boolean(supabaseUrl && publishableKey),
    supabaseUrl: supabaseUrl || null,
    publishableKey: publishableKey || null,
  };
}

export async function authenticateRequest(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Supabase Auth.' });
    return;
  }

  if (!supabaseReader) {
    res.status(503).json({ error: 'Supabase Auth is not configured on the server.' });
    return;
  }

  try {
    const { data, error } = await supabaseReader.auth.getUser(token);
    if (error || !data?.user) {
      res.status(401).json({ error: 'Invalid or expired authentication session.' });
      return;
    }

    const user = data.user;
    const scopedClient = supabaseWriter || createScopedClient(token);
    let role: UserRole = 'Viewer';
    let fullName = String(user.user_metadata?.full_name || user.email?.split('@')[0] || 'Operator');

    if (scopedClient) {
      const { data: profile } = await scopedClient
        .from('user_profiles')
        .select('id, email, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      if (profile) {
        role = profile.role as UserRole;
        fullName = profile.full_name || fullName;
      }
    }

    req.authUser = {
      id: user.id,
      email: user.email || '',
      fullName,
      role,
      accessToken: token,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Unable to validate authentication token.' });
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      store.update((draft) => {
        draft.auditLogs.unshift({
          id: `AUD-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actorRole: req.authUser!.role,
          action: 'FORBIDDEN_ACTION_BLOCKED',
          target: req.path,
          details: `${req.authUser!.email} (${req.authUser!.role}) attempted ${req.method} ${req.path}. Allowed: ${allowedRoles.join(', ')}.`,
        });
        draft.auditLogs = draft.auditLogs.slice(0, 80);
      });

      res.status(403).json({
        error: `Access denied for role '${req.authUser.role}'. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }

    next();
  };
}
