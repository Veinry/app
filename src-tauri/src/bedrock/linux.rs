use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

use directories::BaseDirs;
use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use tauri::Emitter;

use crate::{
    db::LauncherDb,
    discord_rpc::DiscordRpcManager,
    error::LauncherError,
    models::{
        BedrockGameStateEvent, BedrockInstallation, BedrockRuntimeKind, LaunchProfileResult,
        LinuxEngineProgress, LinuxEngineStatus, XboxAccount,
    },
    xbox_auth,
};

use super::{
    catalog::read_version_from_install_dir,
    windows::{apply_window_on_game_launch, emit_download_progress, restore_window_on_game_exit},
};
#[cfg(target_os = "linux")]
use super::catalog::{normalize_preview_bedrock_version, normalize_windows_bedrock_version};

pub const WINEGDK_BUILD_REV: &str = "wow64-archs-native29";
pub const WINEGDK_ARCHIVE_URL: &str = "https://github.com/Wyze3306/BedrockOnLinux/releases/download/files/GDK-Proton-xuser-wow64-archs-native29.tar.gz";
pub const WINEGDK_ARCHIVE_SHA256: &str =
    "bbcfee11075f679daf2faa13bc506dd2550739a1718a33e4f6871b6ea34e4419";

pub const XODUS_REV: &str = "64d39eb87a56-p15";
pub const XODUS_ARCHIVE_URL: &str = "https://github.com/Wyze3306/BedrockOnLinux/releases/download/xodus-64d39eb87a56-p15/xodus-cli-64d39eb87a56-p15.tar.gz";
pub const XODUS_ARCHIVE_SHA256: &str =
    "438a4b7189043b1a82a062ebd059fffedcc30741352ad8ddcb43ed1a03f5c42b";

pub const GDK_DEPS_URL: &str =
    "https://github.com/minecraft-linux/mcpelauncher-gdk-dependencies/releases/download/v0.0.0";
pub const LIBHTTPCLIENT_GDK_SHA256: &str =
    "718f0c6842c8e35d7cac5c18ec025404c83be03ec035f0d3904e70d6508b9e24";
pub const XCURL_DLL_SHA256: &str =
    "28443194e9860733f24294219bcb45226677636f9721d4bf145094d977f7161f";
pub const CACERT_URL: &str = "https://curl.se/ca/cacert.pem";

pub fn linux_engine_supported() -> bool {
    cfg!(all(target_os = "linux", target_arch = "x86_64"))
}

pub fn linux_engine_root(data_dir: &Path) -> PathBuf {
    data_dir.join("linux-engine")
}

pub fn winegdk_dir(data_dir: &Path) -> PathBuf {
    linux_engine_root(data_dir).join("GDK-Proton-xuser")
}

pub fn xodus_dir(data_dir: &Path) -> PathBuf {
    linux_engine_root(data_dir).join("xodus")
}

pub fn xodus_bin_path(data_dir: &Path) -> PathBuf {
    xodus_dir(data_dir).join("xodus-cli")
}

pub fn xodus_home_dir(data_dir: &Path) -> PathBuf {
    linux_engine_root(data_dir).join("xodus-home")
}

pub fn xodus_keyring_path(data_dir: &Path) -> PathBuf {
    xodus_home_dir(data_dir).join(".xodus-keyring.ron")
}

pub fn gdk_deps_dir(data_dir: &Path) -> PathBuf {
    linux_engine_root(data_dir).join("gdk-deps")
}

pub fn linux_compat_dir(data_dir: &Path) -> PathBuf {
    linux_engine_root(data_dir).join("compatdata")
}

pub fn linux_prefix_dir(data_dir: &Path) -> PathBuf {
    linux_compat_dir(data_dir).join("pfx")
}

pub fn linux_steamcompat_dir(data_dir: &Path) -> PathBuf {
    linux_engine_root(data_dir).join("steamcompat")
}

fn has_minecraftpe_data(roaming_mb: &Path) -> bool {
    let shared_mcpe = roaming_mb.join("Users/Shared/games/com.mojang/minecraftpe");
    if shared_mcpe.is_dir() {
        return true;
    }
    let users_dir = roaming_mb.join("Users");
    if let Ok(rd) = std::fs::read_dir(&users_dir) {
        for entry in rd.flatten() {
            if entry.path().join("games/com.mojang/minecraftpe").is_dir() {
                return true;
            }
        }
    }
    false
}

fn linux_minecraft_bedrock_roaming_dir(data_dir: &Path) -> PathBuf {
    let users_dir = linux_prefix_dir(data_dir).join("drive_c/users");
    let current_user = std::env::var("USER")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && s != "root");

    // 1. Prefer the active Linux user's Wine profile if it already has real game data
    if let Some(ref user) = current_user {
        let user_mb = users_dir.join(user).join("AppData/Roaming/Minecraft Bedrock");
        if has_minecraftpe_data(&user_mb) {
            return user_mb;
        }
    }

    // 2. Otherwise check any user profile in the prefix with real minecraftpe data
    if let Ok(rd) = std::fs::read_dir(&users_dir) {
        let mut candidates: Vec<PathBuf> = rd
            .flatten()
            .filter(|e| e.file_name().to_string_lossy() != "Public")
            .map(|e| e.path().join("AppData/Roaming/Minecraft Bedrock"))
            .filter(|p| has_minecraftpe_data(p))
            .collect();
        candidates.sort();
        if let Some(found) = candidates.into_iter().next() {
            return found;
        }
    }

    // 3. For a fresh prefix before first launch, match the Wine user Proton creates ($USER)
    if let Some(ref user) = current_user {
        return users_dir.join(user).join("AppData/Roaming/Minecraft Bedrock");
    }

    let steamuser_mb = users_dir
        .join("steamuser")
        .join("AppData/Roaming/Minecraft Bedrock");
    if steamuser_mb.exists() {
        return steamuser_mb;
    }
    if let Ok(rd) = std::fs::read_dir(&users_dir) {
        for entry in rd.flatten() {
            if entry.file_name().to_string_lossy() == "Public" {
                continue;
            }
            let p = entry.path().join("AppData/Roaming/Minecraft Bedrock");
            if p.is_dir() {
                return p;
            }
        }
    }
    steamuser_mb
}

pub fn linux_gdk_com_mojang_dir(data_dir: &Path) -> PathBuf {
    linux_minecraft_bedrock_roaming_dir(data_dir)
        .join("Users")
        .join("Shared")
        .join("games")
        .join("com.mojang")
}

pub fn linux_gdk_user_worlds_com_mojang_dir(data_dir: &Path) -> Option<PathBuf> {
    let users_dir = linux_minecraft_bedrock_roaming_dir(data_dir).join("Users");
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
    None
}

pub fn default_mcpelauncher_com_mojang_dir() -> Option<PathBuf> {
    BaseDirs::new().map(|b| {
        b.data_dir()
            .join("mcpelauncher")
            .join("games")
            .join("com.mojang")
    })
}

pub fn adopt_legacy_xodus_keyring(data_dir: &Path) {
    let target = xodus_keyring_path(data_dir);
    if target.exists() {
        return;
    }
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let legacy = base.home_dir().join(".xodus-keyring.ron");
    if !legacy.is_file() {
        return;
    }
    let home = xodus_home_dir(data_dir);
    if std::fs::create_dir_all(&home).is_ok()
        && let Ok(bytes) = std::fs::read(&legacy)
        && std::fs::write(&target, bytes).is_ok()
    {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o600));
            let _ = std::fs::set_permissions(&home, std::fs::Permissions::from_mode(0o700));
        }
    }
}

