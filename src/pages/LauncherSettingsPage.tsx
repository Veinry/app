import { useState } from 'react';
import {
  ExternalLink,
  FolderOpen,
  Gamepad2,
  HardDrive,
  LogOut,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { XboxAccountModal } from '../components/XboxAccountModal';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import type { BedrockRuntimeKind } from '../platform/types';
import { Link, useRouter } from '../router/Router';

function runtimeBadgeLabel(kind: BedrockRuntimeKind): string {
  switch (kind) {
    case 'gdk':
      return 'GDK';
    case 'uwp':
      return 'UWP';
    case 'preview':
      return 'PREVIEW';
    case 'linux_mcpelauncher':
      return 'LINUX';
  }
}

export function LauncherSettingsPage() {
  const { bridge, capabilities } = usePlatform();
  const { status: authStatus, user, logout } = useAuth();
  const {
    status,
    activeXboxAccount,
    versions,
    localPacks,
    refreshLauncher,
    setNotice,
    loading,
  } = useLauncher();
  const { navigate } = useRouter();
  const [xboxModalOpen, setXboxModalOpen] = useState(false);
  const [busyVersionAction, setBusyVersionAction] = useState<string | null>(null);
  const [removeVersionTarget, setRemoveVersionTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  const isXboxLoggedIn = Boolean(activeXboxAccount && activeXboxAccount.has_oauth_session);
  const launcher = bridge.launcher;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-main">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Manage your Minecraft account, local storage directories, cached Bedrock versions, and Veinry account.
        </p>
      </div>

      {/* Minecraft / Xbox Account */}
      <section className="mc-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
              Minecraft Account
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setXboxModalOpen(true)}
            className="mc-btn-accent cursor-pointer px-3.5 py-1.5 text-xs font-extrabold uppercase"
          >
            {isXboxLoggedIn ? 'Switch / Manage' : 'Sign in with Microsoft'}
          </button>
        </div>

        <div className="p-5">
          {isXboxLoggedIn && activeXboxAccount ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-base font-extrabold text-main">
                  {activeXboxAccount.gamertag}
                </div>
                <div className="font-mono text-xs text-muted">
                  XUID {activeXboxAccount.xuid}
                </div>
              </div>
              <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-ok">
                {activeXboxAccount.owns_minecraft ? 'Minecraft Owned' : 'Xbox Live Connected'}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted">
                {capabilities.platform === 'windows'
                  ? 'On Windows, Microsoft Store & Gaming Services verify your license on launch. Sign in to download specific versions or sync Xbox Live.'
                  : 'Not signed in. Required on Linux to verify ownership and launch instances.'}
              </span>
              <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary">
                {capabilities.platform === 'windows' ? 'Store Managed' : 'Sign in required'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Storage & Cached Versions */}
      <section className="mc-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-4 w-4 text-logo-secondary" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
              Storage & Cached Versions
            </h2>
          </div>
          <button
            type="button"
            disabled={loading || busyVersionAction !== null || !launcher}
            onClick={() => {
              if (!launcher) return;
              setBusyVersionAction('scan');
              void launcher
                .scanBedrockVersions()
                .then(() => refreshLauncher())
                .finally(() => setBusyVersionAction(null));
            }}
            className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyVersionAction === 'scan' || loading ? 'animate-spin' : ''}`} />
            <span>Re-scan</span>
          </button>
        </div>

        <div className="divide-y divide-border">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="font-mono text-[11px] font-bold text-muted uppercase">
                Launcher Data ({localPacks.length} cached pack{localPacks.length === 1 ? '' : 's'})
              </div>
              <div className="truncate font-mono text-xs text-main">
                {status?.data_dir ?? '—'}
              </div>
            </div>
            {status?.data_dir && launcher && (
              <button
                type="button"
                onClick={() => void launcher.openPathInExplorer(status.data_dir)}
                className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold shrink-0"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Open</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="font-mono text-[11px] font-bold text-muted uppercase">
                com.mojang Directory
              </div>
              <div className="truncate font-mono text-xs text-main">
                {status?.active_com_mojang ?? 'Not detected'}
              </div>
            </div>
            {status?.active_com_mojang && launcher && (
              <button
                type="button"
                onClick={() => void launcher.openPathInExplorer(status.active_com_mojang!)}
                className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold shrink-0"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Open</span>
              </button>
            )}
          </div>

          {versions.length > 0 && (
            <div className="divide-y divide-border">
              {versions.map((ver) => (
                <div
                  key={ver.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-main">{ver.label}</span>
                      <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] font-bold text-logo-secondary">
                        v{ver.version}
                      </span>
                      <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent">
                        {runtimeBadgeLabel(ver.runtime_kind)}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[11px] text-muted">
                      {ver.install_dir}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {launcher &&
                      ver.is_system_detected &&
                      (ver.runtime_kind === 'gdk' || ver.runtime_kind === 'preview') && (
                        <button
                          type="button"
                          disabled={busyVersionAction !== null}
                          onClick={() => {
                            setBusyVersionAction(`snap:${ver.id}`);
                            void launcher
                              .snapshotBedrockVersion(ver.id)
                              .then(async (snap) => {
                                await refreshLauncher();
                                setNotice({
                                  tone: 'ok',
                                  text: `Cached snapshot for Bedrock ${snap.version}.`,
                                });
                              })
                              .catch((err) => {
                                setNotice({
                                  tone: 'err',
                                  text:
                                    err instanceof Error ? err.message : 'Snapshot failed.',
                                });
                              })
                              .finally(() => setBusyVersionAction(null));
                          }}
                          className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                        >
                          Snapshot Version
                        </button>
                      )}
                    {launcher && (
                      <button
                        type="button"
                        aria-label={`Open ${ver.version} folder`}
                        onClick={() => void launcher.openPathInExplorer(ver.install_dir)}
                        className="mc-btn cursor-pointer p-1.5 text-muted hover:text-main"
                      >
                        <FolderOpen className="h-4 w-4" />
                      </button>
                    )}
                    {launcher && !ver.is_system_detected && (
                      <button
                        type="button"
                        aria-label={`Remove ${ver.version}`}
                        disabled={busyVersionAction !== null}
                        onClick={() =>
                          setRemoveVersionTarget({ id: ver.id, label: ver.label })
                        }
                        className="mc-btn-danger cursor-pointer p-1.5"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Veinry Account */}
      <section className="mc-panel overflow-hidden">
        <div className="flex items-center gap-2.5 border-b-2 border-border px-5 py-3.5">
          <User className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
            Veinry Account
          </h2>
        </div>

        <div className="p-5">
          {authStatus === 'authenticated' && user ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-sm font-bold text-main">@{user.username}</div>
                <div className="text-xs text-muted">{user.email ?? 'Connected Veinry account'}</div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void bridge.openExternalUrl('https://veinry.com/creator')}
                  className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  <span>Creator Studio</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void bridge.openExternalUrl('https://veinry.com/settings')}
                  className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  <span>Account Settings</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSignOutConfirmOpen(true)}
                  className="mc-btn-danger cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted">
                Optional for browsing; sign in to sync your Veinry profile and follows.
              </span>
              <Link
                to="/login"
                className="mc-btn-accent px-4 py-2 text-xs font-extrabold uppercase"
              >
                Sign In Veinry
              </Link>
            </div>
          )}
        </div>
      </section>

      <XboxAccountModal open={xboxModalOpen} onClose={() => setXboxModalOpen(false)} />

      <ConfirmModal
        open={Boolean(removeVersionTarget)}
        title="Remove Cached Version"
        message={
          removeVersionTarget
            ? `Remove "${removeVersionTarget.label}" from Veinry's local version cache? Instances pinned to this version will need to re-download it before launching.`
            : ''
        }
        confirmLabel="Remove Version"
        busy={busyVersionAction !== null && busyVersionAction.startsWith('rm:')}
        onCancel={() => setRemoveVersionTarget(null)}
        onConfirm={() => {
          if (!launcher || !removeVersionTarget) return;
          const targetId = removeVersionTarget.id;
          setBusyVersionAction(`rm:${targetId}`);
          void launcher
            .removeBedrockVersion(targetId)
            .then(async () => {
              setRemoveVersionTarget(null);
              await refreshLauncher();
            })
            .finally(() => setBusyVersionAction(null));
        }}
      />

      <ConfirmModal
        open={signOutConfirmOpen}
        title="Sign Out Veinry"
        message="Sign out of your Veinry Hub account? Your local Bedrock instances, packs, and Microsoft Xbox sign-in will stay untouched."
        confirmLabel="Sign Out"
        onCancel={() => setSignOutConfirmOpen(false)}
        onConfirm={() => {
          setSignOutConfirmOpen(false);
          void logout(false).then(() => navigate('/login', { replace: true }));
        }}
      />
    </div>
  );
}
