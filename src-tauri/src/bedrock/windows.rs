use std::{
    io::Write,
    path::{Path, PathBuf},
};

#[cfg(target_os = "windows")]
use std::process::Command;

use directories::BaseDirs;
use futures_util::StreamExt;
#[cfg(not(target_os = "android"))]
use tauri::Manager;
use tauri::Emitter;
use zip::ZipArchive;

#[cfg(target_os = "windows")]
use crate::{
    discord_rpc::DiscordRpcManager,
    models::{BedrockGameStateEvent, LaunchProfileResult},
};
use crate::{
    db::LauncherDb,
    error::LauncherError,
    models::{BedrockDownloadProgress, BedrockInstallation, BedrockRuntimeKind},
};

use super::catalog::{
    normalize_preview_bedrock_version, normalize_windows_bedrock_version,
    read_version_from_install_dir,
};

pub fn default_gdk_com_mojang_dir() -> Option<PathBuf> {
    let base = BaseDirs::new()?;
    let shared = base
        .config_dir()
        .join("Minecraft Bedrock")
        .join("Users")
        .join("Shared")
        .join("games")
        .join("com.mojang");
    if shared.exists() {
        return Some(shared);
    }
    let root = base.config_dir().join("Minecraft Bedrock");
    if root.exists() {
        return Some(shared);
    }
    None
}

pub fn gdk_user_worlds_com_mojang_dir(local_user_folder_id: Option<&str>) -> Option<PathBuf> {
    let base = BaseDirs::new()?;
    let users_dir = base.config_dir().join("Minecraft Bedrock").join("Users");
    if let Some(id) = local_user_folder_id {
        let candidate = users_dir.join(id).join("games").join("com.mojang");
        if candidate.exists() {
            return Some(candidate);
        }
    }
    if users_dir.is_dir()
        && let Ok(entries) = std::fs::read_dir(&users_dir)
    {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name != "Shared" && entry.path().is_dir() {
                let candidate = entry.path().join("games").join("com.mojang");
                if candidate.exists() {
                    return Some(candidate);
                }
            }
        }
    }
    default_gdk_com_mojang_dir()
}

pub fn default_uwp_com_mojang_dir(is_preview: bool) -> Option<PathBuf> {
    let base = BaseDirs::new()?;
    let pkg = if is_preview {
        "Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe"
    } else {
        "Microsoft.MinecraftUWP_8wekyb3d8bbwe"
    };
    let path = base
        .data_local_dir()
        .join("Packages")
        .join(pkg)
        .join("LocalState")
        .join("games")
        .join("com.mojang");
    if path.exists() || path.parent().is_some_and(|p| p.exists()) {
        return Some(path);
    }
    None
}

#[cfg(target_os = "windows")]
fn query_appx_installations() -> Vec<(String, String, PathBuf, bool)> {
    let mut results = Vec::new();
    let Some(base) = BaseDirs::new() else {
        return results;
    };
    let packages_dir = base.data_local_dir().join("Packages");
    for (pkg_name, pkg_family, is_preview) in [
        (
            "Microsoft.MinecraftUWP",
            "Microsoft.MinecraftUWP_8wekyb3d8bbwe",
            false,
        ),
        (
            "Microsoft.MinecraftWindowsBeta",
            "Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe",
            true,
        ),
    ] {
        let local_state = packages_dir.join(pkg_family).join("LocalState");
        if local_state.is_dir() {
            let uwp_com_mojang = local_state.join("games").join("com.mojang");
            if uwp_com_mojang.is_dir() {
                results.push((
                    pkg_name.to_string(),
                    "1.21.0.0".to_string(),
                    packages_dir.join(pkg_family),
                    is_preview,
                ));
            }
        }
    }
    results
}

#[cfg(not(target_os = "windows"))]
fn query_appx_installations() -> Vec<(String, String, PathBuf, bool)> {
    Vec::new()
}

#[cfg(target_os = "windows")]
fn candidate_gdk_dirs() -> Vec<(PathBuf, bool)> {
    let mut dirs = Vec::new();
    for drive in ["C", "D", "E", "F", "G"] {
        let release = PathBuf::from(format!(
            "{drive}:\\XboxGames\\Minecraft for Windows\\Content"
        ));
        if release.is_dir() {
            dirs.push((release, false));
        }
        let preview = PathBuf::from(format!(
            "{drive}:\\XboxGames\\Minecraft Preview for Windows\\Content"
        ));
        if preview.is_dir() {
            dirs.push((preview, true));
        }
    }
    dirs
}

#[cfg(not(target_os = "windows"))]
fn candidate_gdk_dirs() -> Vec<(PathBuf, bool)> {
    Vec::new()
}