pub fn is_xodus_authenticated(data_dir: &Path) -> bool {
    adopt_legacy_xodus_keyring(data_dir);
    let keyring = xodus_keyring_path(data_dir);
    let Ok(bytes) = std::fs::read(&keyring) else {
        return false;
    };
    let text = String::from_utf8_lossy(&bytes);
    text.contains("\"user-tokens\"") && text.contains("\"user-DA\"")
}

fn is_winegdk_installed(data_dir: &Path) -> bool {
    let dir = winegdk_dir(data_dir);
    let has_bin = dir.join("proton").is_file()
        || dir.join("files/bin-wow64/wine").is_file()
        || dir.join("files/bin/wine").is_file();
    if !has_bin {
        return false;
    }
    let marker = dir.join(".veinry-rev");
    if let Ok(rev) = std::fs::read_to_string(&marker) {
        return rev.trim() == WINEGDK_BUILD_REV;
    }
    true
}

fn is_xodus_installed(data_dir: &Path) -> bool {
    let bin = xodus_bin_path(data_dir);
    if !bin.is_file() {
        return false;
    }
    let marker = xodus_dir(data_dir).join(".veinry-rev");
    if let Ok(rev) = std::fs::read_to_string(&marker) {
        return rev.trim() == XODUS_REV;
    }
    true
}

fn is_gdk_deps_installed(data_dir: &Path) -> bool {
    let deps = gdk_deps_dir(data_dir);
    deps.join("libHttpClient.GDK.dll").is_file()
        && deps.join("XCurl.dll").is_file()
        && deps.join("cacert.pem").is_file()
}

fn is_prefix_initialized(data_dir: &Path) -> bool {
    let pfx = linux_prefix_dir(data_dir);
    pfx.join("drive_c/windows/system32").is_dir()
        && pfx.join("system.reg").is_file()
        && pfx.join("user.reg").is_file()
}

pub fn get_linux_engine_status(data_dir: &Path) -> LinuxEngineStatus {
    let supported = linux_engine_supported();
    let winegdk_installed = is_winegdk_installed(data_dir);
    let xodus_installed = is_xodus_installed(data_dir);
    let xodus_authenticated = is_xodus_authenticated(data_dir);
    let gdk_deps_installed = is_gdk_deps_installed(data_dir);
    let prefix_ready = is_prefix_initialized(data_dir);

    let mut missing = Vec::new();
    if !winegdk_installed {
        missing.push("winegdk".to_string());
    }
    if !xodus_installed {
        missing.push("xodus".to_string());
    }
    if !gdk_deps_installed {
        missing.push("gdk_deps".to_string());
    }
    if !prefix_ready {
        missing.push("wine_prefix".to_string());
    }

    let ready =
        supported && winegdk_installed && xodus_installed && gdk_deps_installed && prefix_ready;

    LinuxEngineStatus {
        supported,
        ready,
        engine_dir: linux_engine_root(data_dir).to_string_lossy().to_string(),
        winegdk_installed,
        winegdk_rev: WINEGDK_BUILD_REV.to_string(),
        xodus_installed,
        xodus_rev: XODUS_REV.to_string(),
        xodus_authenticated,
        gdk_deps_installed,
        prefix_dir: linux_prefix_dir(data_dir).to_string_lossy().to_string(),
        com_mojang_dir: linux_gdk_com_mojang_dir(data_dir)
            .to_string_lossy()
            .to_string(),
        missing_components: missing,
    }
}

pub fn sha256_file_hex(path: &Path) -> Result<String, LauncherError> {
    let mut file = std::fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

fn emit_engine_progress(
    app: Option<&tauri::AppHandle>,
    component: &str,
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
        "linux-engine-progress",
        LinuxEngineProgress {
            component: component.to_string(),
            stage: stage.to_string(),
            downloaded_bytes,
            total_bytes,
            percent,
        },
    );
}

async fn download_verified_file(
    http: &reqwest::Client,
    url: &str,
    dest_path: &Path,
    expected_sha256: Option<&str>,
    component: &str,
    app: Option<&tauri::AppHandle>,
) -> Result<(), LauncherError> {
    if let Some(expected) = expected_sha256
        && dest_path.is_file()
        && sha256_file_hex(dest_path)
            .is_ok_and(|actual| actual.eq_ignore_ascii_case(expected))
    {
        return Ok(());
    }

    if let Some(parent) = dest_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let tmp_path = dest_path.with_extension("part");
    let resp = http
        .get(url)
        .header("User-Agent", "veinry-launcher/0.1")
        .send()
        .await?;
    if !resp.status().is_success() {
        return Err(LauncherError::Runtime(format!(
            "Failed to download {component} from {url}: HTTP {}",
            resp.status()
        )));
    }
    let total_bytes = resp.content_length();
    let mut downloaded_bytes: u64 = 0;
    let mut last_emit = std::time::Instant::now();
    emit_engine_progress(app, component, "downloading", 0, total_bytes);

    let mut out = std::fs::File::create(&tmp_path)?;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk?;
        out.write_all(&bytes)?;
        downloaded_bytes += bytes.len() as u64;
        if last_emit.elapsed() >= std::time::Duration::from_millis(200) {
            emit_engine_progress(app, component, "downloading", downloaded_bytes, total_bytes);
            last_emit = std::time::Instant::now();
        }
    }
    out.flush()?;
    drop(out);

    emit_engine_progress(
        app,
        component,
        "downloading",
        downloaded_bytes,
        total_bytes.or(Some(downloaded_bytes)),
    );

    if let Some(expected) = expected_sha256 {
        emit_engine_progress(app, component, "verifying", downloaded_bytes, total_bytes);
        let actual = sha256_file_hex(&tmp_path)?;
        if !actual.eq_ignore_ascii_case(expected) {
            let _ = std::fs::remove_file(&tmp_path);
            return Err(LauncherError::ChecksumMismatch {
                expected: expected.to_string(),
                actual,
            });
        }
    }

    std::fs::rename(&tmp_path, dest_path)?;
    Ok(())
}

fn extract_tar_gz(archive: &Path, dest_dir: &Path) -> Result<(), LauncherError> {
    if dest_dir.exists() {
        std::fs::remove_dir_all(dest_dir)?;
    }
    std::fs::create_dir_all(dest_dir)?;
    let out = Command::new("tar")
        .args([
            "--no-same-owner",
            "-xzf",
            &archive.to_string_lossy(),
            "-C",
            &dest_dir.to_string_lossy(),
        ])
        .output()
        .map_err(|e| LauncherError::Runtime(format!("Failed to invoke tar: {e}")))?;
    if !out.status.success() {
        return Err(LauncherError::Runtime(format!(
            "Failed to extract {}: {}",
            archive.display(),
            String::from_utf8_lossy(&out.stderr).trim()
        )));
    }
    Ok(())
}

fn locate_proton_root(dir: &Path) -> Option<PathBuf> {
    if dir.join("proton").is_file() && dir.join("files").is_dir() {
        return Some(dir.to_path_buf());
    }
    if let Ok(rd) = std::fs::read_dir(dir) {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_dir() && p.join("proton").is_file() && p.join("files").is_dir() {
                return Some(p);
            }
        }
    }
    None
}

