export type PlatformKind = 'web' | 'windows' | 'linux' | 'android';

export interface PlatformCapabilities {
  platform: PlatformKind;
  isNative: boolean;
  canLaunchGame: boolean;
  canManageProfiles: boolean;
  canImportPackDirectly: boolean;
  canVerifySha256Locally: boolean;
  storageBackend: 'browser' | 'sqlite';
  runtimeLabel: string;
}

export type BedrockRuntimeKind =
  | 'gdk'
  | 'uwp'
  | 'preview'
  | 'linux_winegdk'
  | 'linux_mcpelauncher'
  | 'android';

export interface BedrockInstallation {
  id: string;
  version: string;
  raw_version: string;
  label: string;
  runtime_kind: BedrockRuntimeKind;
  install_dir: string;
  executable_path: string | null;
  com_mojang_dir: string | null;
  is_system_detected: boolean;
  is_active: boolean;
  source: string;
  created_at: string;
}

export interface XboxAccount {
  xuid: string;
  gamertag: string;
  user_hash: string | null;
  gamerpic_url: string | null;
  is_local_detected: boolean;
  has_oauth_session: boolean;
  owns_minecraft: boolean;
  is_active: boolean;
  xsts_expires_at: string | null;
  updated_at: string;
}

export interface XboxDeviceCodeSession {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
  message: string;
}

export interface XboxDeviceCodePollResult {
  status: 'pending' | 'slow_down' | 'authorized' | 'expired' | 'error' | string;
  account: XboxAccount | null;
  detail: string | null;
}

export interface ManifestDependency {
  uuid: string | null;
  module_name: string | null;
  version: string | null;
}

export interface ParsedPackManifest {
  name: string;
  uuid: string;
  version: string;
  min_engine_version: string | null;
  module_types: string[];
  dependencies: ManifestDependency[];
}

export interface PackProjectDependency {
  project_id: string;
  slug: string;
  name: string;
  project_type: string;
  dependency_type: string;
}

export interface LocalPack {
  id: string;
  sha256: string;
  file_name: string;
  file_path: string;
  file_size: number;
  project_id: string | null;
  project_slug: string | null;
  project_name: string | null;
  project_type: string;
  version_id: string | null;
  version_number: string | null;
  icon_url: string | null;
  manifests: ParsedPackManifest[];
  dependencies: PackProjectDependency[];
  created_at: string;
}

