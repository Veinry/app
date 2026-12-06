use std::path::PathBuf;

use tauri::State;
use uuid::Uuid;

use crate::{
    LauncherState, bedrock, discord_rpc,
    error::LauncherError,
    models::{
        AppInfo, BedrockInstallation, BedrockVersionCatalog,
        CacheCleanupResult, CreateProfileInput, DiscordRpcStatus, DownloadBedrockVersionInput,
        DownloadInstallRequest, LaunchProfileResult, LauncherPreferences, LauncherStatus,
        LinuxEngineStatus, LocalPack, ProfileConflictReport, ProfileDetail, ProfileSummary,
        RegisterVersionInput, StorageStats, SyncProfileResult, UpdateProfileInput, XboxAccount,
        XboxDeviceCodePollResult, XboxDeviceCodeSession,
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
    let active_com_mojang =
        bedrock::resolve_com_mojang_for_version_in_data_dir(active_version, Some(&state.data_dir))
            .or_else(|| {
                let profiles = state.db.list_profiles().ok()?;
                let target = active_profile_id
                    .as_deref()
                    .and_then(|pid| profiles.iter().find(|p| p.id == pid))
                    .or_else(|| profiles.first())?;
                (!target.instance_dir.is_empty()).then(|| {
                    PathBuf::from(&target.instance_dir)
                        .join("games")
                        .join("com.mojang")
                })
            })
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
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
) -> Result<Vec<BedrockInstallation>, LauncherError> {
    #[cfg(target_os = "android")]
    {
        let mut keep_ids = Vec::new();
        bedrock::android::scan_android_bedrock_versions(&app, &state.db, &mut keep_ids)?;
        state.db.clear_stale_system_versions(&keep_ids)?;
        state.db.list_bedrock_versions()
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        bedrock::scan_and_sync_bedrock_versions_with_data_dir(&state.db, Some(&state.data_dir))
    }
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
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
    source_version_id: String,
) -> Result<BedrockInstallation, LauncherError> {
    #[cfg(target_os = "android")]
    {
        let _ = source_version_id;
        bedrock::android::snapshot_android_installed_version(&app, &state.db, &state.data_dir)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        let cache_dir = state.data_dir.join("versions");
        bedrock::snapshot_gdk_installation(&state.db, &source_version_id, &cache_dir)
    }
}

#[tauri::command]
pub fn pick_and_import_android_apk(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
) -> Result<Option<BedrockInstallation>, LauncherError> {
    #[cfg(target_os = "android")]
    {
        let picked = crate::android_companion::pick_apk_file(&app)?;
        if picked.cancelled {
            return Ok(None);
        }
        let path_str = picked.file_path.ok_or_else(|| {
            LauncherError::Validation("No APK/APKS file path returned by picker.".to_string())
        })?;
        let installed = bedrock::android::import_android_apk_archive(
            &app,
            &state.db,
            &state.data_dir,
            std::path::Path::new(&path_str),
            picked.file_name.as_deref(),
        )?;
        Ok(Some(installed))
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, state);
        Err(LauncherError::Runtime(
            "Android APK import is only supported on Android.".to_string(),
        ))
    }
}