pub fn scan_windows_bedrock_versions(
    db: &LauncherDb,
    keep_ids: &mut Vec<String>,
) -> Result<(), LauncherError> {
    // 1. Scan GDK XboxGames Content folders directly
    for (dir, is_preview) in candidate_gdk_dirs() {
        let exe = dir.join("Minecraft.Windows.exe");
        let helper = dir.join("gamelaunchhelper.exe");
        if !exe.exists() && !helper.exists() {
            continue;
        }
        let raw_version =
            read_version_from_install_dir(&dir).unwrap_or_else(|| "1.26.0.0".to_string());
        let norm_version = if is_preview {
            normalize_preview_bedrock_version(&raw_version)
        } else {
            normalize_windows_bedrock_version(&raw_version)
        };
        let kind = if is_preview {
            BedrockRuntimeKind::Preview
        } else {
            BedrockRuntimeKind::Gdk
        };
        let id = format!("sys-{}-{}", kind.as_str(), norm_version);
        let label = if is_preview {
            format!("Minecraft Preview {norm_version} (GDK)")
        } else {
            format!("Minecraft Bedrock {norm_version} (GDK)")
        };
        let exec_path = if helper.exists() {
            helper.to_string_lossy().to_string()
        } else {
            exe.to_string_lossy().to_string()
        };
        let com_mojang = default_gdk_com_mojang_dir().map(|p| p.to_string_lossy().to_string());

        db.upsert_bedrock_version(
            &id,
            &norm_version,
            &raw_version,
            &label,
            kind,
            &dir.to_string_lossy(),
            Some(&exec_path),
            com_mojang.as_deref(),
            true,
            "system_gdk",
        )?;
        keep_ids.push(id);
    }

    // 2. Scan AppX UWP LocalState packages only if not already found as GDK
    for (_name, appx_ver, install_loc, is_preview) in query_appx_installations() {
        let has_gdk_already = keep_ids.iter().any(|id| {
            if is_preview {
                id.starts_with("sys-preview-")
            } else {
                id.starts_with("sys-gdk-")
            }
        });
        if has_gdk_already {
            continue;
        }
        let is_gdk_layout = install_loc.join("MicrosoftGame.Config").exists()
            || install_loc.join("gamelaunchhelper.exe").exists();
        let raw_version = read_version_from_install_dir(&install_loc).unwrap_or(appx_ver);
        let norm_version = if is_preview {
            normalize_preview_bedrock_version(&raw_version)
        } else {
            normalize_windows_bedrock_version(&raw_version)
        };

        if is_gdk_layout {
            let kind = if is_preview {
                BedrockRuntimeKind::Preview
            } else {
                BedrockRuntimeKind::Gdk
            };
            let id = format!("sys-{}-{}", kind.as_str(), norm_version);
            if keep_ids.contains(&id) {
                continue;
            }
            let helper = install_loc.join("gamelaunchhelper.exe");
            let exe = install_loc.join("Minecraft.Windows.exe");
            let exec_path = if helper.exists() {
                helper.to_string_lossy().to_string()
            } else {
                exe.to_string_lossy().to_string()
            };
            let com_mojang = default_gdk_com_mojang_dir().map(|p| p.to_string_lossy().to_string());
            let label = if is_preview {
                format!("Minecraft Preview {norm_version} (GDK)")
            } else {
                format!("Minecraft Bedrock {norm_version} (GDK)")
            };
            db.upsert_bedrock_version(
                &id,
                &norm_version,
                &raw_version,
                &label,
                kind,
                &install_loc.to_string_lossy(),
                Some(&exec_path),
                com_mojang.as_deref(),
                true,
                "system_gdk",
            )?;
            keep_ids.push(id);
        } else {
            let kind = if is_preview {
                BedrockRuntimeKind::Preview
            } else {
                BedrockRuntimeKind::Uwp
            };
            let id = format!("sys-uwp-{norm_version}");
            let com_mojang =
                default_uwp_com_mojang_dir(is_preview).map(|p| p.to_string_lossy().to_string());
            let label = if is_preview {
                format!("Minecraft Preview {norm_version} (UWP)")
            } else {
                format!("Minecraft Bedrock {norm_version} (UWP)")
            };
            let aumid = if is_preview {
                "shell:AppsFolder\\Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe!App"
            } else {
                "shell:AppsFolder\\Microsoft.MinecraftUWP_8wekyb3d8bbwe!App"
            };
            db.upsert_bedrock_version(
                &id,
                &norm_version,
                &raw_version,
                &label,
                kind,
                &install_loc.to_string_lossy(),
                Some(aumid),
                com_mojang.as_deref(),
                true,
                "system_uwp",
            )?;
            keep_ids.push(id);
        }
    }

    Ok(())
}

#[cfg(target_os = "windows")]
fn find_windows_vclibs_x64_dirs() -> Vec<PathBuf> {
    let script = r#"
        Get-AppxPackage -Name 'Microsoft.VCLibs.140.00*' |
            Where-Object { $_.Architecture -eq 'X64' -and $_.InstallLocation } |
            ForEach-Object { $_.InstallLocation }
    "#;
    let Ok(out) = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output()
    else {
        return Vec::new();
    };
    if !out.status.success() {
        return Vec::new();
    }
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(|l| PathBuf::from(l.trim()))
        .filter(|p| p.is_dir())
        .collect()
}