export interface ProfileSummary {
  id: string;
  name: string;
  slug: string;
  bedrock_version: string;
  version_id: string | null;
  instance_dir: string;
  description: string;
  icon_color: string;
  pack_count: number;
  enabled_pack_count: number;
  is_synced: boolean;
  last_played_at: string | null;
  play_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProfilePackEntry {
  pack: LocalPack;
  enabled: boolean;
  sort_order: number;
  added_at: string;
}

export interface UuidConflict {
  uuid: string;
  pack_ids: string[];
  pack_names: string[];
}

export interface MissingManifestDep {
  pack_id: string;
  pack_name: string;
  required_uuid: string;
  required_version: string | null;
}

export interface MissingProjectDep {
  pack_id: string;
  pack_name: string;
  project_id: string;
  slug: string;
  name: string;
  project_type: string;
}

export interface ProfileConflictReport {
  has_errors: boolean;
  duplicate_uuids: UuidConflict[];
  missing_manifest_dependencies: MissingManifestDep[];
  missing_project_dependencies: MissingProjectDep[];
}

export interface ProfileDetail {
  profile: ProfileSummary;
  packs: ProfilePackEntry[];
  conflicts: ProfileConflictReport;
  target_version: BedrockInstallation | null;
  target_com_mojang: string | null;
}

export interface SyncProfileResult {
  profile_id: string;
  com_mojang_dir: string;
  linked_count: number;
  removed_previous_count: number;
  conflicts: ProfileConflictReport;
}

export interface LaunchProfileResult {
  profile_id: string;
  version_used: string;
  runtime_kind: BedrockRuntimeKind;
  launched_command: string;
  pid: number | null;
  synced_packs: number;
}

export interface LauncherStatus {
  data_dir: string;
  active_profile_id: string | null;
  active_com_mojang: string | null;
  detected_versions: BedrockInstallation[];
  active_xbox_account: XboxAccount | null;
  xbox_client_id_configured: boolean;
}

export interface DownloadInstallInput {
  profile_id?: string | null;
  file_url: string;
  file_name: string;
  expected_sha256?: string | null;
  project_id?: string | null;
  project_slug?: string | null;
  project_name?: string | null;
  project_type: string;
  version_id?: string | null;
  version_number?: string | null;
  icon_url?: string | null;
  skin_model?: 'classic' | 'slim' | null;
  dependencies?: PackProjectDependency[];
}

export interface CreateProfileInput {
  name: string;
  bedrock_version: string;
  version_id?: string | null;
  description?: string;
  icon_color?: string;
}

export interface UpdateProfileInput {
  name?: string;
  bedrock_version?: string;
  version_id?: string | null;
  description?: string;
  icon_color?: string;
}

export interface RegisterVersionInput {
  version: string;
  label?: string;
  runtime_kind?: BedrockRuntimeKind | null;
  is_preview?: boolean;
  install_dir: string;
  executable_path?: string | null;
  com_mojang_dir?: string | null;
}

export interface DownloadBedrockVersionInput {
  version: string;
  channel?: 'release' | 'preview';
  update_id?: string | null;
  package_url?: string | null;
}

export interface BedrockVersionCatalog {
  release: string[];
  preview: string[];
  source: string;
}

export interface DiscordRpcStatus {
  enabled: boolean;
  client_id: string | null;
  connected: boolean;
  activity_state: string;
  detail: string | null;
}

export type OnGameLaunchAction = 'keep' | 'minimize' | 'hide';
export type StartupPageRoute = '/' | '/instances' | '/discover/addons';

export interface LauncherPreferences {
  on_game_launch: OnGameLaunchAction;
  startup_page: StartupPageRoute;
}

export interface StorageStats {
  data_dir: string;
  default_data_dir: string;
  custom_data_dir: string | null;
  versions_bytes: number;
  packs_bytes: number;
  instances_bytes: number;
  temp_downloads_bytes: number;
  unused_packs_count: number;
  unused_packs_bytes: number;
}

export interface CacheCleanupResult {
  freed_bytes: number;
  removed_packs_count: number;
}

export interface AppInfo {
  version: string;
  platform: string;
  db_path: string;
}

export interface LinuxEngineStatus {
  supported: boolean;
  ready: boolean;
  engine_dir: string;
  winegdk_installed: boolean;
  winegdk_rev: string;
  xodus_installed: boolean;
  xodus_rev: string;
  xodus_authenticated: boolean;
  gdk_deps_installed: boolean;
  prefix_dir: string;
  com_mojang_dir: string;
  missing_components: string[];
}

export interface LinuxEngineProgress {
  component: string;
  stage: string;
  downloaded_bytes: number;
  total_bytes: number | null;
  percent: number | null;
}

export interface AndroidMinecraftInfo {
  installed: boolean;
  isPlayStore?: boolean;
  isOfficialSignature?: boolean;
  versionName: string | null;
  versionCode?: number | null;
  packageName: string;
}

export interface AndroidPlayAccountStatus {
  signedIn: boolean;
  minecraftOwned?: boolean;
  cancelled?: boolean;
  email: string | null;
}

export interface LauncherBridge {
  getLauncherStatus(): Promise<LauncherStatus>;
  scanBedrockVersions(): Promise<BedrockInstallation[]>;
  getBedrockVersionCatalog?(): Promise<BedrockVersionCatalog>;
  registerBedrockVersion(input: RegisterVersionInput): Promise<BedrockInstallation>;
  snapshotBedrockVersion(sourceVersionId: string): Promise<BedrockInstallation>;
  downloadBedrockVersion(input: DownloadBedrockVersionInput): Promise<BedrockInstallation>;
  removeBedrockVersion(versionId: string): Promise<void>;
  listXboxAccounts(): Promise<XboxAccount[]>;
  setActiveXboxAccount(xuid: string): Promise<XboxAccount>;
  removeXboxAccount(xuid: string): Promise<void>;
  getXboxClientId(): Promise<string | null>;
  setXboxClientId(clientId: string | null): Promise<void>;
  startXboxDeviceCode(): Promise<XboxDeviceCodeSession>;
  pollXboxDeviceCode(deviceCode: string): Promise<XboxDeviceCodePollResult>;
  refreshXboxAccount(xuid: string): Promise<XboxAccount>;
  listProfiles(): Promise<ProfileSummary[]>;
  createProfile(input: CreateProfileInput): Promise<ProfileSummary>;
  updateProfile(profileId: string, input: UpdateProfileInput): Promise<ProfileSummary>;
  deleteProfile(profileId: string): Promise<void>;
  getProfileDetail(profileId: string): Promise<ProfileDetail>;
  syncProfile(profileId: string): Promise<SyncProfileResult>;
  launchProfile(profileId: string): Promise<LaunchProfileResult>;
  listLocalPacks(): Promise<LocalPack[]>;
  downloadAndInstallPack(input: DownloadInstallInput): Promise<LocalPack>;
  importLocalPackFile(
    filePath: string,
    projectTypeHint?: string,
    profileId?: string,
  ): Promise<LocalPack>;
  importLocalPackBytes?(
    fileName: string,
    bytes: Uint8Array,
    options?: {
      projectTypeHint?: string;
      skinModel?: 'classic' | 'slim';
      profileId?: string;
    },
  ): Promise<LocalPack>;
  addPackToProfile(profileId: string, packId: string): Promise<void>;
  toggleProfilePack(profileId: string, packId: string, enabled: boolean): Promise<void>;
  removePackFromProfile(profileId: string, packId: string): Promise<void>;
  inspectProfileConflicts(profileId: string): Promise<ProfileConflictReport>;
  openPathInExplorer(path: string): Promise<void>;
  getDiscordRpcStatus?(): Promise<DiscordRpcStatus>;
  setDiscordRpcSettings?(enabled: boolean, clientId: string | null): Promise<DiscordRpcStatus>;
  reconnectDiscordRpc?(): Promise<DiscordRpcStatus>;
  getLauncherPreferences?(): Promise<LauncherPreferences>;
  setLauncherPreferences?(
    onGameLaunch: OnGameLaunchAction,
    startupPage: StartupPageRoute,
  ): Promise<LauncherPreferences>;
  getStorageStats?(): Promise<StorageStats>;
  clearUnusedCache?(): Promise<CacheCleanupResult>;
  removeLocalPack?(packId: string): Promise<void>;
  setCustomDataDir?(customDir: string | null): Promise<string | null>;
  getAppInfo?(): Promise<AppInfo>;
  getLinuxEngineStatus?(): Promise<LinuxEngineStatus>;
  setupLinuxEngine?(): Promise<LinuxEngineStatus>;
  startXodusLogin?(): Promise<LinuxEngineStatus>;
  getAndroidMinecraftInfo?(): Promise<AndroidMinecraftInfo | null>;
  importPackToAndroid?(packId: string): Promise<void>;
  pickAndImportAndroidApk?(): Promise<BedrockInstallation | null>;
  getAndroidPlayAccountStatus?(): Promise<AndroidPlayAccountStatus>;
  signInAndroidPlayAccount?(): Promise<AndroidPlayAccountStatus>;
  signOutAndroidPlayAccount?(): Promise<AndroidPlayAccountStatus>;
}

export interface PlatformBridge {
  getCapabilities(): PlatformCapabilities;
  openExternalUrl(url: string): Promise<void>;
  downloadPack(url: string, filename: string): Promise<void>;
  getRefreshToken(): string | null;
  setRefreshToken(token: string | null): void;
  hydrate?(): Promise<void>;
  launcher?: LauncherBridge;
}
