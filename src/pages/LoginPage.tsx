import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import {
  fetchOAuthProviders,
  resolveTurnstileSiteKey,
  type OAuthProvider,
  type OAuthProviderInfo,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  FieldError,
  fieldInvalidClass,
  validateEmailField,
  validatePasswordField,
  validateUsernameField,
} from '../components/FormFieldError';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { usePlatform } from '../platform/context';
import { useRouter } from '../router/Router';

const PROVIDER_META: Record<
  OAuthProvider,
  { label: string; icon: string }
> = {
  google: {
    label: 'Continue with Google',
    icon: 'M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z',
  },
  github: {
    label: 'Continue with GitHub',
    icon: 'M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z',
  },
  discord: {
    label: 'Continue with Discord',
    icon: 'M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z',
  },
};

export function LoginPage({
  providersLoader,
  onOAuthNavigate,
}: {
  providersLoader?: () => Promise<OAuthProviderInfo[]>;
  onOAuthNavigate?: (authorizeUrl: string) => void;
}) {
  const {
    status,
    user,
    login,
    register,
    verifyTwoFactor,
    cancelTwoFactor,
    startOAuth,
    completeOAuth,
  } = useAuth();
  const { bridge, capabilities } = usePlatform();
  const { searchParams, navigate } = useRouter();
  const nativeOAuthCancelRef = useRef<(() => void) | null>(null);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);

  const [providers, setProviders] = useState<OAuthProviderInfo[]>([
    { provider: 'google', mode: 'disabled' },
    { provider: 'github', mode: 'disabled' },
    { provider: 'discord', mode: 'disabled' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [turnstileUnsupported, setTurnstileUnsupported] = useState(false);

  const nextParam = searchParams.get('next');

  useEffect(() => {
    if (status === 'authenticated' && user) {
      navigate(nextParam || `/user/${user.username}`, { replace: true });
    }
  }, [navigate, nextParam, status, user]);

  useEffect(() => {
    let active = true;
    void resolveTurnstileSiteKey().then((key) => {
      if (active && key) {
        setTurnstileSiteKey(key);
      }
    });
    return () => {
      active = false;
    };
  }, []);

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

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (mode === 'login') {
      if (!identifier.trim()) nextErrors.identifier = 'Username or email is required.';
      if (!password) nextErrors.password = 'Password is required.';
    } else {
      const uErr = validateUsernameField(username);
      if (uErr) nextErrors.username = uErr;
      const eErr = validateEmailField(email);
      if (eErr) nextErrors.email = eErr;
      const pErr = validatePasswordField(password);
      if (pErr) nextErrors.password = pErr;
    }

    if (turnstileSiteKey && !turnstileUnsupported && !turnstileToken) {
      nextErrors.turnstile = 'Please complete the human verification check.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const result = await login({
          identifier: identifier.trim(),
          password,
          turnstile_token: turnstileToken,
        });
        if (result.step === 'two_factor_required') {
          setChallengeToken(result.challengeToken);
          setTwoFactorCode('');
          setUseBackupCode(false);
          return;
        }
        navigate(nextParam || `/user/${result.user.username}`, { replace: true });
      } else {
        const authedUser = await register({
          username: username.trim(),
          email: email.trim(),
          password,
          turnstile_token: turnstileToken,
        });
        navigate(nextParam || `/user/${authedUser.username}`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
      setTurnstileToken(null);
      setTurnstileResetKey((prev) => prev + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyTwoFactor = async (e: FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;
    setError(null);

    if (!twoFactorCode.trim()) {
      setFieldErrors({
        twoFactorCode: useBackupCode
          ? 'Backup recovery code is required.'
          : '6-digit verification code is required.',
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const authedUser = await verifyTwoFactor(challengeToken, twoFactorCode.trim());
      navigate(nextParam || `/user/${authedUser.username}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelTwoFactor = async () => {
    const token = challengeToken;
    setChallengeToken(null);
    setTwoFactorCode('');
    setUseBackupCode(false);
    setPassword('');
    setError(null);
    setFieldErrors({});
    try {
      await cancelTwoFactor(token);
    } catch {
      // Local state already cleared
    }
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    return () => {
      nativeOAuthCancelRef.current?.();
    };
  }, []);

  const handleOAuth = async (provider: OAuthProvider) => {
    setError(null);
    setOauthBusy(provider);
    nativeOAuthCancelRef.current?.();
    nativeOAuthCancelRef.current = null;

    try {
      if (typeof window !== 'undefined' && nextParam) {
        window.sessionStorage.setItem('veinry.oauth_next', nextParam);
      }

      if (capabilities.isNative && !onOAuthNavigate) {
        const { invoke } = await import('@tauri-apps/api/core');
        const clientRedirect = await invoke<string>('begin_native_oauth', { provider });
        const explicitWebBase = (
          typeof import.meta !== 'undefined' && import.meta.env
            ? (import.meta.env.VITE_APP_PUBLIC_URL as string | undefined)
            : undefined
        )
          ?.trim()
          .replace(/\/+$/, '');
        const isLocalDevWebview =
          typeof window !== 'undefined' &&
          (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
          Boolean(window.location.port);
        const webRedirect = explicitWebBase
          ? `${explicitWebBase}/auth/callback/${provider}`
          : isLocalDevWebview
            ? `${window.location.origin}/auth/callback/${provider}`
            : '';
        const res = await startOAuth(provider, webRedirect, clientRedirect);

        if (res.mode === 'dev_mock') {
          const parsed = new URL(res.authorize_url);
          const code = parsed.searchParams.get('code');
          const state = parsed.searchParams.get('state');
          if (code && state) {
            const step = await completeOAuth(provider, code, state, webRedirect);
            setOauthBusy(null);
            if (step.step === 'two_factor_required') {
              setChallengeToken(step.challengeToken);
              return;
            }
            navigate(nextParam || `/user/${step.user.username}`, { replace: true });
            return;
          }
        }

        let disposed = false;
        let unlistenDesktop: (() => void) | null = null;
        let androidTimer: number | null = null;

        const cleanup = () => {
          disposed = true;
          unlistenDesktop?.();
          unlistenDesktop = null;
          if (androidTimer !== null) {
            window.clearInterval(androidTimer);
            androidTimer = null;
          }
        };
        nativeOAuthCancelRef.current = cleanup;

        const finishNativeCallback = async (payload: {
          provider?: string;
          code?: string | null;
          state?: string | null;
          error?: string | null;
        }) => {
          if (disposed) return;
          cleanup();
          nativeOAuthCancelRef.current = null;
          if (payload.error) {
            setError(`Provider returned error: ${payload.error}`);
            setOauthBusy(null);
            return;
          }
          if (!payload.code || !payload.state) {
            setError('Missing authorization code or state from browser sign-in.');
            setOauthBusy(null);
            return;
          }
          try {
            const step = await completeOAuth(
              (payload.provider as OAuthProvider) || provider,
              payload.code,
              payload.state,
              webRedirect,
            );
            setOauthBusy(null);
            if (step.step === 'two_factor_required') {
              setChallengeToken(step.challengeToken);
              return;
            }
            navigate(nextParam || `/user/${step.user.username}`, { replace: true });
          } catch (err) {
            setError(err instanceof Error ? err.message : `Failed to complete ${provider} sign in`);
            setOauthBusy(null);
          }
        };

        if (capabilities.platform === 'android') {
          androidTimer = window.setInterval(() => {
            if (disposed) return;
            void invoke<{
              hasCallback: boolean;
              provider?: string;
              code?: string | null;
              state?: string | null;
              error?: string | null;
            } | null>('poll_android_oauth_callback')
              .then((cb) => {
                if (cb && cb.hasCallback) {
                  void finishNativeCallback(cb);
                }
              })
              .catch(() => {
                // Ignore transient poll errors
              });
          }, 500);
        } else {
          const { listen } = await import('@tauri-apps/api/event');
          unlistenDesktop = await listen<{
            provider: string;
            code?: string | null;
            state?: string | null;
            error?: string | null;
          }>('veinry://oauth-callback', (event) => {
            void finishNativeCallback(event.payload);
          });
        }

        await bridge.openExternalUrl(res.authorize_url);
        return;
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
      nativeOAuthCancelRef.current?.();
      nativeOAuthCancelRef.current = null;
      setError(err instanceof Error ? err.message : `Failed to start ${provider} sign in`);
      setOauthBusy(null);
    }
  };

  if (challengeToken) {
    return (
      <div className="mx-auto max-w-md py-2">
        <div className="mc-panel p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            {useBackupCode ? (
              <KeyRound className="h-6 w-6 text-accent shrink-0" />
            ) : (
              <ShieldCheck className="h-6 w-6 text-accent shrink-0" />
            )}
            <h1 className="text-2xl font-black text-main">
              {useBackupCode ? 'Backup Recovery Code' : 'Two-Factor Verification'}
            </h1>
          </div>
          <p className="text-base text-muted">
            {useBackupCode
              ? 'Enter one of your single-use 8-character backup recovery codes.'
              : 'Enter the 6-digit code from your authenticator app.'}
          </p>

          {error && (
            <div
              role="alert"
              className="border-2 border-status-err/50 bg-status-err/10 px-3 py-2 text-base text-status-err"
            >
              {error}
            </div>
          )}

          <form noValidate onSubmit={(e) => void handleVerifyTwoFactor(e)} className="space-y-4">
            <div>
              <label
                className="block font-mono text-base font-bold text-muted"
                htmlFor="login-2fa-code"
              >
                {useBackupCode ? 'Backup Code' : 'Verification Code'}
              </label>
              <input
                id="login-2fa-code"
                type="text"
                autoFocus
                aria-invalid={Boolean(fieldErrors.twoFactorCode)}
                value={twoFactorCode}
                onChange={(e) => {
                  setTwoFactorCode(e.target.value);
                  clearFieldError('twoFactorCode');
                }}
                placeholder={useBackupCode ? 'ABCD-EFGH' : '123456'}
                className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base placeholder:text-muted/60 ${fieldInvalidClass(Boolean(fieldErrors.twoFactorCode))}`}
              />
              <FieldError message={fieldErrors.twoFactorCode} />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mc-btn-accent w-full cursor-pointer px-4 py-2.5 text-base font-bold disabled:opacity-60"
            >
              {submitting
                ? 'Verifying...'
                : useBackupCode
                  ? 'Verify Backup Code'
                  : 'Verify & Sign In'}
            </button>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setUseBackupCode((prev) => !prev);
                  setTwoFactorCode('');
                  setFieldErrors({});
                  setError(null);
                }}
                className="cursor-pointer text-center text-base font-medium text-accent hover:underline"
              >
                {useBackupCode
                  ? 'Use authenticator app code instead'
                  : 'Lost your authenticator? Use a backup code'}
              </button>

              <button
                type="button"
                onClick={() => void handleCancelTwoFactor()}
                className="mc-btn w-full cursor-pointer px-4 py-2 text-base font-bold text-muted"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-2">
      <div className="mc-panel p-6">
        <h1 className="text-2xl font-black text-main">
          {mode === 'login' ? 'Sign in to Veinry' : 'Create an account'}
        </h1>

        <div className="mc-slot mt-5 grid grid-cols-2 gap-1 p-1 font-mono text-base font-bold uppercase">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setFieldErrors({});
              setTurnstileToken(null);
              setTurnstileResetKey((prev) => prev + 1);
            }}
            className={`cursor-pointer py-2 text-base transition ${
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
              setFieldErrors({});
              setTurnstileToken(null);
              setTurnstileResetKey((prev) => prev + 1);
            }}
            className={`cursor-pointer py-2 text-base transition ${
              mode === 'register' ? 'mc-btn text-main' : 'text-muted hover:text-main'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 border-2 border-status-err/50 bg-status-err/10 px-3 py-2 text-base text-status-err"
          >
            {error}
          </div>
        )}

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {mode === 'login' ? (
            <div>
              <label
                className="block font-mono text-base font-bold text-muted"
                htmlFor="login-identifier"
              >
                Username or Email
              </label>
              <input
                id="login-identifier"
                type="text"
                aria-invalid={Boolean(fieldErrors.identifier)}
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  clearFieldError('identifier');
                }}
                placeholder="Username or email"
                className={`mc-input mt-1 w-full px-3 py-2 text-base placeholder:text-muted/60 ${fieldInvalidClass(Boolean(fieldErrors.identifier))}`}
              />
              <FieldError message={fieldErrors.identifier} />
            </div>
          ) : (
            <>
              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="reg-username"
                >
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  aria-invalid={Boolean(fieldErrors.username)}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    clearFieldError('username');
                  }}
                  placeholder="Enter username"
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base placeholder:text-muted/60 ${fieldInvalidClass(Boolean(fieldErrors.username))}`}
                />
                <FieldError message={fieldErrors.username} />
              </div>
              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="reg-email"
                >
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  aria-invalid={Boolean(fieldErrors.email)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  placeholder="you@example.com"
                  className={`mc-input mt-1 w-full px-3 py-2 text-base placeholder:text-muted/60 ${fieldInvalidClass(Boolean(fieldErrors.email))}`}
                />
                <FieldError message={fieldErrors.email} />
              </div>
            </>
          )}

          <div>
            <label
              className="block font-mono text-base font-bold text-muted"
              htmlFor="auth-password"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              aria-invalid={Boolean(fieldErrors.password)}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              placeholder="Minimum 8 characters"
              className={`mc-input mt-1 w-full px-3 py-2 text-base placeholder:text-muted/60 ${fieldInvalidClass(Boolean(fieldErrors.password))}`}
            />
            <FieldError message={fieldErrors.password} />
          </div>

          {turnstileSiteKey && (
            <div>
              <TurnstileWidget
                siteKey={turnstileSiteKey}
                resetKey={turnstileResetKey}
                onToken={(tok) => {
                  setTurnstileToken(tok);
                  if (tok) clearFieldError('turnstile');
                }}
                onUnsupported={() => setTurnstileUnsupported(true)}
              />
              <FieldError message={fieldErrors.turnstile} />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mc-btn-accent w-full cursor-pointer px-4 py-2.5 text-base font-extrabold tracking-wide uppercase disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 font-mono text-base tracking-wider text-muted uppercase">
          <div className="h-0.5 flex-1 bg-border" />
          <span>Or</span>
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
                className="mc-btn flex w-full cursor-pointer justify-between px-3.5 py-2.5 text-base font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5">
                  <svg className="h-5 w-5 text-logo-secondary" viewBox="0 0 24 24" fill="currentColor">
                    <path d={meta.icon} />
                  </svg>
                  {oauthBusy === info.provider ? `Connecting ${info.provider}...` : meta.label}
                </span>
                {info.mode === 'dev_mock' && (
                  <span className="mc-slot px-2 py-0.5 font-mono text-xs text-muted">
                    SANDBOX
                  </span>
                )}
              </button>
            );
          })}
          {oauthBusy && capabilities.isNative && (
            <button
              type="button"
              onClick={() => {
                nativeOAuthCancelRef.current?.();
                nativeOAuthCancelRef.current = null;
                setOauthBusy(null);
              }}
              className="w-full cursor-pointer text-center text-xs font-bold text-muted hover:text-main"
            >
              Cancel browser sign-in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
