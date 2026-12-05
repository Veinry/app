import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Gamepad2, RefreshCw, X } from 'lucide-react';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import type { XboxDeviceCodeSession } from '../platform/types';

export function XboxAccountModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { bridge, capabilities } = usePlatform();
  const launcher = bridge.launcher;
  const { xboxAccounts, linuxEngineStatus, refreshLauncher, setNotice } = useLauncher();

  const [clientId, setClientId] = useState('');
  const [showClientIdConfig, setShowClientIdConfig] = useState(false);
  const [busy, setBusy] = useState(false);
  const [xodusBusy, setXodusBusy] = useState(false);
  const [deviceCodeSession, setDeviceCodeSession] = useState<XboxDeviceCodeSession | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !launcher) return;
    setDeviceCodeSession(null);
    setStatusMessage(null);
    setShowClientIdConfig(false);
    void launcher.getXboxClientId().then((id) => {
      setClientId(id ?? '');
    });
  }, [launcher, open]);

  useEffect(() => {
    if (!open || !launcher || !deviceCodeSession) return;
    let cancelled = false;
    const intervalMs = Math.max(deviceCodeSession.interval, 3) * 1000;

    const timer = window.setInterval(() => {
      void launcher
        .pollXboxDeviceCode(deviceCodeSession.device_code)
        .then(async (res) => {
          if (cancelled) return;
          if (res.status === 'authorized' && res.account) {
            setDeviceCodeSession(null);
            setStatusMessage(null);
            await refreshLauncher();
            setNotice({
              tone: 'ok',
              text: `Signed in to Minecraft as ${res.account.gamertag}.`,
            });
            onClose();
          } else if (res.status === 'expired' || res.status === 'error') {
            setDeviceCodeSession(null);
            setStatusMessage(res.detail ?? `Sign-in ${res.status}.`);
          } else {
            setStatusMessage('Waiting for sign-in confirmation in your browser...');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setStatusMessage(err instanceof Error ? err.message : 'Sign-in check failed.');
          }
        });
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [deviceCodeSession, launcher, onClose, open, refreshLauncher, setNotice]);

  if (!open || !launcher) return null;

  const signedInAccounts = xboxAccounts.filter((acc) => acc.has_oauth_session);

  const handleStartSignIn = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      await launcher.setXboxClientId(clientId.trim() || null);
      const session = await launcher.startXboxDeviceCode();
      setDeviceCodeSession(session);
      setStatusMessage('Enter the code above on microsoft.com/link to continue.');
    } catch (err) {
      setShowClientIdConfig(true);
      setStatusMessage(
        err instanceof Error ? err.message : 'Unable to start Microsoft sign-in.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Minecraft and Xbox Live Account"
        onClick={(e) => e.stopPropagation()}
        className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b-2 border-border pb-3">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="h-5 w-5 text-accent" />
            <h2 className="text-lg font-black text-main">Minecraft Account</h2>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="cursor-pointer p-1 text-muted hover:text-main"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs text-muted">
          {capabilities.platform === 'linux'
            ? 'Sign in with a Microsoft account that owns Minecraft for Windows.'
            : 'Sign in with a Microsoft account that owns Minecraft for Windows.'}
        </p>

        {capabilities.platform === 'linux' && launcher.startXodusLogin && (
          <div className="mc-slot p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-[11px] font-bold text-main uppercase">
                Microsoft Store (WineGDK / Xodus)
              </div>
              <span
                className={`font-mono text-[11px] font-bold ${
                  linuxEngineStatus?.xodus_authenticated
                    ? 'text-status-ok'
                    : 'text-logo-secondary'
                }`}
              >
                {linuxEngineStatus?.xodus_authenticated ? 'Signed In' : 'Sign-In Required'}
              </span>
            </div>
            <p className="text-[11px] text-muted">
              Used on Linux to download and decrypt Minecraft Bedrock (.msixvc) builds.
            </p>
            <button
              type="button"
              disabled={xodusBusy || !linuxEngineStatus?.xodus_installed}
              onClick={() => {
                setXodusBusy(true);
                setStatusMessage(null);
                void launcher
                  .startXodusLogin?.()
                  .then(async () => {
                    await refreshLauncher();
                    setNotice({
                      tone: 'ok',
                      text: 'Microsoft Store (Xodus) account linked for Linux downloads and launch.',
                    });
                  })
                  .catch((err) => {
                    setStatusMessage(
                      err instanceof Error ? err.message : 'Xodus Store sign-in failed.',
                    );
                  })
                  .finally(() => setXodusBusy(false));
              }}
              className="mc-btn-accent w-full cursor-pointer py-2 text-xs font-extrabold uppercase disabled:opacity-50"
            >
              {xodusBusy
                ? 'Waiting for Store Sign-In...'
                : !linuxEngineStatus?.xodus_installed
                  ? 'Install Linux Engine in Settings First'
                  : linuxEngineStatus.xodus_authenticated
                    ? 'Re-link Store Account (Xodus)'
                    : 'Sign In Microsoft Store (Xodus)'}
            </button>
          </div>
        )}

        {capabilities.platform === 'linux' && (
          <div className="border-t border-border pt-3">
            <div className="font-mono text-[11px] font-bold text-muted uppercase">
              Xbox Live Profile (Optional)
            </div>
            <p className="mt-0.5 text-[11px] text-muted">
              Optional on WineGDK — displays your Gamertag in the sidebar or supports mcpelauncher.
            </p>
          </div>
        )}

        {signedInAccounts.length > 0 && (
          <div className="space-y-2">
            {signedInAccounts.map((acc) => (
              <div
                key={acc.xuid}
                className={`mc-panel-muted flex items-center justify-between gap-3 p-3 ${
                  acc.is_active ? 'border-accent/70' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-extrabold text-main">
                      {acc.gamertag}
                    </span>
                    {acc.is_active && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-status-ok" />
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-muted">
                    {acc.owns_minecraft ? 'Minecraft Owned' : 'Xbox Live'}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!acc.is_active && (
                    <button
                      type="button"
                      onClick={() => {
                        void launcher.setActiveXboxAccount(acc.xuid).then(() => refreshLauncher());
                      }}
                      className="mc-btn cursor-pointer px-2.5 py-1 text-xs font-bold"
                    >
                      Use
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Refresh ${acc.gamertag}`}
                    onClick={() => {
                      void launcher.refreshXboxAccount(acc.xuid).then(() => refreshLauncher());
                    }}
                    className="mc-btn cursor-pointer p-1.5 text-muted hover:text-main"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {deviceCodeSession ? (
          <div className="mc-slot p-4 space-y-3">
            <div className="text-xs text-muted">
              Open{' '}
              <span className="font-mono text-accent">{deviceCodeSession.verification_uri}</span> and
              enter this code:
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xl font-black tracking-widest text-main">
                {deviceCodeSession.user_code}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Copy code"
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      void navigator.clipboard.writeText(deviceCodeSession.user_code);
                    }
                  }}
                  className="mc-btn cursor-pointer p-2"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void bridge.openExternalUrl(deviceCodeSession.verification_uri)}
                  className="mc-btn-accent cursor-pointer px-3 py-1.5 text-xs font-extrabold"
                >
                  <span>Open Link</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {showClientIdConfig && (
              <div>
                <label className="block font-mono text-[10px] font-bold text-muted uppercase">
                  Microsoft App Client ID
                </label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className="mc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartSignIn()}
              className="mc-btn-accent w-full cursor-pointer py-2.5 text-xs font-extrabold uppercase tracking-wide disabled:opacity-60"
            >
              {busy ? 'Connecting...' : 'Sign in with Microsoft'}
            </button>

            {!showClientIdConfig && (
              <button
                type="button"
                onClick={() => setShowClientIdConfig(true)}
                className="block w-full cursor-pointer text-center font-mono text-[11px] text-muted hover:text-accent"
              >
                Configure custom Client ID
              </button>
            )}
          </div>
        )}

        {statusMessage && <p className="text-xs text-logo-secondary">{statusMessage}</p>}
      </div>
    </div>
  );
}
