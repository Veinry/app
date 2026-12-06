import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { fetchOAuthHandoff, type OAuthProvider } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { FieldError, fieldInvalidClass } from '../components/FormFieldError';
import { usePlatform } from '../platform/context';
import { Link, useRouter } from '../router/Router';

function isOAuthProvider(value: string): value is OAuthProvider {
  return value === 'google' || value === 'github' || value === 'discord';
}

export function OAuthCallbackPage({ providerSlug }: { providerSlug: string }) {
  const { capabilities } = usePlatform();
  const { completeOAuth, verifyTwoFactor, cancelTwoFactor } = useAuth();
  const { searchParams, navigate } = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [handoffUrl, setHandoffUrl] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const startedRef = useRef(false);

  const redirectAfterLogin = (username: string) => {
    let next = `/user/${username}`;
    if (typeof window !== 'undefined') {
      const saved = window.sessionStorage.getItem('veinry.oauth_next');
      window.sessionStorage.removeItem('veinry.oauth_next');
      if (saved && saved.startsWith('/')) {
        next = saved;
      }
    }
    navigate(next, { replace: true });
  };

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

    const run = async () => {
      if (!capabilities.isNative && !code.startsWith('dev-mock-')) {
        try {
          const clientRedirect = await fetchOAuthHandoff(state);
          if (clientRedirect) {
            const sep = clientRedirect.includes('?') ? '&' : '?';
            const target = `${clientRedirect}${sep}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
            setHandoffUrl(target);
            if (typeof window !== 'undefined') {
              window.location.assign(target);
            }
            return;
          }
        } catch {
          // Proceed with normal web OAuth completion if handoff lookup is unavailable
        }
      }

      const res = await completeOAuth(providerSlug, code, state);
      if (res.step === 'two_factor_required') {
        setChallengeToken(res.challengeToken);
        return;
      }
      redirectAfterLogin(res.user.username);
    };

    void run().catch((err) => {
      setError(err instanceof Error ? err.message : 'OAuth login failed.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completeOAuth, providerSlug, searchParams]);

  const handleVerifyTwoFactor = async (e: FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;
    setError(null);

    if (!twoFactorCode.trim()) {
      setCodeError(
        useBackupCode
          ? 'Backup recovery code is required.'
          : '6-digit verification code is required.',
      );
      return;
    }

    setCodeError(null);
    setSubmitting(true);
    try {
      const authedUser = await verifyTwoFactor(challengeToken, twoFactorCode.trim());
      redirectAfterLogin(authedUser.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelTwoFactor = async () => {
    const token = challengeToken;
    setChallengeToken(null);
    setTwoFactorCode('');
    setUseBackupCode(false);
    setCodeError(null);
    setError(null);
    try {
      await cancelTwoFactor(token);
    } catch {
      // Local state already cleared
    }
    navigate('/login', { replace: true });
  };

  if (handoffUrl) {
    return (
      <div className="mx-auto max-w-md py-4">
        <div className="mc-panel p-6 space-y-4">
          <h1 className="text-xl font-black text-main">Returning to Veinry Launcher</h1>
          <p className="text-sm text-muted">
            Your sign-in succeeded. If the Veinry Launcher does not open automatically, click below to finish signing in.
          </p>
          <a
            href={handoffUrl}
            className="mc-btn-accent inline-flex w-full justify-center px-4 py-2.5 text-sm font-extrabold uppercase"
          >
            Open Veinry Launcher
          </a>
        </div>
      </div>
    );
  }

  if (challengeToken) {
    return (
      <div className="mx-auto max-w-md py-4">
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
                htmlFor="oauth-2fa-code"
              >
                {useBackupCode ? 'Backup Code' : 'Verification Code'}
              </label>
              <input
                id="oauth-2fa-code"
                type="text"
                autoFocus
                aria-invalid={Boolean(codeError)}
                value={twoFactorCode}
                onChange={(e) => {
                  setTwoFactorCode(e.target.value);
                  setCodeError(null);
                }}
                placeholder={useBackupCode ? 'ABCD-EFGH' : '123456'}
                className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(codeError))}`}
              />
              <FieldError message={codeError} />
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
                  setCodeError(null);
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
