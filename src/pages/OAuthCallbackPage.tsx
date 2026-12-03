import { useEffect, useRef, useState } from 'react';
import type { OAuthProvider } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Link, useRouter } from '../router/Router';

function isOAuthProvider(value: string): value is OAuthProvider {
  return value === 'github' || value === 'discord' || value === 'microsoft';
}

export function OAuthCallbackPage({ providerSlug }: { providerSlug: string }) {
  const { completeOAuth } = useAuth();
  const { searchParams, navigate } = useRouter();
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    if (!isOAuthProvider(providerSlug)) {
      setError(`Unsupported OAuth provider: ${providerSlug}`);
      return;
    }

    const oauthError = searchParams.get('error');
    if (oauthError) {
      setError(`Provider returned error: ${oauthError}`);
      return;
    }

    const code = searchParams.get('code');
    const state = searchParams.get('state');
    if (!code || !state) {
      setError('Missing authorization code or CSRF state in callback URL.');
      return;
    }

    completeOAuth(providerSlug, code, state)
      .then(() => {
        let next = '/profile';
        if (typeof window !== 'undefined') {
          const saved = window.sessionStorage.getItem('veinry.oauth_next');
          window.sessionStorage.removeItem('veinry.oauth_next');
          if (saved && saved.startsWith('/')) {
            next = saved;
          }
        }
        navigate(next, { replace: true });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'OAuth login failed.');
      });
  }, [completeOAuth, navigate, providerSlug, searchParams]);

  return (
    <div className="mx-auto max-w-md py-4">
      <div className="mc-panel p-6">
        {!error ? (
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 animate-pulse bg-accent" />
            <div>
              <h1 className="text-base font-extrabold text-main">
                Completing {providerSlug} sign-in...
              </h1>
              <p className="mt-1 text-xs text-muted">
                Exchanging OAuth authorization code and provisioning Redis session.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <h1 className="text-base font-extrabold text-status-err">
              OAuth Authentication Failed
            </h1>
            <p className="text-xs text-muted">{error}</p>
            <Link
              to="/login"
              className="mc-btn-accent px-4 py-2 text-xs font-extrabold uppercase"
            >
              Return to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
