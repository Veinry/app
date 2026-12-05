import type {
  AndroidMinecraftInfo,
  AndroidPlayAccountStatus,
  AppInfo,
  BedrockInstallation,
  BedrockVersionCatalog,
  CacheCleanupResult,
  CreateProfileInput,
  DiscordRpcStatus,
  DownloadBedrockVersionInput,
  DownloadInstallInput,
  LauncherBridge,
  LauncherPreferences,
  LauncherStatus,
  LaunchProfileResult,
  LinuxEngineStatus,
  LocalPack,
  OnGameLaunchAction,
  PlatformBridge,
  PlatformCapabilities,
  PlatformKind,
  ProfileConflictReport,
  ProfileDetail,
  ProfileSummary,
  RegisterVersionInput,
  StartupPageRoute,
  StorageStats,
  SyncProfileResult,
  UpdateProfileInput,
  XboxAccount,
  XboxDeviceCodePollResult,
  XboxDeviceCodeSession,
} from './types';

const REFRESH_TOKEN_KEY = 'veinry.refresh_token';

async function invokeTauri<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    if (err && typeof err === 'object' && 'message' in err) {
      throw new Error(String((err as { message: unknown }).message));
    }
    throw err instanceof Error ? err : new Error(String(err));
  }
}

export class TauriLauncherBridge implements LauncherBridge {
  getLauncherStatus(): Promise<LauncherStatus> {
    return invokeTauri<LauncherStatus>('get_launcher_status');
  }

  scanBedrockVersions(): Promise<BedrockInstallation[]> {
    return invokeTauri<BedrockInstallation[]>('scan_bedrock_versions');
  }

  getBedrockVersionCatalog(): Promise<BedrockVersionCatalog> {
    return invokeTauri<BedrockVersionCatalog>('get_bedrock_version_catalog');
  }

  registerBedrockVersion(input: RegisterVersionInput): Promise<BedrockInstallation> {
    return invokeTauri<BedrockInstallation>('register_bedrock_version', { input });
  }

  snapshotBedrockVersion(sourceVersionId: string): Promise<BedrockInstallation> {
    return invokeTauri<BedrockInstallation>('snapshot_bedrock_version', {
      sourceVersionId,
    });
  }

  downloadBedrockVersion(input: DownloadBedrockVersionInput): Promise<BedrockInstallation> {
    return invokeTauri<BedrockInstallation>('download_bedrock_version', { input });
  }

  removeBedrockVersion(versionId: string): Promise<void> {
    return invokeTauri<void>('remove_bedrock_version', { versionId });
  }

  listXboxAccounts(): Promise<XboxAccount[]> {
    return invokeTauri<XboxAccount[]>('list_xbox_accounts');
  }

  setActiveXboxAccount(xuid: string): Promise<XboxAccount> {
    return invokeTauri<XboxAccount>('set_active_xbox_account', { xuid });
  }

  removeXboxAccount(xuid: string): Promise<void> {
    return invokeTauri<void>('remove_xbox_account', { xuid });
  }

  getXboxClientId(): Promise<string | null> {
    return invokeTauri<string | null>('get_xbox_client_id');
  }

  setXboxClientId(clientId: string | null): Promise<void> {
    return invokeTauri<void>('set_xbox_client_id', { clientId });
  }

  startXboxDeviceCode(): Promise<XboxDeviceCodeSession> {
    return invokeTauri<XboxDeviceCodeSession>('start_xbox_device_code');
  }

  pollXboxDeviceCode(deviceCode: string): Promise<XboxDeviceCodePollResult> {
    return invokeTauri<XboxDeviceCodePollResult>('poll_xbox_device_code', { deviceCode });
  }

  refreshXboxAccount(xuid: string): Promise<XboxAccount> {
    return invokeTauri<XboxAccount>('refresh_xbox_account', { xuid });
  }

  listProfiles(): Promise<ProfileSummary[]> {
    return invokeTauri<ProfileSummary[]>('list_profiles');
  }

  createProfile(input: CreateProfileInput): Promise<ProfileSummary> {
    return invokeTauri<ProfileSummary>('create_profile', { input });
  }

  updateProfile(profileId: string, input: UpdateProfileInput): Promise<ProfileSummary> {
    return invokeTauri<ProfileSummary>('update_profile', { profileId, input });
  }

