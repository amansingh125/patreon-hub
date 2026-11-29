import { Request, Response } from 'express';
import { ensureDBConnected, isDBConnected } from '../config/db.ts';
import {
  AuthenticatedRequest,
  createOAuthState,
  createSessionToken,
  serializeUser,
  SESSION_COOKIE_NAME,
  verifyOAuthState,
} from '../middleware/authMiddleware.ts';
import { Payment } from '../models/Payment.ts';
import { User } from '../models/User.ts';

function getFirstHeaderValue(header: string | string[] | undefined): string {
  if (!header) return '';
  const raw = Array.isArray(header) ? header[0] : header;
  return raw.split(',')[0].trim();
}

function isLocalHost(host: string): boolean {
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
}

function isHttpsRequest(req: Request, appUrl: string): boolean {
  const proto = getFirstHeaderValue(req.headers['x-forwarded-proto']);
  return Boolean(req.secure || proto === 'https' || appUrl.startsWith('https://'));
}

function getAppBaseUrl(req: Request): string {
  const protoHeader = getFirstHeaderValue(req.headers['x-forwarded-proto']);
  const hostHeader =
    getFirstHeaderValue(req.headers['x-forwarded-host']) ||
    getFirstHeaderValue(req.get('host'));
  const protocol = protoHeader || req.protocol || 'https';
  const requestOrigin = hostHeader ? `${protocol}://${hostHeader}` : '';

  const rawEnvUrl = process.env.APP_URL?.trim();
  if (rawEnvUrl && rawEnvUrl !== 'MY_APP_URL') {
    const normalizedEnvUrl = (
      /^https?:\/\//i.test(rawEnvUrl) ? rawEnvUrl : `https://${rawEnvUrl}`
    ).replace(/\/+$/, '');
    try {
      const envHost = new URL(normalizedEnvUrl).host;
      if (
        hostHeader &&
        !isLocalHost(hostHeader) &&
        (isLocalHost(envHost) || (Boolean(process.env.VERCEL) && envHost !== hostHeader))
      ) {
        return requestOrigin;
      }
      return normalizedEnvUrl;
    } catch {
      // Fall through to requestOrigin
    }
  }

  return requestOrigin || 'http://localhost:3000';
}

function getGitHubCallbackUrl(req: Request): string {
  const hostHeader =
    getFirstHeaderValue(req.headers['x-forwarded-host']) ||
    getFirstHeaderValue(req.get('host'));

  const rawCallbackUrl = (
    process.env.GITHUB_CALLBACK_URL ||
    process.env.GITHUB_REDIRECT_URI ||
    ''
  ).trim();

  if (rawCallbackUrl) {
    try {
      const parsed = new URL(
        /^https?:\/\//i.test(rawCallbackUrl) ? rawCallbackUrl : `https://${rawCallbackUrl}`
      );
      if (!(hostHeader && !isLocalHost(hostHeader) && isLocalHost(parsed.host))) {
        return parsed.toString().replace(/\/+$/, '');
      }
    } catch {
      // Fall back to derived app base URL + /auth/callback
    }
  }

  return `${getAppBaseUrl(req)}/auth/callback`;
}

function sanitizeUsernameBase(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'creator';
}