#[tauri::command]
pub async fn download_bedrock_version(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
    input: DownloadBedrockVersionInput,
) -> Result<BedrockInstallation, LauncherError> {
    state.discord_rpc.set_downloading(&input.version);
    let res = bedrock::download_and_register_version(
        &state.http,
        &state.db,
        &state.data_dir,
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
    if let Some(existing) = state.db.get_bedrock_version(&version_id)? {
        let versions_root = state.data_dir.join("versions");
        let install_path = PathBuf::from(&existing.install_dir);
        if !existing.is_system_detected
            && existing.source != "custom"
            && install_path.starts_with(&versions_root)
            && install_path.is_dir()
        {
            let _ = std::fs::remove_dir_all(&install_path);
        }
    }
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
    if state.db.get_xbox_refresh_token(&xuid)?.as_deref() == Some("xodus-xbl") {
        bedrock::linux::logout_xodus(&state.data_dir);
    }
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
    if state.db.get_xbox_refresh_token(&xuid)?.as_deref() == Some("xodus-xbl") {
        return bedrock::linux::refresh_xodus_xbox_account(&state.http, &state.db, &state.data_dir)
            .await;
    }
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
    let target_com_mojang = if cfg!(target_os = "android") && !profile.instance_dir.is_empty() {
        Some(
            PathBuf::from(&profile.instance_dir)
                .join("games")
                .join("com.mojang")
                .to_string_lossy()
                .to_string(),
        )
    } else {
        bedrock::resolve_com_mojang_for_version_in_data_dir(
            target_version.as_ref(),
            Some(&state.data_dir),
        )
        .map(|p| p.to_string_lossy().to_string())
    };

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

    let com_mojang = bedrock::resolve_com_mojang_for_version_in_data_dir(
        target_version.as_ref(),
        Some(&state.data_dir),
    )
    .or_else(|| {
        (!profile.instance_dir.is_empty()).then(|| {
            PathBuf::from(&profile.instance_dir)
                .join("games")
                .join("com.mojang")
        })
    })
    .ok_or_else(|| {
        LauncherError::Runtime(
            "Could not locate a Minecraft Bedrock com.mojang directory on this device."
                .to_string(),
        )
    })?;
    let res =
        pack_manager::sync_profile_to_com_mojang(&state.db, &state.data_dir, &profile_id, &com_mojang)?;

    if let Some(user_worlds_dir) =
        bedrock::resolve_user_worlds_com_mojang_dir(target_version.as_ref(), Some(&state.data_dir))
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
pub async fn launch_profile(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
    profile_id: String,
) -> Result<LaunchProfileResult, LauncherError> {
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

    // On Linux, Xodus or Xbox Live auth is required locally by the launcher.
    // On Windows & Android, the platform store / official app handles ownership natively.
    #[cfg(not(any(target_os = "windows", target_os = "android")))]
    {
        if target_version.runtime_kind == crate::models::BedrockRuntimeKind::LinuxMcpelauncher {
            let _account = xbox_auth::require_authenticated_xbox_account(&state.db)?;
        } else if !bedrock::linux::is_xodus_authenticated(&state.data_dir)
            && state
                .db
                .list_xbox_accounts()?
                .into_iter()
                .all(|a| !a.has_oauth_session)
        {
            return Err(LauncherError::XboxAuth(
                "Sign in with Microsoft before launching Bedrock on Linux."
                    .to_string(),
            ));
        }

        if target_version.runtime_kind == crate::models::BedrockRuntimeKind::LinuxWineGdk
            && bedrock::linux::is_xodus_authenticated(&state.data_dir)
        {
            let _ = bedrock::linux_preauth::ensure_winegdk_preauth(&state.http, &state.data_dir)
                .await;
        }
    }

    let conflicts = pack_manager::analyze_profile_conflicts(&state.db, &profile_id)?;
    if !conflicts.duplicate_uuids.is_empty() {
        return Err(LauncherError::Conflict(format!(
            "Cannot launch: {} duplicate manifest UUID conflict(s) detected in this instance.",
            conflicts.duplicate_uuids.len()
        )));
    }

    let instance_dir_pb = (!profile.instance_dir.is_empty()).then(|| PathBuf::from(&profile.instance_dir));
    let mut synced_packs = if let Some(ref inst_dir) = instance_dir_pb {
        pack_manager::sync_instance_dir_only(
            &state.db,
            &state.data_dir,
            &profile_id,
            inst_dir,
        )?
        .linked_count
    } else {
        0
    };

    if let Some(com_mojang) = bedrock::resolve_com_mojang_for_version_in_data_dir(
        Some(&target_version),
        Some(&state.data_dir),
    ) {
        let res = pack_manager::sync_profile_to_com_mojang(
            &state.db,
            &state.data_dir,
            &profile_id,
            &com_mojang,
        )?;
        if let Some(user_worlds_dir) = bedrock::resolve_user_worlds_com_mojang_dir(
            Some(&target_version),
            Some(&state.data_dir),
        ) && user_worlds_dir != com_mojang
        {
            let _ = pack_manager::sync_worlds_to_user_com_mojang(
                &state.db,
                &state.data_dir,
                &profile_id,
                &user_worlds_dir,
            );
        }
        synced_packs = res.linked_count;
    }

    let on_game_launch = state
        .db
        .get_kv("launcher_on_game_launch")?
        .unwrap_or_else(|| "keep".to_string());

    let launch_res = bedrock::launch_bedrock_runtime(
        &target_version,
        Some(&state.data_dir),
        &profile_id,
        instance_dir_pb.as_deref(),
        &profile.name,
        profile.enabled_pack_count,
        synced_packs,
        &on_game_launch,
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

fn percent_decode_header(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(hi), Some(lo)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            )
        {
            out.push(((hi << 4) | lo) as u8);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn read_decoded_header(request: &tauri::ipc::Request<'_>, name: &str) -> Option<String> {
    request
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .map(percent_decode_header)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

#[tauri::command]
pub fn import_local_pack_bytes(
    state: State<'_, LauncherState>,
    request: tauri::ipc::Request<'_>,
) -> Result<LocalPack, LauncherError> {
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(data) => data.as_slice(),
        tauri::ipc::InvokeBody::Json(_) => {
            return Err(LauncherError::Validation(
                "Expected raw binary payload for pack import".to_string(),
            ));
        }
    };
    let file_name = read_decoded_header(&request, "x-file-name")
        .ok_or_else(|| LauncherError::Validation("Missing x-file-name header".to_string()))?;
    let project_type_hint = read_decoded_header(&request, "x-project-type");
    let skin_model = read_decoded_header(&request, "x-skin-model");
    let profile_id = read_decoded_header(&request, "x-profile-id");

    let pack = pack_manager::import_local_pack_bytes(
        &state.db,
        &state.data_dir,
        &file_name,
        bytes,
        project_type_hint.as_deref(),
        skin_model.as_deref(),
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
pub fn open_path_in_explorer(app: tauri::AppHandle, path: String) -> Result<(), LauncherError> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        std::fs::create_dir_all(&target)?;
    }
    #[cfg(target_os = "windows")]
    {
        let _ = app;
        std::process::Command::new("explorer.exe")
            .arg(&target)
            .spawn()?;
    }
    #[cfg(target_os = "linux")]
    {
        let _ = app;
        std::process::Command::new("xdg-open").arg(&target).spawn()?;
    }
    #[cfg(target_os = "macos")]
    {
        let _ = app;
        std::process::Command::new("open").arg(&target).spawn()?;
    }
    #[cfg(target_os = "android")]
    {
        crate::android_companion::open_folder(&app, &target)?;
    }
    Ok(())
}

#[tauri::command]
pub fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), LauncherError> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err(LauncherError::Validation(
            "Only http:// and https:// URLs are supported.".to_string(),
        ));
    }
    #[cfg(target_os = "windows")]
    {
        let _ = app;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()?;
    }
    #[cfg(target_os = "linux")]
    {
        let _ = app;
        std::process::Command::new("xdg-open").arg(&url).spawn()?;
    }
    #[cfg(target_os = "macos")]
    {
        let _ = app;
        std::process::Command::new("open").arg(&url).spawn()?;
    }
    #[cfg(target_os = "android")]
    {
        crate::android_companion::open_url(&app, &url)?;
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

const KV_ON_GAME_LAUNCH: &str = "launcher_on_game_launch";
const KV_STARTUP_PAGE: &str = "launcher_startup_page";

fn normalize_on_game_launch(raw: &str) -> &'static str {
    match raw.trim() {
        "minimize" => "minimize",
        "hide" => "hide",
        _ => "keep",
    }
}

fn normalize_startup_page(raw: &str) -> &'static str {
    match raw.trim() {
        "/instances" => "/instances",
        "/discover/addons" => "/discover/addons",
        _ => "/",
    }
}

#[tauri::command]
pub fn get_launcher_preferences(
    state: State<'_, LauncherState>,
) -> Result<LauncherPreferences, LauncherError> {
    let on_game_launch = state
        .db
        .get_kv(KV_ON_GAME_LAUNCH)?
        .map(|s| normalize_on_game_launch(&s).to_string())
        .unwrap_or_else(|| "keep".to_string());
    let startup_page = state
        .db
        .get_kv(KV_STARTUP_PAGE)?
        .map(|s| normalize_startup_page(&s).to_string())
        .unwrap_or_else(|| "/".to_string());
    Ok(LauncherPreferences {
        on_game_launch,
        startup_page,
    })
}

#[tauri::command]
pub fn set_launcher_preferences(
    state: State<'_, LauncherState>,
    on_game_launch: String,
    startup_page: String,
) -> Result<LauncherPreferences, LauncherError> {
    let clean_launch = normalize_on_game_launch(&on_game_launch).to_string();
    let clean_page = normalize_startup_page(&startup_page).to_string();
    state.db.set_kv(KV_ON_GAME_LAUNCH, Some(&clean_launch))?;
    state.db.set_kv(KV_STARTUP_PAGE, Some(&clean_page))?;
    Ok(LauncherPreferences {
        on_game_launch: clean_launch,
        startup_page: clean_page,
    })
}

fn dir_size_bytes(path: &std::path::Path) -> u64 {
    if !path.exists() {
        return 0;
    }
    let Ok(rd) = std::fs::read_dir(path) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in rd.flatten() {
        let p = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_dir() {
                total = total.saturating_add(dir_size_bytes(&p));
            } else if meta.is_file() {
                total = total.saturating_add(meta.len());
            }
        }
    }
    total
}

fn temp_download_files_bytes(dir: &std::path::Path) -> u64 {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if (name.starts_with(".dl_") || name.ends_with(".tmp") || name.ends_with(".msixvc"))
            && let Ok(meta) = entry.metadata()
            && meta.is_file()
        {
            total = total.saturating_add(meta.len());
        }
    }
    total
}