fn build_winegdk_command(data_dir: &Path, exe_and_args: &[String]) -> Result<Command, LauncherError> {
    let engine = winegdk_dir(data_dir);
    let proton_script = engine.join("proton");
    let wow64_wine = engine.join("files/bin-wow64/wine");
    let plain_wine = engine.join("files/bin/wine");

    let compat = linux_compat_dir(data_dir);
    let pfx = linux_prefix_dir(data_dir);
    let steamcompat = linux_steamcompat_dir(data_dir);
    std::fs::create_dir_all(&pfx)?;
    std::fs::create_dir_all(&steamcompat)?;

    let mut cmd = if proton_script.is_file() && Command::new("python3").arg("--version").output().is_ok_and(|o| o.status.success()) {
        let mut c = Command::new("python3");
        c.arg(&proton_script).arg("run");
        c.args(exe_and_args);
        c
    } else if wow64_wine.is_file() {
        let mut c = Command::new(&wow64_wine);
        c.args(exe_and_args);
        c
    } else if plain_wine.is_file() {
        let mut c = Command::new(&plain_wine);
        c.args(exe_and_args);
        c
    } else {
        return Err(LauncherError::Runtime(
            "WineGDK binary not found. Run Linux Engine Setup in Settings.".to_string(),
        ));
    };

    cmd.env("WINEPREFIX", &pfx)
        .env("WINEARCH", "win64")
        .env("PROTONPATH", &engine)
        .env("PROTON_VERB", "run")
        .env("PROTON_USE_WOW64", "1")
        .env("STEAM_COMPAT_DATA_PATH", &compat)
        .env("STEAM_COMPAT_CLIENT_INSTALL_PATH", &steamcompat)
        .env("VKD3D_CONFIG", "force_raw_va_cbv")
        .env("MICROSOFT_WINDOWSAPPRUNTIME_BOOTSTRAP_INITIALIZE_SHOWUI", "0")
        .env("MICROSOFT_WINDOWSAPPRUNTIME_BOOTSTRAP_INITIALIZE_FAILFAST", "0")
        .env("MICROSOFT_WINDOWSAPPRUNTIME_DEPLOYMENT_INITIALIZE_ONERRORSHOWUI", "0");

    Ok(cmd)
}

pub fn initialize_wine_prefix_and_prereqs(data_dir: &Path) -> Result<(), LauncherError> {
    let pfx = linux_prefix_dir(data_dir);
    std::fs::create_dir_all(&pfx)?;

    if !is_prefix_initialized(data_dir) {
        let mut boot_cmd = build_winegdk_command(data_dir, &["wineboot".to_string(), "-u".to_string()])?;
        boot_cmd
            .env_remove("DISPLAY")
            .env_remove("WAYLAND_DISPLAY")
            .env_remove("XAUTHORITY")
            .env_remove("PROTON_ENABLE_WAYLAND")
            .env("SDL_VIDEODRIVER", "dummy")
            .env("WINEDEBUG", "-all")
            .env("WINEDLLOVERRIDES", "winevulkan=;dxgi=;d3d11=;d3d12=");
        let out = boot_cmd.output().map_err(|e| {
            LauncherError::Runtime(format!("Failed to initialize WineGDK prefix: {e}"))
        })?;
        if !out.status.success() && !is_prefix_initialized(data_dir) {
            return Err(LauncherError::Runtime(format!(
                "wineboot failed while initializing Wine prefix: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            )));
        }
    }

    let prereq_marker = pfx.join(".veinry-winegdk-prereqs-v1");
    if !prereq_marker.is_file() && is_prefix_initialized(data_dir) {
        let reg_content = "\
Windows Registry Editor Version 5.00\r\n\r\n\
[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows NT\\CurrentVersion\\OEM]\r\n\
\"ConsoleMode\"=dword:00000008\r\n\r\n\
[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\GamingServices]\r\n\
\"IgnoreVersionMismatch\"=dword:00000001\r\n\r\n\
[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\\WinHttp]\r\n\
\"DefaultSecureProtocols\"=dword:00000a00\r\n\r\n\
[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\SchannelTLS\\Protocols\\TLS 1.3\\Client]\r\n\
\"DisabledByDefault\"=dword:00000001\r\n\r\n\
[HKEY_CURRENT_USER\\Environment]\r\n\
\"MICROSOFT_WINDOWSAPPRUNTIME_BOOTSTRAP_INITIALIZE_SHOWUI\"=\"0\"\r\n\
\"MICROSOFT_WINDOWSAPPRUNTIME_BOOTSTRAP_INITIALIZE_FAILFAST\"=\"0\"\r\n\
\"MICROSOFT_WINDOWSAPPRUNTIME_DEPLOYMENT_INITIALIZE_ONERRORSHOWUI\"=\"0\"\r\n";

        let reg_file = pfx.join(".veinry-prereqs.reg");
        std::fs::write(&reg_file, reg_content)?;
        let mut reg_cmd = build_winegdk_command(
            data_dir,
            &[
                "regedit".to_string(),
                "/S".to_string(),
                reg_file.to_string_lossy().to_string(),
            ],
        )?;
        reg_cmd
            .env_remove("DISPLAY")
            .env_remove("WAYLAND_DISPLAY")
            .env("SDL_VIDEODRIVER", "dummy")
            .env("WINEDEBUG", "-all");
        let _ = reg_cmd.output();
        let _ = std::fs::remove_file(&reg_file);
        let _ = std::fs::write(&prereq_marker, b"1\n");
    }

    Ok(())
}

pub async fn ensure_xodus_cli(
    http: &reqwest::Client,
    data_dir: &Path,
    app: Option<&tauri::AppHandle>,
) -> Result<PathBuf, LauncherError> {
    if is_xodus_installed(data_dir) {
        return Ok(xodus_bin_path(data_dir));
    }
    let root = linux_engine_root(data_dir);
    let cache_dir = root.join("cache");
    std::fs::create_dir_all(&cache_dir)?;

    let archive = cache_dir.join(format!("xodus-cli-{XODUS_REV}.tar.gz"));
    download_verified_file(
        http,
        XODUS_ARCHIVE_URL,
        &archive,
        Some(XODUS_ARCHIVE_SHA256),
        "xodus",
        app,
    )
    .await?;

    emit_engine_progress(app, "xodus", "extracting", 0, None);
    let target = xodus_dir(data_dir);
    let archive_clone = archive.clone();
    let target_clone = target.clone();
    tokio::task::spawn_blocking(move || -> Result<(), LauncherError> {
        extract_tar_gz(&archive_clone, &target_clone)?;
        let bin = target_clone.join("xodus-cli");
        if !bin.is_file() {
            return Err(LauncherError::Runtime(
                "Extracted Xodus archive does not contain xodus-cli.".to_string(),
            ));
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755))?;
        }
        std::fs::write(target_clone.join(".veinry-rev"), format!("{XODUS_REV}\n"))?;
        Ok(())
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("Xodus extract task failed: {e}")))??;
    let _ = std::fs::remove_file(&archive);
    Ok(xodus_bin_path(data_dir))
}

pub async fn setup_linux_engine(
    http: &reqwest::Client,
    data_dir: &Path,
    app: Option<&tauri::AppHandle>,
) -> Result<LinuxEngineStatus, LauncherError> {
    if !linux_engine_supported() {
        return Err(LauncherError::Runtime(
            "Linux WineGDK engine is only supported on Linux x86_64.".to_string(),
        ));
    }

    let root = linux_engine_root(data_dir);
    let cache_dir = root.join("cache");
    std::fs::create_dir_all(&cache_dir)?;

    // 1. WineGDK prebuilt engine
    if !is_winegdk_installed(data_dir) {
        let archive = cache_dir.join(format!("GDK-Proton-xuser-{WINEGDK_BUILD_REV}.tar.gz"));
        download_verified_file(
            http,
            WINEGDK_ARCHIVE_URL,
            &archive,
            Some(WINEGDK_ARCHIVE_SHA256),
            "winegdk",
            app,
        )
        .await?;

        emit_engine_progress(app, "winegdk", "extracting", 0, None);
        let staging = root.join(".winegdk-staging");
        let target = winegdk_dir(data_dir);
        let archive_clone = archive.clone();
        let staging_clone = staging.clone();
        let target_clone = target.clone();
        tokio::task::spawn_blocking(move || -> Result<(), LauncherError> {
            extract_tar_gz(&archive_clone, &staging_clone)?;
            let found_root = locate_proton_root(&staging_clone).ok_or_else(|| {
                LauncherError::Runtime(
                    "Extracted WineGDK archive does not contain a Proton tree.".to_string(),
                )
            })?;
            if target_clone.exists() {
                std::fs::remove_dir_all(&target_clone)?;
            }
            if found_root == staging_clone {
                std::fs::rename(&staging_clone, &target_clone)?;
            } else {
                std::fs::rename(&found_root, &target_clone)?;
                let _ = std::fs::remove_dir_all(&staging_clone);
            }
            std::fs::write(target_clone.join(".veinry-rev"), format!("{WINEGDK_BUILD_REV}\n"))?;
            Ok(())
        })
        .await
        .map_err(|e| LauncherError::Runtime(format!("WineGDK extract task failed: {e}")))??;
        let _ = std::fs::remove_file(&archive);
    }

    // 2. Xodus CLI
    ensure_xodus_cli(http, data_dir, app).await?;

    // 3. GDK Xbox-Live OSS DLLs + CA bundle
    if !is_gdk_deps_installed(data_dir) {
        let deps = gdk_deps_dir(data_dir);
        std::fs::create_dir_all(&deps)?;
        download_verified_file(
            http,
            &format!("{GDK_DEPS_URL}/libHttpClient.GDK.dll"),
            &deps.join("libHttpClient.GDK.dll"),
            Some(LIBHTTPCLIENT_GDK_SHA256),
            "gdk_deps",
            app,
        )
        .await?;
        download_verified_file(
            http,
            &format!("{GDK_DEPS_URL}/XCurl.dll"),
            &deps.join("XCurl.dll"),
            Some(XCURL_DLL_SHA256),
            "gdk_deps",
            app,
        )
        .await?;
        download_verified_file(
            http,
            CACERT_URL,
            &deps.join("cacert.pem"),
            None,
            "gdk_deps",
            app,
        )
        .await?;
    }

    // 4. Wine prefix initialization + registry prereqs
    emit_engine_progress(app, "wine_prefix", "initializing", 0, None);
    let data_dir_clone = data_dir.to_path_buf();
    tokio::task::spawn_blocking(move || initialize_wine_prefix_and_prereqs(&data_dir_clone))
        .await
        .map_err(|e| LauncherError::Runtime(format!("Wine prefix task failed: {e}")))??;

    emit_engine_progress(app, "complete", "ready", 1, Some(1));
    Ok(get_linux_engine_status(data_dir))
}

fn configure_xodus_env(cmd: &mut Command, data_dir: &Path) -> Result<(), LauncherError> {
    let home = xodus_home_dir(data_dir);
    std::fs::create_dir_all(&home)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&home, std::fs::Permissions::from_mode(0o700));
    }
    adopt_legacy_xodus_keyring(data_dir);
    cmd.env("HOME", &home)
        .env("XDG_DATA_HOME", home.join(".local/share"))
        .env("XDG_CACHE_HOME", home.join(".cache"))
        .env("XDG_STATE_HOME", home.join(".local/state"));
    Ok(())
}

