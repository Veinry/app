pub mod android;
pub mod catalog;
pub mod linux;
pub mod linux_gameinput;
pub mod linux_preauth;
pub mod windows;

use std::path::{Path, PathBuf};

use crate::{
    db::LauncherDb,
    discord_rpc::DiscordRpcManager,
    error::LauncherError,
    models::{
        BedrockInstallation, BedrockRuntimeKind, DownloadBedrockVersionInput,
        LaunchProfileResult, LinuxEngineStatus,
    },
};

pub use catalog::{
    ResolvedBedrockPackage, fallback_bedrock_version_catalog, fetch_bedrock_version_catalog,
    find_gdk_urls_in_gdklinks_json, find_gdk_urls_in_historical_json,
    find_update_id_in_versiondb_json, normalize_preview_bedrock_version,
    normalize_windows_bedrock_version, parse_bds_versions_catalog_json,
    parse_gdk_historical_catalog_json, parse_gdk_links_catalog_json,
    parse_msa_app_id_from_config, parse_version_from_manifest_xml, parse_versiondb_catalog_json,
    read_msa_app_id_from_install_dir, read_version_from_install_dir,
    resolve_bedrock_package_source,
};
pub use linux::{
    get_linux_engine_status, linux_gdk_com_mojang_dir, linux_gdk_user_worlds_com_mojang_dir,
    setup_linux_engine, start_xodus_login,
};
#[cfg(target_os = "windows")]
pub use windows::ensure_windows_vclibs_for_install_dir;
pub use windows::{
    default_gdk_com_mojang_dir, default_uwp_com_mojang_dir, gdk_user_worlds_com_mojang_dir,
    snapshot_gdk_installation,
};

pub fn default_runtime_kind_for_os(is_preview: bool) -> BedrockRuntimeKind {
    #[cfg(target_os = "android")]
    {
        let _ = is_preview;
        BedrockRuntimeKind::Android
    }
    #[cfg(target_os = "linux")]
    {
        let _ = is_preview;
        BedrockRuntimeKind::LinuxWineGdk
    }
    #[cfg(not(any(target_os = "linux", target_os = "android")))]
    {
        if is_preview {
            BedrockRuntimeKind::Preview
        } else {
            BedrockRuntimeKind::Gdk
        }
    }
}

pub fn scan_and_sync_bedrock_versions(
    db: &LauncherDb,
) -> Result<Vec<BedrockInstallation>, LauncherError> {
    scan_and_sync_bedrock_versions_with_data_dir(db, None)
}

pub fn scan_and_sync_bedrock_versions_with_data_dir(
    db: &LauncherDb,
    data_dir: Option<&Path>,
) -> Result<Vec<BedrockInstallation>, LauncherError> {
    let mut keep_ids = Vec::new();
    windows::scan_windows_bedrock_versions(db, &mut keep_ids)?;
    linux::scan_linux_bedrock_versions(db, data_dir, &mut keep_ids)?;
    db.clear_stale_system_versions(&keep_ids)?;
    db.list_bedrock_versions()
}

pub fn resolve_target_version(
    db: &LauncherDb,
    version_id: Option<&str>,
    bedrock_version: &str,
) -> Result<Option<BedrockInstallation>, LauncherError> {
    if let Some(vid) = version_id
        && let Some(found) = db.get_bedrock_version(vid)?
    {
        if !found.is_system_detected || found.version == bedrock_version {
            return Ok(Some(found));
        }
        // System Play Store installation updated past this instance's target version:
        // prefer an isolated/snapshot/downloaded installation matching bedrock_version if present.
        let all = db.list_bedrock_versions()?;
        if let Some(exact) = all.iter().find(|v| v.version == bedrock_version) {
            return Ok(Some(exact.clone()));
        }
        return Ok(Some(found));
    }
    let all = db.list_bedrock_versions()?;
    if let Some(exact) = all.iter().find(|v| v.version == bedrock_version) {
        return Ok(Some(exact.clone()));
    }
    Ok(None)
}

pub fn resolve_com_mojang_for_version(
    version: Option<&BedrockInstallation>,
) -> Option<PathBuf> {
    resolve_com_mojang_for_version_in_data_dir(version, None)
}

