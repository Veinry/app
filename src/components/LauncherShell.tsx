import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Compass,
  Download,
  ExternalLink,
  Gamepad2,
  Home,
  Layers,
  Loader2,
  LogOut,
  Settings,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import {
  checkForLauncherUpdate,
  installLauncherUpdate,
  type LauncherUpdateCheckResult,
} from '../platform/updater';
import { Link, useRouter } from '../router/Router';
import { VeinryLogo } from './VeinryLogo';
import { XboxAccountModal } from './XboxAccountModal';

export function LauncherShell({ children }: { children: ReactNode }) {
  const { bridge, capabilities } = usePlatform();
  const { status: authStatus, user, logout } = useAuth();
  const {
    activeXboxAccount,
    linuxEngineStatus,
    provisioningInstances,
    notice,
    setNotice,
  } = useLauncher();
  const { pathname, navigate } = useRouter();

  const [xboxModalOpen, setXboxModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const startupAppliedRef = useRef(false);
  const updateCheckedRef = useRef(false);
  const [availableUpdate, setAvailableUpdate] = useState<LauncherUpdateCheckResult | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updatePercent, setUpdatePercent] = useState<number | null>(null);

  useEffect(() => {
    if (updateCheckedRef.current || !capabilities.isNative) return;
    updateCheckedRef.current = true;
    let active = true;
    void checkForLauncherUpdate(capabilities.platform)
      .then((res) => {
        if (!active || !res) return;
        if (res.currentVersion === 'dev' || res.currentVersion.endsWith('-dev')) {
          return;
        }
        setAvailableUpdate(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [capabilities.isNative, capabilities.platform]);

  useEffect(() => {
    if (startupAppliedRef.current) return;
    startupAppliedRef.current = true;
    if (pathname !== '/' || !bridge.launcher?.getLauncherPreferences) return;
    let active = true;
    void bridge.launcher
      .getLauncherPreferences()
      .then((prefs) => {
        if (!active) return;
        if (prefs.startup_page && prefs.startup_page !== '/') {
          navigate(prefs.startup_page, { replace: true });
        }
      })
      .catch(() => {
        // Ignore preference load failures on startup
      });
    return () => {
      active = false;
    };
  }, [bridge.launcher, navigate, pathname]);

  useEffect(() => {
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [userMenuOpen]);

  const navItems = [
    { to: '/', label: 'Home', icon: Home, active: pathname === '/' },
    {
      to: '/discover/addons',
      label: 'Discover',
      icon: Compass,
      active:
        pathname.startsWith('/discover/') ||
        /^\/(addons|resource-packs|behavior-packs|shaders|worlds|schematics|skins)\//.test(
          pathname,
        ),
    },
    {
      to: '/instances',
      label: 'Instances',
      icon: Layers,
      active:
        pathname === '/instances' ||
        pathname === '/profiles' ||
        pathname === '/versions' ||
        pathname === '/library',
    },
    {
      to: '/settings',
      label: 'Settings',
      icon: Settings,
      active: pathname === '/settings' || pathname.startsWith('/settings/'),
    },
  ];

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    await logout(false);
    navigate('/login', { replace: true });
  };

  const isXboxLoggedIn = Boolean(activeXboxAccount && activeXboxAccount.has_oauth_session);
  const hasLinuxStore =
    capabilities.platform === 'linux' && Boolean(linuxEngineStatus?.xodus_authenticated);
  const hasAnyMcAuth = isXboxLoggedIn || hasLinuxStore;

  return (
    <div className="mc-grid-backdrop flex min-h-screen overflow-x-clip text-main md:h-screen md:overflow-hidden">
      {/* Fixed-height Left Launcher Sidebar */}
      <aside
        aria-label="Launcher Navigation"
        className="hidden w-64 shrink-0 flex-col justify-between border-r-2 border-border bg-sidebar md:flex md:h-screen"
      >
        {/* Top Brand + Nav */}
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
          <Link to="/" className="flex items-center gap-3 px-1">
            <VeinryLogo size={36} />
            <span className="font-display text-xl font-bold tracking-wider text-main">VEINRY</span>
          </Link>

          <nav aria-label="Primary Navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 rounded-xs border-2 px-3 py-2 text-sm font-bold transition ${
                    item.active
                      ? 'mc-slot border-accent/60 text-accent'
                      : 'border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Accounts (Minimal Playing As + Veinry Sign In) */}
        <div className="relative shrink-0 space-y-2 border-t-2 border-border p-3" ref={userMenuRef}>
          {/* Single Minecraft / Xbox "Playing as" Button (Desktop only; Android Play Store app manages its own account) */}
          {capabilities.platform !== 'android' && (
            <button
              type="button"
              aria-label="Playing as Minecraft account"
              onClick={() => setXboxModalOpen(true)}
              className={`mc-panel-muted flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left transition ${
                hasAnyMcAuth
                  ? 'hover:border-accent/60'
                  : 'border-status-exp/50 hover:border-accent'
              }`}
            >
              <div
                className={`mc-slot flex h-8 w-8 shrink-0 items-center justify-center ${
                  hasAnyMcAuth ? 'text-status-ok' : 'text-status-exp'
                }`}
              >
                {hasAnyMcAuth ? (
                  <Gamepad2 className="h-4 w-4" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[10px] font-bold text-muted uppercase">
                  {isXboxLoggedIn
                    ? 'Playing as'
                    : hasLinuxStore
                      ? 'Store Linked'
                      : 'Minecraft Account'}
                </div>
                <div className="truncate text-xs font-extrabold text-main">
                  {isXboxLoggedIn && activeXboxAccount
                    ? activeXboxAccount.gamertag
                    : hasLinuxStore
                      ? 'Microsoft Store (Xodus)'
                      : 'Sign in required'}
                </div>
              </div>
            </button>
          )}

          {/* Veinry Hub Account Button / Menu */}
          {authStatus === 'authenticated' && user ? (
            <>
              <button
                type="button"
                aria-label={`Account menu for @${user.username}`}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="mc-btn flex w-full cursor-pointer items-center justify-start gap-2.5 px-3 py-2 text-left"
              >
                <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface text-[10px] font-bold text-accent">
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    user.username.slice(0, 2).toUpperCase()
                  )}
                </div>
                <span className="truncate font-mono text-xs font-bold text-main">
                  @{user.username}
                </span>
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="Launcher account menu"
                  className="mc-panel absolute bottom-full left-3 right-3 z-40 mb-2 p-2 space-y-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      void bridge.openExternalUrl(`https://veinry.com/user/${user.username}`);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xs px-3 py-1.5 text-sm font-bold text-muted hover:bg-icon-bg hover:text-main"
                  >
                    <span className="flex items-center gap-2">
                      <User className="h-4 w-4" />
                      <span>Web Profile</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      void bridge.openExternalUrl('https://veinry.com/creator');
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xs px-3 py-1.5 text-sm font-bold text-muted hover:bg-icon-bg hover:text-main"
                  >
                    <span>Open Creator Studio</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                  <Link
                    role="menuitem"
                    to="/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xs px-3 py-1.5 text-sm font-bold text-muted hover:bg-icon-bg hover:text-main"
                  >
                    <Settings className="h-4 w-4" />
                    <span>Launcher Settings</span>
                  </Link>
                  <div className="border-t border-border pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleSignOut()}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-3 py-1.5 text-sm font-bold text-status-err hover:bg-status-err/10"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <Link
              to="/login"
              className="mc-btn-accent flex w-full items-center justify-center gap-2 py-2 text-xs font-extrabold uppercase tracking-wide"
            >
              <User className="h-3.5 w-3.5" />
              <span>Sign In Veinry</span>
            </Link>
          )}
        </div>
      </aside>

      {/* Main Scrollable Content Area */}
      <div className="launcher-mobile-top-gap flex min-w-0 flex-1 flex-col md:h-screen md:overflow-y-auto">
        {Object.entries(provisioningInstances).length > 0 && (
          <div className="space-y-2 px-4 pt-3 sm:px-6">
            {Object.entries(provisioningInstances).map(([id, item]) => (
              <div
                key={id}
                role="status"
                aria-live="polite"
                className="mc-panel relative overflow-hidden border-accent/70 bg-accent/10 px-4 py-2.5 text-sm text-main"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
                    <Download className="h-4 w-4 shrink-0 text-accent" />
                    <span className="truncate font-bold">
                      &ldquo;{item.instanceName}&rdquo;: {item.message}
                    </span>
                  </div>
                  <span className="mc-slot shrink-0 px-2 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                    {item.percent !== null ? `${item.percent}%` : item.stage}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-icon-bg">
                  {item.percent !== null ? (
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-200"
                      style={{ width: `${item.percent}%` }}
                    />
                  ) : (
                    <div className="h-full w-1/2 animate-pulse rounded-full bg-accent" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {availableUpdate && (
          <div className="px-4 pt-3 sm:px-6">
            <div
              role="status"
              className="mc-panel flex flex-wrap items-center justify-between gap-3 border-accent/70 bg-accent/10 px-4 py-2.5 text-sm text-main"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Download className="h-4 w-4 shrink-0 text-accent" />
                <span className="truncate font-bold">
                  Veinry v{availableUpdate.version} is available (current v{availableUpdate.currentVersion}).
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={updateBusy}
                  onClick={() => {
                    setUpdateBusy(true);
                    setUpdatePercent(null);
                    void installLauncherUpdate(
                      availableUpdate,
                      (u) => bridge.openExternalUrl(u),
                      (done, total) => {
                        if (total && total > 0) {
                          setUpdatePercent(Math.min(100, Math.round((done / total) * 100)));
                        }
                      },
                    )
                      .catch((err) => {
                        setNotice({
                          tone: 'err',
                          text:
                            err instanceof Error
                              ? err.message
                              : 'Failed to install launcher update.',
                        });
                      })
                      .finally(() => setUpdateBusy(false));
                  }}
                  className="mc-btn-accent cursor-pointer px-3 py-1 text-xs font-extrabold uppercase disabled:opacity-60"
                >
                  {updateBusy
                    ? updatePercent !== null
                      ? `Updating ${updatePercent}%`
                      : 'Updating...'
                    : availableUpdate.canSelfUpdate
                      ? 'Update Now'
                      : 'Download Update'}
                </button>
                <button
                  type="button"
                  aria-label="Dismiss update banner"
                  disabled={updateBusy}
                  onClick={() => setAvailableUpdate(null)}
                  className="cursor-pointer p-1 text-muted hover:text-main"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {notice && (
          <div className="px-4 pt-3 sm:px-6">
            <div
              role={notice.tone === 'err' ? 'alert' : 'status'}
              className={`mc-panel flex items-center justify-between gap-3 px-4 py-2.5 text-sm ${
                notice.tone === 'err'
                  ? 'border-status-err/50 bg-status-err/10 text-status-err'
                  : notice.tone === 'warn'
                    ? 'border-status-exp/50 bg-status-exp/10 text-status-exp'
                    : 'border-status-ok/50 bg-status-ok/10 text-status-ok'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setNotice(null)}
                className="cursor-pointer p-1 opacity-75 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main className="launcher-mobile-main-pad mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </main>

        {/* Compact Narrow-Window Bottom Nav */}
        <nav
          aria-label="Mobile Navigation"
          className="launcher-mobile-bottom-nav fixed inset-x-0 bottom-0 z-30 flex items-stretch gap-1 border-t border-border bg-sidebar/95 px-2 pt-1.5 backdrop-blur-xs md:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xs py-1 text-[10px] font-bold ${
                  item.active ? 'bg-surface text-accent' : 'text-muted'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <XboxAccountModal open={xboxModalOpen} onClose={() => setXboxModalOpen(false)} />
    </div>
  );
}
