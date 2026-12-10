import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePlatform } from '../platform/context';
import type {
  BedrockInstallation,
  DownloadInstallInput,
  LauncherStatus,
  LaunchProfileResult,
  LinuxEngineStatus,
  LocalPack,
  ProfileConflictReport,
  ProfileSummary,
  XboxAccount,
} from '../platform/types';

const ACTIVE_PROFILE_STORAGE_KEY = 'veinry.active_profile_id';

export interface LauncherNotice {
  tone: 'ok' | 'warn' | 'err';
  text: string;
}

export interface CreateInstanceOptions {
  name: string;
  bedrockVersion: string;
  channel?: 'release' | 'preview';
  customInstallDir?: string;
  iconColor?: string;
}

export interface UpdateInstanceOptions {
  name?: string;
  bedrockVersion?: string;
  channel?: 'release' | 'preview';
  customInstallDir?: string;
  iconColor?: string;
}

export interface ProvisioningInstanceStatus {
  instanceName: string;
  version: string;
  channel: 'release' | 'preview';
  stage: 'resolving' | 'downloading' | 'installing' | 'copying' | 'extracting';
  percent: number | null;
  message: string;
}

interface BedrockDownloadProgressPayload {
  version: string;
  channel: string;
  stage: 'resolving' | 'downloading' | 'installing' | 'copying' | 'extracting';
  downloaded_bytes: number;
  total_bytes: number | null;
  percent: number | null;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function inferBedrockChannel(version: string, versionId?: string | null): 'release' | 'preview' {
  if (versionId?.toLowerCase().includes('preview')) {
    return 'preview';
  }
  const parts = version.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length >= 4 && parts[0] === 1) {
    return Number.isFinite(parts[3]) && parts[3] >= 20 ? 'preview' : 'release';
  }
  if (parts.length >= 3 && Number.isFinite(parts[0]) && parts[0] >= 26) {
    return 'preview';
  }
  return 'release';
}

export interface LauncherContextValue {
  isLauncherReady: boolean;
  status: LauncherStatus | null;
  profiles: ProfileSummary[];
  activeProfileId: string | null;
  activeProfile: ProfileSummary | null;
  setActiveProfileId: (id: string) => void;
  versions: BedrockInstallation[];
  xboxAccounts: XboxAccount[];
  activeXboxAccount: XboxAccount | null;
  linuxEngineStatus: LinuxEngineStatus | null;
  localPacks: LocalPack[];
  loading: boolean;
  busyAction: string | null;
  provisioningInstances: Record<string, ProvisioningInstanceStatus>;
  gameStates: Record<string, 'launching' | 'running'>;
  notice: LauncherNotice | null;
  setNotice: (notice: LauncherNotice | null) => void;
  refreshLauncher: () => Promise<void>;
  createInstance: (opts: CreateInstanceOptions) => Promise<ProfileSummary>;
  updateInstance: (profileId: string, opts: UpdateInstanceOptions) => Promise<ProfileSummary>;
  installProjectVersion: (
    input: DownloadInstallInput,
  ) => Promise<{ pack: LocalPack; conflicts: ProfileConflictReport }>;
  launchActiveProfile: (profileId?: string) => Promise<LaunchProfileResult>;
}

const LauncherContext = createContext<LauncherContextValue | null>(null);

function readSavedProfileId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveProfileId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_PROFILE_STORAGE_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

