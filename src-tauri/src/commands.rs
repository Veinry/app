use std::path::PathBuf;

use tauri::State;
use uuid::Uuid;

use crate::{
    LauncherState, bedrock, discord_rpc,
    error::LauncherError,
    models::{
        BedrockInstallation, BedrockVersionCatalog, CreateProfileInput, DiscordRpcStatus,
        DownloadBedrockVersionInput, DownloadInstallRequest, LaunchProfileResult, LauncherStatus,
        LocalPack, ProfileConflictReport, ProfileDetail, ProfileSummary, RegisterVersionInput,
        SyncProfileResult, UpdateProfileInput, XboxAccount, XboxDeviceCodePollResult,
        XboxDeviceCodeSession,
    },
    pack_manager, xbox_auth,
};

const KV_VEINRY_REFRESH_TOKEN: &str = "veinry_refresh_token";

#[tauri::command]
pub fn get_stored_refresh_token(state: State<'_, LauncherState>) -> Result<Option<String>, LauncherError> {
    state.db.get_kv(KV_VEINRY_REFRESH_TOKEN)
}

#[tauri::command]
pub fn set_stored_refresh_token(
    state: State<'_, LauncherState>,
    token: Option<String>,
) -> Result<(), LauncherError> {
    state
        .db
        .set_kv(KV_VEINRY_REFRESH_TOKEN, token.as_deref().filter(|s| !s.trim().is_empty()))
}

#[tauri::command]
pub fn get_launcher_status(state: State<'_, LauncherState>) -> Result<LauncherStatus, LauncherError> {
    let detected_versions = state.db.list_bedrock_versions()?;
    let accounts = state.db.list_xbox_accounts()?;
    let active_xbox_account = accounts.into_iter().find(|a| a.is_active);
    let active_profile_id = state.db.get_kv("active_profile_id")?;
    let active_version = detected_versions.iter().find(|v| v.is_active).or(detected_versions.first());
    let active_com_mojang = bedrock::resolve_com_mojang_for_version(active_version)
        .map(|p| p.to_string_lossy().to_string());

    Ok(LauncherStatus {
        data_dir: state.data_dir.to_string_lossy().to_string(),
        active_profile_id,
        active_com_mojang,
        detected_versions,
        active_xbox_account,
        xbox_client_id_configured: true,
    })
}

#[tauri::command]
pub fn scan_bedrock_versions(
    state: State<'_, LauncherState>,
) -> Result<Vec<BedrockInstallation>, LauncherError> {
    bedrock::scan_and_sync_bedrock_versions(&state.db)
}

#[tauri::command]
pub async fn get_bedrock_version_catalog(
    state: State<'_, LauncherState>,
) -> Result<BedrockVersionCatalog, LauncherError> {
    Ok(bedrock::fetch_bedrock_version_catalog(&state.http).await)
}

#[tauri::command]
pub fn register_bedrock_version(
    state: State<'_, LauncherState>,
    input: RegisterVersionInput,
) -> Result<BedrockInstallation, LauncherError> {
    let dir = PathBuf::from(input.install_dir.trim());
    if !dir.is_dir() {
        return Err(LauncherError::NotFound(format!(
            "Install directory does not exist: {}",
            dir.display()
        )));
    }
    let raw_version = bedrock::read_version_from_install_dir(&dir)
        .unwrap_or_else(|| input.version.trim().to_string());
    let norm_version = bedrock::normalize_windows_bedrock_version(&input.version);
    let exec = input
        .executable_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .or_else(|| {
            let helper = dir.join("gamelaunchhelper.exe");
            let exe = dir.join("Minecraft.Windows.exe");
            if helper.exists() {
                Some(helper.to_string_lossy().to_string())
            } else if exe.exists() {
                Some(exe.to_string_lossy().to_string())
            } else {
                None
            }
        });
    let id = format!("custom-{}", Uuid::new_v4());
    let runtime_kind = input
        .runtime_kind
        .unwrap_or_else(|| {
            let is_preview = input.is_preview.unwrap_or(false)
                || dir
                    .to_string_lossy()
                    .to_ascii_lowercase()
                    .contains("preview");
            bedrock::default_runtime_kind_for_os(is_preview)
        });
    let label = input
        .label
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| format!("Minecraft Bedrock {norm_version} (Custom)"));

    state.db.upsert_bedrock_version(
        &id,
        &norm_version,
        &raw_version,
        &label,
        runtime_kind,
        &dir.to_string_lossy(),
        exec.as_deref(),
        input.com_mojang_dir.as_deref(),
        false,
        "custom",
    )
}