fn remove_temp_download_files(dir: &std::path::Path) -> u64 {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return 0;
    };
    let mut freed = 0u64;
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if (name.starts_with(".dl_") || name.ends_with(".tmp") || name.ends_with(".msixvc"))
            && let Ok(meta) = entry.metadata()
            && meta.is_file()
            && std::fs::remove_file(entry.path()).is_ok()
        {
            freed = freed.saturating_add(meta.len());
        }
    }
    freed
}

#[tauri::command]
pub fn get_storage_stats(state: State<'_, LauncherState>) -> Result<StorageStats, LauncherError> {
    let versions_dir = state.data_dir.join("versions");
    let packs_dir = state.data_dir.join("packs");
    let library_dir = state.data_dir.join("library");
    let instances_dir = state.data_dir.join("instances");

    let versions_bytes = dir_size_bytes(&versions_dir);
    let packs_bytes = dir_size_bytes(&packs_dir).saturating_add(dir_size_bytes(&library_dir));
    let instances_bytes = dir_size_bytes(&instances_dir);
    let temp_downloads_bytes = temp_download_files_bytes(&versions_dir)
        .saturating_add(temp_download_files_bytes(&packs_dir));

    let unused_packs = state.db.list_unused_local_packs()?;
    let unused_packs_count = unused_packs.len();
    let unused_packs_bytes = unused_packs.iter().map(|p| p.file_size).sum();

    let default_dir = crate::default_launcher_data_dir();
    let custom_data_dir = crate::read_custom_data_dir_override()
        .map(|p| p.to_string_lossy().to_string());

    Ok(StorageStats {
        data_dir: state.data_dir.to_string_lossy().to_string(),
        default_data_dir: default_dir.to_string_lossy().to_string(),
        custom_data_dir,
        versions_bytes,
        packs_bytes,
        instances_bytes,
        temp_downloads_bytes,
        unused_packs_count,
        unused_packs_bytes,
    })
}

