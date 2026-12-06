import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  HardDrive,
  Info,
  LogOut,
  RefreshCw,
  Sliders,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { SelectInput } from '../components/CustomInputs';
import { XboxAccountModal } from '../components/XboxAccountModal';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import {
  checkForLauncherUpdate,
  installLauncherUpdate,
  type LauncherUpdateCheckResult,
} from '../platform/updater';
import type {
  AndroidPlayAccountStatus,
  AppInfo,
  BedrockRuntimeKind,
  DiscordRpcStatus,
  LauncherPreferences,
  LinuxEngineProgress,
  LinuxEngineStatus,
  OnGameLaunchAction,
  StartupPageRoute,
  StorageStats,
} from '../platform/types';
import { Link, useRouter } from '../router/Router';

function runtimeBadgeLabel(kind: BedrockRuntimeKind | string): string {
  switch (kind) {
    case 'gdk':
      return 'GDK';
    case 'uwp':
      return 'UWP';
    case 'preview':
      return 'PREVIEW';
    case 'linux_winegdk':
      return 'WINEGDK';
    case 'linux_mcpelauncher':
      return 'LINUX';
    case 'android':
      return 'ANDROID';
    default:
      return String(kind || '').trim().toUpperCase();
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function LauncherSettingsPage() {
  const { bridge, capabilities } = usePlatform();
  const { status: authStatus, user, logout } = useAuth();
  const {
    status,
    activeXboxAccount,
    linuxEngineStatus,
    versions,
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
  const [clearCacheConfirmOpen, setClearCacheConfirmOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  // Launcher Behavior Preferences
  const [prefs, setPrefs] = useState<LauncherPreferences>({
    on_game_launch: 'keep',
    startup_page: '/',
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Storage & Custom Data Dir modal
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [storageModalOpen, setStorageModalOpen] = useState(false);
  const [customDirInput, setCustomDirInput] = useState('');
  const [savingCustomDir, setSavingCustomDir] = useState(false);

  // Discord RPC
  const [discordStatus, setDiscordStatus] = useState<DiscordRpcStatus | null>(null);
  const [discordSaving, setDiscordSaving] = useState(false);

  // Linux WineGDK Engine
  const [linuxEngineOverride, setLinuxEngineOverride] = useState<LinuxEngineStatus | null>(null);
  const [linuxEngineBusy, setLinuxEngineBusy] = useState<'setup' | null>(null);
  const [linuxEngineProgress, setLinuxEngineProgress] = useState<LinuxEngineProgress | null>(null);

  // Android Google Play Version Downloader
  const [androidPlayAccount, setAndroidPlayAccount] = useState<AndroidPlayAccountStatus | null>(null);
  const [androidPlayBusy, setAndroidPlayBusy] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInstalling, setUpdateInstalling] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<LauncherUpdateCheckResult | null>(null);
  const [updateStatusText, setUpdateStatusText] = useState<string | null>(null);

  const linuxEngine = linuxEngineOverride ?? linuxEngineStatus;
  const isXboxLoggedIn = Boolean(activeXboxAccount && activeXboxAccount.has_oauth_session);
  const hasLinuxStore =
    capabilities.platform === 'linux' && Boolean(linuxEngine?.xodus_authenticated);
  const hasAnyMcAuth = isXboxLoggedIn || hasLinuxStore;
  const launcher = bridge.launcher;

  const refreshStorageStats = useCallback(async () => {
    if (!launcher?.getStorageStats) return;
    try {
      const stats = await launcher.getStorageStats();
      setStorageStats(stats);
    } catch {
      // Ignore if unavailable
    }
  }, [launcher]);

  useEffect(() => {
    if (!launcher) return;
    let active = true;

    if (launcher.getDiscordRpcStatus) {
      void launcher
        .getDiscordRpcStatus()
        .then((st) => {
          if (active) setDiscordStatus(st);
        })
        .catch(() => {});
    }
    if (launcher.getLauncherPreferences) {
      void launcher
        .getLauncherPreferences()
        .then((p) => {
          if (active) setPrefs(p);
        })
        .catch(() => {});
    }
    if (launcher.getStorageStats) {
      void launcher
        .getStorageStats()
        .then((st) => {
          if (active) setStorageStats(st);
        })
        .catch(() => {});
    }
    if (launcher.getAppInfo) {
      void launcher
        .getAppInfo()
        .then((info) => {
          if (active) setAppInfo(info);
        })
        .catch(() => {});
    }
    if (capabilities.platform === 'linux' && launcher.getLinuxEngineStatus) {
      void launcher
        .getLinuxEngineStatus()
        .then((st) => {
          if (active) setLinuxEngineOverride(st);
        })
        .catch(() => {});
    }
    if (capabilities.platform === 'android' && launcher.getAndroidPlayAccountStatus) {
      void launcher
        .getAndroidPlayAccountStatus()
        .then((st) => {
          if (active) setAndroidPlayAccount(st);
        })
        .catch(() => {});
    }

    let unlistenEngine: (() => void) | null = null;
    if (
      capabilities.platform === 'linux' &&
      typeof window !== 'undefined' &&
      '__TAURI_INTERNALS__' in window
    ) {
      void import('@tauri-apps/api/event')
        .then(({ listen }) =>
          listen<LinuxEngineProgress>('linux-engine-progress', (event) => {
            if (active) setLinuxEngineProgress(event.payload);
          }),
        )
        .then((fn) => {
          if (active) {
            unlistenEngine = fn;
          } else {
            fn();
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      unlistenEngine?.();
    };
  }, [capabilities.platform, launcher]);

  const handleUpdatePrefs = async (
    nextLaunch: OnGameLaunchAction,
    nextStartup: StartupPageRoute,
  ) => {
    setPrefs({ on_game_launch: nextLaunch, startup_page: nextStartup });
    if (!launcher?.setLauncherPreferences) return;
    setSavingPrefs(true);
    try {
      const saved = await launcher.setLauncherPreferences(nextLaunch, nextStartup);
      setPrefs(saved);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to save launcher preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleToggleDiscordRpc = async () => {
    if (!launcher?.setDiscordRpcSettings || !discordStatus) return;
    setDiscordSaving(true);
    try {
      const next = await launcher.setDiscordRpcSettings(
        !discordStatus.enabled,
        discordStatus.client_id ?? null,
      );
      setDiscordStatus(next);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to update Discord Activity settings.',
      });
    } finally {
      setDiscordSaving(false);
    }
  };

  const handleSaveCustomDir = async (e: FormEvent) => {
    e.preventDefault();
    if (!launcher?.setCustomDataDir) return;
    setSavingCustomDir(true);
    try {
      const saved = await launcher.setCustomDataDir(customDirInput.trim() || null);
      setStorageModalOpen(false);
      await refreshStorageStats();
      setNotice({
        tone: 'ok',
        text: saved
          ? `Storage location updated to "${saved}". Restart Veinry to apply.`
          : 'Storage location reset to default. Restart Veinry to apply.',
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to update storage folder.',
      });
    } finally {
      setSavingCustomDir(false);
    }
  };

  const totalStorageBytes = storageStats
    ? storageStats.versions_bytes + storageStats.packs_bytes + storageStats.instances_bytes
    : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-main">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Manage your Minecraft account, launcher behavior, storage &amp; cache, Discord activity, and Veinry account.
        </p>
      </div>

      {/* Minecraft / Xbox Account (Desktop only; Android uses Play Store Minecraft) */}
      {capabilities.platform !== 'android' && (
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
            {hasAnyMcAuth ? 'Switch / Manage' : 'Sign in with Microsoft'}
          </button>
        </div>

        <div className="p-5 space-y-3">
          {hasAnyMcAuth ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-base font-extrabold text-main">
                  {isXboxLoggedIn && activeXboxAccount
                    ? activeXboxAccount.gamertag
                    : 'Microsoft Account Linked'}
                </div>
                <div className="font-mono text-xs text-muted">
                  {isXboxLoggedIn && activeXboxAccount
                    ? `XUID ${activeXboxAccount.xuid}`
                    : 'Ready to download and launch Minecraft Bedrock'}
                </div>
              </div>
              <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-ok">
                {activeXboxAccount?.owns_minecraft || hasLinuxStore
                  ? 'Minecraft Owned'
                  : 'Xbox Live Connected'}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted">
                {capabilities.platform === 'windows'
                  ? 'On Windows, Microsoft Store & Gaming Services verify your license on launch. Sign in to download specific versions or sync Xbox Live.'
                  : 'Not signed in. Sign in with your Microsoft account that owns Minecraft: Bedrock Edition.'}
              </span>
              <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary">
                {capabilities.platform === 'windows' ? 'Store Managed' : 'Sign in required'}
              </span>
            </div>
          )}
        </div>
      </section>
      )}

      {/* Launcher Behavior */}
      <section className="mc-panel">
        <div className="flex items-center gap-2.5 border-b-2 border-border px-5 py-3.5">
          <Sliders className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
            Launcher Behavior
          </h2>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2">
          {capabilities.platform !== 'android' && (
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                Action on Game Launch
              </label>
              <SelectInput
                ariaLabel="Action on Game Launch"
                disabled={savingPrefs}
                value={prefs.on_game_launch}
                options={[
                  { value: 'keep', label: 'Keep launcher open' },
                  { value: 'minimize', label: 'Minimize to taskbar' },
                  { value: 'hide', label: 'Hide window until exit' },
                ]}
                onChange={(val) =>
                  void handleUpdatePrefs(val as OnGameLaunchAction, prefs.startup_page)
                }
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block font-mono text-[11px] font-bold text-muted uppercase">
              Startup Page
            </label>
            <SelectInput
              ariaLabel="Startup Page"
              disabled={savingPrefs}
              value={prefs.startup_page}
              options={[
                { value: '/', label: 'Home' },
                { value: '/instances', label: 'Instances' },
                { value: '/discover/addons', label: 'Discover' },
              ]}
              onChange={(val) =>
                void handleUpdatePrefs(prefs.on_game_launch, val as StartupPageRoute)
              }
            />
          </div>
        </div>
      </section>

      {/* Android Google Play Version Downloader */}
      {capabilities.platform === 'android' && (
        <section className="mc-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <Download className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
                Google Play Version Downloader
              </h2>
            </div>

            {androidPlayAccount?.signedIn ? (
              <button
                type="button"
                disabled={androidPlayBusy}
                onClick={() => {
                  if (!launcher?.signOutAndroidPlayAccount) return;
                  setAndroidPlayBusy(true);
                  void launcher
                    .signOutAndroidPlayAccount()
                    .then((st) => setAndroidPlayAccount(st))
                    .finally(() => setAndroidPlayBusy(false));
                }}
                className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                disabled={androidPlayBusy || !launcher?.signInAndroidPlayAccount}
                onClick={() => {
                  if (!launcher?.signInAndroidPlayAccount) return;
                  setAndroidPlayBusy(true);
                  void launcher
                    .signInAndroidPlayAccount()
                    .then((st) => {
                      setAndroidPlayAccount(st);
                      if (st.signedIn) {
                        setNotice({
                          tone: 'ok',
                          text: `Connected Google Play account${st.email ? ` (${st.email})` : ''} for automatic version downloads.`,
                        });
                      }
                    })
                    .catch((err) => {
                      setNotice({
                        tone: 'err',
                        text:
                          err instanceof Error
                            ? err.message
                            : 'Google Play sign-in failed.',
                      });
                    })
                    .finally(() => setAndroidPlayBusy(false));
                }}
                className="mc-btn-accent cursor-pointer px-3.5 py-1.5 text-xs font-extrabold uppercase"
              >
                {androidPlayBusy ? 'Signing In...' : 'Sign In Google Play'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-main">
                {androidPlayAccount?.signedIn
                  ? androidPlayAccount.email || 'Google Play Connected'
                  : 'Sign in with the Google account that owns Minecraft on Play Store'}
              </div>
              <p className="text-xs text-muted">
                Used to download historical or specific Android Minecraft versions and verify Play ownership if Minecraft is not installed on the system.
              </p>
            </div>
            <span
              className={`mc-slot px-2.5 py-1 font-mono text-xs font-bold ${
                androidPlayAccount?.signedIn ? 'text-status-ok' : 'text-muted'
              }`}
            >
              {androidPlayAccount?.signedIn
                ? androidPlayAccount.minecraftOwned
                  ? 'Connected · Owned'
                  : 'Connected'
                : 'Not Signed In'}
            </span>
          </div>
        </section>
      )}

      {/* Linux WineGDK Engine */}
      {capabilities.platform === 'linux' && (
        <section className="mc-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <Cpu className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
                Linux WineGDK Engine
              </h2>
            </div>

            {linuxEngine && (
              <span
                className={`mc-slot px-2 py-0.5 font-mono text-[11px] font-bold ${
                  linuxEngine.ready ? 'text-status-ok' : 'text-logo-secondary'
                }`}
              >
                {linuxEngine.ready
                  ? 'Engine Ready'
                  : !linuxEngine.supported
                    ? 'Unsupported Arch'
                    : 'Setup Required'}
              </span>
            )}
          </div>

          <div className="space-y-4 p-5">
            <p className="text-xs text-muted">
              Runs official Windows GDK Bedrock builds natively on Linux via WineGDK and Xodus
              MSIXVC decryption.
            </p>

            {linuxEngine && (
              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="mc-slot p-2.5 space-y-1">
                  <div className="font-mono text-[10px] font-bold text-muted uppercase">
                    WineGDK
                  </div>
                  <div
                    className={`font-mono text-xs font-extrabold ${
                      linuxEngine.winegdk_installed ? 'text-status-ok' : 'text-main'
                    }`}
                  >
                    {linuxEngine.winegdk_installed ? linuxEngine.winegdk_rev : 'Not installed'}
                  </div>
                </div>

                <div className="mc-slot p-2.5 space-y-1">
                  <div className="font-mono text-[10px] font-bold text-muted uppercase">
                    Xodus CLI
                  </div>
                  <div
                    className={`font-mono text-xs font-extrabold ${
                      linuxEngine.xodus_installed ? 'text-status-ok' : 'text-main'
                    }`}
                  >
                    {linuxEngine.xodus_installed ? linuxEngine.xodus_rev : 'Not installed'}
                  </div>
                </div>

                <div className="mc-slot p-2.5 space-y-1">
                  <div className="font-mono text-[10px] font-bold text-muted uppercase">
                    GDK Runtime DLLs
                  </div>
                  <div
                    className={`font-mono text-xs font-extrabold ${
                      linuxEngine.gdk_deps_installed ? 'text-status-ok' : 'text-main'
                    }`}
                  >
                    {linuxEngine.gdk_deps_installed ? 'Verified' : 'Missing'}
                  </div>
                </div>
              </div>
            )}

            {linuxEngineBusy === 'setup' && linuxEngineProgress && (
              <div className="mc-slot p-3 space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[11px] font-bold text-main">
                  <span>
                    {linuxEngineProgress.component} ({linuxEngineProgress.stage})
                  </span>
                  {linuxEngineProgress.percent !== null && (
                    <span>{linuxEngineProgress.percent}%</span>
                  )}
                </div>
                {linuxEngineProgress.percent !== null && (
                  <div className="h-2 w-full overflow-hidden bg-icon-bg">
                    <div
                      className="h-full bg-accent transition-all"
                      style={{ width: `${linuxEngineProgress.percent}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {launcher?.setupLinuxEngine && (
                <button
                  type="button"
                  disabled={linuxEngineBusy !== null || (linuxEngine ? !linuxEngine.supported : false)}
                  onClick={() => {
                    setLinuxEngineBusy('setup');
                    setLinuxEngineProgress(null);
                    void launcher
                      .setupLinuxEngine?.()
                      .then(async (next) => {
                        setLinuxEngineOverride(next);
                        await refreshLauncher();
                        setNotice({
                          tone: 'ok',
                          text: 'Linux WineGDK engine setup complete.',
                        });
                      })
                      .catch((err) => {
                        setNotice({
                          tone: 'err',
                          text:
                            err instanceof Error ? err.message : 'Linux engine setup failed.',
                        });
                      })
                      .finally(() => setLinuxEngineBusy(null));
                  }}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {linuxEngineBusy === 'setup'
                      ? 'Setting Up Engine...'
                      : linuxEngine?.ready
                        ? 'Verify / Repair Engine'
                        : 'Install Linux Engine'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Storage, Cache & Cached Versions */}
      <section className="mc-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-4 w-4 text-logo-secondary" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
              Storage &amp; Cache
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {capabilities.platform === 'android' && launcher?.pickAndImportAndroidApk && (
              <button
                type="button"
                disabled={busyVersionAction !== null}
                onClick={() => {
                  setBusyVersionAction('import_android_apk');
                  void launcher
                    .pickAndImportAndroidApk?.()
                    .then(async (imported) => {
                      if (!imported) return;
                      await Promise.all([refreshLauncher(), refreshStorageStats()]);
                      setNotice({
                        tone: 'ok',
                        text: `Imported Android Minecraft ${imported.version}.`,
                      });
                    })
                    .catch((err) => {
                      setNotice({
                        tone: 'err',
                        text:
                          err instanceof Error ? err.message : 'Failed to import Android APK/APKS.',
                      });
                    })
                    .finally(() => setBusyVersionAction(null));
                }}
                className="mc-btn-accent cursor-pointer px-3 py-1.5 text-xs font-extrabold uppercase"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {busyVersionAction === 'import_android_apk' ? 'Importing...' : 'Import .apk / .apks'}
                </span>
              </button>
            )}
            {launcher?.clearUnusedCache && (
              <button
                type="button"
                disabled={busyVersionAction !== null}
                onClick={() => setClearCacheConfirmOpen(true)}
                className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold text-accent"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Unused Cache</span>
              </button>
            )}
            <button
              type="button"
              disabled={loading || busyVersionAction !== null || !launcher}
              onClick={() => {
                if (!launcher) return;
                setBusyVersionAction('scan');
                void launcher
                  .scanBedrockVersions()
                  .then(() => Promise.all([refreshLauncher(), refreshStorageStats()]))
                  .finally(() => setBusyVersionAction(null));
              }}
              className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${busyVersionAction === 'scan' || loading ? 'animate-spin' : ''}`}
              />
              <span>Re-scan</span>
            </button>
          </div>
        </div>

        <div className="divide-y divide-border">
          {/* Disk Breakdown */}
          {storageStats && (
            <div className="grid grid-cols-2 gap-3 px-5 py-3.5 sm:grid-cols-4">
              <div className="mc-slot p-2.5">
                <div className="font-mono text-[10px] font-bold text-muted uppercase">
                  Game Versions
                </div>
                <div className="mt-0.5 font-mono text-sm font-black text-main">
                  {formatBytes(storageStats.versions_bytes)}
                </div>
              </div>
              <div className="mc-slot p-2.5">
                <div className="font-mono text-[10px] font-bold text-muted uppercase">
                  Instances
                </div>
                <div className="mt-0.5 font-mono text-sm font-black text-main">
                  {formatBytes(storageStats.instances_bytes)}
                </div>
              </div>
              <div className="mc-slot p-2.5">
                <div className="font-mono text-[10px] font-bold text-muted uppercase">
                  Pack Library
                </div>
                <div className="mt-0.5 font-mono text-sm font-black text-main">
                  {formatBytes(storageStats.packs_bytes)}
                </div>
              </div>
              <div className="mc-slot p-2.5">
                <div className="font-mono text-[10px] font-bold text-muted uppercase">
                  Total Managed
                </div>
                <div className="mt-0.5 font-mono text-sm font-black text-accent">
                  {formatBytes(totalStorageBytes)}
                </div>
              </div>
            </div>
          )}

          {/* Launcher Data Location */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="font-mono text-[11px] font-bold text-muted uppercase">
                Launcher Data Location
                {storageStats?.custom_data_dir ? ' (Custom)' : ''}
              </div>
              <div className="truncate font-mono text-xs text-main">
                {storageStats?.data_dir ?? status?.data_dir ?? '—'}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {launcher?.setCustomDataDir && capabilities.platform !== 'android' && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomDirInput(storageStats?.custom_data_dir ?? '');
                    setStorageModalOpen(true);
                  }}
                  className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  Change Location
                </button>
              )}
              {(storageStats?.data_dir ?? status?.data_dir) &&
                launcher &&
                capabilities.platform !== 'android' && (
                <button
                  type="button"
                  onClick={() =>
                    void launcher.openPathInExplorer(storageStats?.data_dir ?? status!.data_dir)
                  }
                  className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Open</span>
                </button>
              )}
            </div>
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
            {status?.active_com_mojang && launcher && capabilities.platform !== 'android' && (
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
                      (ver.runtime_kind === 'gdk' ||
                        ver.runtime_kind === 'preview' ||
                        ver.runtime_kind === 'android') && (
                        <button
                          type="button"
                          disabled={busyVersionAction !== null}
                          onClick={() => {
                            setBusyVersionAction(`snap:${ver.id}`);
                            void launcher
                              .snapshotBedrockVersion(ver.id)
                              .then(async (snap) => {
                                await Promise.all([refreshLauncher(), refreshStorageStats()]);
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
                    {launcher && capabilities.platform !== 'android' && (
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

      {/* Discord Rich Presence (RPC) (Desktop only) */}
      {capabilities.platform !== 'android' && (
      <section className="mc-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
              Discord Activity
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {discordStatus && (
              <span
                className={`mc-slot px-2 py-0.5 font-mono text-[11px] font-bold ${
                  !discordStatus.enabled
                    ? 'text-muted'
                    : discordStatus.connected
                      ? 'text-status-ok'
                      : 'text-logo-secondary'
                }`}
              >
                {!discordStatus.enabled
                  ? 'Disabled'
                  : discordStatus.connected
                    ? 'Connected'
                    : 'Discord Not Running'}
              </span>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={discordStatus?.enabled ?? true}
              aria-label="Enable Discord Activity"
              disabled={discordSaving || !launcher?.setDiscordRpcSettings}
              onClick={() => void handleToggleDiscordRpc()}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-xs border-2 transition disabled:opacity-50 ${
                (discordStatus?.enabled ?? true)
                  ? 'border-status-ok/70 bg-status-ok/25'
                  : 'border-border bg-icon-bg'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-xs transition-transform ${
                  (discordStatus?.enabled ?? true)
                    ? 'translate-x-5 bg-status-ok'
                    : 'translate-x-0.5 bg-muted'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="space-y-0.5">
            <p className="text-xs text-muted">
              Automatically displays Veinry launcher status and your active Minecraft Bedrock instance on Discord.
            </p>
            {discordStatus?.detail && (
              <div className="font-mono text-[11px] text-muted">{discordStatus.detail}</div>
            )}
          </div>

          {launcher?.reconnectDiscordRpc && discordStatus?.enabled && !discordStatus.connected && (
            <button
              type="button"
              disabled={discordSaving}
              onClick={() => {
                setDiscordSaving(true);
                void launcher
                  .reconnectDiscordRpc?.()
                  .then((st) => {
                    if (st) setDiscordStatus(st);
                  })
                  .finally(() => setDiscordSaving(false));
              }}
              className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${discordSaving ? 'animate-spin' : ''}`} />
              <span>Reconnect</span>
            </button>
          )}
        </div>
      </section>
      )}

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

      {/* About & Diagnostics */}
      <section className="mc-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 text-logo-secondary" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-main">
              About &amp; Diagnostics
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {capabilities.isNative && (
              <button
                type="button"
                disabled={updateChecking || updateInstalling}
                onClick={() => {
                  setUpdateChecking(true);
                  setUpdateStatusText(null);
                  void checkForLauncherUpdate(capabilities.platform)
                    .then((res) => {
                      setPendingUpdate(res);
                      const currentVer = appInfo?.version ?? 'dev';
                      const formattedCurrent = currentVer === 'dev' ? 'dev' : `v${currentVer}`;
                      setUpdateStatusText(
                        res
                          ? `Update available: v${res.version}`
                          : `You are up to date (${formattedCurrent}).`,
                      );
                    })
                    .catch((err) => {
                      setUpdateStatusText(
                        err instanceof Error ? err.message : 'Unable to check for updates.',
                      );
                    })
                    .finally(() => setUpdateChecking(false));
                }}
                className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${updateChecking ? 'animate-spin' : ''}`} />
                <span>{updateChecking ? 'Checking...' : 'Check for Updates'}</span>
              </button>
            )}
            {status?.data_dir && launcher && (
              <button
                type="button"
                onClick={() => void launcher.openPathInExplorer(status.data_dir)}
                className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Open Data &amp; DB Folder</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-2">
          <div>
            <div className="font-mono text-[11px] font-bold text-muted uppercase">
              {capabilities.platform === 'android'
                ? 'Veinry Android Version'
                : 'Veinry Desktop Version'}
            </div>
            <div className="mt-0.5 font-mono text-sm font-extrabold text-main">
              {appInfo?.version === 'dev' || !appInfo?.version
                ? 'dev'
                : `v${appInfo.version}`}{' '}
              ({appInfo?.platform ?? capabilities.platform})
            </div>
          </div>
          <div className="min-w-0">
            <div className="font-mono text-[11px] font-bold text-muted uppercase">
              SQLite Database
            </div>
            <div className="mt-0.5 truncate font-mono text-xs text-muted">
              {appInfo?.db_path ?? (status?.data_dir ? `${status.data_dir}\\veinry-launcher.db` : '—')}
            </div>
          </div>
        </div>
        {(updateStatusText || pendingUpdate) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-border px-5 py-3">
            <span className="text-xs font-bold text-muted">
              {updateStatusText ?? `Update v${pendingUpdate?.version} is ready to install.`}
            </span>
            {pendingUpdate && (
              <button
                type="button"
                disabled={updateInstalling}
                onClick={() => {
                  setUpdateInstalling(true);
                  setUpdateProgress(null);
                  void installLauncherUpdate(
                    pendingUpdate,
                    (u) => bridge.openExternalUrl(u),
                    (done, total) => {
                      if (total && total > 0) {
                        setUpdateProgress(Math.min(100, Math.round((done / total) * 100)));
                      }
                    },
                  )
                    .catch((err) => {
                      setNotice({
                        tone: 'err',
                        text:
                          err instanceof Error ? err.message : 'Failed to install update.',
                      });
                    })
                    .finally(() => setUpdateInstalling(false));
                }}
                className="mc-btn-accent cursor-pointer px-3 py-1.5 text-xs font-extrabold uppercase disabled:opacity-60"
              >
                {updateInstalling
                  ? updateProgress !== null
                    ? `Installing ${updateProgress}%`
                    : 'Downloading...'
                  : pendingUpdate.canSelfUpdate
                    ? `Install v${pendingUpdate.version}`
                    : `Download v${pendingUpdate.version}`}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Change Storage Folder Modal */}
      {storageModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setStorageModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Change Storage Location"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <h2 className="text-lg font-black text-main">Storage Location</h2>
              <button
                type="button"
                aria-label="Close storage modal"
                onClick={() => setStorageModalOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveCustomDir(e)} className="space-y-3">
              <p className="text-xs text-muted">
                Choose a custom folder for Veinry instances, cached versions, and packs (leave empty to restore the default folder). Restart Veinry after saving.
              </p>
              <input
                type="text"
                aria-label="Custom storage folder path"
                value={customDirInput}
                onChange={(e) => setCustomDirInput(e.target.value)}
                placeholder={storageStats?.default_data_dir ?? 'D:\\Veinry'}
                className="mc-input w-full px-3 py-2 font-mono text-xs"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStorageModalOpen(false)}
                  className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustomDir}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase disabled:opacity-50"
                >
                  Save Location
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
              await Promise.all([refreshLauncher(), refreshStorageStats()]);
            })
            .finally(() => setBusyVersionAction(null));
        }}
      />

      <ConfirmModal
        open={clearCacheConfirmOpen}
        title="Clear Unused Cache"
        message={
          storageStats
            ? `Remove temporary download files and ${storageStats.unused_packs_count} unused pack(s) not attached to any instance?`
            : 'Remove temporary download files and unused cached packs?'
        }
        confirmLabel="Clear Cache"
        busy={busyVersionAction === 'clear_cache'}
        onCancel={() => setClearCacheConfirmOpen(false)}
        onConfirm={() => {
          if (!launcher?.clearUnusedCache) return;
          setBusyVersionAction('clear_cache');
          void launcher
            .clearUnusedCache()
            .then(async (res) => {
              setClearCacheConfirmOpen(false);
              await Promise.all([refreshLauncher(), refreshStorageStats()]);
              setNotice({
                tone: 'ok',
                text: `Cleared ${res.removed_packs_count} unused pack(s) and freed ${formatBytes(res.freed_bytes)}.`,
              });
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