#[cfg(target_os = "windows")]
pub fn ensure_windows_vclibs_for_install_dir(install_dir: &Path) -> Vec<PathBuf> {
    const REQUIRED_APP_DLLS: &[&str] = &[
        "vccorlib140_app.dll",
        "vcruntime140_1_app.dll",
        "msvcp140_app.dll",
        "vcruntime140_app.dll",
    ];
    let has_all_required = REQUIRED_APP_DLLS
        .iter()
        .all(|dll| install_dir.join(dll).is_file());
    if has_all_required {
        return Vec::new();
    }

    let vclibs_dirs = find_windows_vclibs_x64_dirs();
    let lower_dir = install_dir.to_string_lossy().to_ascii_lowercase();
    let is_protected_system_dir =
        lower_dir.contains("\\xboxgames\\") || lower_dir.contains("\\windowsapps\\");

    if !is_protected_system_dir && install_dir.is_dir() {
        for vdir in &vclibs_dirs {
            if let Ok(rd) = std::fs::read_dir(vdir) {
                for entry in rd.flatten() {
                    let path = entry.path();
                    if !path.is_file() {
                        continue;
                    }
                    let is_dll = path
                        .extension()
                        .and_then(|e| e.to_str())
                        .is_some_and(|e| e.eq_ignore_ascii_case("dll"));
                    if !is_dll {
                        continue;
                    }
                    let fname = entry.file_name();
                    let fname_lower = fname.to_string_lossy().to_ascii_lowercase();
                    if fname_lower.starts_with("mfc") {
                        continue;
                    }
                    let dst = install_dir.join(&fname);
                    if !dst.exists() {
                        let _ = std::fs::copy(&path, &dst);
                    }
                }
            }
        }
    }

    vclibs_dirs
}

pub fn snapshot_gdk_installation(
    db: &LauncherDb,
    source_version_id: &str,
    versions_cache_dir: &Path,
) -> Result<BedrockInstallation, LauncherError> {
    let source = db
        .get_bedrock_version(source_version_id)?
        .ok_or_else(|| LauncherError::NotFound("Source Bedrock version not found".to_string()))?;

    if source.runtime_kind != BedrockRuntimeKind::Gdk
        && source.runtime_kind != BedrockRuntimeKind::Preview
    {
        return Err(LauncherError::Validation(
            "Snapshots are supported for GDK / Preview Content folders.".to_string(),
        ));
    }

    let src_dir = PathBuf::from(&source.install_dir);
    if !src_dir.is_dir() {
        return Err(LauncherError::NotFound(format!(
            "Install directory does not exist: {}",
            src_dir.display()
        )));
    }

    let dest_dir = versions_cache_dir.join(format!(
        "{}-{}",
        source.runtime_kind.as_str(),
        source.version
    ));
    if dest_dir.exists() {
        std::fs::remove_dir_all(&dest_dir)?;
    }
    copy_dir_recursive(&src_dir, &dest_dir)?;
    #[cfg(target_os = "windows")]
    {
        let _ = ensure_windows_vclibs_for_install_dir(&dest_dir);
    }

    let exe = dest_dir.join("Minecraft.Windows.exe");
    let helper = dest_dir.join("gamelaunchhelper.exe");
    let exec_path = if exe.exists() { exe } else { helper };

    let id = format!(
        "snap-{}-{}",
        source.runtime_kind.as_str(),
        source.version
    );
    let label = format!("Minecraft Bedrock {} (Cached Snapshot)", source.version);
    db.upsert_bedrock_version(
        &id,
        &source.version,
        &source.raw_version,
        &label,
        source.runtime_kind,
        &dest_dir.to_string_lossy(),
        Some(&exec_path.to_string_lossy()),
        source.com_mojang_dir.as_deref(),
        false,
        "snapshot",
    )
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), LauncherError> {
    std::fs::create_dir_all(dst)?;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let file_type = entry.file_type()?;
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if file_type.is_dir() {
            copy_dir_recursive(&from, &to)?;
        } else if file_type.is_file()
            && let Err(err) = std::fs::copy(&from, &to)
        {
            #[cfg(target_os = "windows")]
            {
                if err.kind() == std::io::ErrorKind::PermissionDenied
                    && try_copy_gdk_exe_via_desktop_package(&from, &to).is_ok()
                {
                    continue;
                }
            }
            return Err(err.into());
        }
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn try_copy_gdk_exe_via_desktop_package(from: &Path, to: &Path) -> Result<(), LauncherError> {
    let expected_len = std::fs::metadata(from).map(|m| m.len()).unwrap_or(0);
    let is_preview = from
        .to_string_lossy()
        .to_ascii_lowercase()
        .contains("preview");
    let pkg_family = if is_preview {
        "Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe"
    } else {
        "Microsoft.MinecraftUWP_8wekyb3d8bbwe"
    };
    let from_esc = from.to_string_lossy().replace('\'', "''");
    let to_esc = to.to_string_lossy().replace('\'', "''");
    let ps_cmd = format!(
        "Invoke-CommandInDesktopPackage -PackageFamilyName '{pkg_family}' -AppId Game -Command 'powershell' -Args \"-NoProfile -NonInteractive -WindowStyle Hidden -Command Copy-Item -LiteralPath '{from_esc}' -Destination '{to_esc}' -Force\""
    );
    let out = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd])
        .output()?;
    if !out.status.success() {
        return Err(LauncherError::Runtime(format!(
            "Failed to copy protected GDK file {}: {}",
            from.display(),
            String::from_utf8_lossy(&out.stderr).trim()
        )));
    }

    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(20);
    while std::time::Instant::now() < deadline {
        if let Ok(meta) = std::fs::metadata(to)
            && meta.is_file()
            && (expected_len == 0 || meta.len() == expected_len)
            && std::fs::File::open(to).is_ok()
        {
            return Ok(());
        }
        std::thread::sleep(std::time::Duration::from_millis(120));
    }

    Err(LauncherError::Runtime(format!(
        "Timed out waiting for packaged copy of {}",
        from.display()
    )))
}