  deleteProfile(profileId: string): Promise<void> {
    return invokeTauri<void>('delete_profile', { profileId });
  }

  getProfileDetail(profileId: string): Promise<ProfileDetail> {
    return invokeTauri<ProfileDetail>('get_profile_detail', { profileId });
  }

  syncProfile(profileId: string): Promise<SyncProfileResult> {
    return invokeTauri<SyncProfileResult>('sync_profile', { profileId });
  }

  launchProfile(profileId: string): Promise<LaunchProfileResult> {
    return invokeTauri<LaunchProfileResult>('launch_profile', { profileId });
  }

  listLocalPacks(): Promise<LocalPack[]> {
    return invokeTauri<LocalPack[]>('list_local_packs');
  }

  downloadAndInstallPack(input: DownloadInstallInput): Promise<LocalPack> {
    return invokeTauri<LocalPack>('download_and_install_pack', { request: input });
  }

  importLocalPackFile(
    filePath: string,
    projectTypeHint?: string,
    profileId?: string,
  ): Promise<LocalPack> {
    return invokeTauri<LocalPack>('import_local_pack_file', {
      filePath,
      projectTypeHint: projectTypeHint ?? null,
      profileId: profileId ?? null,
    });
  }

  async importLocalPackBytes(
    fileName: string,
    bytes: Uint8Array,
    options?: {
      projectTypeHint?: string;
      skinModel?: 'classic' | 'slim';
      profileId?: string;
    },
  ): Promise<LocalPack> {
    const { invoke } = await import('@tauri-apps/api/core');
    const headers: Record<string, string> = {
      'x-file-name': encodeURIComponent(fileName),
    };
    if (options?.projectTypeHint) {
      headers['x-project-type'] = encodeURIComponent(options.projectTypeHint);
    }
    if (options?.skinModel) {
      headers['x-skin-model'] = encodeURIComponent(options.skinModel);
    }
    if (options?.profileId) {
      headers['x-profile-id'] = encodeURIComponent(options.profileId);
    }
    try {
      return await invoke<LocalPack>('import_local_pack_bytes', bytes, { headers });
    } catch (err) {
      if (err && typeof err === 'object' && 'message' in err) {
        throw new Error(String((err as { message: unknown }).message));
      }
      throw err instanceof Error ? err : new Error(String(err));
    }
  }

  addPackToProfile(profileId: string, packId: string): Promise<void> {
    return invokeTauri<void>('add_pack_to_profile', { profileId, packId });
  }

  toggleProfilePack(profileId: string, packId: string, enabled: boolean): Promise<void> {
    return invokeTauri<void>('toggle_profile_pack', { profileId, packId, enabled });
  }

  removePackFromProfile(profileId: string, packId: string): Promise<void> {
    return invokeTauri<void>('remove_pack_from_profile', { profileId, packId });
  }

  inspectProfileConflicts(profileId: string): Promise<ProfileConflictReport> {
    return invokeTauri<ProfileConflictReport>('inspect_profile_conflicts', { profileId });
  }

  openPathInExplorer(path: string): Promise<void> {
    return invokeTauri<void>('open_path_in_explorer', { path });
  }

  getDiscordRpcStatus(): Promise<DiscordRpcStatus> {
    return invokeTauri<DiscordRpcStatus>('get_discord_rpc_status');
  }

  setDiscordRpcSettings(enabled: boolean, clientId: string | null): Promise<DiscordRpcStatus> {
    return invokeTauri<DiscordRpcStatus>('set_discord_rpc_settings', { enabled, clientId });
  }

  reconnectDiscordRpc(): Promise<DiscordRpcStatus> {
    return invokeTauri<DiscordRpcStatus>('reconnect_discord_rpc');
  }

  getLauncherPreferences(): Promise<LauncherPreferences> {
    return invokeTauri<LauncherPreferences>('get_launcher_preferences');
  }

  setLauncherPreferences(
    onGameLaunch: OnGameLaunchAction,
    startupPage: StartupPageRoute,
  ): Promise<LauncherPreferences> {
    return invokeTauri<LauncherPreferences>('set_launcher_preferences', {
      onGameLaunch,
      startupPage,
    });
  }

  getStorageStats(): Promise<StorageStats> {
    return invokeTauri<StorageStats>('get_storage_stats');
  }

  clearUnusedCache(): Promise<CacheCleanupResult> {
    return invokeTauri<CacheCleanupResult>('clear_unused_cache');
  }

