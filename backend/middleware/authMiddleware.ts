import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ensureDBConnected, isDBConnected } from '../config/db.ts';
import { IUser, User } from '../models/User.ts';

export const SESSION_COOKIE_NAME = 'patreon_hub_session';

const FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;

  const seed = [
    process.env.GITHUB_CLIENT_SECRET?.trim(),
    process.env.MONGODB_URI?.trim(),
    process.env.RAZORPAY_KEY_SECRET?.trim(),
  ]
    .filter(Boolean)
    .join('|');

  if (seed) {
    return crypto.createHash('sha256').update(`patreon-hub:${seed}`).digest('hex');
  }

  return FALLBACK_SECRET;
}

export interface SessionPayload {
  userId: string;
  githubId: string;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  user?: IUser;
  authMethod?: 'bearer' | 'cookie';
}

export function createSessionToken(userId: string, githubId: string): string {
  const payload: SessionPayload = {
    userId,
    githubId,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createOAuthState(): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const timestamp = Date.now().toString();
  const data = `${nonce}.${timestamp}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyOAuthState(state: string): boolean {
  if (!state || typeof state !== 'string') return false;
  const parts = state.split('.');
  if (parts.length !== 3) return false;

  const [nonce, timestamp, sig] = parts;
  const data = `${nonce}.${timestamp}`;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Date.now() - ts > 10 * 60 * 1000) {
    return false;
  }
  return true;
}

export function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function buildCreatorQrUrl(username: string, upiQrImage?: string, upiQrMime?: string, updatedAt?: number): string {
  if (upiQrMime) {
    return `/api/creators/${encodeURIComponent(username)}/qr?v=${updatedAt || 1}`;
  }
  return upiQrImage || '';
}

export function serializeUser(user: IUser) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    username: user.username,
    profileImage: user.profileImage,
    coverImage: user.coverImage,
    bio: user.bio,
    tagline: user.tagline,
    chaiPrice: user.chaiPrice,
    upiId: user.upiId || '',
    upiQrImage: user.upiQrImage || '',
    upiQrUrl: buildCreatorQrUrl(user.username, user.upiQrImage, user.upiQrMime, user.upiQrUpdatedAt),
    hasUploadedQr: Boolean(user.upiQrMime),
    githubId: user.githubId,
    createdAt: user.createdAt,
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  let token = '';
  let authMethod: 'bearer' | 'cookie' = 'cookie';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
    authMethod = 'bearer';
  } else if (req.cookies?.[SESSION_COOKIE_NAME]) {
    token = req.cookies[SESSION_COOKIE_NAME];
    authMethod = 'cookie';
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please log in with GitHub.' });
    return;
  }

  if (
    authMethod === 'cookie' &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())
  ) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    let originMatchesHost = false;
    if (typeof origin === 'string' && typeof host === 'string') {
      try {
        originMatchesHost = new URL(origin).host === host;
      } catch {
        originMatchesHost = false;
      }
    }
    if (!hasCustomHeader && !originMatchesHost) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }

  const payload = verifySessionToken(token);
  if (!payload || !mongoose.Types.ObjectId.isValid(payload.userId)) {
    res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
    return;
  }

  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res.status(503).json({ error: 'Database connection is unavailable.' });
    return;
  }

  try {
    const user = await User.findById(payload.userId);
    if (!user) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }
    req.user = user;
    req.authMethod = authMethod;
    next();
  } catch {
    res.status(500).json({ error: 'Failed to authenticate session.' });
  }
}