pub const MSA_XBL_CLIENT_ID: &str = "0000000040159362";

#[derive(serde::Deserialize, Clone)]
pub struct XodusXblTicketResponse {
    pub user_token: String,
    #[serde(default)]
    pub device_rps: String,
}

pub async fn fetch_xodus_xbl_tickets(
    data_dir: &Path,
) -> Result<XodusXblTicketResponse, LauncherError> {
    let bin = xodus_bin_path(data_dir);
    if !bin.is_file() {
        return Err(LauncherError::Runtime(
            "Xodus CLI is not installed yet.".to_string(),
        ));
    }
    let data_dir_clone = data_dir.to_path_buf();
    tokio::task::spawn_blocking(move || -> Result<XodusXblTicketResponse, LauncherError> {
        let mut cmd = Command::new(&bin);
        cmd.args(["xbl-ticket", "--client-id", MSA_XBL_CLIENT_ID]);
        configure_xodus_env(&mut cmd, &data_dir_clone)?;
        let out = cmd.output().map_err(|e| {
            LauncherError::Runtime(format!("Failed to execute xodus-cli xbl-ticket: {e}"))
        })?;
        if !out.status.success() {
            let detail = String::from_utf8_lossy(&out.stderr).trim().to_string();
            return Err(LauncherError::XboxAuth(format!(
                "Failed to fetch Xbox Live ticket from Xodus: {detail}"
            )));
        }
        let parsed: XodusXblTicketResponse = serde_json::from_slice(&out.stdout).map_err(|e| {
            LauncherError::XboxAuth(format!("Invalid xodus-cli xbl-ticket JSON: {e}"))
        })?;
        if parsed.user_token.trim().is_empty() {
            return Err(LauncherError::XboxAuth(
                "xodus-cli xbl-ticket returned an empty user token.".to_string(),
            ));
        }
        Ok(parsed)
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("xbl-ticket task failed: {e}")))?
}

pub async fn fetch_xodus_xbl_ticket(data_dir: &Path) -> Result<String, LauncherError> {
    Ok(fetch_xodus_xbl_tickets(data_dir).await?.user_token)
}

pub async fn refresh_xodus_xbox_account(
    http: &reqwest::Client,
    db: &LauncherDb,
    data_dir: &Path,
) -> Result<XboxAccount, LauncherError> {
    let user_token = fetch_xodus_xbl_ticket(data_dir).await?;
    xbox_auth::exchange_ms_token_for_xbox_account(http, db, &user_token, Some("xodus-xbl"), "t=").await
}

pub fn logout_xodus(data_dir: &Path) {
    let bin = xodus_bin_path(data_dir);
    let home = xodus_home_dir(data_dir);
    if bin.is_file() && xodus_keyring_path(data_dir).is_file() {
        let mut cmd = Command::new(&bin);
        cmd.arg("logout");
        if configure_xodus_env(&mut cmd, data_dir).is_ok() {
            let _ = cmd.output();
        }
    }
    let _ = std::fs::remove_file(super::linux_preauth::preauth_device_json_path(data_dir));
    for sub in [
        home.join(".local/share/xodus-cli"),
        home.join(".cache/xodus-cli"),
        home.join(".local/state/xodus-cli"),
    ] {
        let _ = std::fs::remove_dir_all(sub);
    }
}