#[tauri::command]
pub fn clear_unused_cache(state: State<'_, LauncherState>) -> Result<CacheCleanupResult, LauncherError> {
    let versions_dir = state.data_dir.join("versions");
    let packs_dir = state.data_dir.join("packs");
    let library_dir = state.data_dir.join("library");

    let mut freed_bytes = remove_temp_download_files(&versions_dir)
        .saturating_add(remove_temp_download_files(&packs_dir));

    let unused = state.db.list_unused_local_packs()?;
    let mut removed_packs_count = 0usize;
    for pack in unused {
        let pack_dir = packs_dir.join(&pack.sha256);
        let lib_dir = library_dir.join(&pack.sha256);
        let disk_size = dir_size_bytes(&pack_dir).saturating_add(dir_size_bytes(&lib_dir));
        if state.db.delete_local_pack(&pack.id)?.is_some() {
            let _ = std::fs::remove_dir_all(&pack_dir);
            let _ = std::fs::remove_dir_all(&lib_dir);
            freed_bytes = freed_bytes.saturating_add(disk_size.max(pack.file_size));
            removed_packs_count += 1;
        }
    }

    Ok(CacheCleanupResult {
        freed_bytes,
        removed_packs_count,
    })
}

#[tauri::command]
pub fn remove_local_pack(
    state: State<'_, LauncherState>,
    pack_id: String,
) -> Result<(), LauncherError> {
    let affected_profiles = state.db.list_profiles_referencing_pack(&pack_id)?;
    if let Some(removed) = state.db.delete_local_pack(&pack_id)? {
        for pid in affected_profiles {
            sync_profile_instance_dir_if_present(&state.db, &state.data_dir, &pid);
        }
        let pack_dir = state.data_dir.join("packs").join(&removed.sha256);
        let lib_dir = state.data_dir.join("library").join(&removed.sha256);
        let _ = std::fs::remove_dir_all(pack_dir);
        let _ = std::fs::remove_dir_all(lib_dir);
    }
    Ok(())
}

