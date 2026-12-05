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
  localPacks: LocalPack[];
  loading: boolean;
  busyAction: string | null;
  notice: LauncherNotice | null;
  setNotice: (notice: LauncherNotice | null) => void;
  refreshLauncher: () => Promise<void>;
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
  const [localPacks, setLocalPacks] = useState<LocalPack[]>([]);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [busyAction, setBusyAction] = useState<string | null>(null);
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
    setLoading(true);
    try {
      const [st, profs, vers, packs, accs] = await Promise.all([
        launcher.getLauncherStatus(),
        launcher.listProfiles(),
        launcher.scanBedrockVersions(),
        launcher.listLocalPacks(),
        launcher.listXboxAccounts(),
      ]);
      setStatus(st);
      setProfiles(profs);
      setVersions(vers);
      setLocalPacks(packs);
      setXboxAccounts(accs);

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
  }, [enabled, launcher]);

  useEffect(() => {
    void refreshLauncher();
  }, [refreshLauncher]);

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
      try {
        const res = await launcher.launchProfile(targetId);
        setActiveProfileId(targetId);
        await refreshLauncher();
        setNotice({
          tone: 'ok',
          text: `Launched Bedrock ${res.version_used} with ${res.synced_packs} synced pack(s).`,
        });
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to launch Minecraft Bedrock.';
        setNotice({ tone: 'err', text: msg });
        throw err;
      } finally {
        setBusyAction(null);
      }
    },
    [activeProfile?.id, launcher, refreshLauncher, setActiveProfileId],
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
      localPacks,
      loading,
      busyAction,
      notice,
      setNotice,
      refreshLauncher,
      installProjectVersion,
      launchActiveProfile,
    }),
    [
      activeProfile,
      activeXboxAccount,
      busyAction,
      enabled,
      installProjectVersion,
      launchActiveProfile,
      loading,
      localPacks,
      notice,
      profiles,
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