pub async fn start_xodus_login(
    http: &reqwest::Client,
    db: &LauncherDb,
    data_dir: &Path,
) -> Result<LinuxEngineStatus, LauncherError> {
    if !linux_engine_supported() {
        return Err(LauncherError::Runtime(
            "Microsoft sign-in via Xodus is only supported on Linux x86_64.".to_string(),
        ));
    }
    let bin = ensure_xodus_cli(http, data_dir, None).await?;

    let data_dir_clone = data_dir.to_path_buf();
    tokio::task::spawn_blocking(move || -> Result<(), LauncherError> {
        let home = xodus_home_dir(&data_dir_clone);
        for sub in [
            home.join(".local/share/xodus-cli"),
            home.join(".cache/xodus-cli"),
            home.join(".local/state/xodus-cli"),
        ] {
            let _ = std::fs::remove_dir_all(sub);
        }

        let mut cmd = Command::new(&bin);
        cmd.arg("login");
        configure_xodus_env(&mut cmd, &data_dir_clone)?;
        let out = cmd.output().map_err(|e| {
            LauncherError::Runtime(format!("Failed to launch xodus-cli login: {e}"))
        })?;

        if !is_xodus_authenticated(&data_dir_clone) {
            let combined = format!(
                "{}\n{}",
                String::from_utf8_lossy(&out.stdout),
                String::from_utf8_lossy(&out.stderr)
            );
            let msg = combined
                .lines()
                .rev()
                .map(str::trim)
                .find(|l| !l.is_empty())
                .unwrap_or("Microsoft sign-in window was closed before completing login.");
            return Err(LauncherError::XboxAuth(format!(
                "Microsoft sign-in did not complete: {msg}"
            )));
        }

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let kr = xodus_keyring_path(&data_dir_clone);
            if kr.is_file() {
                let _ = std::fs::set_permissions(&kr, std::fs::Permissions::from_mode(0o600));
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("Xodus login task failed: {e}")))??;

    // Fetch Xbox Live profile (Gamertag + XUID + entitlement) from the same Xodus session
    let _ = refresh_xodus_xbox_account(http, db, data_dir).await?;

    Ok(get_linux_engine_status(data_dir))
}

pub fn install_gdk_deps_to_game_dir(game_dir: &Path, data_dir: &Path) -> Result<(), LauncherError> {
    let deps = gdk_deps_dir(data_dir);
    let cacert = deps.join("cacert.pem");
    if cacert.is_file() {
        for base in [Some(game_dir), game_dir.parent()].into_iter().flatten() {
            let crt = base.join("etc/ssl/certs/ca-bundle.crt");
            if let Some(parent) = crt.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            let _ = std::fs::copy(&cacert, &crt);
        }
        let _ = std::fs::copy(&cacert, game_dir.join("cacert.pem"));
    }

    for dll in ["libHttpClient.GDK.dll", "XCurl.dll"] {
        let src = deps.join(dll);
        if !src.is_file() {
            continue;
        }
        let dst = game_dir.join(dll);
        let bak = game_dir.join(format!("{dll}.bol-orig"));
        if dst.is_file() && !bak.is_file() {
            let _ = std::fs::copy(&dst, &bak);
        }
        std::fs::copy(&src, &dst)?;
    }

    Ok(())
}

fn find_game_root_under(dir: &Path) -> Option<PathBuf> {
    if dir.join("Minecraft.Windows.exe").is_file() {
        return Some(dir.to_path_buf());
    }
    if let Ok(rd) = std::fs::read_dir(dir) {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_dir() && let Some(found) = find_game_root_under(&p) {
                return Some(found);
            }
        }
    }
    None
}

fn dir_size_bytes_recursive(path: &Path) -> u64 {
    let Ok(rd) = std::fs::read_dir(path) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in rd.flatten() {
        let p = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_dir() {
                total = total.saturating_add(dir_size_bytes_recursive(&p));
            } else if meta.is_file() {
                total = total.saturating_add(meta.len());
            }
        }
    }
    total
}

async fn probe_msixvc_content_length(http: &reqwest::Client, urls: &[String]) -> Option<u64> {
    for url in urls {
        if let Ok(resp) = http
            .head(url)
            .header("User-Agent", "veinry-launcher/0.1")
            .timeout(std::time::Duration::from_secs(6))
            .send()
            .await
            && resp.status().is_success()
            && let Some(len) = resp.content_length()
            && len > 0
        {
            return Some(len);
        }
    }
    None
}

pub async fn download_linux_gdk_msixvc(
    http: &reqwest::Client,
    db: &LauncherDb,
    data_dir: &Path,
    versions_cache_dir: &Path,
    clean_version: &str,
    is_preview_channel: bool,
    urls: Vec<String>,
    app: Option<&tauri::AppHandle>,
) -> Result<BedrockInstallation, LauncherError> {
    if !linux_engine_supported() {
        return Err(LauncherError::Runtime(
            "Linux WineGDK downloads are only supported on Linux x86_64.".to_string(),
        ));
    }
    let bin = xodus_bin_path(data_dir);
    if !bin.is_file() {
        return Err(LauncherError::Runtime(
            "Xodus CLI is not installed. Run Linux Engine Setup in Settings first.".to_string(),
        ));
    }
    if !is_xodus_authenticated(data_dir) {
        return Err(LauncherError::XboxAuth(
            "Sign in with your Microsoft account before downloading Bedrock."
                .to_string(),
        ));
    }

    let channel_str = if is_preview_channel {
        "preview"
    } else {
        "release"
    };
    let dest_dir = versions_cache_dir.join(format!("linux-gdk-{channel_str}-{clean_version}"));
    std::fs::create_dir_all(&dest_dir)?;

    let pkg_len = probe_msixvc_content_length(http, &urls).await;
    // xodus-cli streaming keeps ~8% encrypted segment cache alongside unpacked files
    let estimated_total = pkg_len.map(|len| len.saturating_mul(108) / 100);

    emit_download_progress(app, clean_version, channel_str, "downloading", 0, estimated_total);

    let done_flag = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let done_clone = done_flag.clone();
    let app_clone = app.cloned();
    let dest_watch = dest_dir.clone();
    let ver_watch = clean_version.to_string();
    let chan_watch = channel_str.to_string();

    let watcher = std::thread::spawn(move || {
        let mut last_bytes = 0u64;
        while !done_clone.load(std::sync::atomic::Ordering::Relaxed) {
            std::thread::sleep(std::time::Duration::from_millis(300));
            if done_clone.load(std::sync::atomic::Ordering::Relaxed) {
                break;
            }
            let current = dir_size_bytes_recursive(&dest_watch);
            if current != last_bytes && current > 0 {
                last_bytes = current;
                let capped_total = estimated_total.map(|t| t.max(current + 1));
                emit_download_progress(
                    app_clone.as_ref(),
                    &ver_watch,
                    &chan_watch,
                    "downloading",
                    current,
                    capped_total,
                );
            }
        }
    });

    let data_dir_clone = data_dir.to_path_buf();
    let dest_dir_clone = dest_dir.clone();
    let urls_clone = urls.clone();
    let clean_ver_owned = clean_version.to_string();

    let stream_res = tokio::task::spawn_blocking(move || -> Result<PathBuf, LauncherError> {
        let mut last_err = String::from("No CDN mirror succeeded.");
        for url in &urls_clone {
            let mut cmd = Command::new(&bin);
            cmd.args([
                "streaming",
                url,
                &dest_dir_clone.to_string_lossy(),
            ]);
            configure_xodus_env(&mut cmd, &data_dir_clone)?;
            cmd.env("TERM", "xterm-256color");

            let out = cmd.output().map_err(|e| {
                LauncherError::Runtime(format!("Failed to execute xodus-cli streaming: {e}"))
            })?;

            if let Some(root) = find_game_root_under(&dest_dir_clone)
                && dest_dir_clone.join(".xodus-streaming.msixvc").is_file()
            {
                return Ok(root);
            }

            let combined = format!(
                "{}\n{}",
                String::from_utf8_lossy(&out.stdout),
                String::from_utf8_lossy(&out.stderr)
            );
            let lower = combined.to_ascii_lowercase();
            if lower.contains("not entitled")
                || lower.contains("package was not found")
                || lower.contains("is it owned by the user")
            {
                return Err(LauncherError::XboxAuth(
                    "Your linked Microsoft account does not own Minecraft: Bedrock Edition."
                        .to_string(),
                ));
            }
            if lower.contains("device group is full") {
                return Err(LauncherError::XboxAuth(
                    "Microsoft Store device limit reached (10 devices). Manage devices at account.microsoft.com/devices/content."
                        .to_string(),
                ));
            }

            let summary = combined
                .lines()
                .rev()
                .map(str::trim)
                .find(|l| !l.is_empty() && !l.starts_with("note:"))
                .unwrap_or("xodus-cli streaming did not produce Minecraft.Windows.exe")
                .to_string();
            last_err = summary;
        }
        Err(LauncherError::Runtime(format!(
            "Failed to download Bedrock {clean_ver_owned} via Xodus: {last_err}"
        )))
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("Xodus download task failed: {e}")));

    done_flag.store(true, std::sync::atomic::Ordering::Relaxed);
    let _ = watcher.join();

    let game_root = stream_res??;

    emit_download_progress(app, clean_version, channel_str, "copying", 0, None);
    let _ = install_gdk_deps_to_game_dir(&game_root, data_dir);

    let raw_version =
        read_version_from_install_dir(&game_root).unwrap_or_else(|| clean_version.to_string());
    let exe_path = game_root.join("Minecraft.Windows.exe");
    let id = format!("dl-linux-{channel_str}-{clean_version}");
    let label = if is_preview_channel {
        format!("Minecraft Preview {clean_version} (WineGDK)")
    } else {
        format!("Minecraft Bedrock {clean_version} (WineGDK)")
    };
    let com_mojang = linux_gdk_com_mojang_dir(data_dir)
        .to_string_lossy()
        .to_string();

    db.upsert_bedrock_version(
        &id,
        clean_version,
        &raw_version,
        &label,
        BedrockRuntimeKind::LinuxWineGdk,
        &game_root.to_string_lossy(),
        Some(&exe_path.to_string_lossy()),
        Some(&com_mojang),
        false,
        "downloaded",
    )
}