#[tauri::command]
pub fn snapshot_bedrock_version(
    state: State<'_, LauncherState>,
    source_version_id: String,
) -> Result<BedrockInstallation, LauncherError> {
    let cache_dir = state.data_dir.join("versions");
    bedrock::snapshot_gdk_installation(&state.db, &source_version_id, &cache_dir)
}

#[tauri::command]
pub async fn download_bedrock_version(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
    input: DownloadBedrockVersionInput,
) -> Result<BedrockInstallation, LauncherError> {
    let cache_dir = state.data_dir.join("versions");
    state.discord_rpc.set_downloading(&input.version);
    let res = bedrock::download_and_register_version(
        &state.http,
        &state.db,
        &cache_dir,
        input,
        Some(&app),
    )
    .await;
    state.discord_rpc.set_idle();
    res
}

#[tauri::command]
pub fn remove_bedrock_version(
    state: State<'_, LauncherState>,
    version_id: String,
) -> Result<(), LauncherError> {
    state.db.remove_bedrock_version(&version_id)
}

#[tauri::command]
pub fn list_xbox_accounts(state: State<'_, LauncherState>) -> Result<Vec<XboxAccount>, LauncherError> {
    state.db.list_xbox_accounts()
}

#[tauri::command]
pub fn set_active_xbox_account(
    state: State<'_, LauncherState>,
    xuid: String,
) -> Result<XboxAccount, LauncherError> {
    state.db.set_active_xbox_account(&xuid)
}

#[tauri::command]
pub fn remove_xbox_account(state: State<'_, LauncherState>, xuid: String) -> Result<(), LauncherError> {
    state.db.remove_xbox_account(&xuid)
}

#[tauri::command]
pub fn get_xbox_client_id(state: State<'_, LauncherState>) -> Result<Option<String>, LauncherError> {
    state.db.get_kv("xbox_ms_client_id")
}

#[tauri::command]
pub fn set_xbox_client_id(
    state: State<'_, LauncherState>,
    client_id: Option<String>,
) -> Result<(), LauncherError> {
    xbox_auth::save_xbox_client_id(&state.db, client_id.as_deref())
}

#[tauri::command]
pub async fn start_xbox_device_code(
    state: State<'_, LauncherState>,
) -> Result<XboxDeviceCodeSession, LauncherError> {
    xbox_auth::start_device_code_flow(&state.http, &state.db).await
}

#[tauri::command]
pub async fn poll_xbox_device_code(
    state: State<'_, LauncherState>,
    device_code: String,
) -> Result<XboxDeviceCodePollResult, LauncherError> {
    xbox_auth::poll_device_code_flow(&state.http, &state.db, &device_code).await
}

#[tauri::command]
pub async fn refresh_xbox_account(
    state: State<'_, LauncherState>,
    xuid: String,
) -> Result<XboxAccount, LauncherError> {
    xbox_auth::refresh_xbox_account_session(&state.http, &state.db, &xuid).await
}

#[tauri::command]
pub fn list_profiles(state: State<'_, LauncherState>) -> Result<Vec<ProfileSummary>, LauncherError> {
    state.db.list_profiles()
}

#[tauri::command]
pub fn create_profile(
    state: State<'_, LauncherState>,
    input: CreateProfileInput,
) -> Result<ProfileSummary, LauncherError> {
    let color = input
        .icon_color
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("#5EB2E5");
    let desc = input.description.as_deref().unwrap_or("");
    let instances_root = state.data_dir.join("instances");
    state.db.create_profile(
        &input.name,
        &input.bedrock_version,
        input.version_id.as_deref(),
        Some(&instances_root),
        desc,
        color,
    )
}

#[tauri::command]
pub fn update_profile(
    state: State<'_, LauncherState>,
    profile_id: String,
    input: UpdateProfileInput,
) -> Result<ProfileSummary, LauncherError> {
    state.db.update_profile(
        &profile_id,
        input.name.as_deref(),
        input.bedrock_version.as_deref(),
        input.version_id.as_ref().map(|v| Some(v.as_str())),
        input.description.as_deref(),
        input.icon_color.as_deref(),
    )
}

#[tauri::command]
pub fn delete_profile(
    state: State<'_, LauncherState>,
    profile_id: String,
) -> Result<(), LauncherError> {
    state.db.delete_profile(&profile_id)
}

