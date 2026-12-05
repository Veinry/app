use std::{
    io::Write,
    path::{Path, PathBuf},
    process::Command,
};

use directories::BaseDirs;
use futures_util::StreamExt;
use zip::ZipArchive;

use crate::{
    db::LauncherDb,
    error::LauncherError,
    models::{
        BedrockInstallation, BedrockRuntimeKind, DownloadBedrockVersionInput, LaunchProfileResult,
    },
    xbox_auth,
};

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

    // Windows AppX / GDK encodes patch*100 + build_rev in the 3rd segment (e.g. 6501 -> 65, 13201 -> 132)
    let patch = if parts.len() >= 4 && raw_patch >= 100 {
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
    let script = r#"
        Get-AppxPackage Microsoft.Minecraft* | ForEach-Object {
            "$($_.Name)|$($_.Version)|$($_.InstallLocation)"
        }
    "#;
    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output();

    let Ok(out) = output else {
        return Vec::new();
    };
    if !out.status.success() {
        return Vec::new();
    }

    let stdout = String::from_utf8_lossy(&out.stdout);
    let mut results = Vec::new();
    for line in stdout.lines() {
        let parts: Vec<&str> = line.trim().split('|').collect();
        if parts.len() != 3 {
            continue;
        }
        let name = parts[0].trim();
        let ver = parts[1].trim();
        let loc = PathBuf::from(parts[2].trim());
        if name == "Microsoft.MinecraftUWP" || name == "Microsoft.MinecraftWindowsBeta" {
            let is_preview = name == "Microsoft.MinecraftWindowsBeta";
            results.push((name.to_string(), ver.to_string(), loc, is_preview));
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
        let norm_version = normalize_windows_bedrock_version(&raw_version);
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

    // 2. Scan AppX packages (covers UWP legacy or custom GDK install drives)
    for (_name, appx_ver, install_loc, is_preview) in query_appx_installations() {
        let is_gdk_layout = install_loc.join("MicrosoftGame.Config").exists()
            || install_loc.join("gamelaunchhelper.exe").exists();
        let raw_version = read_version_from_install_dir(&install_loc).unwrap_or(appx_ver);
        let norm_version = normalize_windows_bedrock_version(&raw_version);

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
    Ok(all.into_iter().next())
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

    let helper = dest_dir.join("gamelaunchhelper.exe");
    let exe = dest_dir.join("Minecraft.Windows.exe");
    let exec_path = if helper.exists() {
        helper
    } else {
        exe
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
            std::fs::copy(&from, &to)?;
        }
    }
    Ok(())
}

pub async fn download_and_register_version(
    http: &reqwest::Client,
    db: &LauncherDb,
    versions_cache_dir: &Path,
    input: DownloadBedrockVersionInput,
) -> Result<BedrockInstallation, LauncherError> {
    let account = xbox_auth::require_authenticated_xbox_account(db)?;
    let clean_version = normalize_windows_bedrock_version(&input.version);
    if clean_version.is_empty() {
        return Err(LauncherError::Validation(
            "Target Bedrock version is required.".to_string(),
        ));
    }

    let resolved_url = if let Some(url) = input.package_url.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        url.to_string()
    } else if let Some(update_id) = input.update_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        resolve_ms_store_delivery_url(http, update_id).await?
    } else {
        return Err(LauncherError::Runtime(format!(
            "Signed in as {} (Minecraft owned). Provide a Microsoft Store Update ID or local .appx/.zip package URL for Bedrock {} (or use Snapshot / Register Folder for GDK builds installed via Xbox App).",
            account.gamertag, clean_version
        )));
    };

    std::fs::create_dir_all(versions_cache_dir)?;
    let tmp_pkg = versions_cache_dir.join(format!(".dl_{clean_version}.pkg"));
    let resp = http.get(&resolved_url).send().await?;
    if !resp.status().is_success() {
        return Err(LauncherError::Runtime(format!(
            "Version package download returned HTTP {}",
            resp.status()
        )));
    }

    let mut out = std::fs::File::create(&tmp_pkg)?;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        out.write_all(&chunk?)?;
    }
    out.flush()?;
    drop(out);

    let dest_dir = versions_cache_dir.join(format!("dl-{clean_version}"));
    if dest_dir.exists() {
        let _ = std::fs::remove_dir_all(&dest_dir);
    }
    std::fs::create_dir_all(&dest_dir)?;

    let file = std::fs::File::open(&tmp_pkg)?;
    let mut archive = ZipArchive::new(file).map_err(|_| {
        LauncherError::Runtime(
            "Downloaded package is not a standard ZIP/AppX archive (encrypted GDK .msixvc builds must be installed via Xbox App).".to_string(),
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
    let _ = std::fs::remove_file(&tmp_pkg);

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
    let runtime_kind = if dest_dir.join("MicrosoftGame.Config").exists() {
        BedrockRuntimeKind::Gdk
    } else {
        BedrockRuntimeKind::Uwp
    };

    let id = format!("dl-{}", clean_version);
    let label = format!("Minecraft Bedrock {clean_version} (Downloaded)");
    db.upsert_bedrock_version(
        &id,
        &clean_version,
        &raw_version,
        &label,
        runtime_kind,
        &dest_dir.to_string_lossy(),
        exec_path.as_deref(),
        default_gdk_com_mojang_dir()
            .or_else(|| default_uwp_com_mojang_dir(false))
            .map(|p| p.to_string_lossy().to_string())
            .as_deref(),
        false,
        "downloaded",
    )
}

async fn resolve_ms_store_delivery_url(
    http: &reqwest::Client,
    update_id: &str,
) -> Result<String, LauncherError> {
    let soap = format!(
        r#"<s:Envelope xmlns:a="http://www.w3.org/2005/08/addressing" xmlns:s="http://www.w3.org/2003/05/soap-envelope">
  <s:Header>
    <a:Action s:mustUnderstand="1">http://www.microsoft.com/SoftwareDistribution/Server/ClientWebService/GetExtendedUpdateInfo2</a:Action>
    <a:To s:mustUnderstand="1">https://fe3.delivery.mp.microsoft.com/ClientWebService/client.asmx/secured</a:To>
  </s:Header>
  <s:Body>
    <GetExtendedUpdateInfo2 xmlns="http://www.microsoft.com/SoftwareDistribution/Server/ClientWebService">
      <updateIDs><UpdateIdentity><UpdateID>{update_id}</UpdateID><RevisionNumber>1</RevisionNumber></UpdateIdentity></updateIDs>
      <infoTypes><XmlUpdateFragmentType>FileUrl</XmlUpdateFragmentType></infoTypes>
      <deviceAttributes>E:BranchReadinessLevel=CBB&amp;DchuNvidiaGrfxExists=1&amp;ProcessorIdentifier=Intel64%20Family%206&amp;CurrentBranch=rs_prerelease</deviceAttributes>
    </GetExtendedUpdateInfo2>
  </s:Body>
</s:Envelope>"#
    );

    let res = http
        .post("https://fe3.delivery.mp.microsoft.com/ClientWebService/client.asmx/secured")
        .header("Content-Type", "application/soap+xml; charset=utf-8")
        .body(soap)
        .send()
        .await?;
    let body = res.text().await.unwrap_or_default();
    if let Some(start) = body.find("<Url>") {
        let rest = &body[start + 5..];
        if let Some(end) = rest.find("</Url>") {
            let url = rest[..end].replace("&amp;", "&");
            if url.starts_with("https://") || url.starts_with("http://") {
                return Ok(url);
            }
        }
    }
    Err(LauncherError::Runtime(
        "Microsoft Store Delivery did not return a direct package URL for this Update ID."
            .to_string(),
    ))
}

pub fn launch_bedrock_runtime(
    version: &BedrockInstallation,
    profile_id: &str,
    synced_packs: usize,
) -> Result<LaunchProfileResult, LauncherError> {
    let exec = version.executable_path.as_deref().ok_or_else(|| {
        LauncherError::Runtime(format!(
            "No executable configured for Bedrock version {}",
            version.version
        ))
    })?;

    #[cfg(target_os = "windows")]
    {
        if version.runtime_kind == BedrockRuntimeKind::Uwp
            || exec.starts_with("shell:AppsFolder")
        {
            let child = Command::new("explorer.exe").arg(exec).spawn().map_err(|e| {
                LauncherError::Runtime(format!("Failed to launch UWP Bedrock: {e}"))
            })?;
            return Ok(LaunchProfileResult {
                profile_id: profile_id.to_string(),
                version_used: version.version.clone(),
                runtime_kind: version.runtime_kind,
                launched_command: format!("explorer.exe {exec}"),
                pid: Some(child.id()),
                synced_packs,
            });
        }

        let exec_path = PathBuf::from(exec);
        if !exec_path.exists() {
            return Err(LauncherError::Runtime(format!(
                "Bedrock executable not found at {}",
                exec_path.display()
            )));
        }

        let install_dir = PathBuf::from(&version.install_dir);
        let child = Command::new(&exec_path)
            .current_dir(&install_dir)
            .spawn()
            .map_err(|e| {
                LauncherError::Runtime(format!(
                    "Failed to start {}: {e}",
                    exec_path.display()
                ))
            })?;

        return Ok(LaunchProfileResult {
            profile_id: profile_id.to_string(),
            version_used: version.version.clone(),
            runtime_kind: version.runtime_kind,
            launched_command: exec_path.to_string_lossy().to_string(),
            pid: Some(child.id()),
            synced_packs,
        });
    }

    #[cfg(not(target_os = "windows"))]
    {
        let child = Command::new(exec)
            .spawn()
            .map_err(|e| LauncherError::Runtime(format!("Failed to launch {exec}: {e}")))?;
        Ok(LaunchProfileResult {
            profile_id: profile_id.to_string(),
            version_used: version.version.clone(),
            runtime_kind: version.runtime_kind,
            launched_command: exec.to_string(),
            pid: Some(child.id()),
            synced_packs,
        })
    }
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
}