pub fn resolve_com_mojang_for_version_in_data_dir(
    version: Option<&BedrockInstallation>,
    data_dir: Option<&Path>,
) -> Option<PathBuf> {
    if let Some(v) = version {
        if v.runtime_kind == BedrockRuntimeKind::LinuxWineGdk
            && let Some(d) = data_dir
        {
            return Some(linux::linux_gdk_com_mojang_dir(d));
        }
        if let Some(dir) = &v.com_mojang_dir {
            return Some(PathBuf::from(dir));
        }
        return match v.runtime_kind {
            BedrockRuntimeKind::Uwp => default_uwp_com_mojang_dir(false),
            BedrockRuntimeKind::Preview => {
                default_gdk_com_mojang_dir().or_else(|| default_uwp_com_mojang_dir(true))
            }
            BedrockRuntimeKind::Gdk => default_gdk_com_mojang_dir(),
            BedrockRuntimeKind::LinuxWineGdk => {
                data_dir.map(linux::linux_gdk_com_mojang_dir)
            }
            BedrockRuntimeKind::LinuxMcpelauncher => linux::default_mcpelauncher_com_mojang_dir(),
            BedrockRuntimeKind::Android => None,
        };
    }

    #[cfg(target_os = "android")]
    {
        let _ = data_dir;
        None
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(d) = data_dir {
            let cm = linux::linux_gdk_com_mojang_dir(d);
            if cm.exists() || linux::get_linux_engine_status(d).ready {
                return Some(cm);
            }
        }
        linux::default_mcpelauncher_com_mojang_dir()
    }

    #[cfg(not(any(target_os = "linux", target_os = "android")))]
    {
        let _ = data_dir;
        default_gdk_com_mojang_dir().or_else(|| default_uwp_com_mojang_dir(false))
    }
}

pub fn resolve_user_worlds_com_mojang_dir(
    version: Option<&BedrockInstallation>,
    data_dir: Option<&Path>,
) -> Option<PathBuf> {
    #[cfg(target_os = "linux")]
    {
        let _ = version;
        if let Some(d) = data_dir {
            return linux::linux_gdk_user_worlds_com_mojang_dir(d);
        }
        None
    }

    #[cfg(not(target_os = "linux"))]
    {
        let _ = (version, data_dir);
        gdk_user_worlds_com_mojang_dir(None)
    }
}

pub async fn download_and_register_version(
    http: &reqwest::Client,
    db: &LauncherDb,
    data_dir: &Path,
    input: DownloadBedrockVersionInput,
    app: Option<&tauri::AppHandle>,
) -> Result<BedrockInstallation, LauncherError> {
    #[cfg(not(any(target_os = "linux", target_os = "android")))]
    let _account = crate::xbox_auth::require_authenticated_xbox_account(db)?;

    #[cfg(target_os = "linux")]
    {
        // On Linux WineGDK, Xodus carries its own Microsoft Store keyring,
        // or the user may also have linked an Xbox account in Veinry.
        if !linux::is_xodus_authenticated(data_dir) {
            let _account = crate::xbox_auth::require_authenticated_xbox_account(db)?;
        }
    }

    let is_preview_channel = input
        .channel
        .as_deref()
        .is_some_and(|c| c.eq_ignore_ascii_case("preview"));
    let channel_str = if is_preview_channel {
        "preview"
    } else {
        "release"
    };

    #[cfg(target_os = "android")]
    let clean_version = input.version.trim().to_string();
    #[cfg(not(target_os = "android"))]
    let clean_version = if is_preview_channel {
        normalize_preview_bedrock_version(&input.version)
    } else {
        normalize_windows_bedrock_version(&input.version)
    };
    if clean_version.is_empty() {
        return Err(LauncherError::Validation(
            "Target Bedrock version is required.".to_string(),
        ));
    }

    if let Ok(existing) = db.list_bedrock_versions()
        && let Some(found) = existing.into_iter().find(|v| {
            v.version == clean_version
                && (cfg!(target_os = "android")
                    || !is_preview_channel
                    || v.runtime_kind == BedrockRuntimeKind::Preview)
        })
    {
        return Ok(found);
    }

    #[cfg(target_os = "android")]
    {
        let _ = channel_str;
        let handle = app.ok_or_else(|| {
            LauncherError::Runtime("AppHandle unavailable for Android download.".to_string())
        })?;
        return android::download_android_play_version(
            http,
            handle,
            db,
            data_dir,
            &clean_version,
            is_preview_channel,
        )
        .await;
    }

    #[cfg(not(target_os = "android"))]
    {
    let versions_cache_dir = data_dir.join("versions");
    windows::emit_download_progress(app, &clean_version, channel_str, "resolving", 0, None);
    let pkg_source =
        resolve_bedrock_package_source(http, &clean_version, is_preview_channel, &input).await?;
    std::fs::create_dir_all(&versions_cache_dir)?;

    match pkg_source {
        ResolvedBedrockPackage::GdkMsixvc { urls } => {
            #[cfg(target_os = "windows")]
            {
                windows::download_windows_gdk_msixvc(
                    http,
                    db,
                    &versions_cache_dir,
                    &clean_version,
                    is_preview_channel,
                    urls,
                    app,
                )
                .await
            }

            #[cfg(target_os = "linux")]
            {
                linux::download_linux_gdk_msixvc(
                    http,
                    db,
                    data_dir,
                    &versions_cache_dir,
                    &clean_version,
                    is_preview_channel,
                    urls,
                    app,
                )
                .await
            }

            #[cfg(not(any(target_os = "windows", target_os = "linux")))]
            {
                let _ = urls;
                Err(LauncherError::Runtime(format!(
                    "Windows GDK .msixvc packages ({clean_version}) are not supported on this OS."
                )))
            }
        }
        ResolvedBedrockPackage::UwpAppx { url } => {
            windows::download_uwp_appx(
                http,
                db,
                &versions_cache_dir,
                &clean_version,
                is_preview_channel,
                url,
                app,
            )
            .await
        }
    }
    }
}