#[tauri::command]
pub fn get_profile_detail(
    state: State<'_, LauncherState>,
    profile_id: String,
) -> Result<ProfileDetail, LauncherError> {
    let profile = state
        .db
        .get_profile_summary(&profile_id)?
        .ok_or_else(|| LauncherError::NotFound(format!("Profile '{profile_id}' not found")))?;
    let packs = state.db.list_profile_packs(&profile_id)?;
    let conflicts = pack_manager::analyze_profile_conflicts(&state.db, &profile_id)?;
    let target_version = bedrock::resolve_target_version(
        &state.db,
        profile.version_id.as_deref(),
        &profile.bedrock_version,
    )?;
    let target_com_mojang = bedrock::resolve_com_mojang_for_version(target_version.as_ref())
        .map(|p| p.to_string_lossy().to_string());

    Ok(ProfileDetail {
        profile,
        packs,
        conflicts,
        target_version,
        target_com_mojang,
    })
}

fn sync_profile_instance_dir_if_present(
    db: &crate::db::LauncherDb,
    data_dir: &std::path::Path,
    profile_id: &str,
) {
    if let Ok(Some(prof)) = db.get_profile_summary(profile_id)
        && !prof.instance_dir.is_empty()
    {
        let _ = pack_manager::sync_instance_dir_only(
            db,
            data_dir,
            profile_id,
            std::path::Path::new(&prof.instance_dir),
        );
    }
}

#[tauri::command]
pub fn sync_profile(
    state: State<'_, LauncherState>,
    profile_id: String,
) -> Result<SyncProfileResult, LauncherError> {
    let profile = state
        .db
        .get_profile_summary(&profile_id)?
        .ok_or_else(|| LauncherError::NotFound(format!("Instance '{profile_id}' not found")))?;
    let target_version = bedrock::resolve_target_version(
        &state.db,
        profile.version_id.as_deref(),
        &profile.bedrock_version,
    )?;

    if !profile.instance_dir.is_empty() {
        let _ = pack_manager::sync_instance_dir_only(
            &state.db,
            &state.data_dir,
            &profile_id,
            &PathBuf::from(&profile.instance_dir),
        )?;
    }

    let com_mojang = bedrock::resolve_com_mojang_for_version(target_version.as_ref())
        .ok_or_else(|| {
            LauncherError::Runtime(
                "Could not locate a Minecraft Bedrock com.mojang directory on this device."
                    .to_string(),
            )
        })?;
    let res =
        pack_manager::sync_profile_to_com_mojang(&state.db, &state.data_dir, &profile_id, &com_mojang)?;

    if let Some(user_worlds_dir) = bedrock::gdk_user_worlds_com_mojang_dir(None)
        && user_worlds_dir != com_mojang
    {
        let _ = pack_manager::sync_worlds_to_user_com_mojang(
            &state.db,
            &state.data_dir,
            &profile_id,
            &user_worlds_dir,
        );
    }

    Ok(res)
}

#[tauri::command]
pub fn launch_profile(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
    profile_id: String,
) -> Result<LaunchProfileResult, LauncherError> {
    // On Linux (WineGDK / mcpelauncher), Microsoft/Xbox Live auth is required locally by the launcher.
    // On Windows, Microsoft Store & Gaming Services enforce game ownership natively when the official binary starts.
    #[cfg(not(target_os = "windows"))]
    let _account = xbox_auth::require_authenticated_xbox_account(&state.db)?;

    let profile = state
        .db
        .get_profile_summary(&profile_id)?
        .ok_or_else(|| LauncherError::NotFound(format!("Instance '{profile_id}' not found")))?;
    let target_version = bedrock::resolve_target_version(
        &state.db,
        profile.version_id.as_deref(),
        &profile.bedrock_version,
    )?
    .ok_or_else(|| {
        LauncherError::Runtime(
            "No Minecraft Bedrock installation detected. Scan or download a version first."
                .to_string(),
        )
    })?;

    let conflicts = pack_manager::analyze_profile_conflicts(&state.db, &profile_id)?;
    if !conflicts.duplicate_uuids.is_empty() {
        return Err(LauncherError::Conflict(format!(
            "Cannot launch: {} duplicate manifest UUID conflict(s) detected in this instance.",
            conflicts.duplicate_uuids.len()
        )));
    }

    if !profile.instance_dir.is_empty() {
        let _ = pack_manager::sync_instance_dir_only(
            &state.db,
            &state.data_dir,
            &profile_id,
            &PathBuf::from(&profile.instance_dir),
        )?;
    }

    let synced_packs = if let Some(com_mojang) =
        bedrock::resolve_com_mojang_for_version(Some(&target_version))
    {
        let res = pack_manager::sync_profile_to_com_mojang(
            &state.db,
            &state.data_dir,
            &profile_id,
            &com_mojang,
        )?;
        if let Some(user_worlds_dir) = bedrock::gdk_user_worlds_com_mojang_dir(None)
            && user_worlds_dir != com_mojang
        {
            let _ = pack_manager::sync_worlds_to_user_com_mojang(
                &state.db,
                &state.data_dir,
                &profile_id,
                &user_worlds_dir,
            );
        }
        res.linked_count
    } else {
        0
    };

    let launch_res = bedrock::launch_bedrock_runtime(
        &target_version,
        &profile_id,
        &profile.name,
        profile.enabled_pack_count,
        synced_packs,
        Some(&app),
        Some(&state.discord_rpc),
    )?;
    state.db.record_profile_launch(&profile_id)?;
    Ok(launch_res)
}