export function LauncherProvider({ children }: { children: ReactNode }) {
  const { bridge, capabilities } = usePlatform();
  const launcher = bridge.launcher;
  const enabled = capabilities.isNative && Boolean(launcher);

  const [status, setStatus] = useState<LauncherStatus | null>(null);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [activeProfileIdState, setActiveProfileIdState] = useState<string | null>(() =>
    readSavedProfileId(),
  );
  const [versions, setVersions] = useState<BedrockInstallation[]>([]);
  const [xboxAccounts, setXboxAccounts] = useState<XboxAccount[]>([]);
  const [linuxEngineStatus, setLinuxEngineStatus] = useState<LinuxEngineStatus | null>(null);
  const [localPacks, setLocalPacks] = useState<LocalPack[]>([]);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [provisioningInstances, setProvisioningInstances] = useState<
    Record<string, ProvisioningInstanceStatus>
  >({});
  const [gameStates, setGameStates] = useState<Record<string, 'launching' | 'running'>>({});
  const [notice, setNotice] = useState<LauncherNotice | null>(null);

  const setActiveProfileId = useCallback((id: string) => {
    setActiveProfileIdState(id);
    saveProfileId(id);
  }, []);

  const refreshLauncher = useCallback(async () => {
    if (!enabled || !launcher) {
      setLoading(false);
      return;
    }
    try {
      const [st, profs, packs, accs, linuxSt] = await Promise.all([
        launcher.getLauncherStatus(),
        launcher.listProfiles(),
        launcher.listLocalPacks(),
        launcher.listXboxAccounts(),
        capabilities.platform === 'linux' && launcher.getLinuxEngineStatus
          ? launcher.getLinuxEngineStatus().catch(() => null)
          : Promise.resolve(null),
      ]);
      setStatus(st);
      setProfiles(profs);
      setVersions(st.detected_versions);
      setLocalPacks(packs);
      setXboxAccounts(accs);
      setLinuxEngineStatus(linuxSt);

      setActiveProfileIdState((curr) => {
        const validCurr = curr && profs.some((p) => p.id === curr) ? curr : null;
        const validActive =
          st.active_profile_id && profs.some((p) => p.id === st.active_profile_id)
            ? st.active_profile_id
            : null;
        const next = validCurr ?? validActive ?? profs[0]?.id ?? null;
        saveProfileId(next);
        return next;
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to load launcher runtime state.',
      });
    } finally {
      setLoading(false);
    }
  }, [capabilities.platform, enabled, launcher]);

  useEffect(() => {
    void refreshLauncher();
  }, [refreshLauncher]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) {
      return;
    }
    let unlistenDownload: (() => void) | null = null;
    let unlistenGame: (() => void) | null = null;
    let mounted = true;
    void import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        const fn1 = await listen<BedrockDownloadProgressPayload>('bedrock-download-progress', (event) => {
          const p = event.payload;
          setProvisioningInstances((prev) => {
            let changed = false;
            const next: Record<string, ProvisioningInstanceStatus> = { ...prev };
            for (const [id, curr] of Object.entries(prev)) {
              if (curr.version !== p.version || curr.channel !== p.channel) continue;
              changed = true;
              let message = curr.message;
              let percent = curr.percent;
              if (p.stage === 'resolving') {
                message = `Resolving package for ${p.version}...`;
                percent = null;
              } else if (p.stage === 'downloading') {
                percent = p.percent;
                if (p.total_bytes && p.percent !== null) {
                  message = `Downloading ${p.version} — ${p.percent}% (${formatMb(p.downloaded_bytes)} / ${formatMb(p.total_bytes)})`;
                } else {
                  message = `Downloading ${p.version} — ${formatMb(p.downloaded_bytes)}`;
                }
              } else if (p.stage === 'installing') {
                percent = null;
                message = `Installing Windows GDK package ${p.version}...`;
              } else if (p.stage === 'copying') {
                percent = null;
                message = `Caching Bedrock ${p.version} runtime files...`;
              } else if (p.stage === 'extracting') {
                percent = null;
                message = `Extracting Bedrock ${p.version}...`;
              }
              next[id] = {
                ...curr,
                stage: p.stage,
                percent,
                message,
              };
            }
            return changed ? next : prev;
          });
        });

        const fn2 = await listen<{ profile_id: string; state: string }>('bedrock-game-state', (event) => {
          const { profile_id, state } = event.payload;
          setGameStates((prev) => {
            if (state === 'running') {
              return { ...prev, [profile_id]: 'running' };
            }
            if (!(profile_id in prev)) return prev;
            const next = { ...prev };
            delete next[profile_id];
            return next;
          });
        });

        if (mounted) {
          unlistenDownload = fn1;
          unlistenGame = fn2;
        } else {
          fn1();
          fn2();
        }
      })
      .catch(() => {
        // Ignore if event API is unavailable
      });

    return () => {
      mounted = false;
      unlistenDownload?.();
      unlistenGame?.();
    };
  }, [enabled]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileIdState) ?? profiles[0] ?? null,
    [activeProfileIdState, profiles],
  );

  const activeXboxAccount = useMemo(
    () =>
      status?.active_xbox_account ??
      xboxAccounts.find((a) => a.is_active) ??
      xboxAccounts[0] ??
      null,
    [status?.active_xbox_account, xboxAccounts],
  );

  const createInstance = useCallback(
    async (opts: CreateInstanceOptions): Promise<ProfileSummary> => {
      if (!launcher) {
        throw new Error('Desktop launcher runtime is unavailable.');
      }
      const channel = opts.channel ?? 'release';
      const customDir = opts.customInstallDir?.trim();
      let matchedVersionId: string | null = null;
      let needsDownload = false;

      if (customDir) {
        const reg = await launcher.registerBedrockVersion({
          version: opts.bedrockVersion,
          is_preview: channel === 'preview',
          install_dir: customDir,
        });
        matchedVersionId = reg.id;
      } else {
        const matched = versions.find((v) => {
          if (v.version !== opts.bedrockVersion) return false;
          if (channel === 'preview') return v.runtime_kind === 'preview';
          return v.runtime_kind !== 'preview';
        });
        if (matched) {
          matchedVersionId = matched.id;
        } else {
          needsDownload = true;
        }
      }

      const created = await launcher.createProfile({
        name: opts.name,
        bedrock_version: opts.bedrockVersion,
        version_id: matchedVersionId,
        icon_color: opts.iconColor,
      });
      setActiveProfileId(created.id);
      await refreshLauncher();

      if (needsDownload) {
        const versionLabel = `${channel === 'preview' ? 'Preview ' : ''}${opts.bedrockVersion}`;
        setProvisioningInstances((prev) => ({
          ...prev,
          [created.id]: {
            instanceName: created.name,
            version: opts.bedrockVersion,
            channel,
            stage: 'resolving',
            percent: null,
            message: `Preparing ${versionLabel}...`,
          },
        }));
        void launcher
          .downloadBedrockVersion({
            version: opts.bedrockVersion,
            channel,
          })
          .then(async (dl) => {
            await launcher.updateProfile(created.id, { version_id: dl.id });
            await refreshLauncher();
            setNotice({
              tone: 'ok',
              text: `Instance "${created.name}" (${opts.bedrockVersion}) is ready to play.`,
            });
          })
          .catch((err) => {
            const msg =
              err instanceof Error
                ? err.message
                : `Created "${created.name}", but downloading Bedrock ${opts.bedrockVersion} failed.`;
            setNotice({ tone: 'warn', text: msg });
          })
          .finally(() => {
            setProvisioningInstances((prev) => {
              const next = { ...prev };
              delete next[created.id];
              return next;
            });
          });
      } else {
        setNotice({ tone: 'ok', text: `Created instance "${created.name}".` });
      }

      return created;
    },
    [launcher, refreshLauncher, setActiveProfileId, versions],
  );

  const updateInstance = useCallback(
    async (profileId: string, opts: UpdateInstanceOptions): Promise<ProfileSummary> => {
      if (!launcher) {
        throw new Error('Desktop launcher runtime is unavailable.');
      }

      const customDir = opts.customInstallDir?.trim();
      const targetVersion = opts.bedrockVersion?.trim();
      const channel =
        opts.channel ?? (targetVersion ? inferBedrockChannel(targetVersion) : 'release');

      let shouldUpdateVersionId = false;
      let matchedVersionId: string | null = null;
      let needsDownload = false;

      if (customDir) {
        const versionToRegister =
          targetVersion ||
          profiles.find((p) => p.id === profileId)?.bedrock_version ||
          '26.65';
        const reg = await launcher.registerBedrockVersion({
          version: versionToRegister,
          is_preview: channel === 'preview',
          install_dir: customDir,
        });
        shouldUpdateVersionId = true;
        matchedVersionId = reg.id;
      } else if (targetVersion) {
        shouldUpdateVersionId = true;
        const matched = versions.find((v) => {
          if (v.version !== targetVersion) return false;
          if (channel === 'preview') return v.runtime_kind === 'preview';
          return v.runtime_kind !== 'preview';
        });
        if (matched) {
          matchedVersionId = matched.id;
        } else {
          needsDownload = true;
          matchedVersionId = null;
        }
      }

      const payload: Parameters<typeof launcher.updateProfile>[1] = {};
      if (opts.name !== undefined) payload.name = opts.name;
      if (targetVersion) payload.bedrock_version = targetVersion;
      if (shouldUpdateVersionId) payload.version_id = matchedVersionId;
      if (opts.iconColor !== undefined) payload.icon_color = opts.iconColor;

      const updated = await launcher.updateProfile(profileId, payload);
      await refreshLauncher();

      if (needsDownload && targetVersion) {
        const versionLabel = `${channel === 'preview' ? 'Preview ' : ''}${targetVersion}`;
        setProvisioningInstances((prev) => ({
          ...prev,
          [profileId]: {
            instanceName: updated.name,
            version: targetVersion,
            channel,
            stage: 'resolving',
            percent: null,
            message: `Preparing ${versionLabel}...`,
          },
        }));
        void launcher
          .downloadBedrockVersion({
            version: targetVersion,
            channel,
          })
          .then(async (dl) => {
            await launcher.updateProfile(profileId, { version_id: dl.id });
            await refreshLauncher();
            setNotice({
              tone: 'ok',
              text: `Updated "${updated.name}" to Bedrock ${targetVersion}.`,
            });
          })
          .catch((err) => {
            const msg =
              err instanceof Error
                ? err.message
                : `Updated "${updated.name}" target to ${targetVersion}, but downloading failed.`;
            setNotice({ tone: 'warn', text: msg });
          })
          .finally(() => {
            setProvisioningInstances((prev) => {
              const next = { ...prev };
              delete next[profileId];
              return next;
            });
          });
      } else {
        setNotice({
          tone: 'ok',
          text: targetVersion
            ? `Updated "${updated.name}" to Bedrock ${targetVersion}.`
            : `Updated instance "${updated.name}".`,
        });
      }

      return updated;
    },
    [launcher, profiles, refreshLauncher, versions],
  );

  const installProjectVersion = useCallback(
    async (input: DownloadInstallInput) => {
      if (!launcher) {
        throw new Error('Desktop launcher runtime is unavailable.');
      }
      const targetProfileId = input.profile_id ?? activeProfile?.id ?? null;
      if (!targetProfileId) {
        throw new Error('Create a Bedrock profile first before installing packs.');
      }
      setBusyAction(`install:${input.file_name}`);
      try {
        const pack = await launcher.downloadAndInstallPack({
          ...input,
          profile_id: targetProfileId,
        });
        const conflicts = await launcher.inspectProfileConflicts(targetProfileId);
        await refreshLauncher();

        const targetName =
          profiles.find((p) => p.id === targetProfileId)?.name ?? 'active profile';
        if (conflicts.duplicate_uuids.length > 0) {
          setNotice({
            tone: 'warn',
            text: `Installed "${pack.project_name || pack.file_name}" to "${targetName}", but ${conflicts.duplicate_uuids.length} UUID conflict(s) were found.`,
          });
        } else {
          setNotice({
            tone: 'ok',
            text: `Verified SHA-256 & installed "${pack.project_name || pack.file_name}" into "${targetName}".`,
          });
        }
        return { pack, conflicts };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to install pack.';
        setNotice({ tone: 'err', text: msg });
        throw err;
      } finally {
        setBusyAction(null);
      }
    },
    [activeProfile?.id, launcher, profiles, refreshLauncher],
  );

  const launchActiveProfile = useCallback(
    async (profileId?: string) => {
      if (!launcher) {
        throw new Error('Desktop launcher runtime is unavailable.');
      }
      const targetId = profileId ?? activeProfile?.id;
      if (!targetId) {
        throw new Error('No Bedrock profile selected.');
      }
      setBusyAction(`launch:${targetId}`);
      setGameStates((prev) => ({ ...prev, [targetId]: 'launching' }));
      try {
        const targetProfile = profiles.find((p) => p.id === targetId) ?? null;
        const hasInstalledVersion = Boolean(
          targetProfile &&
            versions.some(
              (v) =>
                (targetProfile.version_id && v.id === targetProfile.version_id) ||
                v.version === targetProfile.bedrock_version,
            ),
        );

        if (!hasInstalledVersion && targetProfile) {
          let resolvedOnAndroidRescan = false;
          if (capabilities.platform === 'android') {
            const scanned = await launcher.scanBedrockVersions();
            const foundOnRescan = scanned.find(
              (v) =>
                (targetProfile.version_id && v.id === targetProfile.version_id) ||
                v.version === targetProfile.bedrock_version,
            );
            if (foundOnRescan) {
              await launcher.updateProfile(targetId, { version_id: foundOnRescan.id });
              resolvedOnAndroidRescan = true;
            }
          }

          if (!resolvedOnAndroidRescan) {
            if (capabilities.platform === 'linux' && linuxEngineStatus && !linuxEngineStatus.ready) {
              throw new Error(
                'Linux WineGDK engine is not installed yet. Open Settings -> Linux WineGDK Engine and click Install Linux Engine first.',
              );
            }

            const channel = inferBedrockChannel(
              targetProfile.bedrock_version,
              targetProfile.version_id,
            );
            const versionLabel = `${channel === 'preview' ? 'Preview ' : ''}${targetProfile.bedrock_version}`;
            setProvisioningInstances((prev) => ({
              ...prev,
              [targetId]: {
                instanceName: targetProfile.name,
                version: targetProfile.bedrock_version,
                channel,
                stage: 'resolving',
                percent: null,
                message: `Downloading ${versionLabel} before launch...`,
              },
            }));
            try {
              const dl = await launcher.downloadBedrockVersion({
                version: targetProfile.bedrock_version,
                channel,
              });
              await launcher.updateProfile(targetId, { version_id: dl.id });
            } finally {
              setProvisioningInstances((prev) => {
                const next = { ...prev };
                delete next[targetId];
                return next;
              });
            }
          }
        }

        const res = await launcher.launchProfile(targetId);
        setActiveProfileId(targetId);
        setGameStates((prev) => ({
          ...prev,
          [targetId]: 'running',
        }));
        await refreshLauncher();
        setNotice({
          tone: 'ok',
          text: `Launched Bedrock ${res.version_used} with ${res.synced_packs} synced pack(s).`,
        });
        return res;
      } catch (err) {
        setGameStates((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
        const msg = err instanceof Error ? err.message : 'Failed to launch Minecraft Bedrock.';
        setNotice({ tone: 'err', text: msg });
        throw err;
      } finally {
        setBusyAction(null);
      }
    },
    [
      activeProfile?.id,
      capabilities.platform,
      launcher,
      linuxEngineStatus,
      profiles,
      refreshLauncher,
      setActiveProfileId,
      versions,
    ],
  );

  const value = useMemo<LauncherContextValue>(
    () => ({
      isLauncherReady: enabled,
      status,
      profiles,
      activeProfileId: activeProfile?.id ?? null,
      activeProfile,
      setActiveProfileId,
      versions,
      xboxAccounts,
      activeXboxAccount,
      linuxEngineStatus,
      localPacks,
      loading,
      busyAction,
      provisioningInstances,
      gameStates,
      notice,
      setNotice,
      refreshLauncher,
      createInstance,
      updateInstance,
      installProjectVersion,
      launchActiveProfile,
    }),
    [
      activeProfile,
      activeXboxAccount,
      busyAction,
      createInstance,
      updateInstance,
      enabled,
      gameStates,
      installProjectVersion,
      launchActiveProfile,
      linuxEngineStatus,
      loading,
      localPacks,
      notice,
      profiles,
      provisioningInstances,
      refreshLauncher,
      setActiveProfileId,
      status,
      versions,
      xboxAccounts,
    ],
  );

  return <LauncherContext.Provider value={value}>{children}</LauncherContext.Provider>;
}

export function useLauncher(): LauncherContextValue {
  const ctx = useContext(LauncherContext);
  if (!ctx) {
    throw new Error('useLauncher must be used within a LauncherProvider');
  }
  return ctx;
}
