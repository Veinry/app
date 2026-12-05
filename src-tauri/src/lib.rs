pub mod bedrock;
pub mod commands;
pub mod db;
pub mod error;
pub mod models;
pub mod pack_manager;
pub mod xbox_auth;

use std::path::PathBuf;

use directories::ProjectDirs;
use tauri::Manager;

use crate::db::LauncherDb;

pub struct LauncherState {
    pub db: LauncherDb,
    pub data_dir: PathBuf,
    pub http: reqwest::Client,
}

fn resolve_launcher_data_dir() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "veinry", "Veinry") {
        return proj.data_local_dir().to_path_buf();
    }
    PathBuf::from(".veinry")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = resolve_launcher_data_dir();
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("veinry-launcher.db");
            let db = LauncherDb::open(&db_path).map_err(|e| std::io::Error::other(e.to_string()))?;

            // Perform initial background-safe system scan
            let _ = bedrock::scan_and_sync_bedrock_versions(&db);
            let _ = xbox_auth::scan_local_windows_xbox_accounts(&db);

            // Seed a default instance if none exist yet
            if let Ok(existing) = db.list_profiles()
                && existing.is_empty()
            {
                let versions = db.list_bedrock_versions().unwrap_or_default();
                let default_ver = versions
                    .first()
                    .map(|v| (v.version.clone(), Some(v.id.clone())))
                    .unwrap_or_else(|| ("26.65".to_string(), None));
                let instances_root = data_dir.join("instances");
                let _ = db.create_profile(
                    "Default Bedrock",
                    &default_ver.0,
                    default_ver.1.as_deref(),
                    Some(&instances_root),
                    "Isolated Veinry Bedrock instance",
                    "#5EB2E5",
                );
            }

            let state = LauncherState {
                db,
                data_dir,
                http: reqwest::Client::new(),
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
            commands::add_pack_to_profile,
            commands::toggle_profile_pack,
            commands::remove_pack_from_profile,
            commands::inspect_profile_conflicts,
            commands::open_path_in_explorer,
            commands::open_external_url,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Veinry Tauri application");
}