async function generateUniqueUsername(base: string): Promise<string> {
  const reserved = new Set([
    'login',
    'dashboard',
    'about',
    'payment-success',
    'api',
    'auth',
    'creators',
  ]);
  const safeBase = reserved.has(base) ? `${base}-creator` : base;
  let candidate = safeBase;
  let counter = 1;

  while (await User.exists({ username: candidate })) {
    candidate = `${safeBase.slice(0, 26)}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export function getGitHubAuthUrl(req: Request, res: Response): void {
  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    res.status(503).json({
      error:
        'GitHub OAuth is not configured. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in your environment.',
    });
    return;
  }

  const redirectUri = getGitHubCallbackUrl(req);
  const state = createOAuthState();

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'read:user user:email',
    state,
  });

  res.json({
    url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    redirectUri,
  });
}

function renderPopupHtml(payload: { ok: boolean; token?: string; message: string }): string {
  const serializedPayload = JSON.stringify(
    payload.ok
      ? { type: 'OAUTH_AUTH_SUCCESS', token: payload.token }
      : { type: 'OAUTH_AUTH_ERROR', error: payload.message }
  ).replace(/</g, '\\u003c');

  const safeMessage = payload.message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Patreon Hub — GitHub Sign In</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #fafafa; color: #09090b; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { max-width: 400px; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; padding: 24px; text-align: center; }
      p { color: #52525b; font-size: 14px; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h2>${payload.ok ? 'Signed in to Patreon Hub' : 'Authentication Notice'}</h2>
      <p>${safeMessage}</p>
    </div>
    <script>
      (function () {
        var payload = ${serializedPayload};
        if (window.opener) {
          try {
            window.opener.postMessage(payload, window.location.origin);
          } catch (e) {
            window.opener.postMessage(payload, '*');
          }
          setTimeout(function () { window.close(); }, 350);
        } else if (payload.type === 'OAUTH_AUTH_SUCCESS') {
          window.location.href = '/dashboard';
        }
      })();
    </script>
  </body>
</html>`;
}

export async function handleGitHubCallback(req: Request, res: Response): Promise<void> {
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
  const oauthErrorDescription =
    typeof req.query.error_description === 'string' ? req.query.error_description : '';
  if (oauthError) {
    res
      .status(400)
      .send(
        renderPopupHtml({
          ok: false,
          message: oauthErrorDescription || 'GitHub authorization was cancelled or denied.',
        })
      );
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';

  if (!code || !verifyOAuthState(state)) {
    res
      .status(400)
      .send(renderPopupHtml({ ok: false, message: 'Invalid or expired OAuth state. Please try again.' }));
    return;
  }

  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    res
      .status(503)
      .send(renderPopupHtml({ ok: false, message: 'GitHub OAuth credentials are not configured on the server.' }));
    return;
  }

  if (!isDBConnected()) {
    await ensureDBConnected();
  }
  if (!isDBConnected()) {
    res
      .status(503)
      .send(renderPopupHtml({ ok: false, message: 'MongoDB Atlas is not connected. Set MONGODB_URI first.' }));
    return;
  }

  try {
    const appUrl = getAppBaseUrl(req);
    const redirectUri = getGitHubCallbackUrl(req);

    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    const tokenData = (await tokenResponse.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenData.access_token) {
      res.status(400).send(
        renderPopupHtml({
          ok: false,
          message: tokenData.error_description || 'Could not exchange GitHub authorization code.',
        })
      );
      return;
    }

    const ghUserRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Patreon-Hub',
      },
    });

    if (!ghUserRes.ok) {
      res.status(502).send(renderPopupHtml({ ok: false, message: 'Failed to load GitHub profile.' }));
      return;
    }

    const ghUser = (await ghUserRes.json()) as {
      id: number;
      login: string;
      name: string | null;
      email: string | null;
      avatar_url: string | null;
      bio: string | null;
    };

    let email = ghUser.email || '';
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Patreon-Hub',
        },
      });
      if (emailsRes.ok) {
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0];
        email = primary?.email || '';
      }
    }

    const githubId = String(ghUser.id);
    let user = await User.findOne({ githubId });

    if (!user) {
      const baseUsername = sanitizeUsernameBase(ghUser.login || ghUser.name || 'creator');
      const uniqueUsername = await generateUniqueUsername(baseUsername);
      user = await User.create({
        name: (ghUser.name || ghUser.login || 'Creator').slice(0, 80),
        email,
        username: uniqueUsername,
        profileImage: ghUser.avatar_url || '',
        coverImage: '',
        bio: (ghUser.bio || '').slice(0, 500),
        tagline: 'Creating independent work funded directly by supporters.',
        chaiPrice: 50,
        githubId,
      });
    } else if (!user.email && email) {
      user.email = email;
      await user.save();
    }

    const sessionToken = createSessionToken(user._id.toString(), user.githubId);
    const useHttpsCookie = isHttpsRequest(req, appUrl);

    res.cookie(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: useHttpsCookie,
      sameSite: useHttpsCookie ? 'none' : 'lax',
      ...(useHttpsCookie ? { partitioned: true } : {}),
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    res.send(
      renderPopupHtml({
        ok: true,
        token: sessionToken,
        message: 'Authentication complete. Returning to Patreon Hub...',
      })
    );
  } catch (error) {
    console.error('GitHub OAuth callback error:', error);
    res.status(500).send(
      renderPopupHtml({
        ok: false,
        message: 'Unexpected error completing GitHub sign-in.',
      })
    );
  }
}

export function getCurrentUser(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }
  res.json({ user: serializeUser(req.user) });
}

export function logoutUser(req: Request, res: Response): void {
  const appUrl = getAppBaseUrl(req);
  const useHttpsCookie = isHttpsRequest(req, appUrl);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: useHttpsCookie,
    sameSite: useHttpsCookie ? 'none' : 'lax',
    ...(useHttpsCookie ? { partitioned: true } : {}),
    path: '/',
  });
  res.json({ success: true });
}

export async function deleteCurrentUserAccount(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const confirmUsername =
    typeof body?.confirmUsername === 'string'
      ? body.confirmUsername.trim().replace(/^@/, '').toLowerCase()
      : '';

  if (!confirmUsername || confirmUsername !== req.user.username.toLowerCase()) {
    res.status(400).json({
      error: `Please type your username (${req.user.username}) to confirm account deletion.`,
    });
    return;
  }

  try {
    const userId = req.user._id;
    const creatorUsername = req.user.username;

    await Promise.all([
      Payment.deleteMany({ creatorUsername }),
      User.deleteOne({ _id: userId }),
    ]);

    const appUrl = getAppBaseUrl(req);
    const useHttpsCookie = isHttpsRequest(req, appUrl);
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: useHttpsCookie,
      sameSite: useHttpsCookie ? 'none' : 'lax',
      ...(useHttpsCookie ? { partitioned: true } : {}),
      path: '/',
    });

    res.json({ deleted: true });
  } catch (error) {
    console.error('Error deleting account:', error);
    res.status(500).json({ error: 'Failed to delete account. Please try again.' });
  }
}