pub fn extract_zip_archive_to_dir(zip_path: &Path, dest_dir: &Path) -> Result<(), LauncherError> {
    let file = std::fs::File::open(zip_path)?;
    let mut archive = ZipArchive::new(file).map_err(|_| {
        LauncherError::Runtime(
            "Downloaded package is not a standard ZIP/AppX archive.".to_string(),
        )
    })?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i)?;
        let Some(name) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };
        let target = dest_dir.join(name);
        if entry.is_dir() {
            std::fs::create_dir_all(&target)?;
        } else {
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let mut f = std::fs::File::create(&target)?;
            std::io::copy(&mut entry, &mut f)?;
        }
    }
    Ok(())
}

pub fn emit_download_progress(
    app: Option<&tauri::AppHandle>,
    version: &str,
    channel: &str,
    stage: &str,
    downloaded_bytes: u64,
    total_bytes: Option<u64>,
) {
    let Some(handle) = app else {
        return;
    };
    let percent = total_bytes
        .filter(|t| *t > 0)
        .map(|t| ((downloaded_bytes.saturating_mul(100)) / t).min(100) as u8);
    let _ = handle.emit(
        "bedrock-download-progress",
        BedrockDownloadProgress {
            version: version.to_string(),
            channel: channel.to_string(),
            stage: stage.to_string(),
            downloaded_bytes,
            total_bytes,
            percent,
        },
    );
}