pub fn scan_linux_bedrock_versions(
    db: &LauncherDb,
    data_dir: Option<&Path>,
    keep_ids: &mut Vec<String>,
) -> Result<(), LauncherError> {
    #[cfg(target_os = "linux")]
    {
        if let Some(d_dir) = data_dir {
            let com_mojang = linux_gdk_com_mojang_dir(d_dir)
                .to_string_lossy()
                .to_string();

            let mut scan_roots = vec![(d_dir.join("versions"), false, "linux_winegdk")];
            if let Some(base) = BaseDirs::new() {
                let bol_games = base.data_local_dir().join("bedrock-on-linux/games");
                if bol_games.is_dir() {
                    scan_roots.push((bol_games, true, "system_linux_winegdk"));
                }
            }

            for (root_dir, is_system, source) in scan_roots {
                if !root_dir.is_dir() {
                    continue;
                }
                if let Ok(rd) = std::fs::read_dir(&root_dir) {
                    for entry in rd.flatten() {
                        let p = entry.path();
                        if !p.is_dir() {
                            continue;
                        }
                        let Some(game_root) = find_game_root_under(&p) else {
                            continue;
                        };
                        let exe = game_root.join("Minecraft.Windows.exe");
                        let is_gdk_or_uwp = game_root.join("MicrosoftGame.Config").is_file()
                            || game_root.join("AppxManifest.xml").is_file()
                            || game_root.join("appxmanifest.xml").is_file()
                            || game_root.join(".xodus-streaming.msixvc").is_file();
                        if !is_gdk_or_uwp {
                            continue;
                        }
                        let raw_version = read_version_from_install_dir(&game_root)
                            .unwrap_or_else(|| "1.26.0.0".to_string());
                        let is_preview = p
                            .to_string_lossy()
                            .to_ascii_lowercase()
                            .contains("preview");
                        let norm_version = if is_preview {
                            normalize_preview_bedrock_version(&raw_version)
                        } else {
                            normalize_windows_bedrock_version(&raw_version)
                        };
                        let id = if is_system {
                            format!(
                                "sys-winegdk-{}-{}",
                                if is_preview { "preview" } else { "release" },
                                norm_version
                            )
                        } else {
                            format!(
                                "dl-linux-{}-{}",
                                if is_preview { "preview" } else { "release" },
                                norm_version
                            )
                        };
                        let resolved_source = if is_system { source } else { "downloaded" };
                        let label = if is_preview {
                            format!("Minecraft Preview {norm_version} (WineGDK)")
                        } else {
                            format!("Minecraft Bedrock {norm_version} (WineGDK)")
                        };
                        db.upsert_bedrock_version(
                            &id,
                            &norm_version,
                            &raw_version,
                            &label,
                            BedrockRuntimeKind::LinuxWineGdk,
                            &game_root.to_string_lossy(),
                            Some(&exe.to_string_lossy()),
                            Some(&com_mojang),
                            is_system,
                            resolved_source,
                        )?;
                        keep_ids.push(id);
                    }
                }
            }
        }

        if let Ok(path_check) = Command::new("which").arg("mcpelauncher-client").output()
            && path_check.status.success()
        {
            let bin = String::from_utf8_lossy(&path_check.stdout)
                .trim()
                .to_string();
            let id = "sys-linux-mcpelauncher".to_string();
            let com_mojang =
                default_mcpelauncher_com_mojang_dir().map(|p| p.to_string_lossy().to_string());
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
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (db, data_dir, keep_ids);
    }

    Ok(())
}

pub fn exe_is_encrypted(exe: &Path) -> bool {
    let Ok(mut file) = std::fs::File::open(exe) else {
        return false;
    };
    let mut header = [0u8; 2];
    if file.read_exact(&mut header).is_err() {
        return false;
    }
    &header != b"MZ"
}

fn shell_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

fn ensure_cryptbase_in_prefix(data_dir: &Path) {
    let engine_cryptbase = winegdk_dir(data_dir).join("files/lib/wine/x86_64-windows/cryptbase.dll");
    let sys32 = linux_prefix_dir(data_dir).join("drive_c/windows/system32");
    let dst = sys32.join("cryptbase.dll");
    if engine_cryptbase.is_file() && sys32.is_dir() && !dst.is_file() {
        let _ = std::fs::copy(&engine_cryptbase, &dst);
    }
}

fn detect_active_refresh_hz() -> Option<f64> {
    let out = Command::new("xrandr").arg("--query").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut best: Option<f64> = None;
    for line in text.lines() {
        for token in line.split_whitespace() {
            if !token.contains('*') {
                continue;
            }
            let num_str: String = token
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == '.')
                .collect();
            if let Ok(hz) = num_str.parse::<f64>()
                && hz >= 30.0
                && hz <= 1000.0
            {
                best = Some(best.map_or(hz, |b| b.max(hz)));
            }
        }
    }
    best
}

fn paced_vkd3d_frame_rate(has_wayland: bool) -> Option<String> {
    if !has_wayland {
        return None;
    }
    let hz = detect_active_refresh_hz()?;
    let paced = ((hz * 0.998) * 100.0).floor() / 100.0;
    if paced >= 30.0 {
        Some(format!("{paced:.2}"))
    } else {
        None
    }
}