  removeLocalPack(packId: string): Promise<void> {
    return invokeTauri<void>('remove_local_pack', { packId });
  }

  setCustomDataDir(customDir: string | null): Promise<string | null> {
    return invokeTauri<string | null>('set_custom_data_dir', { customDir });
  }

  getAppInfo(): Promise<AppInfo> {
    return invokeTauri<AppInfo>('get_app_info');
  }

  getLinuxEngineStatus(): Promise<LinuxEngineStatus> {
    return invokeTauri<LinuxEngineStatus>('get_linux_engine_status');
  }

  setupLinuxEngine(): Promise<LinuxEngineStatus> {
    return invokeTauri<LinuxEngineStatus>('setup_linux_engine');
  }

  startXodusLogin(): Promise<LinuxEngineStatus> {
    return invokeTauri<LinuxEngineStatus>('start_xodus_login');
  }

  getAndroidMinecraftInfo(): Promise<AndroidMinecraftInfo | null> {
    return invokeTauri<AndroidMinecraftInfo | null>('get_android_minecraft_info');
  }

  importPackToAndroid(packId: string): Promise<void> {
    return invokeTauri<void>('import_pack_to_android', { packId });
  }

  pickAndImportAndroidApk(): Promise<BedrockInstallation | null> {
    return invokeTauri<BedrockInstallation | null>('pick_and_import_android_apk');
  }

  getAndroidPlayAccountStatus(): Promise<AndroidPlayAccountStatus> {
    return invokeTauri<AndroidPlayAccountStatus>('get_android_play_account_status');
  }

  signInAndroidPlayAccount(): Promise<AndroidPlayAccountStatus> {
    return invokeTauri<AndroidPlayAccountStatus>('sign_in_android_play_account');
  }

  signOutAndroidPlayAccount(): Promise<AndroidPlayAccountStatus> {
    return invokeTauri<AndroidPlayAccountStatus>('sign_out_android_play_account');
  }
}

export class TauriPlatformBridge implements PlatformBridge {
  private readonly capabilities: PlatformCapabilities;
  private memoryRefreshToken: string | null = null;
  readonly launcher: LauncherBridge;

  constructor(
    os: Exclude<PlatformKind, 'web'>,
    launcherOverride?: LauncherBridge,
  ) {
    const isAndroid = os === 'android';
    this.capabilities = {
      platform: os,
      isNative: true,
      canLaunchGame: true,
      canManageProfiles: true,
      canImportPackDirectly: true,
      canVerifySha256Locally: true,
      storageBackend: 'sqlite',
      runtimeLabel: isAndroid
        ? 'Tauri v2 Android Launcher'
        : `Tauri v2 Desktop (${os === 'windows' ? 'Windows' : 'Linux'})`,
    };
    this.launcher = launcherOverride ?? new TauriLauncherBridge();

    if (typeof window !== 'undefined') {
      try {
        this.memoryRefreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }

  async hydrate(): Promise<void> {
    try {
      const stored = await invokeTauri<string | null>('get_stored_refresh_token');
      if (stored && stored.trim().length > 0) {
        this.memoryRefreshToken = stored;
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(REFRESH_TOKEN_KEY, stored);
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // Fallback to localStorage copy when Tauri backend is not attached (e.g. unit tests)
    }
  }

  getCapabilities(): PlatformCapabilities {
    return this.capabilities;
  }

  async openExternalUrl(url: string): Promise<void> {
    try {
      await invokeTauri<void>('open_external_url', { url });
    } catch {
      if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    }
  }

  async downloadPack(url: string, filename: string): Promise<void> {
    await this.launcher.downloadAndInstallPack({
      file_url: url,
      file_name: filename,
      project_type: filename.toLowerCase().endsWith('.mcaddon') ? 'addons' : 'resource-packs',
    });
  }

  getRefreshToken(): string | null {
    return this.memoryRefreshToken;
  }

  setRefreshToken(token: string | null): void {
    this.memoryRefreshToken = token;
    if (typeof window !== 'undefined') {
      try {
        if (token) {
          window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
        } else {
          window.localStorage.removeItem(REFRESH_TOKEN_KEY);
        }
      } catch {
        // ignore
      }
    }
    void invokeTauri<void>('set_stored_refresh_token', { token }).catch(() => {
      // ignore outside Tauri runtime
    });
  }
}