#[cfg(target_os = "windows")]
pub async fn download_windows_gdk_msixvc(
    http: &reqwest::Client,
    db: &LauncherDb,
    versions_cache_dir: &Path,
    clean_version: &str,
    is_preview_channel: bool,
    urls: Vec<String>,
    app: Option<&tauri::AppHandle>,
) -> Result<BedrockInstallation, LauncherError> {
    let channel_str = if is_preview_channel {
        "preview"
    } else {
        "release"
    };

    if let Ok(current_versions) = db.list_bedrock_versions() {
        let sys_kind = if is_preview_channel {
            BedrockRuntimeKind::Preview
        } else {
            BedrockRuntimeKind::Gdk
        };
        if let Some(sys_ver) = current_versions
            .iter()
            .find(|v| v.is_system_detected && v.runtime_kind == sys_kind)
        {
            let snap_id = format!("snap-{}-{}", sys_ver.runtime_kind.as_str(), sys_ver.version);
            if !current_versions.iter().any(|v| v.id == snap_id) {
                let _ = snapshot_gdk_installation(db, &sys_ver.id, versions_cache_dir);
            }
        }
    }

    let tmp_msixvc = versions_cache_dir.join(format!(".dl_{channel_str}_{clean_version}.msixvc"));
    let mut downloaded_ok = false;
    let mut last_err = String::from("No CDN mirrors available");

    for url in &urls {
        match http.get(url).send().await {
            Ok(resp) if resp.status().is_success() => {
                let total_bytes = resp.content_length();
                let mut downloaded_bytes: u64 = 0;
                let mut last_emit = std::time::Instant::now();
                emit_download_progress(
                    app,
                    clean_version,
                    channel_str,
                    "downloading",
                    0,
                    total_bytes,
                );

                let mut out = std::fs::File::create(&tmp_msixvc)?;
                let mut stream = resp.bytes_stream();
                let mut stream_err: Option<String> = None;
                while let Some(chunk) = stream.next().await {
                    match chunk {
                        Ok(bytes) => {
                            if let Err(e) = out.write_all(&bytes) {
                                stream_err = Some(e.to_string());
                                break;
                            }
                            downloaded_bytes += bytes.len() as u64;
                            if last_emit.elapsed() >= std::time::Duration::from_millis(250) {
                                emit_download_progress(
                                    app,
                                    clean_version,
                                    channel_str,
                                    "downloading",
                                    downloaded_bytes,
                                    total_bytes,
                                );
                                last_emit = std::time::Instant::now();
                            }
                        }
                        Err(e) => {
                            stream_err = Some(e.to_string());
                            break;
                        }
                    }
                }
                let _ = out.flush();
                if stream_err.is_none() {
                    emit_download_progress(
                        app,
                        clean_version,
                        channel_str,
                        "downloading",
                        downloaded_bytes,
                        total_bytes.or(Some(downloaded_bytes)),
                    );
                    downloaded_ok = true;
                    break;
                } else if let Some(err) = stream_err {
                    last_err = err;
                }
            }
            Ok(resp) => {
                last_err = format!("CDN {url} returned HTTP {}", resp.status());
            }
            Err(e) => {
                last_err = format!("CDN {url} failed: {e}");
            }
        }
    }

    if !downloaded_ok {
        let _ = std::fs::remove_file(&tmp_msixvc);
        return Err(LauncherError::Runtime(format!(
            "Failed to download GDK package for Bedrock {clean_version}: {last_err}"
        )));
    }

    emit_download_progress(app, clean_version, channel_str, "installing", 0, None);
    let msixvc_esc = tmp_msixvc.to_string_lossy().replace('\'', "''");
    let pkg_name = if is_preview_channel {
        "Microsoft.MinecraftWindowsBeta"
    } else {
        "Microsoft.MinecraftUWP"
    };

    let install_out = tokio::task::spawn_blocking(move || {
        let install_script = format!(
            "Add-AppxPackage -Path '{msixvc_esc}' -ForceApplicationShutdown -ForceUpdateFromAnyVersion"
        );
        let first = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &install_script])
            .output()?;
        if first.status.success() {
            return Ok::<_, std::io::Error>(first);
        }
        let retry_script = format!(
            "$p = Get-AppxPackage -Name '{pkg_name}'; if ($p) {{ $p | Remove-AppxPackage }}; Add-AppxPackage -Path '{msixvc_esc}' -ForceApplicationShutdown"
        );
        Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &retry_script])
            .output()
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("Install task failed: {e}")))??;

    if !install_out.status.success() {
        let _ = std::fs::remove_file(&tmp_msixvc);
        let stderr = String::from_utf8_lossy(&install_out.stderr)
            .trim()
            .to_string();
        return Err(LauncherError::Runtime(format!(
            "Windows failed to install Bedrock {clean_version} GDK package: {stderr}"
        )));
    }
    let _ = std::fs::remove_file(&tmp_msixvc);

    emit_download_progress(app, clean_version, channel_str, "copying", 0, None);

    let loc_script = format!(
        "$p = Get-AppxPackage -Name '{pkg_name}' | Select-Object -First 1; if ($p) {{ $p.InstallLocation }}"
    );
    let mut source_content_dir: Option<PathBuf> = None;
    if let Ok(loc_out) = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &loc_script])
        .output()
        && loc_out.status.success()
    {
        let raw_loc = String::from_utf8_lossy(&loc_out.stdout).trim().to_string();
        if !raw_loc.is_empty() {
            let p = PathBuf::from(&raw_loc);
            if p.join("Content").is_dir() {
                source_content_dir = Some(p.join("Content"));
            } else if p.is_dir() {
                source_content_dir = Some(p);
            }
        }
    }
    if source_content_dir.is_none() {
        source_content_dir = candidate_gdk_dirs()
            .into_iter()
            .find(|(_, prev)| *prev == is_preview_channel)
            .map(|(d, _)| d);
    }

    let src_dir = source_content_dir.ok_or_else(|| {
        LauncherError::Runtime(format!(
            "Bedrock {clean_version} was registered, but its Content directory could not be located."
        ))
    })?;

    let dest_dir = versions_cache_dir.join(format!("gdk-{channel_str}-{clean_version}"));
    let dest_dir_clone = dest_dir.clone();
    tokio::task::spawn_blocking(move || -> Result<(), LauncherError> {
        if dest_dir_clone.exists() {
            let _ = std::fs::remove_dir_all(&dest_dir_clone);
        }
        if let Err(err) = copy_dir_recursive(&src_dir, &dest_dir_clone) {
            let _ = std::fs::remove_dir_all(&dest_dir_clone);
            return Err(err);
        }
        Ok(())
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("Copy task failed: {e}")))??;

    let _ = ensure_windows_vclibs_for_install_dir(&dest_dir);

    let raw_version =
        read_version_from_install_dir(&dest_dir).unwrap_or_else(|| clean_version.to_string());
    let exe = dest_dir.join("Minecraft.Windows.exe");
    let helper = dest_dir.join("gamelaunchhelper.exe");
    let exec_path = if exe.exists() {
        Some(exe.to_string_lossy().to_string())
    } else if helper.exists() {
        Some(helper.to_string_lossy().to_string())
    } else {
        None
    };
    let runtime_kind = if is_preview_channel {
        BedrockRuntimeKind::Preview
    } else {
        BedrockRuntimeKind::Gdk
    };
    let id = format!(
        "dl-{}-{}",
        if is_preview_channel { "preview" } else { "gdk" },
        clean_version
    );
    let label = if is_preview_channel {
        format!("Minecraft Preview {clean_version}")
    } else {
        format!("Minecraft Bedrock {clean_version}")
    };
    db.upsert_bedrock_version(
        &id,
        clean_version,
        &raw_version,
        &label,
        runtime_kind,
        &dest_dir.to_string_lossy(),
        exec_path.as_deref(),
        default_gdk_com_mojang_dir()
            .map(|p| p.to_string_lossy().to_string())
            .as_deref(),
        false,
        "downloaded",
    )
}

