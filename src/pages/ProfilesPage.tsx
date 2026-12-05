import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  HardDrive,
  Layers,
  Package,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { BedrockVersionOption } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { SelectInput } from '../components/CustomInputs';
import { StatusBadge } from '../components/StatusBadge';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import type {
  BedrockInstallation,
  BedrockRuntimeKind,
  LauncherStatus,
  LocalPack,
  ProfileDetail,
  ProfileSummary,
  XboxAccount,
  XboxDeviceCodeSession,
} from '../platform/types';
import { Link } from '../router/Router';

type WorkspaceTab = 'profiles' | 'versions' | 'library';

const PROFILE_COLORS = ['#5EB2E5', '#88C0D0', '#34D399', '#F59E0B', '#F87171'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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

export function ProfilesPage({
  bedrockVersionsLoader,
  initialTab = 'profiles',
}: {
  bedrockVersionsLoader?: () => Promise<BedrockVersionOption[]>;
  initialTab?: WorkspaceTab;
}) {
  const { bridge, capabilities } = usePlatform();
  const { listBedrockVersions } = useAuth();
  const {
    activeProfileId: globalActiveProfileId,
    setActiveProfileId: setGlobalActiveProfileId,
    refreshLauncher,
  } = useLauncher();
  const launcher = bridge.launcher;

  const [tab, setTab] = useState<WorkspaceTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [status, setStatus] = useState<LauncherStatus | null>(null);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [profileDetail, setProfileDetail] = useState<ProfileDetail | null>(null);
  const [versions, setVersions] = useState<BedrockInstallation[]>([]);
  const [catalogVersions, setCatalogVersions] = useState<BedrockVersionOption[]>([]);
  const [localPacks, setLocalPacks] = useState<LocalPack[]>([]);
  const [xboxAccounts, setXboxAccounts] = useState<XboxAccount[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Create Profile modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBedrockVersion, setNewBedrockVersion] = useState('26.65');
  const [newVersionId, setNewVersionId] = useState<string>('');
  const [newDescription, setNewDescription] = useState('');
  const [newColor, setNewColor] = useState(PROFILE_COLORS[0]);

  // Register custom version form
  const [regOpen, setRegOpen] = useState(false);
  const [regVersion, setRegVersion] = useState('1.21.120');
  const [regLabel, setRegLabel] = useState('');
  const [regKind, setRegKind] = useState<BedrockRuntimeKind>('gdk');
  const [regDir, setRegDir] = useState('');
  const [regExec, setRegExec] = useState('');
  const [regComMojang, setRegComMojang] = useState('');

  // Download specific version form (requires Microsoft / Xbox ownership)
  const [dlOpen, setDlOpen] = useState(false);
  const [dlVersion, setDlVersion] = useState('1.21.120');
  const [dlUpdateId, setDlUpdateId] = useState('');
  const [dlPackageUrl, setDlPackageUrl] = useState('');

  // Import local pack path
  const [importPath, setImportPath] = useState('');

  // Add from library picker
  const [libraryAddPackId, setLibraryAddPackId] = useState('');

  // Microsoft / Xbox Account modal
  const [xboxModalOpen, setXboxModalOpen] = useState(false);
  const [xboxClientId, setXboxClientId] = useState('');
  const [deviceCodeSession, setDeviceCodeSession] = useState<XboxDeviceCodeSession | null>(null);
  const [deviceCodeStatus, setDeviceCodeStatus] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!launcher) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [st, profs, vers, packs, accs, clientId] = await Promise.all([
        launcher.getLauncherStatus(),
        launcher.listProfiles(),
        launcher.scanBedrockVersions(),
        launcher.listLocalPacks(),
        launcher.listXboxAccounts(),
        launcher.getXboxClientId(),
      ]);
      setStatus(st);
      setProfiles(profs);
      setVersions(vers);
      setLocalPacks(packs);
      setXboxAccounts(accs);
      setXboxClientId(clientId ?? '');

      if (vers.length > 0 && !newVersionId) {
        setNewVersionId(vers[0].id);
        setNewBedrockVersion(vers[0].version);
      }

      const preferredId =
        selectedProfileId && profs.some((p) => p.id === selectedProfileId)
          ? selectedProfileId
          : (globalActiveProfileId && profs.some((p) => p.id === globalActiveProfileId)
              ? globalActiveProfileId
              : st.active_profile_id && profs.some((p) => p.id === st.active_profile_id)
                ? st.active_profile_id
                : profs[0]?.id ?? null);
      setSelectedProfileId(preferredId);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to initialize desktop launcher runtime.',
      });
    } finally {
      setLoading(false);
    }
  }, [globalActiveProfileId, launcher, newVersionId, selectedProfileId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    let active = true;
    const loader = bedrockVersionsLoader ?? (() => listBedrockVersions());
    loader()
      .then((list) => {
        if (active) setCatalogVersions(list);
      })
      .catch(() => {
        // Offline fallback handled gracefully
      });
    return () => {
      active = false;
    };
  }, [bedrockVersionsLoader, listBedrockVersions]);

  const loadSelectedDetail = useCallback(
    async (profileId: string | null) => {
      if (!launcher || !profileId) {
        setProfileDetail(null);
        return;
      }
      try {
        const detail = await launcher.getProfileDetail(profileId);
        setProfileDetail(detail);
      } catch (err) {
        setNotice({
          tone: 'err',
          text: err instanceof Error ? err.message : 'Failed to load profile detail.',
        });
      }
    },
    [launcher],
  );

  useEffect(() => {
    void loadSelectedDetail(selectedProfileId);
  }, [loadSelectedDetail, selectedProfileId]);

  // Device Code auto-polling
  useEffect(() => {
    if (!launcher || !deviceCodeSession) return;
    let cancelled = false;
    const intervalMs = Math.max(deviceCodeSession.interval, 3) * 1000;

    const timer = window.setInterval(() => {
      void launcher
        .pollXboxDeviceCode(deviceCodeSession.device_code)
        .then(async (res) => {
          if (cancelled) return;
          if (res.status === 'authorized' && res.account) {
            setDeviceCodeSession(null);
            setDeviceCodeStatus(null);
            setNotice({
              tone: 'ok',
              text: `Signed in to Xbox Live as ${res.account.gamertag} (XUID ${res.account.xuid}).`,
            });
            await loadAll();
          } else if (res.status === 'expired' || res.status === 'error') {
            setDeviceCodeSession(null);
            setDeviceCodeStatus(res.detail ?? `Device code ${res.status}.`);
          } else {
            setDeviceCodeStatus(
              res.status === 'slow_down'
                ? 'Waiting for Microsoft authorization (slowing poll)...'
                : 'Waiting for sign-in confirmation in your browser...',
            );
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setDeviceCodeStatus(err instanceof Error ? err.message : 'Polling failed.');
          }
        });
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [deviceCodeSession, launcher, loadAll]);

  const mergedBedrockVersionOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string }> = [];
    for (const v of versions) {
      if (!seen.has(v.version)) {
        seen.add(v.version);
        opts.push({
          value: v.version,
          label: `${v.version} (${runtimeBadgeLabel(v.runtime_kind)} Installed)`,
        });
      }
    }
    for (const cv of catalogVersions) {
      if (!seen.has(cv.value)) {
        seen.add(cv.value);
        opts.push({ value: cv.value, label: cv.label });
      }
    }
    if (opts.length === 0) {
      opts.push({ value: '26.65', label: '26.65' });
    }
    return opts;
  }, [catalogVersions, versions]);

  if (!capabilities.isNative || !launcher) {
    return (
      <section className="mc-panel mx-auto max-w-3xl p-6 sm:p-8 space-y-5">
        <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary uppercase">
          Desktop Launcher Only
        </span>
        <h1 className="text-2xl font-black text-main">Veinry Bedrock Launcher</h1>
        <p className="text-base leading-relaxed text-muted">
          Isolated multi-version Bedrock profiles, local SHA-256 verification, NTFS junction sync,
          and Microsoft/Xbox launching run inside the native Tauri v2 Desktop app.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/download" className="mc-btn-accent px-5 py-2.5 text-sm font-extrabold">
            <Download className="h-4 w-4" />
            <span>Get Veinry Desktop</span>
          </Link>
          <Link to="/discover/addons" className="mc-btn px-4 py-2.5 text-sm font-bold">
            <Compass className="h-4 w-4" />
            <span>Browse Addons</span>
          </Link>
        </div>
      </section>
    );
  }

  const handleCreateProfile = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction('create_profile');
    setNotice(null);
    try {
      const created = await launcher.createProfile({
        name: newName,
        bedrock_version: newBedrockVersion,
        version_id: newVersionId || null,
        description: newDescription,
        icon_color: newColor,
      });
      setCreateOpen(false);
      setNewName('');
      setNewDescription('');
      setSelectedProfileId(created.id);
      setGlobalActiveProfileId(created.id);
      await loadAll();
      await refreshLauncher();
      setNotice({ tone: 'ok', text: `Created profile "${created.name}".` });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to create profile.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLaunchProfile = async (profileId: string) => {
    const activeAcc = status?.active_xbox_account ?? xboxAccounts.find((a) => a.is_active) ?? null;
    if (capabilities.platform !== 'windows' && (!activeAcc || !activeAcc.has_oauth_session)) {
      setNotice({
        tone: 'err',
        text: 'Microsoft / Xbox Live login (with Minecraft ownership) is required to launch on this platform.',
      });
      setXboxModalOpen(true);
      return;
    }
    setBusyAction(`launch:${profileId}`);
    setNotice(null);
    try {
      const res = await launcher.launchProfile(profileId);
      await loadAll();
      await loadSelectedDetail(profileId);
      setNotice({
        tone: 'ok',
        text: `Launched Bedrock ${res.version_used} (${runtimeBadgeLabel(res.runtime_kind)}) with ${res.synced_packs} synced pack(s).`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to launch Minecraft Bedrock.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadVersion = async (e: FormEvent) => {
    e.preventDefault();
    const activeAcc = status?.active_xbox_account ?? xboxAccounts.find((a) => a.is_active) ?? null;
    if (!activeAcc || !activeAcc.has_oauth_session) {
      setNotice({
        tone: 'err',
        text: 'Sign in with Microsoft / Xbox (owning Minecraft for Windows) to download specific versions.',
      });
      setXboxModalOpen(true);
      return;
    }
    setBusyAction('dl_ver');
    setNotice(null);
    try {
      const created = await launcher.downloadBedrockVersion({
        version: dlVersion,
        update_id: dlUpdateId.trim() || null,
        package_url: dlPackageUrl.trim() || null,
      });
      setDlOpen(false);
      setDlUpdateId('');
      setDlPackageUrl('');
      await loadAll();
      setNotice({
        tone: 'ok',
        text: `Downloaded & registered Bedrock ${created.version} (${created.label}).`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to download Bedrock version.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncProfile = async (profileId: string) => {
    setBusyAction(`sync:${profileId}`);
    setNotice(null);
    try {
      const res = await launcher.syncProfile(profileId);
      await loadAll();
      await loadSelectedDetail(profileId);
      setNotice({
        tone: 'ok',
        text: `Synced ${res.linked_count} pack folder(s) to ${res.com_mojang_dir}.`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to sync profile to com.mojang.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePack = async (profileId: string, packId: string, enabled: boolean) => {
    setBusyAction(`toggle:${packId}`);
    try {
      await launcher.toggleProfilePack(profileId, packId, enabled);
      await loadAll();
      await loadSelectedDetail(profileId);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to toggle pack.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemovePackFromProfile = async (profileId: string, packId: string) => {
    setBusyAction(`rm:${packId}`);
    try {
      await launcher.removePackFromProfile(profileId, packId);
      await loadAll();
      await loadSelectedDetail(profileId);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove pack from profile.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!importPath.trim()) return;
    setBusyAction('import');
    setNotice(null);
    try {
      const imported = await launcher.importLocalPackFile(
        importPath.trim(),
        undefined,
        selectedProfileId ?? undefined,
      );
      setImportPath('');
      await loadAll();
      if (selectedProfileId) await loadSelectedDetail(selectedProfileId);
      setNotice({
        tone: 'ok',
        text: `Imported ${imported.file_name} (SHA-256 ${imported.sha256.slice(0, 12)}…).`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to import local pack.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegisterVersion = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction('reg_ver');
    setNotice(null);
    try {
      const created = await launcher.registerBedrockVersion({
        version: regVersion,
        label: regLabel || undefined,
        runtime_kind: regKind,
        install_dir: regDir,
        executable_path: regExec || null,
        com_mojang_dir: regComMojang || null,
      });
      setRegOpen(false);
      setRegDir('');
      setRegExec('');
      setRegLabel('');
      await loadAll();
      setNotice({
        tone: 'ok',
        text: `Registered Bedrock ${created.version} (${created.label}).`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to register Bedrock version.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartXboxAuth = async () => {
    setBusyAction('xbox_start');
    setDeviceCodeStatus(null);
    try {
      await launcher.setXboxClientId(xboxClientId.trim() || null);
      const session = await launcher.startXboxDeviceCode();
      setDeviceCodeSession(session);
      setDeviceCodeStatus('Enter the code above on microsoft.com/link to authorize Xbox Live.');
    } catch (err) {
      setDeviceCodeStatus(
        err instanceof Error ? err.message : 'Failed to start Microsoft device code flow.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const activeXbox = status?.active_xbox_account ?? xboxAccounts.find((a) => a.is_active) ?? null;

  return (
    <div className="space-y-6">
      {/* Top Launcher Bar (Modrinth-style header) */}
      <section className="mc-panel p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mc-slot px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent uppercase">
                {capabilities.runtimeLabel}
              </span>
              <StatusBadge
                status={versions.length > 0 ? 'ok' : 'degraded'}
                label={
                  versions.length > 0
                    ? `${versions.length} Bedrock Build${versions.length > 1 ? 's' : ''} Ready`
                    : 'No Runtime Detected'
                }
              />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-main">
              Instances
            </h1>
            <p className="text-sm text-muted">
              Isolated Bedrock instances, multi-version runtimes, SHA-256 verified downloads, and
              manifest UUID conflict checks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setXboxModalOpen(true)}
              className="mc-btn cursor-pointer px-3.5 py-2 text-xs font-bold"
            >
              <UserCheck className="h-4 w-4 text-accent" />
              <span>
                {activeXbox && activeXbox.has_oauth_session
                  ? `Xbox: ${activeXbox.gamertag}`
                  : 'Microsoft / Xbox Sign In'}
              </span>
            </button>

            {status?.active_com_mojang && (
              <button
                type="button"
                onClick={() => void launcher.openPathInExplorer(status.active_com_mojang!)}
                className="mc-btn cursor-pointer px-3.5 py-2 text-xs font-bold text-muted hover:text-main"
              >
                <FolderOpen className="h-4 w-4" />
                <span>com.mojang</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase tracking-wide"
            >
              <Plus className="h-4 w-4" />
              <span>New Instance</span>
            </button>
          </div>
        </div>

        {/* Workspace Sub-Navigation Tabs */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-border pt-4">
          <div className="mc-slot inline-flex flex-wrap gap-1 p-1">
            <button
              type="button"
              onClick={() => setTab('profiles')}
              className={`cursor-pointer rounded-xs px-3.5 py-1.5 font-mono text-xs font-bold uppercase transition ${
                tab === 'profiles' ? 'mc-btn text-accent' : 'text-muted hover:text-main'
              }`}
            >
              Instances ({profiles.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('versions')}
              className={`cursor-pointer rounded-xs px-3.5 py-1.5 font-mono text-xs font-bold uppercase transition ${
                tab === 'versions' ? 'mc-btn text-accent' : 'text-muted hover:text-main'
              }`}
            >
              Versions ({versions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('library')}
              className={`cursor-pointer rounded-xs px-3.5 py-1.5 font-mono text-xs font-bold uppercase transition ${
                tab === 'library' ? 'mc-btn text-accent' : 'text-muted hover:text-main'
              }`}
            >
              Local Library ({localPacks.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="mc-btn cursor-pointer px-3 py-1.5 font-mono text-xs font-bold text-muted hover:text-main"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      {notice && (
        <div
          role={notice.tone === 'err' ? 'alert' : 'status'}
          className={`mc-panel flex items-center justify-between gap-3 px-4 py-3 text-sm ${
            notice.tone === 'err'
              ? 'border-status-err/50 bg-status-err/10 text-status-err'
              : 'border-status-ok/50 bg-status-ok/10 text-status-ok'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="cursor-pointer p-1 opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: PROFILES (INSTANCES) */}
      {tab === 'profiles' && (
        <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Left Profile List */}
          <aside className="space-y-3">
            {profiles.length === 0 ? (
              <div className="mc-panel p-6 text-center space-y-3">
                <p className="text-sm font-bold text-main">No Bedrock profiles yet</p>
                <p className="text-xs text-muted">
                  Create an isolated profile to organize add-ons, shaders, and worlds.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
                >
                  Create First Profile
                </button>
              </div>
            ) : (
              profiles.map((prof) => {
                const selected = prof.id === selectedProfileId;
                return (
                  <div
                    key={prof.id}
                    className={`mc-panel p-4 transition ${
                      selected ? 'border-accent/80 ring-1 ring-accent/30' : 'hover:border-accent/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProfileId(prof.id);
                          setGlobalActiveProfileId(prof.id);
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                      >
                        <div
                          className="mc-slot flex h-10 w-10 shrink-0 items-center justify-center font-mono text-sm font-black uppercase"
                          style={{ color: prof.icon_color || '#5EB2E5' }}
                        >
                          {prof.name.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="truncate text-sm font-extrabold text-main">
                              {prof.name}
                            </h2>
                            {prof.is_synced && (
                              <span className="rounded-xs bg-status-ok/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-ok">
                                SYNCED
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                            <span className="text-logo-secondary">v{prof.bedrock_version}</span>
                            <span>•</span>
                            <span>
                              {prof.enabled_pack_count}/{prof.pack_count} packs
                            </span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={`Play ${prof.name}`}
                        disabled={busyAction !== null}
                        onClick={() => void handleLaunchProfile(prof.id)}
                        className="mc-btn-accent shrink-0 cursor-pointer p-2 disabled:opacity-50"
                        title="Sync & Launch Minecraft Bedrock"
                      >
                        <Play className="h-4 w-4 fill-current" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </aside>

          {/* Right Profile Detail & Pack Manager */}
          <section className="space-y-5 min-w-0">
            {profileDetail ? (
              <>
                <div className="mc-panel p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-4 min-w-0">
                      <div
                        className="mc-slot flex h-14 w-14 shrink-0 items-center justify-center font-mono text-xl font-black uppercase"
                        style={{ color: profileDetail.profile.icon_color || '#5EB2E5' }}
                      >
                        {profileDetail.profile.name.slice(0, 2)}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-xl font-black text-main">
                            {profileDetail.profile.name}
                          </h2>
                          <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-logo-secondary">
                            Bedrock {profileDetail.profile.bedrock_version}
                          </span>
                          {profileDetail.target_version && (
                            <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-accent">
                              {runtimeBadgeLabel(profileDetail.target_version.runtime_kind)}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted">
                          {profileDetail.profile.description ||
                            'Isolated Bedrock instance directory managed by Veinry.'}
                        </p>
                        {profileDetail.profile.instance_dir && (
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                            <span className="truncate">
                              Dir: {profileDetail.profile.instance_dir}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void launcher.openPathInExplorer(profileDetail.profile.instance_dir)
                              }
                              className="cursor-pointer font-bold text-accent hover:underline shrink-0"
                            >
                              Open Folder
                            </button>
                          </div>
                        )}
                        {profileDetail.target_com_mojang && (
                          <p className="truncate font-mono text-[11px] text-muted">
                            Runtime com.mojang: {profileDetail.target_com_mojang}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleSyncProfile(profileDetail.profile.id)}
                        className="mc-btn cursor-pointer px-3.5 py-2 text-xs font-bold"
                      >
                        <Layers className="h-4 w-4 text-logo-secondary" />
                        <span>Sync Packs</span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          busyAction !== null ||
                          profileDetail.conflicts.duplicate_uuids.length > 0
                        }
                        onClick={() => void handleLaunchProfile(profileDetail.profile.id)}
                        className="mc-btn-accent cursor-pointer px-5 py-2 text-xs font-extrabold uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>
                          {busyAction === `launch:${profileDetail.profile.id}`
                            ? 'Launching...'
                            : 'Play Bedrock'}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label="Delete profile"
                        disabled={busyAction !== null}
                        onClick={() => {
                          void launcher
                            .deleteProfile(profileDetail.profile.id)
                            .then(() => loadAll());
                        }}
                        className="mc-btn-danger cursor-pointer p-2"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Real-time Conflict & Dependency Inspector */}
                  {profileDetail.conflicts.duplicate_uuids.length > 0 && (
                    <div
                      role="alert"
                      className="rounded-xs border-2 border-status-err/50 bg-status-err/10 p-4 space-y-2"
                    >
                      <div className="flex items-center gap-2 font-mono text-xs font-extrabold text-status-err uppercase">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                          Manifest UUID Conflict Detected (
                          {profileDetail.conflicts.duplicate_uuids.length})
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        Minecraft Bedrock cannot load two active packs sharing the same header UUID.
                        Disable or remove one of the conflicting packs before launching:
                      </p>
                      <ul className="space-y-1 text-xs font-mono text-main">
                        {profileDetail.conflicts.duplicate_uuids.map((c) => (
                          <li key={c.uuid}>
                            UUID <span className="text-status-err">{c.uuid}</span> shared by:{' '}
                            {c.pack_names.join(' vs ')}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(profileDetail.conflicts.missing_manifest_dependencies.length > 0 ||
                    profileDetail.conflicts.missing_project_dependencies.length > 0) && (
                    <div className="rounded-xs border-2 border-status-exp/50 bg-status-exp/10 p-4 space-y-2">
                      <div className="flex items-center gap-2 font-mono text-xs font-extrabold text-status-exp uppercase">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>Missing Pack Dependencies</span>
                      </div>
                      <ul className="space-y-1 text-xs text-muted">
                        {profileDetail.conflicts.missing_manifest_dependencies.map((d, idx) => (
                          <li key={`${d.pack_id}-${d.required_uuid}-${idx}`}>
                            <strong className="text-main">{d.pack_name}</strong> requires manifest
                            UUID <code className="text-status-exp">{d.required_uuid}</code>
                            {d.required_version ? ` (v${d.required_version})` : ''}.
                          </li>
                        ))}
                        {profileDetail.conflicts.missing_project_dependencies.map((d) => (
                          <li key={`${d.pack_id}-${d.project_id}`}>
                            <strong className="text-main">{d.pack_name}</strong> requires{' '}
                            <Link
                              to={`/${d.project_type}/${d.slug}`}
                              className="font-bold text-accent underline"
                            >
                              {d.name}
                            </Link>
                            .
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Add / Import Packs Strip */}
                <div className="mc-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-black text-main">
                      Installed Content ({profileDetail.packs.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to="/discover/addons"
                        className="mc-btn px-3 py-1.5 text-xs font-bold text-accent"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>Browse Discover</span>
                      </Link>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <form onSubmit={(e) => void handleImportFile(e)} className="flex gap-2">
                      <input
                        type="text"
                        value={importPath}
                        onChange={(e) => setImportPath(e.target.value)}
                        placeholder="Import local .mcaddon / .mcpack path..."
                        className="mc-input flex-1 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busyAction !== null || !importPath.trim()}
                        className="mc-btn cursor-pointer px-3 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        Import
                      </button>
                    </form>

                    {localPacks.length > 0 && (
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <SelectInput
                            ariaLabel="Add pack from local library"
                            value={libraryAddPackId}
                            options={[
                              { value: '', label: 'Add from local library...' },
                              ...localPacks.map((lp) => ({
                                value: lp.id,
                                label: `${lp.project_name || lp.file_name} (${lp.project_type})`,
                              })),
                            ]}
                            onChange={(val) => setLibraryAddPackId(val)}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!libraryAddPackId || busyAction !== null}
                          onClick={() => {
                            if (!libraryAddPackId) return;
                            void launcher
                              .addPackToProfile(profileDetail.profile.id, libraryAddPackId)
                              .then(async () => {
                                setLibraryAddPackId('');
                                await loadAll();
                                await loadSelectedDetail(profileDetail.profile.id);
                              });
                          }}
                          className="mc-btn-accent cursor-pointer px-3 py-2 text-xs font-extrabold disabled:opacity-50"
                        >
                          Add
                        </button>
                      </div>
                    )}
                  </div>

                  {profileDetail.packs.length === 0 ? (
                    <div className="mc-slot p-8 text-center space-y-2">
                      <Package className="mx-auto h-7 w-7 text-muted" />
                      <p className="text-sm font-bold text-main">This profile has no packs yet</p>
                      <p className="text-xs text-muted">
                        Open any Addon, Resource Pack, Shader, or World on Veinry and click{' '}
                        <strong className="text-accent">Install to Profile</strong>.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-border border-2 border-border rounded-xs">
                      {profileDetail.packs.map((entry) => {
                        const p = entry.pack;
                        return (
                          <div
                            key={p.id}
                            className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between bg-sidebar/40"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              {p.icon_url ? (
                                <img
                                  src={p.icon_url}
                                  alt={p.project_name || p.file_name}
                                  className="mc-slot h-10 w-10 shrink-0 object-cover"
                                />
                              ) : (
                                <div className="mc-slot flex h-10 w-10 shrink-0 items-center justify-center font-mono text-xs font-black text-accent uppercase">
                                  {(p.project_name || p.file_name).slice(0, 2)}
                                </div>
                              )}
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-sm font-extrabold text-main">
                                    {p.project_name || p.file_name}
                                  </span>
                                  <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                                    {p.project_type}
                                  </span>
                                  {p.version_number && (
                                    <span className="font-mono text-xs text-logo-secondary">
                                      v{p.version_number}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                                  <span>{formatBytes(p.file_size)}</span>
                                  <span>•</span>
                                  <span title={p.sha256}>
                                    SHA-256: {p.sha256.slice(0, 10)}…
                                  </span>
                                  {p.manifests.length > 0 && (
                                    <>
                                      <span>•</span>
                                      <span>
                                        {p.manifests.length} manifest
                                        {p.manifests.length > 1 ? 's' : ''}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() =>
                                  void handleTogglePack(
                                    profileDetail.profile.id,
                                    p.id,
                                    !entry.enabled,
                                  )
                                }
                                className={`mc-btn cursor-pointer px-3 py-1.5 font-mono text-xs font-bold uppercase ${
                                  entry.enabled
                                    ? 'border-status-ok/50 text-status-ok'
                                    : 'text-muted'
                                }`}
                              >
                                {entry.enabled ? 'Enabled' : 'Disabled'}
                              </button>

                              <button
                                type="button"
                                aria-label={`Remove ${p.project_name || p.file_name}`}
                                disabled={busyAction !== null}
                                onClick={() =>
                                  void handleRemovePackFromProfile(profileDetail.profile.id, p.id)
                                }
                                className="mc-btn-danger cursor-pointer p-1.5"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="mc-panel p-8 text-center text-sm text-muted">
                Select a Bedrock profile from the left or create a new one.
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: MULTI-VERSION BEDROCK MANAGER */}
      {tab === 'versions' && (
        <div className="space-y-5">
          <section className="mc-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-main">
                  Installed & Registered Bedrock Versions
                </h2>
                <p className="text-xs text-muted">
                  Auto-detects Windows GDK (`XboxGames`), UWP (`Microsoft.MinecraftUWP`), Preview,
                  or custom version folders for multi-version launching.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => {
                    setBusyAction('scan');
                    void launcher
                      .scanBedrockVersions()
                      .then((list) => {
                        setVersions(list);
                        setNotice({
                          tone: 'ok',
                          text: `Scanned system: ${list.length} Bedrock version(s) available.`,
                        });
                      })
                      .finally(() => setBusyAction(null));
                  }}
                  className="mc-btn cursor-pointer px-3.5 py-2 text-xs font-bold"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Scan System</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDlOpen((v) => !v);
                    setRegOpen(false);
                  }}
                  className="mc-btn cursor-pointer px-3.5 py-2 text-xs font-bold"
                >
                  <Download className="h-3.5 w-3.5 text-accent" />
                  <span>Download Version</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegOpen((v) => !v);
                    setDlOpen(false);
                  }}
                  className="mc-btn-accent cursor-pointer px-3.5 py-2 text-xs font-extrabold uppercase"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Register Version Folder</span>
                </button>
              </div>
            </div>

            {dlOpen && (
              <form
                onSubmit={(e) => void handleDownloadVersion(e)}
                className="mc-panel-muted p-4 grid gap-3 sm:grid-cols-2"
              >
                <div className="sm:col-span-2 text-xs text-muted">
                  Downloads a specific Bedrock version package into Veinry&apos;s isolated versions
                  cache. Requires an authenticated Microsoft / Xbox account that owns Minecraft for
                  Windows.
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Target Version
                  </label>
                  <input
                    type="text"
                    required
                    value={dlVersion}
                    onChange={(e) => setDlVersion(e.target.value)}
                    placeholder="e.g. 1.21.120 or 26.65"
                    className="mc-input mt-1 w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Microsoft Store Update ID (optional)
                  </label>
                  <input
                    type="text"
                    value={dlUpdateId}
                    onChange={(e) => setDlUpdateId(e.target.value)}
                    placeholder="Store Update GUID (fe3.delivery)"
                    className="mc-input mt-1 w-full px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Direct Package URL (.appx / .zip, optional)
                  </label>
                  <input
                    type="url"
                    value={dlPackageUrl}
                    onChange={(e) => setDlPackageUrl(e.target.value)}
                    placeholder="https://... (if resolving outside Microsoft Store Update ID)"
                    className="mc-input mt-1 w-full px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDlOpen(false)}
                    className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
                  >
                    {busyAction === 'dl_ver' ? 'Downloading...' : 'Download & Install Version'}
                  </button>
                </div>
              </form>
            )}

            {regOpen && (
              <form
                onSubmit={(e) => void handleRegisterVersion(e)}
                className="mc-panel-muted p-4 grid gap-3 sm:grid-cols-2"
              >
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Bedrock Version
                  </label>
                  <input
                    type="text"
                    required
                    value={regVersion}
                    onChange={(e) => setRegVersion(e.target.value)}
                    placeholder="e.g. 1.21.120 or 26.65"
                    className="mc-input mt-1 w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Runtime Type
                  </label>
                  <div className="mt-1">
                    <SelectInput
                      ariaLabel="Runtime type"
                      value={regKind}
                      options={[
                        { value: 'gdk', label: 'Windows GDK (Content Folder)' },
                        { value: 'preview', label: 'Minecraft Preview (GDK)' },
                        { value: 'uwp', label: 'Windows UWP (AppX)' },
                        { value: 'linux_mcpelauncher', label: 'Linux mcpelauncher' },
                      ]}
                      onChange={(val) => setRegKind(val)}
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Install Directory
                  </label>
                  <input
                    type="text"
                    required
                    value={regDir}
                    onChange={(e) => setRegDir(e.target.value)}
                    placeholder="C:\BedrockVersions\1.21.120\Content"
                    className="mc-input mt-1 w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Display Label (optional)
                  </label>
                  <input
                    type="text"
                    value={regLabel}
                    onChange={(e) => setRegLabel(e.target.value)}
                    placeholder="Minecraft Bedrock 1.21.120"
                    className="mc-input mt-1 w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Executable Path (optional)
                  </label>
                  <input
                    type="text"
                    value={regExec}
                    onChange={(e) => setRegExec(e.target.value)}
                    placeholder="Auto-detects gamelaunchhelper.exe / Minecraft.Windows.exe"
                    className="mc-input mt-1 w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Custom com.mojang Path (optional)
                  </label>
                  <input
                    type="text"
                    value={regComMojang}
                    onChange={(e) => setRegComMojang(e.target.value)}
                    placeholder="Defaults to active GDK/UWP com.mojang"
                    className="mc-input mt-1 w-full px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRegOpen(false)}
                    className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
                  >
                    Save Version
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {versions.map((ver) => (
                <div
                  key={ver.id}
                  className="mc-panel-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <HardDrive className="h-4 w-4 text-accent shrink-0" />
                      <span className="text-sm font-extrabold text-main">{ver.label}</span>
                      <span className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-logo-secondary uppercase">
                        v{ver.version} ({ver.raw_version})
                      </span>
                      <span className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                        {runtimeBadgeLabel(ver.runtime_kind)}
                      </span>
                      {ver.is_system_detected && (
                        <span className="rounded-xs bg-status-ok/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-ok">
                          SYSTEM
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-xs text-muted">{ver.install_dir}</p>
                    {ver.com_mojang_dir && (
                      <p className="truncate font-mono text-[11px] text-muted">
                        com.mojang: {ver.com_mojang_dir}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ver.is_system_detected &&
                      (ver.runtime_kind === 'gdk' || ver.runtime_kind === 'preview') && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => {
                            setBusyAction(`snap:${ver.id}`);
                            void launcher
                              .snapshotBedrockVersion(ver.id)
                              .then(async (snap) => {
                                await loadAll();
                                setNotice({
                                  tone: 'ok',
                                  text: `Cached GDK snapshot ${snap.version} into Veinry versions store.`,
                                });
                              })
                              .catch((err) => {
                                setNotice({
                                  tone: 'err',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Failed to snapshot GDK folder.',
                                });
                              })
                              .finally(() => setBusyAction(null));
                          }}
                          className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                          title="Preserve a copy of this GDK version before Store updates"
                        >
                          Snapshot Version
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => void launcher.openPathInExplorer(ver.install_dir)}
                      className="mc-btn cursor-pointer p-2 text-muted hover:text-main"
                      title="Open folder"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                    {!ver.is_system_detected && (
                      <button
                        type="button"
                        onClick={() => {
                          void launcher.removeBedrockVersion(ver.id).then(() => loadAll());
                        }}
                        className="mc-btn-danger cursor-pointer p-2"
                        title="Remove version entry"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: LOCAL SHA-256 LIBRARY */}
      {tab === 'library' && (
        <section className="mc-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-main">
                Verified Local Pack Cache ({localPacks.length})
              </h2>
              <p className="text-xs text-muted">
                Every pack downloaded or imported is content-addressed by SHA-256 and parsed for{' '}
                <code>manifest.json</code> UUIDs.
              </p>
            </div>
            {status?.data_dir && (
              <button
                type="button"
                onClick={() => void launcher.openPathInExplorer(status.data_dir)}
                className="mc-btn cursor-pointer px-3.5 py-2 text-xs font-bold"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Open Veinry Data</span>
              </button>
            )}
          </div>

          {localPacks.length === 0 ? (
            <div className="mc-slot p-10 text-center space-y-2">
              <ShieldCheck className="mx-auto h-8 w-8 text-accent" />
              <p className="text-sm font-bold text-main">Local library is empty</p>
              <p className="text-xs text-muted">
                Install packs from Discover or import a local `.mcaddon` / `.mcpack` file.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {localPacks.map((pack) => (
                <div
                  key={pack.id}
                  className="mc-panel-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-main">
                        {pack.project_name || pack.file_name}
                      </span>
                      <span className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                        {pack.project_type}
                      </span>
                      <span className="font-mono text-xs text-muted">
                        {formatBytes(pack.file_size)}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-muted truncate">
                      SHA-256: {pack.sha256}
                    </div>
                    {pack.manifests.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {pack.manifests.map((m) => (
                          <span
                            key={m.uuid}
                            className="mc-slot px-2 py-0.5 font-mono text-[10px] text-logo-secondary"
                          >
                            {m.name} • {m.uuid}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {selectedProfileId && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => {
                        void launcher
                          .addPackToProfile(selectedProfileId, pack.id)
                          .then(async () => {
                            await loadAll();
                            await loadSelectedDetail(selectedProfileId);
                            setNotice({
                              tone: 'ok',
                              text: `Added ${pack.project_name || pack.file_name} to active profile.`,
                            });
                          });
                      }}
                      className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add to Selected Profile</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* CREATE PROFILE MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create Bedrock Profile"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <div className="flex items-center gap-2">
                <Gamepad2 className="h-5 w-5 text-accent" />
                <h2 className="text-lg font-black text-main">New Bedrock Profile</h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateProfile(e)} className="space-y-3.5">
              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                  Profile Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Survival Frost"
                  className="mc-input mt-1 w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                  Target Bedrock Version
                </label>
                <div className="mt-1">
                  <SelectInput
                    ariaLabel="Target Bedrock version"
                    value={newBedrockVersion}
                    options={mergedBedrockVersionOptions}
                    onChange={(val) => {
                      setNewBedrockVersion(val);
                      const matched = versions.find((v) => v.version === val);
                      setNewVersionId(matched?.id ?? '');
                    }}
                  />
                </div>
              </div>

              {versions.length > 0 && (
                <div>
                  <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                    Launch Runtime Binding
                  </label>
                  <div className="mt-1">
                    <SelectInput
                      ariaLabel="Launch runtime"
                      value={newVersionId}
                      options={[
                        { value: '', label: 'Auto-match version at launch' },
                        ...versions.map((v) => ({
                          value: v.id,
                          label: v.label,
                        })),
                      ]}
                      onChange={(val) => setNewVersionId(val)}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                  Description
                </label>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Optional notes for this profile"
                  className="mc-input mt-1 w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <span className="block font-mono text-[11px] font-bold text-muted uppercase">
                  Accent Color
                </span>
                <div className="mt-1.5 flex gap-2">
                  {PROFILE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={`h-7 w-7 cursor-pointer rounded-xs border-2 ${
                        newColor === c ? 'border-main scale-110' : 'border-border'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
                >
                  Create Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MICROSOFT / XBOX LIVE ACCOUNT MODAL */}
      {xboxModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setXboxModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Microsoft and Xbox Live Accounts"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel w-full max-w-lg p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-accent" />
                <h2 className="text-lg font-black text-main">Microsoft / Xbox Account</h2>
              </div>
              <button
                type="button"
                onClick={() => setXboxModalOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-muted">
              Your Microsoft / Xbox Live session is separate from your Veinry hub account and is
              used for Bedrock ownership/XUID profile mapping and Xbox Live authentication.
            </p>

            {/* Saved / Detected Accounts */}
            <div className="space-y-2">
              <h3 className="font-mono text-[11px] font-bold text-muted uppercase">
                Xbox Accounts ({xboxAccounts.length})
              </h3>
              {xboxAccounts.length === 0 ? (
                <div className="mc-slot p-4 text-xs text-muted">
                  No Xbox accounts linked or detected yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {xboxAccounts.map((acc) => (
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
                            <CheckCircle2 className="h-4 w-4 text-status-ok shrink-0" />
                          )}
                          <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] text-logo-secondary">
                            {acc.has_oauth_session ? 'XSTS' : 'LOCAL XUID'}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-muted">XUID: {acc.xuid}</div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!acc.is_active && (
                          <button
                            type="button"
                            onClick={() => {
                              void launcher
                                .setActiveXboxAccount(acc.xuid)
                                .then(() => loadAll());
                            }}
                            className="mc-btn cursor-pointer px-2.5 py-1 text-xs font-bold"
                          >
                            Use
                          </button>
                        )}
                        {acc.has_oauth_session && (
                          <button
                            type="button"
                            onClick={() => {
                              void launcher
                                .refreshXboxAccount(acc.xuid)
                                .then(() => loadAll());
                            }}
                            className="mc-btn cursor-pointer p-1.5 text-muted hover:text-main"
                            title="Refresh Xbox Live token"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* OAuth Device Code Section */}
            <div className="mc-panel-muted p-4 space-y-3">
              <div className="font-mono text-[11px] font-bold text-main uppercase">
                Sign In via Microsoft Device Code (XBL + XSTS)
              </div>
              <div>
                <label className="block font-mono text-[10px] font-bold text-muted uppercase">
                  Azure App Client ID (Public Client / Consumers)
                </label>
                <input
                  type="text"
                  value={xboxClientId}
                  onChange={(e) => setXboxClientId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className="mc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </div>

              {deviceCodeSession ? (
                <div className="mc-slot p-3.5 space-y-2.5">
                  <div className="text-xs text-muted">
                    Open{' '}
                    <span className="font-mono text-accent">
                      {deviceCodeSession.verification_uri}
                    </span>{' '}
                    and enter code:
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xl font-black tracking-widest text-main">
                      {deviceCodeSession.user_code}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            void navigator.clipboard.writeText(deviceCodeSession.user_code);
                          }
                        }}
                        className="mc-btn cursor-pointer p-2"
                        title="Copy code"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void bridge.openExternalUrl(deviceCodeSession.verification_uri)
                        }
                        className="mc-btn-accent cursor-pointer px-3 py-1.5 text-xs font-extrabold"
                      >
                        <span>Open Link</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleStartXboxAuth()}
                  className="mc-btn-accent w-full cursor-pointer py-2 text-xs font-extrabold uppercase"
                >
                  Start Microsoft / Xbox Sign-In
                </button>
              )}

              {deviceCodeStatus && <p className="text-xs text-logo-secondary">{deviceCodeStatus}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
