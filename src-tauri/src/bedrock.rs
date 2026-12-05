use std::{
    io::Write,
    path::{Path, PathBuf},
    process::Command,
};

use directories::BaseDirs;
use futures_util::StreamExt;
use zip::ZipArchive;

use tauri::{Emitter, Manager};

use crate::{
    db::LauncherDb,
    discord_rpc::DiscordRpcManager,
    error::LauncherError,
    models::{
        BedrockDownloadProgress, BedrockGameStateEvent, BedrockInstallation, BedrockRuntimeKind,
        BedrockVersionCatalog, DownloadBedrockVersionInput, LaunchProfileResult,
    },
    xbox_auth,
};

pub fn default_runtime_kind_for_os(is_preview: bool) -> BedrockRuntimeKind {
    #[cfg(target_os = "linux")]
    {
        let _ = is_preview;
        BedrockRuntimeKind::LinuxMcpelauncher
    }
    #[cfg(not(target_os = "linux"))]
    {
        if is_preview {
            BedrockRuntimeKind::Preview
        } else {
            BedrockRuntimeKind::Gdk
        }
    }
}

/// Normalizes a Windows AppX / GDK version like `1.26.6501.0` or `1.21.13201.0`
/// into Veinry's canonical version format (`26.65`, `1.21.132`, etc.).
pub fn normalize_windows_bedrock_version(raw: &str) -> String {
    let trimmed = raw.trim();
    let parts: Vec<&str> = trimmed.split('.').collect();
    if parts.len() < 3 {
        return trimmed.to_string();
    }
    let Ok(major) = parts[0].parse::<u32>() else {
        return trimmed.to_string();
    };
    let Ok(minor) = parts[1].parse::<u32>() else {
        return trimmed.to_string();
    };
    let Ok(raw_patch) = parts[2].parse::<u32>() else {
        return trimmed.to_string();
    };

    // Windows AppX / GDK encodes patch*100 + build_rev in the 3rd segment (e.g. 6501 -> 65, 13201 -> 132, 100 -> 1.00 when 4th segment is 0)
    let patch = if parts.len() >= 4
        && raw_patch >= 100
        && (raw_patch >= 1000 || parts[3].trim() == "0")
    {
        raw_patch / 100
    } else {
        raw_patch
    };

    if major == 1 && minor >= 26 {
        format!("{minor}.{patch}")
    } else {
        format!("{major}.{minor}.{patch}")
    }
}

/// Normalizes a Windows Preview / Beta AppX / GDK version (e.g. `1.21.12020.0` -> `1.21.120.20`,
/// `1.26.6522.0` -> `26.65.22`) preserving the preview build revision.
pub fn normalize_preview_bedrock_version(raw: &str) -> String {
    let trimmed = raw.trim();
    let parts: Vec<&str> = trimmed.split('.').collect();
    if parts.len() < 3 {
        return trimmed.to_string();
    }
    let Ok(major) = parts[0].parse::<u32>() else {
        return trimmed.to_string();
    };
    let Ok(minor) = parts[1].parse::<u32>() else {
        return trimmed.to_string();
    };
    let Ok(raw_patch) = parts[2].parse::<u32>() else {
        return trimmed.to_string();
    };

    if parts.len() >= 4 && raw_patch >= 100 && (raw_patch >= 1000 || parts[3].trim() == "0") {
        let patch = raw_patch / 100;
        let rev = raw_patch % 100;
        if major == 1 && minor >= 26 {
            if rev > 0 {
                format!("{minor}.{patch}.{rev}")
            } else {
                format!("{minor}.{patch}")
            }
        } else if rev > 0 {
            format!("{major}.{minor}.{patch}.{rev}")
        } else {
            format!("{major}.{minor}.{patch}")
        }
    } else if parts.len() == 4 {
        let rev = parts[3].trim();
        if major == 1 && minor >= 26 {
            format!("{minor}.{raw_patch}.{rev}")
        } else {
            format!("{major}.{minor}.{raw_patch}.{rev}")
        }
    } else if major == 1 && minor >= 26 {
        format!("{minor}.{raw_patch}")
    } else {
        format!("{major}.{minor}.{raw_patch}")
    }
}