pub async fn download_uwp_appx(
    http: &reqwest::Client,
    db: &LauncherDb,
    versions_cache_dir: &Path,
    clean_version: &str,
    is_preview_channel: bool,
    url: String,
    app: Option<&tauri::AppHandle>,
) -> Result<BedrockInstallation, LauncherError> {
    let channel_str = if is_preview_channel {
        "preview"
    } else {
        "release"
    };
    let tmp_pkg = versions_cache_dir.join(format!(".dl_{clean_version}.pkg"));
    let resp = http.get(&url).send().await?;
    if !resp.status().is_success() {
        return Err(LauncherError::Runtime(format!(
            "Version package download returned HTTP {}",
            resp.status()
        )));
    }
    let total_bytes = resp.content_length();
    let mut downloaded_bytes: u64 = 0;
    let mut last_emit = std::time::Instant::now();
    emit_download_progress(
        app,
        clean_version,
        channel_str,
        "downloading",
        0,
        total_bytes,
    );

    let mut out = std::fs::File::create(&tmp_pkg)?;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk?;
        out.write_all(&bytes)?;
        downloaded_bytes += bytes.len() as u64;
        if last_emit.elapsed() >= std::time::Duration::from_millis(250) {
            emit_download_progress(
                app,
                clean_version,
                channel_str,
                "downloading",
                downloaded_bytes,
                total_bytes,
            );
            last_emit = std::time::Instant::now();
        }
    }
    out.flush()?;
    drop(out);

    emit_download_progress(app, clean_version, channel_str, "extracting", 0, None);
    let dest_dir = versions_cache_dir.join(format!("dl-{clean_version}"));
    let tmp_pkg_clone = tmp_pkg.clone();
    let dest_dir_clone = dest_dir.clone();
    tokio::task::spawn_blocking(move || -> Result<(), LauncherError> {
        if dest_dir_clone.exists() {
            let _ = std::fs::remove_dir_all(&dest_dir_clone);
        }
        std::fs::create_dir_all(&dest_dir_clone)?;
        extract_zip_archive_to_dir(&tmp_pkg_clone, &dest_dir_clone)?;
        let _ = std::fs::remove_file(&tmp_pkg_clone);

        if !dest_dir_clone.join("Minecraft.Windows.exe").exists()
            && let Ok(rd) = std::fs::read_dir(&dest_dir_clone)
        {
            let inner_appx = rd
                .flatten()
                .map(|e| e.path())
                .filter(|p| {
                    p.extension()
                        .and_then(|x| x.to_str())
                        .is_some_and(|x| x.eq_ignore_ascii_case("appx"))
                })
                .min_by_key(|p| {
                    let name = p
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_ascii_lowercase();
                    if name.contains("x64") { 0 } else { 1 }
                });
            if let Some(inner) = inner_appx {
                extract_zip_archive_to_dir(&inner, &dest_dir_clone)?;
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("Extract task failed: {e}")))??;

    #[cfg(target_os = "windows")]
    {
        let _ = ensure_windows_vclibs_for_install_dir(&dest_dir);
    }

    let raw_version =
        read_version_from_install_dir(&dest_dir).unwrap_or_else(|| clean_version.to_string());
    let helper = dest_dir.join("gamelaunchhelper.exe");
    let exe = dest_dir.join("Minecraft.Windows.exe");
    let exec_path = if helper.exists() {
        Some(helper.to_string_lossy().to_string())
    } else if exe.exists() {
        Some(exe.to_string_lossy().to_string())
    } else {
        None
    };
    let runtime_kind = if is_preview_channel {
        BedrockRuntimeKind::Preview
    } else if dest_dir.join("MicrosoftGame.Config").exists() {
        BedrockRuntimeKind::Gdk
    } else {
        BedrockRuntimeKind::Uwp
    };

    let id = format!(
        "dl-{}{}",
        if is_preview_channel { "preview-" } else { "" },
        clean_version
    );
    let label = if is_preview_channel {
        format!("Minecraft Preview {clean_version}")
    } else {
        format!("Minecraft Bedrock {clean_version}")
    };
    db.upsert_bedrock_version(
        &id,
        clean_version,
        &raw_version,
        &label,
        runtime_kind,
        &dest_dir.to_string_lossy(),
        exec_path.as_deref(),
        default_uwp_com_mojang_dir(is_preview_channel)
            .or_else(default_gdk_com_mojang_dir)
            .map(|p| p.to_string_lossy().to_string())
            .as_deref(),
        false,
        "downloaded",
    )
}

#[cfg(not(target_os = "android"))]
pub fn apply_window_on_game_launch(handle: &tauri::AppHandle, on_game_launch: &str) {
    if let Some(win) = handle.get_webview_window("main") {
        match on_game_launch {
            "minimize" => {
                let _ = win.minimize();
            }
            "hide" => {
                let _ = win.hide();
            }
            _ => {}
        }
    }
}

#[cfg(target_os = "android")]
pub fn apply_window_on_game_launch(_handle: &tauri::AppHandle, _on_game_launch: &str) {}

#[cfg(not(target_os = "android"))]
pub fn restore_window_on_game_exit(handle: &tauri::AppHandle, on_game_launch: &str) {
    if let Some(win) = handle.get_webview_window("main") {
        match on_game_launch {
            "minimize" => {
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
            "hide" => {
                let _ = win.show();
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
            _ => {}
        }
    }
}

#[cfg(target_os = "android")]
pub fn restore_window_on_game_exit(_handle: &tauri::AppHandle, _on_game_launch: &str) {}

#[cfg(target_os = "windows")]
pub fn launch_windows_runtime(
    version: &BedrockInstallation,
    exec: &str,
    profile_id: &str,
    instance_name: &str,
    enabled_pack_count: usize,
    synced_packs: usize,
    on_game_launch: &str,
    app: Option<&tauri::AppHandle>,
    discord_rpc: Option<&DiscordRpcManager>,
) -> Result<LaunchProfileResult, LauncherError> {
    let install_dir = PathBuf::from(&version.install_dir);

    let is_loose_uwp = !version.is_system_detected
        && version.runtime_kind == BedrockRuntimeKind::Uwp
        && install_dir.join("AppxManifest.xml").is_file()
        && !install_dir.join("MicrosoftGame.Config").is_file();

    if is_loose_uwp {
        let _ = std::fs::remove_file(install_dir.join("AppxSignature.p7x"));
        let manifest_path = install_dir.join("AppxManifest.xml");
        let manifest_esc = manifest_path.to_string_lossy().replace('\'', "''");
        let pkg_name = std::fs::read_to_string(&manifest_path)
            .ok()
            .and_then(|xml| {
                let s = xml.find("<Identity")?;
                let tag = &xml[s..s + xml[s..].find('>')?];
                let k = tag.find("Name=\"")? + 6;
                let e = tag[k..].find('"')?;
                Some(tag[k..k + e].to_string())
            })
            .unwrap_or_else(|| "Microsoft.MinecraftUWP".to_string());

        const STORE_ENGAGEMENT_MIN: &str = "10.0.19011.0";
        const STORE_ENGAGEMENT_URL: &str = "https://github.com/RaythCo-Creations/downloads/raw/main/Microsoft.Services.Store.Engagement_10.0.19011.0_x64__8wekyb3d8bbwe.Appx";

        let ps_script = format!(
            "$ErrorActionPreference='Stop'; \
             $eng = Get-AppxPackage -Name 'Microsoft.Services.Store.Engagement' | Where-Object {{ $_.Architecture -eq 'X64' -or $_.Architecture -eq 'Neutral' }} | Sort-Object Version -Descending | Select-Object -First 1; \
             if (-not $eng -or ([version]$eng.Version -lt [version]'{STORE_ENGAGEMENT_MIN}')) {{ \
               $tmp = Join-Path $env:TEMP 'Microsoft.Services.Store.Engagement.Appx'; \
               Invoke-WebRequest -UseBasicParsing -Uri '{STORE_ENGAGEMENT_URL}' -OutFile $tmp; \
               Add-AppxPackage -Path $tmp \
             }}; \
             Get-AppxPackage -Name '{pkg_name}' | ForEach-Object {{ try {{ Remove-AppxPackage -Package $_.PackageFullName -PreserveRoamableApplicationData -ErrorAction Stop }} catch {{}} }}; \
             Add-AppxPackage -Register '{manifest_esc}' -ForceApplicationShutdown -ForceUpdateFromAnyVersion"
        );
        let reg_out = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
            .output()?;
        if !reg_out.status.success() {
            let stderr = String::from_utf8_lossy(&reg_out.stderr).trim().to_string();
            let hint = if stderr.to_ascii_lowercase().contains("0x80073cff") {
                " (Enable Windows Developer Mode in Windows Settings -> System -> For developers to launch legacy UWP versions)"
            } else {
                ""
            };
            return Err(LauncherError::Runtime(format!(
                "Failed to register UWP Bedrock {}: {stderr}{hint}",
                version.version
            )));
        }

        let child = Command::new("explorer.exe")
            .arg("minecraft://")
            .spawn()
            .map_err(|e| LauncherError::Runtime(format!("Failed to launch UWP Bedrock: {e}")))?;

        if let Some(rpc) = discord_rpc {
            rpc.set_playing(instance_name, &version.version, enabled_pack_count);
        }
        if let Some(handle) = app {
            apply_window_on_game_launch(handle, on_game_launch);
            let _ = handle.emit(
                "bedrock-game-state",
                BedrockGameStateEvent {
                    profile_id: profile_id.to_string(),
                    state: "running".to_string(),
                    pid: Some(child.id()),
                },
            );
            let handle_clone = handle.clone();
            let pid_str = profile_id.to_string();
            let rpc_clone = discord_rpc.cloned();
            let on_launch_owned = on_game_launch.to_string();
            std::thread::spawn(move || {
                monitor_windows_minecraft_process(
                    &handle_clone,
                    &pid_str,
                    rpc_clone.as_ref(),
                    &on_launch_owned,
                );
            });
        }

        return Ok(LaunchProfileResult {
            profile_id: profile_id.to_string(),
            version_used: version.version.clone(),
            runtime_kind: version.runtime_kind,
            launched_command: "explorer.exe minecraft://".to_string(),
            pid: Some(child.id()),
            synced_packs,
        });
    }

    if version.runtime_kind == BedrockRuntimeKind::Uwp || exec.starts_with("shell:AppsFolder") {
        let child = Command::new("explorer.exe")
            .arg(exec)
            .spawn()
            .map_err(|e| LauncherError::Runtime(format!("Failed to launch UWP Bedrock: {e}")))?;
        if let Some(rpc) = discord_rpc {
            rpc.set_playing(instance_name, &version.version, enabled_pack_count);
        }
        if let Some(handle) = app {
            apply_window_on_game_launch(handle, on_game_launch);
            let _ = handle.emit(
                "bedrock-game-state",
                BedrockGameStateEvent {
                    profile_id: profile_id.to_string(),
                    state: "running".to_string(),
                    pid: Some(child.id()),
                },
            );
            let handle_clone = handle.clone();
            let pid_str = profile_id.to_string();
            let rpc_clone = discord_rpc.cloned();
            let on_launch_owned = on_game_launch.to_string();
            std::thread::spawn(move || {
                monitor_windows_minecraft_process(
                    &handle_clone,
                    &pid_str,
                    rpc_clone.as_ref(),
                    &on_launch_owned,
                );
            });
        }
        return Ok(LaunchProfileResult {
            profile_id: profile_id.to_string(),
            version_used: version.version.clone(),
            runtime_kind: version.runtime_kind,
            launched_command: format!("explorer.exe {exec}"),
            pid: Some(child.id()),
            synced_packs,
        });
    }

    let direct_mc_exe = install_dir.join("Minecraft.Windows.exe");
    let exec_path = if !version.is_system_detected && direct_mc_exe.is_file() {
        direct_mc_exe
    } else {
        PathBuf::from(exec)
    };
    if !exec_path.exists() {
        return Err(LauncherError::Runtime(format!(
            "Bedrock executable not found at {}",
            exec_path.display()
        )));
    }

    let vclibs_dirs = ensure_windows_vclibs_for_install_dir(&install_dir);
    let mut cmd = Command::new(&exec_path);
    cmd.current_dir(&install_dir);
    if !vclibs_dirs.is_empty() {
        let mut path_entries: Vec<PathBuf> = vclibs_dirs;
        if let Some(existing_path) = std::env::var_os("PATH") {
            path_entries.extend(std::env::split_paths(&existing_path));
        }
        if let Ok(joined) = std::env::join_paths(path_entries) {
            cmd.env("PATH", joined);
        }
    }
    let mut child = cmd.spawn().map_err(|e| {
        LauncherError::Runtime(format!("Failed to start {}: {e}", exec_path.display()))
    })?;

    std::thread::sleep(std::time::Duration::from_millis(500));
    if let Ok(Some(status)) = child.try_wait()
        && !status.success()
    {
        return Err(LauncherError::Runtime(format!(
            "Minecraft exited immediately with status {status} ({})",
            exec_path.display()
        )));
    }

    let pid = child.id();
    if let Some(rpc) = discord_rpc {
        rpc.set_playing(instance_name, &version.version, enabled_pack_count);
    }
    if let Some(handle) = app {
        apply_window_on_game_launch(handle, on_game_launch);
        let _ = handle.emit(
            "bedrock-game-state",
            BedrockGameStateEvent {
                profile_id: profile_id.to_string(),
                state: "running".to_string(),
                pid: Some(pid),
            },
        );
        let handle_clone = handle.clone();
        let pid_str = profile_id.to_string();
        let rpc_clone = discord_rpc.cloned();
        let on_launch_owned = on_game_launch.to_string();
        let uses_helper = exec_path
            .file_name()
            .and_then(|s| s.to_str())
            .is_some_and(|s| s.eq_ignore_ascii_case("gamelaunchhelper.exe"));
        std::thread::spawn(move || {
            if uses_helper {
                let _ = child.wait();
                monitor_windows_minecraft_process(
                    &handle_clone,
                    &pid_str,
                    rpc_clone.as_ref(),
                    &on_launch_owned,
                );
            } else {
                let _ = child.wait();
                if let Some(rpc) = rpc_clone.as_ref() {
                    rpc.set_idle();
                }
                restore_window_on_game_exit(&handle_clone, &on_launch_owned);
                let _ = handle_clone.emit(
                    "bedrock-game-state",
                    BedrockGameStateEvent {
                        profile_id: pid_str,
                        state: "exited".to_string(),
                        pid: Some(pid),
                    },
                );
            }
        });
    }

    Ok(LaunchProfileResult {
        profile_id: profile_id.to_string(),
        version_used: version.version.clone(),
        runtime_kind: version.runtime_kind,
        launched_command: exec_path.to_string_lossy().to_string(),
        pid: Some(pid),
        synced_packs,
    })
}

#[cfg(target_os = "windows")]
fn monitor_windows_minecraft_process(
    handle: &tauri::AppHandle,
    profile_id: &str,
    discord_rpc: Option<&DiscordRpcManager>,
    on_game_launch: &str,
) {
    let mut seen = false;
    for _ in 0..16 {
        let out = Command::new("tasklist")
            .args(["/FI", "IMAGENAME eq Minecraft.Windows.exe", "/NH"])
            .output();
        let running = out
            .ok()
            .is_some_and(|o| String::from_utf8_lossy(&o.stdout).contains("Minecraft.Windows.exe"));
        if running {
            seen = true;
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
    }

    if seen {
        loop {
            std::thread::sleep(std::time::Duration::from_secs(2));
            let out = Command::new("tasklist")
                .args(["/FI", "IMAGENAME eq Minecraft.Windows.exe", "/NH"])
                .output();
            let still_running = out.ok().is_some_and(|o| {
                String::from_utf8_lossy(&o.stdout).contains("Minecraft.Windows.exe")
            });
            if !still_running {
                break;
            }
        }
    }

    if let Some(rpc) = discord_rpc {
        rpc.set_idle();
    }
    restore_window_on_game_exit(handle, on_game_launch);

    let _ = handle.emit(
        "bedrock-game-state",
        BedrockGameStateEvent {
            profile_id: profile_id.to_string(),
            state: "exited".to_string(),
            pid: None,
        },
    );
}