#[tauri::command]
pub fn set_custom_data_dir(
    state: State<'_, LauncherState>,
    custom_dir: Option<String>,
) -> Result<Option<String>, LauncherError> {
    let default_root = crate::default_launcher_data_dir();
    std::fs::create_dir_all(&default_root)?;
    let cfg_path = default_root.join("storage-config.json");

    let cleaned = custom_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    if let Some(ref target) = cleaned {
        let target_path = PathBuf::from(target);
        std::fs::create_dir_all(&target_path)?;
        let current_db = state.data_dir.join("veinry-launcher.db");
        let next_db = target_path.join("veinry-launcher.db");
        if current_db.is_file() && !next_db.exists() {
            let _ = std::fs::copy(&current_db, &next_db);
        }
    }

    let payload = crate::StorageOverrideConfig {
        custom_data_dir: cleaned.clone(),
    };
    std::fs::write(&cfg_path, serde_json::to_string_pretty(&payload)?)?;
    Ok(cleaned)
}

#[tauri::command]
pub fn get_app_info(app: tauri::AppHandle, state: State<'_, LauncherState>) -> AppInfo {
    let raw_version = app.package_info().version.to_string();
    let version = if raw_version.ends_with("-dev") {
        "dev".to_string()
    } else {
        raw_version
    };
    AppInfo {
        version,
        platform: std::env::consts::OS.to_string(),
        db_path: state
            .data_dir
            .join("veinry-launcher.db")
            .to_string_lossy()
            .to_string(),
    }
}

#[tauri::command]
pub fn get_linux_engine_status(state: State<'_, LauncherState>) -> LinuxEngineStatus {
    bedrock::get_linux_engine_status(&state.data_dir)
}

#[tauri::command]
pub async fn setup_linux_engine(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
) -> Result<LinuxEngineStatus, LauncherError> {
    bedrock::setup_linux_engine(&state.http, &state.data_dir, Some(&app)).await
}

#[tauri::command]
pub async fn start_xodus_login(
    state: State<'_, LauncherState>,
) -> Result<LinuxEngineStatus, LauncherError> {
    bedrock::start_xodus_login(&state.http, &state.db, &state.data_dir).await
}

#[tauri::command]
pub fn get_android_minecraft_info(
    app: tauri::AppHandle,
) -> Option<crate::android_companion::AndroidMinecraftInfo> {
    crate::android_companion::get_minecraft_info(&app)
}

#[tauri::command]
pub fn import_pack_to_android(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
    pack_id: String,
) -> Result<(), LauncherError> {
    let packs = state.db.list_local_packs()?;
    let pack = packs
        .into_iter()
        .find(|p| p.id == pack_id)
        .ok_or_else(|| LauncherError::NotFound("Local pack not found".to_string()))?;
    let import_path = pack_manager::prepare_android_import_file(&state.data_dir, &pack)?;
    crate::android_companion::import_pack(&app, &import_path)
}

#[tauri::command]
pub fn get_android_play_account_status(
    app: tauri::AppHandle,
) -> crate::android_companion::GooglePlayStatus {
    crate::android_companion::get_google_play_status(&app)
}

#[tauri::command]
pub fn sign_in_android_play_account(
    app: tauri::AppHandle,
) -> Result<crate::android_companion::GooglePlayStatus, LauncherError> {
    crate::android_companion::start_google_play_login(&app)
}

