import { useState } from 'react';
import {
  ExternalLink,
  FolderOpen,
  Gamepad2,
  HardDrive,
  LogOut,
  RefreshCw,
  User,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { XboxAccountModal } from '../components/XboxAccountModal';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import { Link, useRouter } from '../router/Router';

export function LauncherSettingsPage() {
  const { bridge, capabilities } = usePlatform();
  const { status: authStatus, user, logout } = useAuth();
  const {
    status,
    activeXboxAccount,
    versions,
    refreshLauncher,
    loading,
  } = useLauncher();
  const { navigate } = useRouter();
  const [xboxModalOpen, setXboxModalOpen] = useState(false);

  const isXboxLoggedIn = Boolean(activeXboxAccount && activeXboxAccount.has_oauth_session);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-main">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Manage your Minecraft account, local storage directories, and Veinry account.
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

      {/* Storage & Paths */}
      <section className="mc-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-4 w-4 text-logo-secondary" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
              Storage & Runtime
            </h2>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshLauncher()}
            className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-scan</span>
          </button>
        </div>

        <div className="divide-y divide-border">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="font-mono text-[11px] font-bold text-muted uppercase">
                Launcher Data
              </div>
              <div className="truncate font-mono text-xs text-main">
                {status?.data_dir ?? '—'}
              </div>
            </div>
            {status?.data_dir && bridge.launcher && (
              <button
                type="button"
                onClick={() => void bridge.launcher?.openPathInExplorer(status.data_dir)}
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
            {status?.active_com_mojang && bridge.launcher && (
              <button
                type="button"
                onClick={() =>
                  void bridge.launcher?.openPathInExplorer(status.active_com_mojang!)
                }
                className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold shrink-0"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Open</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="space-y-0.5">
              <div className="font-mono text-[11px] font-bold text-muted uppercase">
                Registered Versions
              </div>
              <div className="text-xs text-main">
                {versions.length} Bedrock build{versions.length === 1 ? '' : 's'} available
              </div>
            </div>
            <Link
              to="/instances?tab=versions"
              className="mc-btn px-3 py-1.5 text-xs font-bold text-accent"
            >
              Manage Versions
            </Link>
          </div>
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
                  onClick={() => {
                    void logout(false).then(() => navigate('/login', { replace: true }));
                  }}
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
    </div>
  );
}