/// Extracts `Version="..."` from `appxmanifest.xml` or `MicrosoftGame.Config` XML text.
pub fn parse_version_from_manifest_xml(xml: &str) -> Option<String> {
    let id_idx = xml.find("<Identity")?;
    let rest = &xml[id_idx..];
    let close_idx = rest.find('>')?;
    let tag = &rest[..close_idx];

    for pattern in ["Version=\"", "Version='"] {
        if let Some(pos) = tag.find(pattern) {
            let after = &tag[pos + pattern.len()..];
            let quote = pattern.chars().last().unwrap_or('"');
            if let Some(end) = after.find(quote) {
                let val = after[..end].trim();
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

pub fn read_version_from_install_dir(dir: &Path) -> Option<String> {
    for candidate in ["MicrosoftGame.Config", "appxmanifest.xml", "AppxManifest.xml"] {
        let p = dir.join(candidate);
        if p.is_file()
            && let Ok(content) = std::fs::read_to_string(&p)
            && let Some(ver) = parse_version_from_manifest_xml(&content)
        {
            return Some(ver);
        }
    }
    None
}

pub fn parse_msa_app_id_from_config(xml: &str) -> Option<String> {
    let start_tag = "<MSAAppId>";
    let end_tag = "</MSAAppId>";
    let s = xml.find(start_tag)? + start_tag.len();
    let e = xml[s..].find(end_tag)?;
    let val = xml[s..s + e].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

pub fn read_msa_app_id_from_install_dir(dir: &Path) -> Option<String> {
    let p = dir.join("MicrosoftGame.Config");
    if p.is_file()
        && let Ok(content) = std::fs::read_to_string(&p)
    {
        return parse_msa_app_id_from_config(&content);
    }
    None
}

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
            // Only report UWP if not already covered by GDK XboxGames Content folder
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

fn candidate_gdk_dirs() -> Vec<(PathBuf, bool)> {
    let mut dirs = Vec::new();
    #[cfg(target_os = "windows")]
    {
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
    }
    dirs
}

pub fn scan_and_sync_bedrock_versions(db: &LauncherDb) -> Result<Vec<BedrockInstallation>, LauncherError> {
    let mut keep_ids = Vec::new();

    // 1. Scan GDK XboxGames Content folders directly
    for (dir, is_preview) in candidate_gdk_dirs() {
        let exe = dir.join("Minecraft.Windows.exe");
        let helper = dir.join("gamelaunchhelper.exe");
        if !exe.exists() && !helper.exists() {
            continue;
        }
        let raw_version = read_version_from_install_dir(&dir).unwrap_or_else(|| "1.26.0.0".to_string());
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

    // 3. On Linux, detect mcpelauncher if installed
    #[cfg(target_os = "linux")]
    {
        if let Ok(path_check) = Command::new("which").arg("mcpelauncher-client").output()
            && path_check.status.success()
        {
            let bin = String::from_utf8_lossy(&path_check.stdout).trim().to_string();
            let id = "sys-linux-mcpelauncher".to_string();
            let com_mojang = BaseDirs::new().map(|b| {
                b.data_dir()
                    .join("mcpelauncher")
                    .join("games")
                    .join("com.mojang")
                    .to_string_lossy()
                    .to_string()
            });
            db.upsert_bedrock_version(
                &id,
                "latest",
                "latest",
                "Bedrock Launcher (mcpelauncher)",
                BedrockRuntimeKind::LinuxMcpelauncher,
                "/usr/bin",
                Some(&bin),
                com_mojang.as_deref(),
                true,
                "system_linux",
            )?;
            keep_ids.push(id);
        }
    }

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
    if let Some(v) = version {
        if let Some(dir) = &v.com_mojang_dir {
            return Some(PathBuf::from(dir));
        }
        return match v.runtime_kind {
            BedrockRuntimeKind::Uwp => default_uwp_com_mojang_dir(false),
            BedrockRuntimeKind::Preview => {
                default_gdk_com_mojang_dir().or_else(|| default_uwp_com_mojang_dir(true))
            }
            BedrockRuntimeKind::Gdk => default_gdk_com_mojang_dir(),
            BedrockRuntimeKind::LinuxMcpelauncher => BaseDirs::new().map(|b| {
                b.data_dir()
                    .join("mcpelauncher")
                    .join("games")
                    .join("com.mojang")
            }),
        };
    }
    default_gdk_com_mojang_dir().or_else(|| default_uwp_com_mojang_dir(false))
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
    let is_protected_system_dir = lower_dir.contains("\\xboxgames\\")
        || lower_dir.contains("\\windowsapps\\");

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
                    // Skip MFC localization satellite DLLs to keep version dirs lean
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
    // For copied/isolated GDK snapshots, launch Minecraft.Windows.exe directly
    // (gamelaunchhelper.exe requires an active XboxGames AppX registration).
    let exec_path = if exe.exists() {
        exe
    } else {
        helper
    };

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
        } else if file_type.is_file() {
            if let Err(err) = std::fs::copy(&from, &to) {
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

    // Invoke-CommandInDesktopPackage spawns the packaged process asynchronously;
    // wait up to 20s for the file to appear, match source size, and be readable.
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

enum ResolvedBedrockPackage {
    GdkMsixvc {
        urls: Vec<String>,
    },
    UwpAppx {
        url: String,
    },
}

#[derive(Debug, serde::Deserialize)]
struct GdkHistoricalEntry {
    version: String,
    #[serde(default)]
    urls: Option<Vec<String>>,
    #[serde(default)]
    url: Option<String>,
}

#[derive(Debug, serde::Deserialize)]
struct GdkHistoricalDb {
    #[serde(default, rename = "previewVersions")]
    preview: Vec<GdkHistoricalEntry>,
    #[serde(default, rename = "releaseVersions")]
    release: Vec<GdkHistoricalEntry>,
}

fn normalize_gdk_entry_urls(urls: Option<Vec<String>>, url: Option<String>) -> Vec<String> {
    let mut out = Vec::new();
    if let Some(list) = urls {
        for u in list {
            let clean = u.trim().trim_matches('`').to_string();
            if !clean.is_empty() {
                out.push(clean);
            }
        }
    }
    if out.is_empty()
        && let Some(u) = url
    {
        let clean = u.trim().trim_matches('`').to_string();
        if !clean.is_empty() {
            out.push(clean);
        }
    }
    // Prefer global Xbox Live CDN edges first
    out.sort_by_key(|u| {
        if u.contains("assets1.xboxlive.com") {
            0
        } else if u.contains("assets2.xboxlive.com") {
            1
        } else if u.contains("xvcf1.xboxlive.com") || u.contains("d1.xboxlive.com") {
            2
        } else if u.contains(".cn") {
            4
        } else {
            3
        }
    });
    out
}

pub fn find_gdk_urls_in_historical_json(
    json_str: &str,
    target_version: &str,
    is_preview: bool,
) -> Option<Vec<String>> {
    let db: GdkHistoricalDb = serde_json::from_str(json_str).ok()?;
    let norm_target = if is_preview {
        normalize_preview_bedrock_version(target_version)
    } else {
        normalize_windows_bedrock_version(target_version)
    };
    let entries = if is_preview { db.preview } else { db.release };
    for entry in entries.into_iter().rev() {
        let stripped = entry
            .version
            .strip_prefix("Release ")
            .or_else(|| entry.version.strip_prefix("Preview "))
            .unwrap_or(&entry.version)
            .trim();
        let candidate = if is_preview {
            normalize_preview_bedrock_version(stripped)
        } else {
            normalize_windows_bedrock_version(stripped)
        };
        if candidate == norm_target {
            let urls = normalize_gdk_entry_urls(entry.urls, entry.url);
            if !urls.is_empty() {
                return Some(urls);
            }
        }
    }
    None
}

pub fn find_gdk_urls_in_gdklinks_json(
    json_str: &str,
    target_version: &str,
    is_preview: bool,
) -> Option<Vec<String>> {
    let root: serde_json::Value = serde_json::from_str(json_str).ok()?;
    let section = root.get(if is_preview { "preview" } else { "release" })?.as_object()?;
    let norm_target = if is_preview {
        normalize_preview_bedrock_version(target_version)
    } else {
        normalize_windows_bedrock_version(target_version)
    };
    for (ver_key, val) in section {
        let candidate = if is_preview {
            normalize_preview_bedrock_version(ver_key)
        } else {
            normalize_windows_bedrock_version(ver_key)
        };
        if candidate == norm_target
            && let Some(arr) = val.as_array()
        {
            let raw_urls: Vec<String> = arr
                .iter()
                .filter_map(|v| v.as_str().map(ToOwned::to_owned))
                .collect();
            let urls = normalize_gdk_entry_urls(Some(raw_urls), None);
            if !urls.is_empty() {
                return Some(urls);
            }
        }
    }
    None
}

async fn lookup_gdk_msixvc_urls(
    http: &reqwest::Client,
    target_version: &str,
    is_preview: bool,
) -> Option<Vec<String>> {
    for url in [GDK_VERSIONDB_GITHUB_URL, GDK_VERSIONDB_PROXY_URL] {
        if let Ok(resp) = http
            .get(url)
            .timeout(std::time::Duration::from_secs(8))
            .send()
            .await
            && resp.status().is_success()
            && let Ok(text) = resp.text().await
            && let Some(urls) = find_gdk_urls_in_historical_json(&text, target_version, is_preview)
        {
            return Some(urls);
        }
    }
    if let Ok(resp) = http
        .get(GDK_LINKS_URL)
        .timeout(std::time::Duration::from_secs(8))
        .send()
        .await
        && resp.status().is_success()
        && let Ok(text) = resp.text().await
        && let Some(urls) = find_gdk_urls_in_gdklinks_json(&text, target_version, is_preview)
    {
        return Some(urls);
    }
    None
}

async fn resolve_bedrock_package_source(
    http: &reqwest::Client,
    clean_version: &str,
    is_preview_channel: bool,
    input: &DownloadBedrockVersionInput,
) -> Result<ResolvedBedrockPackage, LauncherError> {
    if let Some(url) = input
        .package_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if url.to_ascii_lowercase().contains(".msixvc") {
            return Ok(ResolvedBedrockPackage::GdkMsixvc {
                urls: vec![url.to_string()],
            });
        }
        return Ok(ResolvedBedrockPackage::UwpAppx {
            url: url.to_string(),
        });
    }

    if let Some(uid) = input
        .update_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let url = resolve_ms_store_delivery_url(http, uid).await?;
        return Ok(ResolvedBedrockPackage::UwpAppx { url });
    }

    // 1. Check GDK (.msixvc) catalogs first (covers 1.21.120+ and 26.x / 27.x)
    if let Some(urls) = lookup_gdk_msixvc_urls(http, clean_version, is_preview_channel).await {
        return Ok(ResolvedBedrockPackage::GdkMsixvc { urls });
    }

    // 2. Fallback to UWP UpdateID catalogs + Microsoft Store FE3 (covers <= 1.21.114 / 1.21.120.20)
    if let Some(update_id) = lookup_store_update_id(http, clean_version, is_preview_channel).await {
        let url = resolve_ms_store_delivery_url(http, &update_id).await?;
        return Ok(ResolvedBedrockPackage::UwpAppx { url });
    }

    Err(LauncherError::Runtime(format!(
        "Could not locate a downloadable Windows package for Bedrock {}{} in GDK or UWP version catalogs.",
        clean_version,
        if is_preview_channel { " Preview" } else { "" }
    )))
}

fn extract_zip_archive_to_dir(zip_path: &Path, dest_dir: &Path) -> Result<(), LauncherError> {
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

fn emit_download_progress(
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

pub async fn download_and_register_version(
    http: &reqwest::Client,
    db: &LauncherDb,
    versions_cache_dir: &Path,
    input: DownloadBedrockVersionInput,
    app: Option<&tauri::AppHandle>,
) -> Result<BedrockInstallation, LauncherError> {
    let _account = xbox_auth::require_authenticated_xbox_account(db)?;
    let is_preview_channel = input
        .channel
        .as_deref()
        .is_some_and(|c| c.eq_ignore_ascii_case("preview"));
    let channel_str = if is_preview_channel { "preview" } else { "release" };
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

    // Reuse existing cached/system installation for this exact version & channel if present
    if let Ok(existing) = db.list_bedrock_versions()
        && let Some(found) = existing.into_iter().find(|v| {
            v.version == clean_version
                && (!is_preview_channel || v.runtime_kind == BedrockRuntimeKind::Preview)
        })
    {
        return Ok(found);
    }

    emit_download_progress(app, &clean_version, channel_str, "resolving", 0, None);
    let pkg_source =
        resolve_bedrock_package_source(http, &clean_version, is_preview_channel, &input).await?;
    std::fs::create_dir_all(versions_cache_dir)?;

    match pkg_source {
        ResolvedBedrockPackage::GdkMsixvc { urls } => {
            #[cfg(not(target_os = "windows"))]
            {
                let _ = urls;
                return Err(LauncherError::Runtime(format!(
                    "Windows GDK .msixvc packages ({clean_version}) can only be installed on Windows."
                )));
            }

            #[cfg(target_os = "windows")]
            {
                // Preserve currently installed system GDK version as a snapshot if not cached yet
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

                let tmp_msixvc = versions_cache_dir.join(format!(
                    ".dl_{}_{}.msixvc",
                    channel_str,
                    clean_version
                ));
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
                                &clean_version,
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
                                                &clean_version,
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
                                    &clean_version,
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

                emit_download_progress(app, &clean_version, channel_str, "installing", 0, None);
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
                    // If existing newer version blocks installation, remove registered AppX wrapper (already snapshotted) and retry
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
                    let stderr = String::from_utf8_lossy(&install_out.stderr).trim().to_string();
                    return Err(LauncherError::Runtime(format!(
                        "Windows failed to install Bedrock {clean_version} GDK package: {stderr}"
                    )));
                }
                let _ = std::fs::remove_file(&tmp_msixvc);

                emit_download_progress(app, &clean_version, channel_str, "copying", 0, None);

                // Locate installed Content directory (via AppxPackage or XboxGames)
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

                let dest_dir = versions_cache_dir.join(format!(
                    "gdk-{}-{}",
                    channel_str,
                    clean_version
                ));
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
                    read_version_from_install_dir(&dest_dir).unwrap_or_else(|| clean_version.clone());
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
                return db.upsert_bedrock_version(
                    &id,
                    &clean_version,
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
                );
            }
        }
        ResolvedBedrockPackage::UwpAppx { url } => {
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
                &clean_version,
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
                        &clean_version,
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

            emit_download_progress(app, &clean_version, channel_str, "extracting", 0, None);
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

                // Handle .appxbundle containing nested x64 .appx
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
                read_version_from_install_dir(&dest_dir).unwrap_or_else(|| clean_version.clone());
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
                &clean_version,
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
    }
}

const MC_W10_VERSIONDB_URL: &str =
    "https://raw.githubusercontent.com/MCMrARM/mc-w10-versiondb/master/versions.json.min";
const UWP_RAYTH_VERSIONDB_URL: &str = "https://www.raythnetwork.co.uk/versions.php?type=json";
const GDK_VERSIONDB_GITHUB_URL: &str =
    "https://raw.githubusercontent.com/LiteLDev/minecraft-windows-gdk-version-db/refs/heads/main/historical_versions.json";
const GDK_VERSIONDB_PROXY_URL: &str =
    "https://github.bibk.top/LiteLDev/minecraft-windows-gdk-version-db/raw/refs/heads/main/historical_versions.json";
const GDK_LINKS_URL: &str =
    "https://raw.githubusercontent.com/MinecraftBedrockArchiver/GdkLinks/refs/heads/master/urls.json";

/// Parses `mc-w10-versiondb` entries (`[rawVersion, updateId, buildType]`, where `buildType == 0` is Release and `1` is Preview/Beta)
/// and returns the matching Store Update ID for the normalized version + channel.
pub fn find_update_id_in_versiondb_json(
    json_str: &str,
    target_version: &str,
    is_preview: bool,
) -> Option<String> {
    let norm_target = if is_preview {
        normalize_preview_bedrock_version(target_version)
    } else {
        normalize_windows_bedrock_version(target_version)
    };
    let rows: Vec<serde_json::Value> = serde_json::from_str(json_str).ok()?;
    for row in rows.into_iter().rev() {
        let Some(arr) = row.as_array() else {
            continue;
        };
        if arr.len() < 3 {
            continue;
        }
        let Some(raw_ver) = arr[0].as_str() else {
            continue;
        };
        let Some(update_id) = arr[1].as_str() else {
            continue;
        };
        let kind = arr[2]
            .as_i64()
            .or_else(|| arr[2].as_str().and_then(|s| s.trim().parse::<i64>().ok()))
            .unwrap_or(0);
        let row_is_preview = kind == 1 || kind == 2;
        if row_is_preview != is_preview || update_id.is_empty() {
            continue;
        }
        let candidate = if is_preview {
            normalize_preview_bedrock_version(raw_ver)
        } else {
            normalize_windows_bedrock_version(raw_ver)
        };
        if candidate == norm_target {
            return Some(update_id.to_string());
        }
    }
    if is_preview {
        // Fallback match by base major.minor.patch if caller passed e.g. "1.21.120" without preview revision
        let base_target = normalize_windows_bedrock_version(target_version);
        if let Ok(rows) = serde_json::from_str::<Vec<serde_json::Value>>(json_str) {
            for row in rows.into_iter().rev() {
                if let Some(arr) = row.as_array()
                    && arr.len() >= 3
                    && let kind = arr[2]
                        .as_i64()
                        .or_else(|| arr[2].as_str().and_then(|s| s.trim().parse::<i64>().ok()))
                        .unwrap_or(0)
                    && (kind == 1 || kind == 2)
                    && let (Some(raw_ver), Some(update_id)) = (arr[0].as_str(), arr[1].as_str())
                    && !update_id.is_empty()
                    && normalize_windows_bedrock_version(raw_ver) == base_target
                {
                    return Some(update_id.to_string());
                }
            }
        }
    }
    None
}

pub fn parse_versiondb_catalog_json(json_str: &str) -> Option<BedrockVersionCatalog> {
    let rows: Vec<serde_json::Value> = serde_json::from_str(json_str).ok()?;
    let mut release = Vec::new();
    let mut preview = Vec::new();
    let mut seen_rel = std::collections::HashSet::new();
    let mut seen_prev = std::collections::HashSet::new();

    for row in rows.into_iter().rev() {
        let Some(arr) = row.as_array() else {
            continue;
        };
        if arr.len() < 3 {
            continue;
        }
        let Some(raw_ver) = arr[0].as_str() else {
            continue;
        };
        let kind = arr[2]
            .as_i64()
            .or_else(|| arr[2].as_str().and_then(|s| s.trim().parse::<i64>().ok()))
            .unwrap_or(0);
        if kind == 1 || kind == 2 {
            let norm = normalize_preview_bedrock_version(raw_ver);
            if !norm.is_empty() && seen_prev.insert(norm.clone()) {
                preview.push(norm);
            }
        } else if kind == 0 {
            let norm = normalize_windows_bedrock_version(raw_ver);
            if !norm.is_empty() && seen_rel.insert(norm.clone()) {
                release.push(norm);
            }
        }
    }
    if release.is_empty() && preview.is_empty() {
        return None;
    }
    Some(BedrockVersionCatalog {
        release,
        preview,
        source: "mc-w10-versiondb".to_string(),
    })
}

fn version_sort_key(v: &str) -> (u32, u32, u32, u32) {
    let parts: Vec<u32> = v.split('.').filter_map(|p| p.parse::<u32>().ok()).collect();
    match parts.as_slice() {
        [a, b] => {
            let norm_major = if *a >= 26 { 1 } else { *a };
            let norm_minor = if *a >= 26 { *a } else { *b };
            let norm_patch = if *a >= 26 { *b } else { 0 };
            (norm_major, norm_minor, norm_patch, 0)
        }
        [a, b, c] => {
            if *a >= 26 {
                (1, *a, *b, *c)
            } else {
                (*a, *b, *c, 0)
            }
        }
        [a, b, c, d] => (*a, *b, *c, *d),
        _ => (0, 0, 0, 0),
    }
}

pub fn parse_bds_versions_catalog_json(json_str: &str) -> Option<BedrockVersionCatalog> {
    let root: serde_json::Value = serde_json::from_str(json_str).ok()?;
    let platform = root.get("windows").or_else(|| root.get("linux"))?;
    let mut release = Vec::new();
    let mut preview = Vec::new();
    let mut seen_rel = std::collections::HashSet::new();
    let mut seen_prev = std::collections::HashSet::new();

    if let Some(arr) = platform.get("versions").and_then(|v| v.as_array()) {
        for item in arr.iter().rev() {
            if let Some(raw) = item.as_str() {
                let norm = normalize_windows_bedrock_version(raw);
                if !norm.is_empty() && seen_rel.insert(norm.clone()) {
                    release.push(norm);
                }
            }
        }
    }
    if let Some(arr) = platform.get("preview_versions").and_then(|v| v.as_array()) {
        for item in arr.iter().rev() {
            if let Some(raw) = item.as_str() {
                let norm = normalize_preview_bedrock_version(raw);
                if !norm.is_empty() && seen_prev.insert(norm.clone()) {
                    preview.push(norm);
                }
            }
        }
    }

    if release.is_empty() && preview.is_empty() {
        return None;
    }
    release.sort_by(|a, b| version_sort_key(b).cmp(&version_sort_key(a)));
    preview.sort_by(|a, b| version_sort_key(b).cmp(&version_sort_key(a)));

    Some(BedrockVersionCatalog {
        release,
        preview,
        source: "bds-versions".to_string(),
    })
}

pub fn parse_gdk_historical_catalog_json(json_str: &str) -> Option<BedrockVersionCatalog> {
    let db: GdkHistoricalDb = serde_json::from_str(json_str).ok()?;
    let mut release = Vec::new();
    let mut preview = Vec::new();
    let mut seen_rel = std::collections::HashSet::new();
    let mut seen_prev = std::collections::HashSet::new();

    for entry in db.release {
        let stripped = entry
            .version
            .strip_prefix("Release ")
            .unwrap_or(&entry.version)
            .trim();
        let norm = normalize_windows_bedrock_version(stripped);
        if !norm.is_empty() && seen_rel.insert(norm.clone()) {
            release.push(norm);
        }
    }
    for entry in db.preview {
        let stripped = entry
            .version
            .strip_prefix("Preview ")
            .unwrap_or(&entry.version)
            .trim();
        let norm = normalize_preview_bedrock_version(stripped);
        if !norm.is_empty() && seen_prev.insert(norm.clone()) {
            preview.push(norm);
        }
    }
    if release.is_empty() && preview.is_empty() {
        return None;
    }
    Some(BedrockVersionCatalog {
        release,
        preview,
        source: "gdk-historical".to_string(),
    })
}

pub fn parse_gdk_links_catalog_json(json_str: &str) -> Option<BedrockVersionCatalog> {
    let root: serde_json::Value = serde_json::from_str(json_str).ok()?;
    let mut release = Vec::new();
    let mut preview = Vec::new();
    let mut seen_rel = std::collections::HashSet::new();
    let mut seen_prev = std::collections::HashSet::new();

    if let Some(obj) = root.get("release").and_then(|v| v.as_object()) {
        for key in obj.keys() {
            let norm = normalize_windows_bedrock_version(key);
            if !norm.is_empty() && seen_rel.insert(norm.clone()) {
                release.push(norm);
            }
        }
    }
    if let Some(obj) = root.get("preview").and_then(|v| v.as_object()) {
        for key in obj.keys() {
            let norm = normalize_preview_bedrock_version(key);
            if !norm.is_empty() && seen_prev.insert(norm.clone()) {
                preview.push(norm);
            }
        }
    }
    if release.is_empty() && preview.is_empty() {
        return None;
    }
    Some(BedrockVersionCatalog {
        release,
        preview,
        source: "gdk-links".to_string(),
    })
}

pub fn fallback_bedrock_version_catalog() -> BedrockVersionCatalog {
    BedrockVersionCatalog {
        release: vec![
            "26.65", "26.63", "26.62", "26.60", "26.52", "26.51", "26.50", "26.45",
            "1.21.132", "1.21.131", "1.21.130", "1.21.124", "1.21.123", "1.21.122",
            "1.21.121", "1.21.120", "1.21.114", "1.21.113", "1.21.111", "1.21.101",
            "1.21.100", "1.21.94", "1.21.93", "1.21.92", "1.21.90", "1.21.82",
            "1.21.81", "1.21.80", "1.21.73", "1.21.72", "1.21.71", "1.21.70",
            "1.21.62", "1.21.61", "1.21.60", "1.21.51", "1.21.50", "1.21.44",
            "1.21.43", "1.21.41", "1.21.40", "1.21.31", "1.21.30", "1.21.23",
            "1.21.22", "1.21.21", "1.21.20", "1.21.2", "1.21.1", "1.21.0",
            "1.20.81", "1.20.80", "1.20.73", "1.20.72", "1.20.62", "1.20.60",
            "1.20.51", "1.20.50", "1.20.41", "1.20.40", "1.20.32", "1.20.31",
            "1.20.30", "1.20.15", "1.20.12", "1.20.10", "1.20.1", "1.20.0",
            "1.19.83", "1.19.81", "1.19.80", "1.19.73", "1.19.71", "1.19.70",
            "1.19.63", "1.19.62", "1.19.60", "1.19.51", "1.19.50", "1.19.41",
            "1.19.40", "1.19.31", "1.19.30", "1.19.22", "1.19.21", "1.19.20",
            "1.19.11", "1.19.10", "1.19.2", "1.19.0", "1.18.31", "1.18.30",
        ]
        .into_iter()
        .map(ToOwned::to_owned)
        .collect(),
        preview: vec![
            "27.0.20", "26.70.26", "26.70.24", "26.70.23", "26.70.22", "26.70.21",
            "26.70.20", "26.60.30", "1.21.120.20", "1.21.70.20", "1.21.60.25",
            "1.21.50.29", "1.21.40.25", "1.21.30.25", "1.21.20.24", "1.21.10.24",
            "1.21.0.26", "1.20.80.24",
        ]
        .into_iter()
        .map(ToOwned::to_owned)
        .collect(),
        source: "fallback".to_string(),
    }
}

pub async fn fetch_bedrock_version_catalog(http: &reqwest::Client) -> BedrockVersionCatalog {
    let gdk_hist_fut = async {
        for url in [GDK_VERSIONDB_GITHUB_URL, GDK_VERSIONDB_PROXY_URL] {
            if let Ok(resp) = http
                .get(url)
                .timeout(std::time::Duration::from_secs(6))
                .send()
                .await
                && resp.status().is_success()
                && let Ok(text) = resp.text().await
                && let Some(parsed) = parse_gdk_historical_catalog_json(&text)
            {
                return Some(parsed);
            }
        }
        None
    };
    let gdk_links_fut = async {
        let resp = http
            .get(GDK_LINKS_URL)
            .timeout(std::time::Duration::from_secs(6))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let text = resp.text().await.ok()?;
        parse_gdk_links_catalog_json(&text)
    };
    let rayth_fut = async {
        let resp = http
            .get(UWP_RAYTH_VERSIONDB_URL)
            .timeout(std::time::Duration::from_secs(6))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let text = resp.text().await.ok()?;
        parse_versiondb_catalog_json(&text)
    };
    let vdb_fut = async {
        let resp = http
            .get(MC_W10_VERSIONDB_URL)
            .timeout(std::time::Duration::from_secs(6))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let text = resp.text().await.ok()?;
        parse_versiondb_catalog_json(&text)
    };

    let (gdk_hist_opt, gdk_links_opt, rayth_opt, vdb_opt) =
        tokio::join!(gdk_hist_fut, gdk_links_fut, rayth_fut, vdb_fut);

    let mut release = Vec::new();
    let mut preview = Vec::new();
    let mut seen_rel = std::collections::HashSet::new();
    let mut seen_prev = std::collections::HashSet::new();

    for source in [gdk_hist_opt, gdk_links_opt, rayth_opt, vdb_opt]
        .into_iter()
        .flatten()
    {
        for r in source.release {
            if seen_rel.insert(r.clone()) {
                release.push(r);
            }
        }
        for p in source.preview {
            if seen_prev.insert(p.clone()) {
                preview.push(p);
            }
        }
    }

    if release.is_empty() && preview.is_empty() {
        return fallback_bedrock_version_catalog();
    }

    release.sort_by(|a, b| version_sort_key(b).cmp(&version_sort_key(a)));
    preview.sort_by(|a, b| version_sort_key(b).cmp(&version_sort_key(a)));

    BedrockVersionCatalog {
        release,
        preview,
        source: "windows-client-merged".to_string(),
    }
}

async fn lookup_store_update_id(
    http: &reqwest::Client,
    target_version: &str,
    is_preview: bool,
) -> Option<String> {
    for url in [UWP_RAYTH_VERSIONDB_URL, MC_W10_VERSIONDB_URL] {
        if let Ok(resp) = http
            .get(url)
            .timeout(std::time::Duration::from_secs(6))
            .send()
            .await
            && resp.status().is_success()
            && let Ok(text) = resp.text().await
            && let Some(uid) = find_update_id_in_versiondb_json(&text, target_version, is_preview)
        {
            return Some(uid);
        }
    }
    None
}

async fn resolve_ms_store_delivery_url(
    http: &reqwest::Client,
    update_id: &str,
) -> Result<String, LauncherError> {
    let soap = format!(
        r#"<s:Envelope xmlns:a="http://www.w3.org/2005/08/addressing" xmlns:s="http://www.w3.org/2003/05/soap-envelope">
  <s:Header>
    <a:Action s:mustUnderstand="1">http://www.microsoft.com/SoftwareDistribution/Server/ClientWebService/GetExtendedUpdateInfo2</a:Action>
    <a:MessageID>urn:uuid:a68d4c75-ab85-4ca8-87db-136d281a2e28</a:MessageID>
    <a:To s:mustUnderstand="1">https://fe3.delivery.mp.microsoft.com/ClientWebService/client.asmx/secured</a:To>
    <o:Security s:mustUnderstand="1" xmlns:o="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
      <Timestamp xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">
        <Created>2019-01-01T00:00:00.000Z</Created>
        <Expires>2100-01-01T00:00:00.000Z</Expires>
      </Timestamp>
      <wuws:WindowsUpdateTicketsToken wsu:id="ClientMSA" xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd" xmlns:wuws="http://schemas.microsoft.com/msus/2014/10/WindowsUpdateAuthorization">
        <TicketType Name="AAD" Version="1.0" Policy="MBI_SSL"/>
      </wuws:WindowsUpdateTicketsToken>
    </o:Security>
  </s:Header>
  <s:Body>
    <GetExtendedUpdateInfo2 xmlns="http://www.microsoft.com/SoftwareDistribution/Server/ClientWebService">
      <updateIDs><UpdateIdentity><UpdateID>{update_id}</UpdateID><RevisionNumber>1</RevisionNumber></UpdateIdentity></updateIDs>
      <infoTypes><XmlUpdateFragmentType>FileUrl</XmlUpdateFragmentType></infoTypes>
      <deviceAttributes>E:BranchReadinessLevel=CBB&amp;OSArchitecture=AMD64&amp;App=WU&amp;InstallationType=Client&amp;AppVer=10.0.17134.471&amp;OSVersion=10.0.17134.472&amp;DeviceFamily=Windows.Desktop</deviceAttributes>
    </GetExtendedUpdateInfo2>
  </s:Body>
</s:Envelope>"#
    );

    let fe3_client = reqwest::Client::builder()
        .http1_only()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .unwrap_or_else(|_| http.clone());

    let res = fe3_client
        .post("https://fe3.delivery.mp.microsoft.com/ClientWebService/client.asmx/secured")
        .header("Content-Type", "application/soap+xml; charset=utf-8")
        .header(
            "User-Agent",
            "Windows-Update-Agent/10.0.10011.16384 Client-Protocol/1.81",
        )
        .body(soap)
        .send()
        .await?;
    let status = res.status();
    let body = res.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(LauncherError::Runtime(format!(
            "Microsoft Store Delivery returned HTTP {status} for Update ID {update_id}."
        )));
    }
    let mut urls = Vec::new();
    let mut rest = body.as_str();
    while let Some(start) = rest.find("<Url>") {
        let after = &rest[start + 5..];
        if let Some(end) = after.find("</Url>") {
            let u = after[..end]
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">");
            if u.starts_with("https://") || u.starts_with("http://") {
                urls.push(u);
            }
            rest = &after[end + 6..];
        } else {
            break;
        }
    }
    if let Some(u) = urls.iter().find(|u| u.contains("tlu.dl.delivery.mp.microsoft.com")) {
        return Ok(u.clone());
    }
    if let Some(u) = urls.iter().find(|u| u.contains("dl.delivery.mp.microsoft.com")) {
        return Ok(u.clone());
    }
    if let Some(u) = urls.into_iter().next() {
        return Ok(u);
    }
    Err(LauncherError::Runtime(
        "Microsoft Store Delivery did not return a direct package URL for this Update ID."
            .to_string(),
    ))
}

fn apply_window_on_game_launch(handle: &tauri::AppHandle, on_game_launch: &str) {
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

fn restore_window_on_game_exit(handle: &tauri::AppHandle, on_game_launch: &str) {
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

pub fn launch_bedrock_runtime(
    version: &BedrockInstallation,
    profile_id: &str,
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
        let install_dir = PathBuf::from(&version.install_dir);

        // UWP (both system and extracted loose AppxManifest.xml packages like 1.17.41 / 1.20.81)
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

        if version.runtime_kind == BedrockRuntimeKind::Uwp
            || exec.starts_with("shell:AppsFolder")
        {
            let child = Command::new("explorer.exe").arg(exec).spawn().map_err(|e| {
                LauncherError::Runtime(format!("Failed to launch UWP Bedrock: {e}"))
            })?;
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

        // For non-system GDK folders (snapshots / downloaded builds), launch Minecraft.Windows.exe directly
        // because gamelaunchhelper.exe fails when the folder is outside registered XboxGames.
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
        let mut child = cmd
            .spawn()
            .map_err(|e| {
                LauncherError::Runtime(format!(
                    "Failed to start {}: {e}",
                    exec_path.display()
                ))
            })?;

        // Give the process 500ms to confirm it doesn't crash immediately on startup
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

        return Ok(LaunchProfileResult {
            profile_id: profile_id.to_string(),
            version_used: version.version.clone(),
            runtime_kind: version.runtime_kind,
            launched_command: exec_path.to_string_lossy().to_string(),
            pid: Some(pid),
            synced_packs,
        });
    }

    #[cfg(not(target_os = "windows"))]
    {
        let mut child = Command::new(exec)
            .spawn()
            .map_err(|e| LauncherError::Runtime(format!("Failed to launch {exec}: {e}")))?;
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
            std::thread::spawn(move || {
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
            });
        }
        Ok(LaunchProfileResult {
            profile_id: profile_id.to_string(),
            version_used: version.version.clone(),
            runtime_kind: version.runtime_kind,
            launched_command: exec.to_string(),
            pid: Some(pid),
            synced_packs,
        })
    }
}

#[cfg(target_os = "windows")]
fn monitor_windows_minecraft_process(
    handle: &tauri::AppHandle,
    profile_id: &str,
    discord_rpc: Option<&DiscordRpcManager>,
    on_game_launch: &str,
) {
    // Wait up to 8s for Minecraft.Windows.exe to appear, then poll every 2s until it exits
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
            let still_running = out
                .ok()
                .is_some_and(|o| String::from_utf8_lossy(&o.stdout).contains("Minecraft.Windows.exe"));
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_windows_gdk_and_legacy_versions() {
        assert_eq!(normalize_windows_bedrock_version("1.26.6501.0"), "26.65");
        assert_eq!(normalize_windows_bedrock_version("1.21.13201.0"), "1.21.132");
        assert_eq!(normalize_windows_bedrock_version("1.20.8005.0"), "1.20.80");
        assert_eq!(normalize_windows_bedrock_version("1.21.94"), "1.21.94");
        assert_eq!(normalize_windows_bedrock_version("26.65"), "26.65");
    }

    #[test]
    fn parses_identity_version_from_gdk_and_appx_manifests() {
        let gdk_xml = r#"<?xml version="1.0" encoding="utf-8"?>
<Game configVersion="1">
  <Identity Name="Microsoft.MinecraftUWP"
            Publisher="CN=Microsoft Corporation"
            Version="1.26.6501.0" />
</Game>"#;
        assert_eq!(
            parse_version_from_manifest_xml(gdk_xml).as_deref(),
            Some("1.26.6501.0")
        );

        let appx_xml = r#"<Package><Identity Name="Microsoft.MinecraftUWP" Version="1.21.11401.0" /></Package>"#;
        assert_eq!(
            parse_version_from_manifest_xml(appx_xml).as_deref(),
            Some("1.21.11401.0")
        );

        let msa_xml = r#"<Game><MSAAppId>0000000040159362</MSAAppId></Game>"#;
        assert_eq!(
            parse_msa_app_id_from_config(msa_xml).as_deref(),
            Some("0000000040159362")
        );
    }

    #[test]
    fn matches_store_update_id_from_versiondb_by_channel() {
        let db_json = r#"[
            ["1.21.12000.0", "11111111-aaaa-bbbb-cccc-000000000001", 0],
            ["1.21.12020.0", "22222222-aaaa-bbbb-cccc-000000000002", 1]
        ]"#;
        assert_eq!(
            find_update_id_in_versiondb_json(db_json, "1.21.120", false).as_deref(),
            Some("11111111-aaaa-bbbb-cccc-000000000001")
        );
        assert_eq!(
            find_update_id_in_versiondb_json(db_json, "1.21.120.20", true).as_deref(),
            Some("22222222-aaaa-bbbb-cccc-000000000002")
        );
        assert_eq!(
            find_update_id_in_versiondb_json(db_json, "1.21.120", true).as_deref(),
            Some("22222222-aaaa-bbbb-cccc-000000000002")
        );
        assert_eq!(
            find_update_id_in_versiondb_json(db_json, "1.20.80", false),
            None
        );

        let catalog = parse_versiondb_catalog_json(db_json).unwrap();
        assert_eq!(catalog.release, vec!["1.21.120"]);
        assert_eq!(catalog.preview, vec!["1.21.120.20"]);

        let bds_json = r#"{
            "windows": {
                "versions": ["1.21.132.3", "1.26.65.1", "1.26.66.1"],
                "preview_versions": ["1.21.130.28", "1.26.70.26", "1.27.0.20"]
            }
        }"#;
        let bds_cat = parse_bds_versions_catalog_json(bds_json).unwrap();
        assert_eq!(bds_cat.release, vec!["26.66", "26.65", "1.21.132"]);
        assert_eq!(bds_cat.preview, vec!["27.0.20", "26.70.26", "1.21.130.28"]);

        let gdk_hist = r#"{
            "releaseVersions": [
                {"version": "Release 1.21.132.01", "urls": ["http://assets2.xboxlive.cn/x.msixvc", "http://assets1.xboxlive.com/x.msixvc"]},
                {"version": "Release 1.26.65.01", "urls": ["http://assets1.xboxlive.com/y.msixvc"]}
            ],
            "previewVersions": [
                {"version": "Preview 1.26.70.26", "urls": ["http://assets1.xboxlive.com/p.msixvc"]}
            ]
        }"#;
        let urls_132 = find_gdk_urls_in_historical_json(gdk_hist, "1.21.132", false).unwrap();
        assert_eq!(urls_132[0], "http://assets1.xboxlive.com/x.msixvc");
        assert_eq!(
            find_gdk_urls_in_historical_json(gdk_hist, "26.65", false).unwrap(),
            vec!["http://assets1.xboxlive.com/y.msixvc"]
        );
        assert_eq!(
            find_gdk_urls_in_historical_json(gdk_hist, "26.70.26", true).unwrap(),
            vec!["http://assets1.xboxlive.com/p.msixvc"]
        );

        let gdk_links = r#"{
            "release": {"1.21.132.1": ["http://assets1.xboxlive.com/132.msixvc"]},
            "preview": {"1.26.70.26": ["http://assets1.xboxlive.com/prev.msixvc"]}
        }"#;
        assert_eq!(
            find_gdk_urls_in_gdklinks_json(gdk_links, "1.21.132", false).unwrap(),
            vec!["http://assets1.xboxlive.com/132.msixvc"]
        );
        assert_eq!(
            find_gdk_urls_in_gdklinks_json(gdk_links, "26.70.26", true).unwrap(),
            vec!["http://assets1.xboxlive.com/prev.msixvc"]
        );

        let hist_cat = parse_gdk_historical_catalog_json(gdk_hist).unwrap();
        assert_eq!(hist_cat.release, vec!["1.21.132", "26.65"]);
        assert_eq!(hist_cat.preview, vec!["26.70.26"]);

        let links_cat = parse_gdk_links_catalog_json(gdk_links).unwrap();
        assert_eq!(links_cat.release, vec!["1.21.132"]);
        assert_eq!(links_cat.preview, vec!["26.70.26"]);
    }
}