fn ensure_linux_launch_registry_prereqs(
    data_dir: &Path,
    has_gameinput: bool,
    xodus_authed: bool,
    vkd3d_frame_rate: Option<&str>,
) {
    let pfx = linux_prefix_dir(data_dir);
    let mut reg = super::linux_gameinput::build_gameinput_and_hidraw_reg_entries(has_gameinput);
    if xodus_authed {
        reg.push_str(
            "[HKEY_LOCAL_MACHINE\\Software\\Wine\\WineGDK]\r\n\
             \"RefreshToken\"=\"xodus-xbl\"\r\n\r\n",
        );
    } else {
        reg.push_str(
            "[HKEY_LOCAL_MACHINE\\Software\\Wine\\WineGDK]\r\n\
             \"RefreshToken\"=-\r\n\r\n",
        );
    }

    if let Some(fps) = vkd3d_frame_rate {
        reg.push_str(&format!(
            "[HKEY_CURRENT_USER\\Environment]\r\n\
             \"VKD3D_FRAME_RATE\"=\"{fps}\"\r\n\r\n"
        ));
    } else {
        reg.push_str(
            "[HKEY_CURRENT_USER\\Environment]\r\n\
             \"VKD3D_FRAME_RATE\"=-\r\n\r\n",
        );
    }

    let stamp_path = pfx.join(".veinry-launch-reg-v3.stamp");
    let reg_hash = hex::encode(Sha256::digest(reg.as_bytes()));
    if std::fs::read_to_string(&stamp_path)
        .is_ok_and(|s| s.trim() == reg_hash)
    {
        return;
    }

    let reg_file = pfx.join(".veinry-launch-prereqs.reg");
    if std::fs::write(&reg_file, &reg).is_ok()
        && let Ok(mut reg_cmd) = build_winegdk_command(
            data_dir,
            &[
                "regedit".to_string(),
                "/S".to_string(),
                reg_file.to_string_lossy().to_string(),
            ],
        )
    {
        reg_cmd
            .env_remove("DISPLAY")
            .env_remove("WAYLAND_DISPLAY")
            .env("SDL_VIDEODRIVER", "dummy")
            .env("WINEDEBUG", "-all");
        if reg_cmd.output().is_ok_and(|o| o.status.success()) {
            let _ = std::fs::write(&stamp_path, format!("{reg_hash}\n"));
        }
    }
    let _ = std::fs::remove_file(&reg_file);
}

