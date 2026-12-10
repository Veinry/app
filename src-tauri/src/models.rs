use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BedrockRuntimeKind {
    Gdk,
    Uwp,
    Preview,
    LinuxWineGdk,
    LinuxMcpelauncher,
    Android,
}

impl BedrockRuntimeKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            BedrockRuntimeKind::Gdk => "gdk",
            BedrockRuntimeKind::Uwp => "uwp",
            BedrockRuntimeKind::Preview => "preview",
            BedrockRuntimeKind::LinuxWineGdk => "linux_winegdk",
            BedrockRuntimeKind::LinuxMcpelauncher => "linux_mcpelauncher",
            BedrockRuntimeKind::Android => "android",
        }
    }

    pub fn from_str(raw: &str) -> Self {
        match raw {
            "uwp" => BedrockRuntimeKind::Uwp,
            "preview" => BedrockRuntimeKind::Preview,
            "linux_winegdk" => BedrockRuntimeKind::LinuxWineGdk,
            "linux_mcpelauncher" => BedrockRuntimeKind::LinuxMcpelauncher,
            "android" => BedrockRuntimeKind::Android,
            _ => BedrockRuntimeKind::Gdk,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BedrockInstallation {
    pub id: String,
    pub version: String,
    pub raw_version: String,
    pub label: String,
    pub runtime_kind: BedrockRuntimeKind,
    pub install_dir: String,
    pub executable_path: Option<String>,
    pub com_mojang_dir: Option<String>,
    pub is_system_detected: bool,
    pub is_active: bool,
    pub source: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XboxAccount {
    pub xuid: String,
    pub gamertag: String,
    pub user_hash: Option<String>,
    pub gamerpic_url: Option<String>,
    pub is_local_detected: bool,
    pub has_oauth_session: bool,
    pub owns_minecraft: bool,
    pub is_active: bool,
    pub xsts_expires_at: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XboxDeviceCodeSession {
    pub device_code: String,
    pub user_code: String,
    pub verification_uri: String,
    pub expires_in: u64,
    pub interval: u64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XboxDeviceCodePollResult {
    pub status: String,
    pub account: Option<XboxAccount>,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestDependency {
    pub uuid: Option<String>,
    pub module_name: Option<String>,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParsedPackManifest {
    pub name: String,
    pub uuid: String,
    pub version: String,
    pub min_engine_version: Option<String>,
    pub module_types: Vec<String>,
    pub dependencies: Vec<ManifestDependency>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackProjectDependency {
    pub project_id: String,
    pub slug: String,
    pub name: String,
    pub project_type: String,
    pub dependency_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalPack {
    pub id: String,
    pub sha256: String,
    pub file_name: String,
    pub file_path: String,
    pub file_size: u64,
    pub project_id: Option<String>,
    pub project_slug: Option<String>,
    pub project_name: Option<String>,
    pub project_type: String,
    pub version_id: Option<String>,
    pub version_number: Option<String>,
    pub icon_url: Option<String>,
    pub manifests: Vec<ParsedPackManifest>,
    pub dependencies: Vec<PackProjectDependency>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileSummary {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub bedrock_version: String,
    pub version_id: Option<String>,
    pub instance_dir: String,
    pub description: String,
    pub icon_color: String,
    pub pack_count: usize,
    pub enabled_pack_count: usize,
    pub is_synced: bool,
    pub last_played_at: Option<String>,
    pub play_count: u64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfilePackEntry {
    pub pack: LocalPack,
    pub enabled: bool,
    pub sort_order: i64,
    pub added_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UuidConflict {
    pub uuid: String,
    pub pack_ids: Vec<String>,
    pub pack_names: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MissingManifestDep {
    pub pack_id: String,
    pub pack_name: String,
    pub required_uuid: String,
    pub required_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MissingProjectDep {
    pub pack_id: String,
    pub pack_name: String,
    pub project_id: String,
    pub slug: String,
    pub name: String,
    pub project_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileConflictReport {
    pub has_errors: bool,
    pub duplicate_uuids: Vec<UuidConflict>,
    pub missing_manifest_dependencies: Vec<MissingManifestDep>,
    pub missing_project_dependencies: Vec<MissingProjectDep>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileDetail {
    pub profile: ProfileSummary,
    pub packs: Vec<ProfilePackEntry>,
    pub conflicts: ProfileConflictReport,
    pub target_version: Option<BedrockInstallation>,
    pub target_com_mojang: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncProfileResult {
    pub profile_id: String,
    pub com_mojang_dir: String,
    pub linked_count: usize,
    pub removed_previous_count: usize,
    pub conflicts: ProfileConflictReport,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LaunchProfileResult {
    pub profile_id: String,
    pub version_used: String,
    pub runtime_kind: BedrockRuntimeKind,
    pub launched_command: String,
    pub pid: Option<u32>,
    pub synced_packs: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LauncherStatus {
    pub data_dir: String,
    pub active_profile_id: Option<String>,
    pub active_com_mojang: Option<String>,
    pub detected_versions: Vec<BedrockInstallation>,
    pub active_xbox_account: Option<XboxAccount>,
    pub xbox_client_id_configured: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DownloadInstallRequest {
    pub profile_id: Option<String>,
    pub file_url: String,
    pub file_name: String,
    pub expected_sha256: Option<String>,
    pub project_id: Option<String>,
    pub project_slug: Option<String>,
    pub project_name: Option<String>,
    pub project_type: String,
    pub version_id: Option<String>,
    pub version_number: Option<String>,
    pub icon_url: Option<String>,
    pub skin_model: Option<String>,
    #[serde(default)]
    pub dependencies: Vec<PackProjectDependency>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateProfileInput {
    pub name: String,
    pub bedrock_version: String,
    pub version_id: Option<String>,
    pub description: Option<String>,
    pub icon_color: Option<String>,
}

fn deserialize_double_option<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    Deserialize::deserialize(deserializer).map(Some)
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateProfileInput {
    pub name: Option<String>,
    pub bedrock_version: Option<String>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub version_id: Option<Option<String>>,
    pub description: Option<String>,
    pub icon_color: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RegisterVersionInput {
    pub version: String,
    pub label: Option<String>,
    pub runtime_kind: Option<BedrockRuntimeKind>,
    pub is_preview: Option<bool>,
    pub install_dir: String,
    pub executable_path: Option<String>,
    pub com_mojang_dir: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DownloadBedrockVersionInput {
    pub version: String,
    pub channel: Option<String>,
    pub update_id: Option<String>,
    pub package_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BedrockVersionCatalog {
    pub release: Vec<String>,
    pub preview: Vec<String>,
    pub source: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BedrockDownloadProgress {
    pub version: String,
    pub channel: String,
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: Option<u8>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BedrockGameStateEvent {
    pub profile_id: String,
    pub state: String,
    pub pid: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscordRpcStatus {
    pub enabled: bool,
    pub client_id: Option<String>,
    pub connected: bool,
    pub activity_state: String,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LauncherPreferences {
    pub on_game_launch: String,
    pub startup_page: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageStats {
    pub data_dir: String,
    pub default_data_dir: String,
    pub custom_data_dir: Option<String>,
    pub versions_bytes: u64,
    pub packs_bytes: u64,
    pub instances_bytes: u64,
    pub temp_downloads_bytes: u64,
    pub unused_packs_count: usize,
    pub unused_packs_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheCleanupResult {
    pub freed_bytes: u64,
    pub removed_packs_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppInfo {
    pub version: String,
    pub platform: String,
    pub db_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LinuxEngineStatus {
    pub supported: bool,
    pub ready: bool,
    pub engine_dir: String,
    pub winegdk_installed: bool,
    pub winegdk_rev: String,
    pub xodus_installed: bool,
    pub xodus_rev: String,
    pub xodus_authenticated: bool,
    pub gdk_deps_installed: bool,
    pub prefix_dir: String,
    pub com_mojang_dir: String,
    pub missing_components: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LinuxEngineProgress {
    pub component: String,
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: Option<u8>,
}

#[cfg(test)]
mod tests {
    use super::UpdateProfileInput;

    #[test]
    fn update_profile_input_distinguishes_omitted_vs_null_version_id() {
        let omitted: UpdateProfileInput =
            serde_json::from_str(r#"{"icon_color":"diamond"}"#).unwrap();
        assert_eq!(omitted.version_id, None);

        let cleared: UpdateProfileInput =
            serde_json::from_str(r#"{"bedrock_version":"1.21.132","version_id":null}"#).unwrap();
        assert_eq!(cleared.version_id, Some(None));

        let set: UpdateProfileInput =
            serde_json::from_str(r#"{"bedrock_version":"26.65","version_id":"sys-gdk-26.65"}"#)
                .unwrap();
        assert_eq!(set.version_id, Some(Some("sys-gdk-26.65".to_string())));
    }
}
