import mongoose from 'mongoose';

let connectionPromise: Promise<boolean> | null = null;
let lastConnectionError: string | null = null;
let lastAttemptAt = 0;
const RETRY_COOLDOWN_MS = 10_000;

function normalizeMongoUri(raw: string | undefined): string {
  if (!raw) return '';
  let value = raw.trim();
  if (value.startsWith('MONGODB_URI=')) {
    value = value.slice('MONGODB_URI='.length).trim();
  }
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  // Safely encode special characters in userinfo if not already encoded
  const schemeMatch = value.match(/^(mongodb(?:\+srv)?:\/\/)(.*)$/i);
  if (schemeMatch) {
    const [, scheme, rest] = schemeMatch;
    const atIndex = rest.lastIndexOf('@');
    if (atIndex > 0) {
      const userInfo = rest.slice(0, atIndex);
      const hostAndPath = rest.slice(atIndex + 1);
      const colonIndex = userInfo.indexOf(':');
      if (colonIndex > 0) {
        const rawUser = userInfo.slice(0, colonIndex);
        const rawPass = userInfo.slice(colonIndex + 1);
        const encodeComponentSafe = (part: string) => {
          try {
            const decoded = decodeURIComponent(part);
            return encodeURIComponent(decoded);
          } catch {
            return encodeURIComponent(part);
          }
        };
        return `${scheme}${encodeComponentSafe(rawUser)}:${encodeComponentSafe(rawPass)}@${hostAndPath}`;
      }
    }
  }

  return value;
}

export async function connectDB(force = false): Promise<boolean> {
  const uri = normalizeMongoUri(process.env.MONGODB_URI);
  if (!uri) {
    lastConnectionError = 'MONGODB_URI environment variable is not set.';
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    lastConnectionError = null;
    return true;
  }

  const now = Date.now();
  if (!force && lastAttemptAt > 0 && now - lastAttemptAt < RETRY_COOLDOWN_MS && !connectionPromise) {
    return false;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  lastAttemptAt = now;
  connectionPromise = (async () => {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        family: 4,
      });
      lastConnectionError = null;
      console.log('MongoDB Atlas connected successfully.');
      return true;
    } catch (error) {
      lastConnectionError =
        error instanceof Error ? error.message : 'Failed to connect to MongoDB Atlas.';
      console.log('MongoDB Atlas waiting for valid configuration:', getDBError());
      return false;
    } finally {
      connectionPromise = null;
    }
  })();

  return connectionPromise;
}

export async function ensureDBConnected(force = false): Promise<boolean> {
  if (mongoose.connection.readyState === 1) {
    return true;
  }
  return connectDB(force);
}

export function isDBConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getDBError(): string | null {
  if (!lastConnectionError) return null;
  // Ensure no connection string credentials ever leak in error messages
  return lastConnectionError.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[redacted-uri]');
}

export type DBErrorKind = 'missing_uri' | 'auth_failed' | 'ip_whitelist' | 'network_error' | null;

export function getDBErrorKind(): DBErrorKind {
  if (isDBConnected()) return null;
  if (!process.env.MONGODB_URI?.trim()) return 'missing_uri';
  const msg = (lastConnectionError || '').toLowerCase();
  if (msg.includes('bad auth') || msg.includes('authentication failed')) {
    return 'auth_failed';
  }
  if (msg.includes('whitelist') || msg.includes('could not connect to any servers')) {
    return 'ip_whitelist';
  }
  return 'network_error';
}