pub fn launch_linux_runtime(
    version: &BedrockInstallation,
    exec: &str,
    data_dir: Option<&Path>,
    profile_id: &str,
    instance_name: &str,
    enabled_pack_count: usize,
    synced_packs: usize,
    on_game_launch: &str,
    app: Option<&tauri::AppHandle>,
    discord_rpc: Option<&DiscordRpcManager>,
) -> Result<LaunchProfileResult, LauncherError> {
    if version.runtime_kind == BedrockRuntimeKind::LinuxMcpelauncher {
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
        return Ok(LaunchProfileResult {
            profile_id: profile_id.to_string(),
            version_used: version.version.clone(),
            runtime_kind: version.runtime_kind,
            launched_command: exec.to_string(),
            pid: Some(pid),
            synced_packs,
        });
    }

    let d_dir = data_dir.ok_or_else(|| {
        LauncherError::Runtime("Launcher data directory unavailable for WineGDK.".to_string())
    })?;
    if !is_winegdk_installed(d_dir) {
        return Err(LauncherError::Runtime(
            "Linux WineGDK engine is not installed. Run Linux Engine Setup in Settings first."
                .to_string(),
        ));
    }
    initialize_wine_prefix_and_prereqs(d_dir)?;

    let install_dir = PathBuf::from(&version.install_dir);
    let exe_path = install_dir.join("Minecraft.Windows.exe");
    if !exe_path.is_file() {
        return Err(LauncherError::Runtime(format!(
            "Bedrock executable not found at {}",
            exe_path.display()
        )));
    }

    let _ = install_gdk_deps_to_game_dir(&install_dir, d_dir);

    let pfx = linux_prefix_dir(d_dir);
    let has_wayland = std::env::var_os("WAYLAND_DISPLAY").is_some();
    let vkd3d_frame_rate = paced_vkd3d_frame_rate(has_wayland);
    ensure_cryptbase_in_prefix(d_dir);
    let has_gameinput = super::linux_gameinput::install_gameinput_from_msi(&pfx, &install_dir)
        .unwrap_or(false);
    let xodus_authed = is_xodus_authenticated(d_dir);
    ensure_linux_launch_registry_prereqs(
        d_dir,
        has_gameinput,
        xodus_authed,
        vkd3d_frame_rate.as_deref(),
    );

    let graphics_cache = linux_engine_root(d_dir).join("graphics-cache");
    let _ = std::fs::create_dir_all(&graphics_cache);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&graphics_cache, std::fs::Permissions::from_mode(0o700));
    }

    let preauth_file = super::linux_preauth::preauth_device_json_path(d_dir);
    let preauth_win_path = preauth_file.is_file().then(|| {
        format!(
            "Z:{}",
            preauth_file.to_string_lossy().replace('/', "\\")
        )
    });

    let mut overrides = vec![
        "cryptbase=n,b",
        "vrclient=",
        "vrclient_x64=",
        "openvr_api=",
        "wineopenxr=",
        "amd_ags_x64=",
    ];
    if has_gameinput {
        overrides.push("gameinput=d");
    }
    let dll_overrides = overrides.join(";");

    let (mut cmd, launched_cmd_desc) = if exe_is_encrypted(&exe_path) {
        let bin = xodus_bin_path(d_dir);
        if !bin.is_file() {
            return Err(LauncherError::Runtime(
                "Xodus CLI is required to launch encrypted Microsoft Store builds.".to_string(),
            ));
        }
        if !is_xodus_authenticated(d_dir) {
            return Err(LauncherError::XboxAuth(
                "Microsoft Store (Xodus) sign-in is required to decrypt and launch this build."
                    .to_string(),
            ));
        }
        if !install_dir.join(".xodus-streaming.msixvc").is_file() {
            return Err(LauncherError::Runtime(format!(
                "Encrypted package cache (.xodus-streaming.msixvc) is missing from {}. Re-download this version.",
                install_dir.display()
            )));
        }

        let run_dir = linux_engine_root(d_dir).join("run");
        std::fs::create_dir_all(&run_dir)?;
        let wrapper_path = run_dir.join("xodus-launch-wrapper.sh");

        let engine = winegdk_dir(d_dir);
        let proton_script = engine.join("proton");
        let wow64_wine = engine.join("files/bin-wow64/wine");
        let plain_wine = engine.join("files/bin/wine");

        let runner_exec = if proton_script.is_file()
            && Command::new("python3")
                .arg("--version")
                .output()
                .is_ok_and(|o| o.status.success())
        {
            format!(
                "exec python3 {} run \"$NT_TARGET\"",
                shell_quote(&proton_script.to_string_lossy())
            )
        } else if wow64_wine.is_file() {
            format!(
                "exec {} \"$NT_TARGET\"",
                shell_quote(&wow64_wine.to_string_lossy())
            )
        } else {
            format!(
                "exec {} \"$NT_TARGET\"",
                shell_quote(&plain_wine.to_string_lossy())
            )
        };

        let real_home = BaseDirs::new()
            .map(|b| b.home_dir().to_string_lossy().to_string())
            .unwrap_or_else(|| "/tmp".to_string());
        let wrapper_script = format!(
            "#!/bin/sh\n\
             set -e\n\
             STAGE_DIR=\"${{XDG_RUNTIME_DIR:-/dev/shm}}/veinry-stage\"\n\
             mkdir -p \"$STAGE_DIR\"\n\
             chmod 700 \"$STAGE_DIR\"\n\
             NT_TARGET=\"$1\"\n\
             NEW_MAP=\"\"\n\
             IFS='|'\n\
             for entry in $WINE_DLL_FILE_MAP; do\n\
               fd=\"${{entry%%:*}}\"\n\
               mapped=\"${{entry#*:}}\"\n\
               case \"$fd\" in\n\
                 ''|*[!0-9]*) ;;\n\
                 *)\n\
                   tmp=$(mktemp \"$STAGE_DIR/mc-XXXXXX\")\n\
                   chmod 600 \"$tmp\"\n\
                   cat \"/proc/self/fd/$fd\" > \"$tmp\"\n\
                   if command -v python3 >/dev/null 2>&1; then\n\
                     python3 -c \"import struct,sys; f=open(sys.argv[1],'r+b'); h=f.read(1024); e=struct.unpack_from('<I',h,0x3c)[0] if h[:2]==b'MZ' else -1; opt=e+24 if e>0 and h[e:e+4]==b'PE\\x00\\x00' else -1; (f.seek(opt+72), f.write(struct.pack('<Q',0x1000000))) if opt>0 and struct.unpack_from('<H',h,opt)[0]==0x20b and struct.unpack_from('<Q',h,opt+72)[0]<0x1000000 else None\" \"$tmp\" || true\n\
                   fi\n\
                   if [ -n \"$NEW_MAP\" ]; then NEW_MAP=\"$NEW_MAP|\"; fi\n\
                   NEW_MAP=\"${{NEW_MAP}}${{tmp}}:${{mapped}}\"\n\
                   ;;\n\
               esac\n\
             done\n\
             unset IFS\n\
             if [ -n \"$NEW_MAP\" ]; then\n\
               export WINE_DLL_FILE_MAP=\"$NEW_MAP\"\n\
             fi\n\
             export HOME={}\n\
             unset XDG_DATA_HOME XDG_CACHE_HOME XDG_STATE_HOME\n\
             {}\n",
            shell_quote(&real_home),
            runner_exec
        );
        std::fs::write(&wrapper_path, wrapper_script)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&wrapper_path, std::fs::Permissions::from_mode(0o755))?;
        }

        let compat = linux_compat_dir(d_dir);
        let steamcompat = linux_steamcompat_dir(d_dir);
        std::fs::create_dir_all(&pfx)?;
        std::fs::create_dir_all(&steamcompat)?;

        let mut c = Command::new(&bin);
        c.args([
            "run",
            &install_dir.to_string_lossy(),
            &wrapper_path.to_string_lossy(),
        ]);
        configure_xodus_env(&mut c, d_dir)?;
        c.env("WINEPREFIX", &pfx)
            .env("WINEARCH", "win64")
            .env("PROTONPATH", &engine)
            .env("PROTON_VERB", "run")
            .env("PROTON_USE_WOW64", "1")
            .env("PROTON_ENABLE_WAYLAND", "0")
            .env("PROTON_PREFER_SDL", "1")
            .env("PROTON_LOG", "0")
            .env("WINEFSYNC", "1")
            .env("STEAM_COMPAT_DATA_PATH", &compat)
            .env("STEAM_COMPAT_CLIENT_INSTALL_PATH", &steamcompat)
            .env("VKD3D_CONFIG", "force_raw_va_cbv")
            .env("VKD3D_DEBUG", "none")
            .env("VKD3D_SHADER_CACHE_PATH", &graphics_cache)
            .env("DXVK_SHADER_CACHE_PATH", &graphics_cache)
            .env("WINEDLLOVERRIDES", &dll_overrides)
            .env("WINEDEBUG", "-all")
            .env("MICROSOFT_WINDOWSAPPRUNTIME_BOOTSTRAP_INITIALIZE_SHOWUI", "0")
            .env("MICROSOFT_WINDOWSAPPRUNTIME_BOOTSTRAP_INITIALIZE_FAILFAST", "0")
            .env("MICROSOFT_WINDOWSAPPRUNTIME_DEPLOYMENT_INITIALIZE_ONERRORSHOWUI", "0");
        if has_wayland {
            c.env("WINE_DISABLE_VULKAN_OPWR", "1");
        }
        if let Some(ref preauth) = preauth_win_path {
            c.env("WINEGDK_PREAUTH_DEVICE", preauth);
        }

        (
            c,
            format!(
                "xodus-cli run {} {}",
                install_dir.display(),
                wrapper_path.display()
            ),
        )
    } else {
        let mut c = build_winegdk_command(d_dir, &[exe_path.to_string_lossy().to_string()])?;
        c.env("PROTON_ENABLE_WAYLAND", "0")
            .env("PROTON_PREFER_SDL", "1")
            .env("PROTON_LOG", "0")
            .env("WINEFSYNC", "1")
            .env("VKD3D_DEBUG", "none")
            .env("VKD3D_SHADER_CACHE_PATH", &graphics_cache)
            .env("DXVK_SHADER_CACHE_PATH", &graphics_cache)
            .env("WINEDLLOVERRIDES", &dll_overrides)
            .env("WINEDEBUG", "-all");
        if has_wayland {
            c.env("WINE_DISABLE_VULKAN_OPWR", "1");
        }
        if let Some(ref preauth) = preauth_win_path {
            c.env("WINEGDK_PREAUTH_DEVICE", preauth);
        }
        (c, format!("WineGDK {}", exe_path.display()))
    };

    cmd.current_dir(&install_dir)
        .stdin(Stdio::null());

    let mut child = cmd.spawn().map_err(|e| {
        LauncherError::Runtime(format!("Failed to launch Bedrock via WineGDK: {e}"))
    })?;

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
        launched_command: launched_cmd_desc,
        pid: Some(pid),
        synced_packs,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_linux_engine_paths_and_status_when_empty() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let status = get_linux_engine_status(tmp.path());
        assert!(!status.ready);
        assert!(!status.winegdk_installed);
        assert!(!status.xodus_installed);
        assert!(!status.gdk_deps_installed);
        assert!(status.missing_components.contains(&"winegdk".to_string()));
        assert!(status.missing_components.contains(&"xodus".to_string()));
        assert!(status.com_mojang_dir.contains("com.mojang"));
    }

    #[test]
    fn detects_xodus_authentication_from_keyring_entries() {
        let tmp = tempfile::tempdir().expect("tempdir");
        assert!(!is_xodus_authenticated(tmp.path()));

        let home = xodus_home_dir(tmp.path());
        std::fs::create_dir_all(&home).unwrap();
        std::fs::write(
            xodus_keyring_path(tmp.path()),
            "{\"dev_license\": \"x\", \"device-tokens\": \"y\"}",
        )
        .unwrap();
        assert!(!is_xodus_authenticated(tmp.path()));

        std::fs::write(
            xodus_keyring_path(tmp.path()),
            "{\"user-tokens\": \"a\", \"user-DA\": \"b\"}",
        )
        .unwrap();
        assert!(is_xodus_authenticated(tmp.path()));
    }

    #[test]
    fn verifies_sha256_file_helper_and_exe_encryption_detection() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let p = tmp.path().join("sample.bin");
        std::fs::write(&p, b"hello").unwrap();
        assert_eq!(
            sha256_file_hex(&p).unwrap(),
            "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
        );
        assert!(exe_is_encrypted(&p));

        let plain = tmp.path().join("Minecraft.Windows.exe");
        std::fs::write(&plain, b"MZ\x90\x00").unwrap();
        assert!(!exe_is_encrypted(&plain));
    }

    #[test]
    fn resolves_linux_gdk_user_worlds_dir_when_present() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let user_cm = linux_prefix_dir(tmp.path())
            .join("drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/12345/games/com.mojang");
        std::fs::create_dir_all(user_cm.join("minecraftpe")).unwrap();
        assert_eq!(
            linux_gdk_user_worlds_com_mojang_dir(tmp.path()),
            Some(user_cm)
        );
    }

    #[test]
    fn prefers_profile_with_real_minecraftpe_over_empty_steamuser_dir() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let empty_steamuser = linux_prefix_dir(tmp.path())
            .join("drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang/resource_packs");
        std::fs::create_dir_all(&empty_steamuser).unwrap();

        let real_user_cm = linux_prefix_dir(tmp.path())
            .join("drive_c/users/player1/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang");
        std::fs::create_dir_all(real_user_cm.join("minecraftpe")).unwrap();

        assert_eq!(linux_gdk_com_mojang_dir(tmp.path()), real_user_cm);
    }
}
