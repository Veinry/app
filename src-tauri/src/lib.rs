pub mod android_companion;
pub mod bedrock;
pub mod commands;
pub mod db;
pub mod discord_rpc;
pub mod error;
pub mod models;
pub mod pack_manager;
pub mod xbox_auth;

use std::path::PathBuf;

use directories::ProjectDirs;
use tauri::Manager;

use crate::{db::LauncherDb, discord_rpc::DiscordRpcManager};

pub struct LauncherState {
    pub db: LauncherDb,
    pub data_dir: PathBuf,
    pub http: reqwest::Client,
    pub discord_rpc: DiscordRpcManager,
}

pub fn default_launcher_data_dir() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "veinry", "Veinry") {
        return proj.data_local_dir().to_path_buf();
    }
    PathBuf::from(".veinry")
}

#[derive(serde::Serialize, serde::Deserialize, Default)]
pub struct StorageOverrideConfig {
    pub custom_data_dir: Option<String>,
}

pub fn read_custom_data_dir_override() -> Option<PathBuf> {
    let cfg_path = default_launcher_data_dir().join("storage-config.json");
    let raw = std::fs::read_to_string(cfg_path).ok()?;
    let parsed: StorageOverrideConfig = serde_json::from_str(&raw).ok()?;
    let path_str = parsed.custom_data_dir?.trim().to_string();
    if path_str.is_empty() {
        None
    } else {
        Some(PathBuf::from(path_str))
    }
}

fn resolve_launcher_data_dir() -> PathBuf {
    if let Some(custom) = read_custom_data_dir_override()
        && std::fs::create_dir_all(&custom).is_ok()
    {
        return custom;
    }
    default_launcher_data_dir()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(android_companion::init());

    #[cfg(not(target_os = "android"))]
    let builder = builder
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .setup(|app| {
            #[cfg(target_os = "android")]
            let data_dir = app
                .path()
                .app_local_data_dir()
                .unwrap_or_else(|_| resolve_launcher_data_dir());
            #[cfg(not(target_os = "android"))]
            let data_dir = resolve_launcher_data_dir();
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("veinry-launcher.db");
            let db = LauncherDb::open(&db_path).map_err(|e| std::io::Error::other(e.to_string()))?;

            // Perform initial background-safe system scan
            #[cfg(target_os = "android")]
            {
                let mut keep_ids = Vec::new();
                let _ = bedrock::android::scan_android_bedrock_versions(
                    app.handle(),
                    &db,
                    &mut keep_ids,
                );
                let _ = db.clear_stale_system_versions(&keep_ids);
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = bedrock::scan_and_sync_bedrock_versions_with_data_dir(&db, Some(&data_dir));
                let _ = xbox_auth::scan_local_windows_xbox_accounts(&db);
            }

            // Backfill isolated instance folders for legacy profiles (e.g. older Default Bedrock rows)
            let instances_root = data_dir.join("instances");
            let _ = db.backfill_missing_instance_dirs(&instances_root);

            // Sync existing instances' isolated com.mojang folders on startup
            if let Ok(existing) = db.list_profiles() {
                if existing.is_empty() {
                    let versions = db.list_bedrock_versions().unwrap_or_default();
                    let default_ver = versions
                        .first()
                        .map(|v| (v.version.clone(), Some(v.id.clone())))
                        .unwrap_or_else(|| ("26.65".to_string(), None));
                    let _ = db.create_profile(
                        "Default Bedrock",
                        &default_ver.0,
                        default_ver.1.as_deref(),
                        Some(&instances_root),
                        "Isolated Veinry Bedrock instance",
                        "#5EB2E5",
                    );
                } else {
                    for prof in existing {
                        if !prof.instance_dir.is_empty() {
                            let _ = pack_manager::sync_instance_dir_only(
                                &db,
                                &data_dir,
                                &prof.id,
                                std::path::Path::new(&prof.instance_dir),
                            );
                        }
                    }
                }
            }

            let discord_rpc = DiscordRpcManager::new(&db);
            let state = LauncherState {
                db,
                data_dir,
                http: reqwest::Client::new(),
                discord_rpc,
            };
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_stored_refresh_token,
            commands::set_stored_refresh_token,
            commands::get_launcher_status,
            commands::scan_bedrock_versions,
            commands::get_bedrock_version_catalog,
            commands::register_bedrock_version,
            commands::snapshot_bedrock_version,
            commands::download_bedrock_version,
            commands::remove_bedrock_version,
            commands::list_xbox_accounts,
            commands::set_active_xbox_account,
            commands::remove_xbox_account,
            commands::get_xbox_client_id,
            commands::set_xbox_client_id,
            commands::start_xbox_device_code,
            commands::poll_xbox_device_code,
            commands::refresh_xbox_account,
            commands::list_profiles,
            commands::create_profile,
            commands::update_profile,
            commands::delete_profile,
            commands::get_profile_detail,
            commands::sync_profile,
            commands::launch_profile,
            commands::list_local_packs,
            commands::download_and_install_pack,
            commands::import_local_pack_file,
            commands::import_local_pack_bytes,
            commands::add_pack_to_profile,
            commands::toggle_profile_pack,
            commands::remove_pack_from_profile,
            commands::inspect_profile_conflicts,
            commands::open_path_in_explorer,
            commands::open_external_url,
            commands::get_discord_rpc_status,
            commands::set_discord_rpc_settings,
            commands::reconnect_discord_rpc,
            commands::get_launcher_preferences,
            commands::set_launcher_preferences,
            commands::get_storage_stats,
            commands::clear_unused_cache,
            commands::remove_local_pack,
            commands::set_custom_data_dir,
            commands::get_app_info,
            commands::get_linux_engine_status,
            commands::setup_linux_engine,
            commands::start_xodus_login,
            commands::get_android_minecraft_info,
            commands::import_pack_to_android,
            commands::pick_and_import_android_apk,
            commands::get_android_play_account_status,
            commands::sign_in_android_play_account,
            commands::sign_out_android_play_account,
            commands::begin_native_oauth,
            commands::poll_android_oauth_callback,
            commands::check_app_update,
            commands::install_android_app_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Veinry Tauri application");
}
