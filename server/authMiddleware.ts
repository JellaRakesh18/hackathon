import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { NextFunction, Request, Response } from 'express';
import { AuthUserProfile, UserRole } from '../shared/types.js';
import { supabaseReader, supabaseWriter } from './supabaseClient.js';
import { authTokenStorage } from './authContext.js';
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

// ---------------- OTP RATE LIMITER & ABUSE PROTECTION ----------------
interface RateBucket {
  timestamps: number[];
  lastSentAt: number;
}

const phoneRateBuckets = new Map<string, RateBucket>();
const ipRateBuckets = new Map<string, RateBucket>();
const OTP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_COOLDOWN_MS = 58 * 1000; // 58s tolerance for 60s client countdown
const MAX_OTP_PER_PHONE = 5;
const MAX_OTP_PER_IP = 12;

export function releaseOtpCooldown(phone: string): void {
  const bucket = phoneRateBuckets.get(phone);
  if (bucket) {
    bucket.lastSentAt = 0;
  }
}

const apiRateBuckets = new Map<string, number[]>();

export function createApiRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketName}:${ip}`;
    const now = Date.now();
    const recent = (apiRateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: `Too many requests to ${bucketName}. Please slow down and try again shortly.`,
        retryAfterSeconds: Math.max(5, Math.ceil(windowMs / 1000)),
      });
      return;
    }
    recent.push(now);
    apiRateBuckets.set(key, recent);
    next();
  };
}

export function validatePhoneNumber(rawPhone: string): { valid: boolean; formatted: string; error?: string } {
  const cleaned = String(rawPhone || '').replace(/[\s()-]/g, '');
  if (!cleaned.startsWith('+')) {
    return { valid: false, formatted: '', error: 'Phone number must include country code (e.g. +91).' };
  }
  if (cleaned.startsWith('+91')) {
    const national = cleaned.slice(3);
    if (!/^[6-9]\d{9}$/.test(national)) {
      return {
        valid: false,
        formatted: '',
        error: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
      };
    }
    return { valid: true, formatted: `+91${national}` };
  }
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return { valid: false, formatted: '', error: 'Enter a valid international mobile number in E.164 format.' };
  }
  return { valid: true, formatted: cleaned };
}

export function checkOtpRateLimit(
  phone: string,
  ip: string
): { allowed: boolean; retryAfterSeconds?: number; error?: string } {
  const now = Date.now();

  const pBucket = phoneRateBuckets.get(phone) || { timestamps: [], lastSentAt: 0 };
  pBucket.timestamps = pBucket.timestamps.filter((t) => now - t < OTP_WINDOW_MS);

  if (pBucket.lastSentAt > 0 && now - pBucket.lastSentAt < OTP_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil((OTP_COOLDOWN_MS - (now - pBucket.lastSentAt)) / 1000);
    return {
      allowed: false,
      retryAfterSeconds,
      error: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
    };
  }

  if (pBucket.timestamps.length >= MAX_OTP_PER_PHONE) {
    const oldest = pBucket.timestamps[0];
    const retryAfterSeconds = Math.ceil((OTP_WINDOW_MS - (now - oldest)) / 1000);
    return {
      allowed: false,
      retryAfterSeconds,
      error: 'Too many OTP requests for this mobile number. Try again in a few minutes.',
    };
  }

  const iBucket = ipRateBuckets.get(ip) || { timestamps: [], lastSentAt: 0 };
  iBucket.timestamps = iBucket.timestamps.filter((t) => now - t < OTP_WINDOW_MS);
  if (iBucket.timestamps.length >= MAX_OTP_PER_IP) {
    return {
      allowed: false,
      retryAfterSeconds: 300,
      error: 'Too many OTP requests from this network. Please wait before retrying.',
    };
  }

  pBucket.timestamps.push(now);
  pBucket.lastSentAt = now;
  phoneRateBuckets.set(phone, pBucket);

  iBucket.timestamps.push(now);
  iBucket.lastSentAt = now;
  ipRateBuckets.set(ip, iBucket);

  return { allowed: true };
}

export async function authenticateRequest(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Mobile OTP.' });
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
    const metaName = String(user.user_metadata?.full_name || '').trim();
    let profileName = '';

    if (scopedClient) {
      const { data: profile } = await scopedClient
        .from('user_profiles')
        .select('id, email, phone, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      if (profile) {
        role = profile.role as UserRole;
        profileName = String(profile.full_name || '').trim();
      }
    }

    const normalizedProfileName =
      profileName && profileName.toLowerCase() !== 'user' ? profileName : '';
    const resolvedFullName = metaName || normalizedProfileName;
    const needsProfile = Boolean(user.phone && !resolvedFullName);
    const phone = user.phone ? (user.phone.startsWith('+') ? user.phone : `+${user.phone}`) : undefined;

    req.authUser = {
      id: user.id,
      email: user.email || '',
      phone,
      fullName: resolvedFullName || (phone ? `Operator ${phone.slice(-4)}` : 'Operator'),
      role,
      needsProfile,
      accessToken: token,
    };
    authTokenStorage.run(token, () => {
      next();
    });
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
      const actorIdent = req.authUser.phone || req.authUser.email || req.authUser.id;
      store.update((draft) => {
        draft.auditLogs.unshift({
          id: `AUD-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actorRole: req.authUser!.role,
          action: 'FORBIDDEN_ACTION_BLOCKED',
          target: req.path,
          details: `${actorIdent} (${req.authUser!.role}) attempted ${req.method} ${req.path}. Allowed: ${allowedRoles.join(', ')}.`,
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