#[allow(clippy::too_many_arguments)]
pub fn launch_bedrock_runtime(
    version: &BedrockInstallation,
    data_dir: Option<&Path>,
    profile_id: &str,
    instance_dir: Option<&Path>,
    instance_name: &str,
    enabled_pack_count: usize,
    synced_packs: usize,
    on_game_launch: &str,
    app: Option<&tauri::AppHandle>,
    discord_rpc: Option<&DiscordRpcManager>,
) -> Result<LaunchProfileResult, LauncherError> {
    let exec = version.executable_path.as_deref().ok_or_else(|| {
        LauncherError::Runtime(format!(
            "No executable configured for Bedrock version {}",
            version.version
        ))
    })?;

    #[cfg(target_os = "windows")]
    {
        let _ = (data_dir, instance_dir);
        windows::launch_windows_runtime(
            version,
            exec,
            profile_id,
            instance_name,
            enabled_pack_count,
            synced_packs,
            on_game_launch,
            app,
            discord_rpc,
        )
    }

    #[cfg(target_os = "android")]
    {
        let _ = (exec, on_game_launch);
        let handle = app.ok_or_else(|| {
            LauncherError::Runtime("AppHandle unavailable for Android launch.".to_string())
        })?;
        let d_dir = data_dir.ok_or_else(|| {
            LauncherError::Runtime("Launcher data_dir unavailable for Android launch.".to_string())
        })?;
        android::launch_android_runtime(
            version,
            d_dir,
            profile_id,
            instance_dir,
            instance_name,
            enabled_pack_count,
            synced_packs,
            handle,
            discord_rpc,
        )
    }

    #[cfg(not(any(target_os = "windows", target_os = "android")))]
    {
        let _ = instance_dir;
        linux::launch_linux_runtime(
            version,
            exec,
            data_dir,
            profile_id,
            instance_name,
            enabled_pack_count,
            synced_packs,
            on_game_launch,
            app,
            discord_rpc,
        )
    }
}

pub fn check_linux_engine(data_dir: &Path) -> LinuxEngineStatus {
    get_linux_engine_status(data_dir)
}

#[cfg(test)]
mod tests {
    use super::resolve_target_version;
    use crate::{db::LauncherDb, models::BedrockRuntimeKind};

    #[test]
    fn resolve_target_version_prefers_matching_snapshot_when_system_install_updated() {
        let dir = tempfile::tempdir().unwrap();
        let db = LauncherDb::open(&dir.path().join("launcher.db")).unwrap();

        db.upsert_bedrock_version(
            "android-mcpe",
            "1.26.70.3",
            "1.26.70.3",
            "Minecraft Bedrock 1.26.70.3 (Play Store)",
            BedrockRuntimeKind::Android,
            "/data/app/mcpe",
            Some("android://com.mojang.minecraftpe"),
            None,
            true,
            "system_android",
        )
        .unwrap();

        db.upsert_bedrock_version(
            "android-snap-126661",
            "1.26.66.1",
            "1.26.66.1",
            "Minecraft Bedrock 1.26.66.1 (Snapshot)",
            BedrockRuntimeKind::Android,
            "/data/data/com.veinry.app/files/versions/1.26.66.1",
            Some("/data/data/com.veinry.app/files/versions/1.26.66.1/base.apk"),
            None,
            false,
            "snapshot",
        )
        .unwrap();

        let resolved =
            resolve_target_version(&db, Some("android-mcpe"), "1.26.66.1")
                .unwrap()
                .unwrap();
        assert_eq!(resolved.id, "android-snap-126661");
        assert_eq!(resolved.version, "1.26.66.1");

        let resolved_latest =
            resolve_target_version(&db, Some("android-mcpe"), "1.26.70.3")
                .unwrap()
                .unwrap();
        assert_eq!(resolved_latest.id, "android-mcpe");
        assert_eq!(resolved_latest.version, "1.26.70.3");
    }
}
