import { AlertCircle, Github, Loader2, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const {
    user,
    loading,
    oauthLoading,
    retryingDb,
    health,
    healthError,
    loginWithGitHub,
    retryDatabaseConnection,
  } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate('/dashboard', { replace: true });
    }
  }, [loading, user, navigate]);

  const callbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  const missingConfig =
    Boolean(healthError) || Boolean(health && (!health.mongoConnected || !health.githubOAuthConfigured));

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-6xl items-center justify-center px-4 py-16 sm:px-6">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8">
        <div className="space-y-2">
          <p className="text-xs font-medium text-amber-700">Creator account</p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950">
            Sign in to Patreon Hub
          </h1>
          <p className="text-sm leading-relaxed text-zinc-600">
            Connect your GitHub account to create your public creator page, customize your profile, and track Razorpay support.
          </p>
        </div>

        {missingConfig && (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-zinc-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-2 flex-1">
                <p className="font-semibold text-zinc-950">Connection setup needed</p>
                {healthError ? (
                  <p>
                    Backend API is currently unreachable ({healthError}). Ensure the Express API routes and serverless configuration are deployed.
                  </p>
                ) : !health?.mongoConfigured ? (
                  <p>
                    MongoDB Atlas is not configured yet. Add <code className="font-mono">MONGODB_URI</code> in your environment secrets.
                  </p>
                ) : !health.mongoConnected ? (
                  <div className="space-y-2">
                    {health.mongoErrorKind === 'auth_failed' ? (
                      <p>
                        MongoDB Atlas rejected the username or password in <code className="font-mono">MONGODB_URI</code> (<code className="font-mono">bad auth</code>). Verify the user in <strong>Atlas → Database Access</strong>, replace <code className="font-mono">&lt;db_password&gt;</code>, and URL-encode special characters like <code className="font-mono">@</code> (<code className="font-mono">%40</code>).
                      </p>
                    ) : (
                      <p>
                        <code className="font-mono">MONGODB_URI</code> is set, but MongoDB Atlas blocked the connection. In{' '}
                        <strong>MongoDB Atlas → Network Access</strong>, add{' '}
                        <code className="font-mono font-semibold">0.0.0.0/0</code> (Allow Access from Anywhere) for cloud runtime IPs.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={retryDatabaseConnection}
                      disabled={retryingDb}
                      className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 hover:bg-amber-50 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${retryingDb ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{retryingDb ? 'Checking Atlas...' : 'Retry MongoDB connection'}</span>
                    </button>
                  </div>
                ) : null}

                {health && !health.githubOAuthConfigured && (
                  <p>
                    Add <code className="font-mono">GITHUB_CLIENT_ID</code> and{' '}
                    <code className="font-mono">GITHUB_CLIENT_SECRET</code>, and set your GitHub OAuth Authorization callback URL to:
                    <span className="mt-1 block break-all font-mono text-[11px] text-zinc-900">
                      {callbackUrl}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="mt-7 space-y-4">
          <button
            type="button"
            onClick={loginWithGitHub}
            disabled={oauthLoading || loading || Boolean(health && !health.mongoConnected)}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-zinc-950 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
          >
            {oauthLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Waiting for GitHub...</span>
              </>
            ) : (
              <>
                <Github className="h-4 w-4" aria-hidden="true" />
                <span>Continue with GitHub</span>
              </>
            )}
          </button>

          <p className="text-center text-xs text-zinc-500">
            Supporters do not need an account to fund a creator.{' '}
            <Link to="/" className="text-zinc-900 underline underline-offset-4 hover:text-amber-700">
              Return home
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