#[tauri::command]
pub fn list_local_packs(state: State<'_, LauncherState>) -> Result<Vec<LocalPack>, LauncherError> {
    state.db.list_local_packs()
}

#[tauri::command]
pub async fn download_and_install_pack(
    state: State<'_, LauncherState>,
    request: DownloadInstallRequest,
) -> Result<LocalPack, LauncherError> {
    let profile_id = request.profile_id.clone();
    let pack =
        pack_manager::download_and_install_pack(&state.http, &state.db, &state.data_dir, request)
            .await?;
    if let Some(pid) = profile_id.as_deref() {
        sync_profile_instance_dir_if_present(&state.db, &state.data_dir, pid);
    }
    Ok(pack)
}

#[tauri::command]
pub fn import_local_pack_file(
    state: State<'_, LauncherState>,
    file_path: String,
    project_type_hint: Option<String>,
    profile_id: Option<String>,
) -> Result<LocalPack, LauncherError> {
    let pack = pack_manager::import_local_pack_file(
        &state.db,
        &state.data_dir,
        &PathBuf::from(file_path),
        project_type_hint.as_deref(),
        profile_id.as_deref(),
    )?;
    if let Some(pid) = profile_id.as_deref() {
        sync_profile_instance_dir_if_present(&state.db, &state.data_dir, pid);
    }
    Ok(pack)
}

#[tauri::command]
pub fn add_pack_to_profile(
    state: State<'_, LauncherState>,
    profile_id: String,
    pack_id: String,
) -> Result<(), LauncherError> {
    state.db.add_pack_to_profile(&profile_id, &pack_id, true)?;
    sync_profile_instance_dir_if_present(&state.db, &state.data_dir, &profile_id);
    Ok(())
}

#[tauri::command]
pub fn toggle_profile_pack(
    state: State<'_, LauncherState>,
    profile_id: String,
    pack_id: String,
    enabled: bool,
) -> Result<(), LauncherError> {
    state.db.toggle_profile_pack(&profile_id, &pack_id, enabled)?;
    sync_profile_instance_dir_if_present(&state.db, &state.data_dir, &profile_id);
    Ok(())
}

#[tauri::command]
pub fn remove_pack_from_profile(
    state: State<'_, LauncherState>,
    profile_id: String,
    pack_id: String,
) -> Result<(), LauncherError> {
    state.db.remove_pack_from_profile(&profile_id, &pack_id)?;
    sync_profile_instance_dir_if_present(&state.db, &state.data_dir, &profile_id);
    Ok(())
}

#[tauri::command]
pub fn inspect_profile_conflicts(
    state: State<'_, LauncherState>,
    profile_id: String,
) -> Result<ProfileConflictReport, LauncherError> {
    pack_manager::analyze_profile_conflicts(&state.db, &profile_id)
}

#[tauri::command]
pub fn open_path_in_explorer(path: String) -> Result<(), LauncherError> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        std::fs::create_dir_all(&target)?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(&target)
            .spawn()?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open").arg(&target).spawn()?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open").arg(&target).spawn()?;
    }
    Ok(())
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), LauncherError> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err(LauncherError::Validation(
            "Only http:// and https:// URLs are supported.".to_string(),
        ));
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open").arg(&url).spawn()?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open").arg(&url).spawn()?;
    }
    Ok(())
}

#[tauri::command]
pub fn get_discord_rpc_status(state: State<'_, LauncherState>) -> DiscordRpcStatus {
    state.discord_rpc.status()
}

#[tauri::command]
pub fn set_discord_rpc_settings(
    state: State<'_, LauncherState>,
    enabled: bool,
    client_id: Option<String>,
) -> Result<DiscordRpcStatus, LauncherError> {
    let saved_id = discord_rpc::save_discord_rpc_settings(&state.db, enabled, client_id.as_deref())?;
    state.discord_rpc.reconfigure(enabled, saved_id);
    std::thread::sleep(std::time::Duration::from_millis(120));
    Ok(state.discord_rpc.status())
}

#[tauri::command]
pub fn reconnect_discord_rpc(state: State<'_, LauncherState>) -> DiscordRpcStatus {
    state.discord_rpc.reconnect();
    std::thread::sleep(std::time::Duration::from_millis(120));
    state.discord_rpc.status()
}
