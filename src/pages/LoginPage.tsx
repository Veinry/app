import { useEffect, useState, type FormEvent } from 'react';
import {
  fetchOAuthProviders,
  type OAuthProvider,
  type OAuthProviderInfo,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { VeinryLogo } from '../components/VeinryLogo';
import { useRouter } from '../router/Router';

const PROVIDER_META: Record<
  OAuthProvider,
  { label: string; icon: string }
> = {
  github: {
    label: 'Continue with GitHub',
    icon: 'M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z',
  },
  discord: {
    label: 'Continue with Discord',
    icon: 'M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z',
  },
  microsoft: {
    label: 'Continue with Microsoft',
    icon: 'M3 3h8.5v8.5H3V3zm9.5 0H21v8.5h-8.5V3zM3 12.5h8.5V21H3v-8.5zm9.5 0H21V21h-8.5v-8.5z',
  },
};

export function LoginPage({
  providersLoader,
  onOAuthNavigate,
}: {
  providersLoader?: () => Promise<OAuthProviderInfo[]>;
  onOAuthNavigate?: (authorizeUrl: string) => void;
}) {
  const { status, login, register, startOAuth } = useAuth();
  const { searchParams, navigate } = useRouter();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');

  const [providers, setProviders] = useState<OAuthProviderInfo[]>([
    { provider: 'github', mode: 'dev_mock' },
    { provider: 'discord', mode: 'dev_mock' },
    { provider: 'microsoft', mode: 'dev_mock' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nextPath = searchParams.get('next') || '/profile';

  useEffect(() => {
    if (status === 'authenticated') {
      navigate(nextPath, { replace: true });
    }
  }, [navigate, nextPath, status]);

  useEffect(() => {
    let active = true;
    const loader = providersLoader ?? (() => fetchOAuthProviders());
    loader()
      .then((list) => {
        if (active && list.length > 0) {
          setProviders(list);
        }
      })
      .catch(() => {
        // Keep fallback list when core is offline
      });
    return () => {
      active = false;
    };
  }, [providersLoader]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login({ identifier, password });
      } else {
        await register({
          username,
          email,
          password,
          display_name: displayName || undefined,
        });
      }
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuth = async (provider: OAuthProvider) => {
    setError(null);
    setOauthBusy(provider);
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('veinry.oauth_next', nextPath);
      }
      const res = await startOAuth(provider);
      if (onOAuthNavigate) {
        onOAuthNavigate(res.authorize_url);
      } else if (typeof window !== 'undefined') {
        if (res.authorize_url.startsWith(window.location.origin)) {
          const rel = res.authorize_url.slice(window.location.origin.length);
          navigate(rel);
        } else {
          window.location.assign(res.authorize_url);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to start ${provider} sign in`);
      setOauthBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-md py-2">
      <div className="mc-panel p-6">
        <div className="flex items-center gap-3">
          <VeinryLogo size={44} />
          <div>
            <p className="font-mono text-[11px] font-bold tracking-widest text-logo-secondary uppercase">
              Veinry Account
            </p>
            <h1 className="text-xl font-black text-main">
              {mode === 'login' ? 'Sign in to Veinry' : 'Create your Veinry account'}
            </h1>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted">
          Separate from your Minecraft Microsoft/Xbox game license. Used for creator uploads,
          cloud profile sync, and hub preferences.
        </p>

        <div className="mc-slot mt-5 grid grid-cols-2 gap-1 p-1 font-mono text-xs font-bold uppercase">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`cursor-pointer py-2 transition ${
              mode === 'login' ? 'mc-btn text-main' : 'text-muted hover:text-main'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`cursor-pointer py-2 transition ${
              mode === 'register' ? 'mc-btn text-main' : 'text-muted hover:text-main'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 border-2 border-status-err/50 bg-status-err/10 px-3 py-2 text-xs text-status-err"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          {mode === 'login' ? (
            <div>
              <label className="block font-mono text-[11px] font-bold text-muted uppercase" htmlFor="login-identifier">
                Username or Email
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="crafter_01 or you@example.com"
                className="mc-input mt-1 w-full px-3 py-2 text-sm placeholder:text-muted/60"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase" htmlFor="reg-username">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="cobalt_crafter"
                  className="mc-input mt-1 w-full px-3 py-2 font-mono text-sm placeholder:text-muted/60"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase" htmlFor="reg-email">
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mc-input mt-1 w-full px-3 py-2 text-sm placeholder:text-muted/60"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase" htmlFor="reg-display">
                  Display Name (optional)
                </label>
                <input
                  id="reg-display"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Cobalt Crafter"
                  className="mc-input mt-1 w-full px-3 py-2 text-sm placeholder:text-muted/60"
                />
              </div>
            </>
          )}

          <div>
            <label className="block font-mono text-[11px] font-bold text-muted uppercase" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="mc-input mt-1 w-full px-3 py-2 text-sm placeholder:text-muted/60"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mc-btn-accent w-full cursor-pointer px-4 py-2.5 text-xs font-extrabold tracking-wide uppercase disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 font-mono text-[10px] tracking-wider text-muted uppercase">
          <div className="h-0.5 flex-1 bg-border" />
          <span>Or continue with OAuth</span>
          <div className="h-0.5 flex-1 bg-border" />
        </div>

        <div className="space-y-2.5">
          {providers.map((info) => {
            const meta = PROVIDER_META[info.provider];
            const disabled = info.mode === 'disabled' || oauthBusy !== null;
            return (
              <button
                key={info.provider}
                type="button"
                disabled={disabled}
                onClick={() => void handleOAuth(info.provider)}
                className="mc-btn flex w-full cursor-pointer justify-between px-3.5 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5">
                  <svg className="h-4 w-4 text-logo-secondary" viewBox="0 0 24 24" fill="currentColor">
                    <path d={meta.icon} />
                  </svg>
                  {oauthBusy === info.provider ? `Connecting ${info.provider}...` : meta.label}
                </span>
                <span className="mc-slot px-2 py-0.5 font-mono text-[10px] text-muted">
                  {info.mode === 'live'
                    ? 'LIVE'
                    : info.mode === 'dev_mock'
                      ? 'SANDBOX'
                      : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