#[tauri::command]
pub fn sign_out_android_play_account(
    app: tauri::AppHandle,
) -> crate::android_companion::GooglePlayStatus {
    crate::android_companion::sign_out_google_play(&app)
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOAuthCallbackPayload {
    pub provider: String,
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn begin_native_oauth(
    app: tauri::AppHandle,
    provider: String,
) -> Result<String, LauncherError> {
    #[cfg(target_os = "android")]
    {
        let _ = app;
        Ok(format!("veinry://auth/callback/{provider}"))
    }
    #[cfg(not(target_os = "android"))]
    {
        use tauri::{Emitter, Manager};
        use tokio::io::{AsyncReadExt, AsyncWriteExt};

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|e| LauncherError::Runtime(format!("Failed to bind local OAuth listener: {e}")))?;
        let port = listener
            .local_addr()
            .map_err(|e| LauncherError::Runtime(format!("Failed to read local OAuth port: {e}")))?
            .port();
        let callback_url = format!("http://127.0.0.1:{port}/auth/callback/{provider}");

        tokio::spawn(async move {
            let accept_res = tokio::time::timeout(
                std::time::Duration::from_secs(300),
                listener.accept(),
            )
            .await;

            let Ok(Ok((mut socket, _))) = accept_res else {
                return;
            };

            let mut buf = [0u8; 8192];
            let n = match socket.read(&mut buf).await {
                Ok(n) if n > 0 => n,
                _ => return,
            };
            let req_str = String::from_utf8_lossy(&buf[..n]);
            let first_line = req_str.lines().next().unwrap_or_default();
            let target = first_line.split_whitespace().nth(1).unwrap_or("/");

            let mut code: Option<String> = None;
            let mut state: Option<String> = None;
            let mut error: Option<String> = None;

            if let Ok(parsed) = reqwest::Url::parse(&format!("http://127.0.0.1{target}")) {
                for (k, v) in parsed.query_pairs() {
                    match k.as_ref() {
                        "code" => code = Some(v.into_owned()),
                        "state" => state = Some(v.into_owned()),
                        "error" => error = Some(v.into_owned()),
                        _ => {}
                    }
                }
            }

            let html_body = if error.is_some() || code.is_none() || state.is_none() {
                "<!doctype html><html><body style=\"background:#181C24;color:#ECEFF4;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;\"><div style=\"background:#222834;border:2px solid #354052;padding:24px;max-width:420px;text-align:center;\"><h2 style=\"margin:0 0 8px;color:#F87171;\">Sign-in Not Completed</h2><p style=\"color:#A6B3C5;margin:0;\">You can close this tab and return to Veinry Launcher.</p></div></body></html>"
            } else {
                "<!doctype html><html><body style=\"background:#181C24;color:#ECEFF4;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;\"><div style=\"background:#222834;border:2px solid #354052;padding:24px;max-width:420px;text-align:center;\"><h2 style=\"margin:0 0 8px;color:#5EB2E5;\">Signed in to Veinry</h2><p style=\"color:#A6B3C5;margin:0;\">You can close this tab and return to Veinry Launcher.</p></div></body></html>"
            };
            let http_resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                html_body.len(),
                html_body
            );
            let _ = socket.write_all(http_resp.as_bytes()).await;
            let _ = socket.shutdown().await;

            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.set_focus();
            }

            let _ = app.emit(
                "veinry://oauth-callback",
                NativeOAuthCallbackPayload {
                    provider,
                    code,
                    state,
                    error,
                },
            );
        });

        Ok(callback_url)
    }
}

#[tauri::command]
pub fn poll_android_oauth_callback(
    app: tauri::AppHandle,
) -> Option<crate::android_companion::AndroidOAuthCallback> {
    crate::android_companion::consume_pending_oauth_callback(&app)
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateInfo {
    pub version: String,
    pub current_version: String,
    pub notes: Option<String>,
    pub pub_date: Option<String>,
    pub download_url: String,
    pub sha256: Option<String>,
    pub is_android: bool,
}

#[derive(Debug, Clone, serde::Deserialize)]
struct ReleaseManifestAndroid {
    version: Option<String>,
    url: Option<String>,
    arm64_url: Option<String>,
    sha256: Option<String>,
    arm64_sha256: Option<String>,
    notes: Option<String>,
}

#[derive(Debug, Clone, serde::Deserialize)]
struct ReleaseManifestPlatform {
    url: String,
}

#[derive(Debug, Clone, serde::Deserialize)]
struct ReleaseManifest {
    version: String,
    notes: Option<String>,
    pub_date: Option<String>,
    #[serde(default)]
    platforms: std::collections::HashMap<String, ReleaseManifestPlatform>,
    android: Option<ReleaseManifestAndroid>,
}

fn parse_semver_tuple(raw: &str) -> Option<(u64, u64, u64)> {
    let clean = raw.trim().trim_start_matches('v').split('-').next()?;
    let mut parts = clean.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch))
}

fn is_newer_version(latest: &str, current: &str) -> bool {
    match (parse_semver_tuple(latest), parse_semver_tuple(current)) {
        (Some(l), Some(c)) => l > c,
        _ => latest.trim() != current.trim(),
    }
}

#[tauri::command]
pub async fn check_app_update(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
) -> Result<Option<AppUpdateInfo>, LauncherError> {
    let manifest_url = option_env!("VEINRY_UPDATE_MANIFEST_URL")
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("https://github.com/Veinry/app/releases/latest/download/latest.json");

    let current_version = app.package_info().version.to_string();
    let manifest: ReleaseManifest = state
        .http
        .get(manifest_url)
        .header("User-Agent", format!("Veinry/{current_version}"))
        .send()
        .await
        .map_err(|e| LauncherError::Runtime(format!("Failed to check for updates: {e}")))?
        .error_for_status()
        .map_err(|e| LauncherError::Runtime(format!("Update manifest unavailable: {e}")))?
        .json()
        .await
        .map_err(|e| LauncherError::Runtime(format!("Invalid update manifest: {e}")))?;

    if cfg!(target_os = "android") {
        let Some(android) = manifest.android else {
            return Ok(None);
        };
        let target_ver = android.version.unwrap_or(manifest.version);
        if !is_newer_version(&target_ver, &current_version) {
            return Ok(None);
        }
        let is_arm64 = cfg!(target_arch = "aarch64");
        let (download_url, sha256) = if is_arm64 {
            (
                android.arm64_url.or(android.url),
                android.arm64_sha256.or(android.sha256),
            )
        } else {
            (android.url, android.sha256)
        };
        let Some(download_url) = download_url else {
            return Ok(None);
        };
        return Ok(Some(AppUpdateInfo {
            version: target_ver,
            current_version,
            notes: android.notes.or(manifest.notes),
            pub_date: manifest.pub_date,
            download_url,
            sha256,
            is_android: true,
        }));
    }

    if !is_newer_version(&manifest.version, &current_version) {
        return Ok(None);
    }

    let platform_key = if cfg!(target_os = "windows") {
        "windows-x86_64"
    } else {
        "linux-x86_64"
    };
    let download_url = manifest
        .platforms
        .get(platform_key)
        .map(|p| p.url.clone())
        .unwrap_or_else(|| "https://github.com/Veinry/app/releases/latest".to_string());

    Ok(Some(AppUpdateInfo {
        version: manifest.version,
        current_version,
        notes: manifest.notes,
        pub_date: manifest.pub_date,
        download_url,
        sha256: None,
        is_android: false,
    }))
}

#[tauri::command]
pub async fn install_android_app_update(
    app: tauri::AppHandle,
    state: State<'_, LauncherState>,
    url: String,
    sha256: Option<String>,
) -> Result<(), LauncherError> {
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, state, url, sha256);
        Err(LauncherError::Runtime(
            "Android APK installer is only supported on Android.".to_string(),
        ))
    }
    #[cfg(target_os = "android")]
    {
        use sha2::{Digest, Sha256};
        use tauri::Manager;

        let cache_dir = app
            .path()
            .app_cache_dir()
            .map_err(|e| LauncherError::Runtime(format!("Failed to resolve cache dir: {e}")))?;
        tokio::fs::create_dir_all(&cache_dir).await?;
        let apk_path = cache_dir.join("veinry-update.apk");

        let resp = state
            .http
            .get(&url)
            .header("User-Agent", "Veinry-Android-Updater")
            .send()
            .await
            .map_err(|e| LauncherError::Runtime(format!("Failed to download update APK: {e}")))?
            .error_for_status()
            .map_err(|e| LauncherError::Runtime(format!("Update APK download failed: {e}")))?;

        let bytes = resp
            .bytes()
            .await
            .map_err(|e| LauncherError::Runtime(format!("Failed reading update APK: {e}")))?;

        if let Some(expected) = sha256.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let actual = hex::encode(Sha256::digest(&bytes));
            if !actual.eq_ignore_ascii_case(expected) {
                return Err(LauncherError::Validation(format!(
                    "Update APK SHA-256 mismatch (expected {expected}, got {actual})"
                )));
            }
        }

        tokio::fs::write(&apk_path, &bytes).await?;
        crate::android_companion::install_apk_update(&app, &apk_path)
    }
}
