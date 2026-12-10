use std::{
    fs::OpenOptions,
    io::{Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use tauri::{AppHandle, Emitter};
use uuid::Uuid;
use zip::ZipArchive;

use crate::{
    android_companion::{self, LaunchMinecraftGameArgs},
    bedrock::{catalog, windows},
    db::{LauncherDb, slugify},
    discord_rpc::DiscordRpcManager,
    error::LauncherError,
    models::{
        BedrockGameStateEvent, BedrockInstallation, BedrockRuntimeKind, LaunchProfileResult,
    },
};

const LIB_EXTRACTOR_VERSION: u32 = 6;
const MINECRAFT_PACKAGE: &str = "com.mojang.minecraftpe";

const DT_NULL: i64 = 0;
const DT_NEEDED: i64 = 1;
const DT_PLTRELSZ: i64 = 2;
const DT_STRTAB: i64 = 5;
const DT_SYMTAB: i64 = 6;
const DT_STRSZ: i64 = 10;
const DT_INIT: i64 = 12;
const DT_JMPREL: i64 = 23;

const PT_LOAD: u32 = 1;
const PT_DYNAMIC: u32 = 2;
const R_AARCH64_JUMP_SLOT: u32 = 1026; // 0x402

#[derive(Debug, Clone, Copy)]
struct LoadSeg {
    vaddr: u64,
    offset: u64,
    filesz: u64,
}

fn read_u16_le(b: &[u8], off: usize) -> u16 {
    u16::from_le_bytes([b[off], b[off + 1]])
}

fn read_u32_le(b: &[u8], off: usize) -> u32 {
    u32::from_le_bytes([b[off], b[off + 1], b[off + 2], b[off + 3]])
}

fn read_u64_le(b: &[u8], off: usize) -> u64 {
    u64::from_le_bytes([
        b[off],
        b[off + 1],
        b[off + 2],
        b[off + 3],
        b[off + 4],
        b[off + 5],
        b[off + 6],
        b[off + 7],
    ])
}

fn read_i64_le(b: &[u8], off: usize) -> i64 {
    i64::from_le_bytes([
        b[off],
        b[off + 1],
        b[off + 2],
        b[off + 3],
        b[off + 4],
        b[off + 5],
        b[off + 6],
        b[off + 7],
    ])
}

fn vaddr_to_file_offset(loads: &[LoadSeg], vaddr: u64) -> Option<u64> {
    for seg in loads {
        if vaddr >= seg.vaddr && vaddr < seg.vaddr.saturating_add(seg.filesz) {
            return Some(seg.offset + (vaddr - seg.vaddr));
        }
    }
    None
}

fn read_cstr_at(file: &mut std::fs::File, offset: u64, max_len: usize) -> std::io::Result<String> {
    file.seek(SeekFrom::Start(offset))?;
    let mut buf = vec![0u8; max_len.min(512)];
    let n = file.read(&mut buf)?;
    let end = buf[..n].iter().position(|&b| b == 0).unwrap_or(n);
    Ok(String::from_utf8_lossy(&buf[..end]).to_string())
}

/// Strips Google Play Pairip ELF wrapper (`DT_NEEDED: libpairipcore.so`, `DT_INIT`
/// wrapper stub, and trailing `ExecuteProgram` `JMPREL` relocation) in-place using
/// constant memory (<64 KB) so 340+ MB `libminecraftpe.so` patches instantly on mobile.
pub fn sanitize_android_elf_in_place(path: &Path) -> Result<bool, LauncherError> {
    let mut file = OpenOptions::new().read(true).write(true).open(path)?;
    let file_len = file.metadata()?.len();
    if file_len < 64 {
        return Ok(false);
    }

    let mut ehdr = [0u8; 64];
    file.seek(SeekFrom::Start(0))?;
    file.read_exact(&mut ehdr)?;

    // ELF64 little-endian AArch64 (e_machine = 183)
    if &ehdr[0..4] != b"\x7fELF" || ehdr[4] != 2 || ehdr[5] != 1 {
        return Ok(false);
    }
    let e_machine = read_u16_le(&ehdr, 18);
    if e_machine != 183 {
        return Ok(false);
    }

    let e_phoff = read_u64_le(&ehdr, 32);
    let e_phentsize = read_u16_le(&ehdr, 54) as usize;
    let e_phnum = read_u16_le(&ehdr, 56) as usize;
    if e_phentsize < 56 || e_phnum == 0 || e_phnum > 128 {
        return Ok(false);
    }

    let ph_bytes_len = e_phentsize * e_phnum;
    if e_phoff.saturating_add(ph_bytes_len as u64) > file_len {
        return Ok(false);
    }
    let mut ph_buf = vec![0u8; ph_bytes_len];
    file.seek(SeekFrom::Start(e_phoff))?;
    file.read_exact(&mut ph_buf)?;

    let mut loads = Vec::new();
    let mut dynamic_off = None;
    let mut dynamic_sz = 0usize;

    for i in 0..e_phnum {
        let base = i * e_phentsize;
        let p_type = read_u32_le(&ph_buf, base);
        let p_offset = read_u64_le(&ph_buf, base + 8);
        let p_vaddr = read_u64_le(&ph_buf, base + 16);
        let p_filesz = read_u64_le(&ph_buf, base + 32);
        if p_type == PT_LOAD {
            loads.push(LoadSeg {
                vaddr: p_vaddr,
                offset: p_offset,
                filesz: p_filesz,
            });
        } else if p_type == PT_DYNAMIC && p_filesz >= 16 && p_filesz <= 64 * 1024 {
            dynamic_off = Some(p_offset);
            dynamic_sz = p_filesz as usize;
        }
    }

    let Some(dyn_file_off) = dynamic_off else {
        return Ok(false);
    };
    if dyn_file_off.saturating_add(dynamic_sz as u64) > file_len {
        return Ok(false);
    }

    let mut dyn_buf = vec![0u8; dynamic_sz];
    file.seek(SeekFrom::Start(dyn_file_off))?;
    file.read_exact(&mut dyn_buf)?;

    let mut entries: Vec<(i64, u64)> = Vec::new();
    let mut strtab_va = None;
    let mut strsz = 0u64;
    let mut symtab_va = None;
    let mut jmprel_va = None;
    let mut pltrelsz = 0u64;

    for chunk in dyn_buf.chunks_exact(16) {
        let tag = read_i64_le(chunk, 0);
        let val = read_u64_le(chunk, 8);
        if tag == DT_NULL {
            break;
        }
        match tag {
            DT_STRTAB => strtab_va = Some(val),
            DT_STRSZ => strsz = val,
            DT_SYMTAB => symtab_va = Some(val),
            DT_JMPREL => jmprel_va = Some(val),
            DT_PLTRELSZ => pltrelsz = val,
            _ => {}
        }
        entries.push((tag, val));
    }

    let Some(strtab_off) = strtab_va.and_then(|va| vaddr_to_file_offset(&loads, va)) else {
        return Ok(false);
    };

    let mut has_pairip_needed = false;
    let mut filtered_entries = Vec::with_capacity(entries.len());

    for &(tag, val) in &entries {
        if tag == DT_NEEDED && val < strsz {
            let name = read_cstr_at(&mut file, strtab_off + val, 256)?;
            if name == "libpairipcore.so" {
                has_pairip_needed = true;
                continue;
            }
        }
        filtered_entries.push((tag, val));
    }

    if !has_pairip_needed {
        return Ok(false);
    }

    // Remove Pairip's DT_INIT stub if present
    filtered_entries.retain(|&(tag, _)| tag != DT_INIT);

    // Neutralize ExecuteProgram JMPREL slot(s) so BIND_NOW does not fail resolving it
    if let (Some(jmprel_off), Some(symtab_off)) = (
        jmprel_va.and_then(|va| vaddr_to_file_offset(&loads, va)),
        symtab_va.and_then(|va| vaddr_to_file_offset(&loads, va)),
    ) && pltrelsz >= 24
        && pltrelsz.is_multiple_of(24)
    {
        let mut new_pltrelsz = pltrelsz;
        let count = (pltrelsz / 24) as usize;
        for idx in (0..count).rev() {
            let rela_off = jmprel_off + (idx as u64) * 24;
            if rela_off + 24 > file_len {
                break;
            }
            let mut rela = [0u8; 24];
            file.seek(SeekFrom::Start(rela_off))?;
            file.read_exact(&mut rela)?;
            let r_info = read_u64_le(&rela, 8);
            let r_type = (r_info & 0xffff_ffff) as u32;
            let sym_idx = r_info >> 32;
            if r_type == R_AARCH64_JUMP_SLOT && sym_idx > 0 {
                let sym_off = symtab_off + sym_idx * 24;
                if sym_off + 4 <= file_len {
                    let mut sym_hdr = [0u8; 4];
                    file.seek(SeekFrom::Start(sym_off))?;
                    file.read_exact(&mut sym_hdr)?;
                    let st_name = read_u32_le(&sym_hdr, 0) as u64;
                    if st_name < strsz
                        && read_cstr_at(&mut file, strtab_off + st_name, 128)? == "ExecuteProgram"
                    {
                        if (idx as u64 + 1) * 24 == new_pltrelsz {
                            new_pltrelsz -= 24;
                        } else {
                            // Non-trailing entry: overwrite r_info with R_AARCH64_NONE (0)
                            file.seek(SeekFrom::Start(rela_off + 8))?;
                            file.write_all(&0u64.to_le_bytes())?;
                        }
                    }
                }
            }
        }

        if new_pltrelsz != pltrelsz {
            for (tag, val) in &mut filtered_entries {
                if *tag == DT_PLTRELSZ {
                    *val = new_pltrelsz;
                }
            }
        }
    }

    let mut out_dyn = vec![0u8; dynamic_sz];
    for (idx, &(tag, val)) in filtered_entries.iter().enumerate() {
        let base = idx * 16;
        if base + 16 > out_dyn.len() {
            break;
        }
        out_dyn[base..base + 8].copy_from_slice(&tag.to_le_bytes());
        out_dyn[base + 8..base + 16].copy_from_slice(&val.to_le_bytes());
    }

    file.seek(SeekFrom::Start(dyn_file_off))?;
    file.write_all(&out_dyn)?;
    file.sync_all()?;
    Ok(true)
}

fn build_lib_cache_manifest(apks: &[PathBuf], abi: &str) -> String {
    let mut lines = vec![format!("v={LIB_EXTRACTOR_VERSION}"), format!("abi={abi}")];
    let mut sorted = apks.to_vec();
    sorted.sort();
    for p in sorted {
        let meta = std::fs::metadata(&p).ok();
        let len = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let mtime = meta
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        lines.push(format!("apk={}|{len}|{mtime}", p.to_string_lossy()));
    }
    lines.join("\n")
}

fn mark_readonly(path: &Path) {
    if let Ok(meta) = std::fs::metadata(path) {
        let mut perms = meta.permissions();
        perms.set_readonly(true);
        let _ = std::fs::set_permissions(path, perms);
    }
}

pub fn ensure_android_libs_extracted(
    apks: &[PathBuf],
    lib_root: &Path,
    abi: &str,
) -> Result<PathBuf, LauncherError> {
    let abi_dir = lib_root.join(abi);
    std::fs::create_dir_all(&abi_dir)?;

    let manifest_path = abi_dir.join(".veinry_libs_manifest");
    let expected_manifest = build_lib_cache_manifest(apks, abi);
    let mcpe_so = abi_dir.join("libminecraftpe.so");

    if manifest_path.is_file()
        && mcpe_so.is_file()
        && std::fs::read_to_string(&manifest_path).ok().as_deref() == Some(expected_manifest.as_str())
    {
        return Ok(abi_dir);
    }

    // Remove any previously cached copies of launcher-bundled SDK libraries
    for bundled in ["libPlayFabMultiplayer.so", "libmaesdk.so"] {
        let stale = abi_dir.join(bundled);
        if stale.exists() {
            if let Ok(meta) = std::fs::metadata(&stale) {
                let mut perms = meta.permissions();
                #[allow(clippy::permissions_set_readonly_false)]
                perms.set_readonly(false);
                let _ = std::fs::set_permissions(&stale, perms);
            }
            let _ = std::fs::remove_file(&stale);
        }
    }

    let prefix = format!("lib/{abi}/");
    let mut found_mcpe = false;

    for apk_path in apks {
        if !apk_path.is_file() {
            continue;
        }
        let f = std::fs::File::open(apk_path)?;
        let mut zip = ZipArchive::new(f)?;
        for i in 0..zip.len() {
            let mut entry = zip.by_index(i)?;
            if entry.is_dir() {
                continue;
            }
            let name = entry.name().to_string();
            let Some(lib_name) = name.strip_prefix(&prefix) else {
                continue;
            };
            if lib_name.is_empty()
                || lib_name.contains('/')
                || !lib_name.ends_with(".so")
                || lib_name == "libPlayFabMultiplayer.so"
                || lib_name == "libmaesdk.so"
            {
                continue;
            }

            let out_path = abi_dir.join(lib_name);
            let tmp_path = abi_dir.join(format!("{lib_name}.tmp"));
            if tmp_path.exists() {
                let _ = std::fs::remove_file(&tmp_path);
            }
            if out_path.exists() {
                // Clear readonly flag before replacing
                if let Ok(meta) = std::fs::metadata(&out_path) {
                    let mut perms = meta.permissions();
                    #[allow(clippy::permissions_set_readonly_false)]
                    perms.set_readonly(false);
                    let _ = std::fs::set_permissions(&out_path, perms);
                }
            }

            {
                let mut out = std::fs::File::create(&tmp_path)?;
                std::io::copy(&mut entry, &mut out)?;
                out.sync_all()?;
            }

            if lib_name != "libminecraftpe.so" && lib_name != "libpairipcore.so" {
                let _ = sanitize_android_elf_in_place(&tmp_path)?;
            }
            mark_readonly(&tmp_path);
            std::fs::rename(&tmp_path, &out_path)?;
            if lib_name == "libminecraftpe.so" {
                found_mcpe = true;
            }
        }
    }

    if !found_mcpe && !mcpe_so.is_file() {
        return Err(LauncherError::Runtime(format!(
            "Could not find {prefix}libminecraftpe.so inside Minecraft APK package(s)."
        )));
    }

    std::fs::write(&manifest_path, expected_manifest)?;
    Ok(abi_dir)
}

pub fn scan_android_bedrock_versions(
    app: &AppHandle,
    db: &LauncherDb,
    keep_ids: &mut Vec<String>,
) -> Result<(), LauncherError> {
    if let Some(mc) = android_companion::get_minecraft_info(app)
        && mc.installed
        && mc.is_play_store
        && mc.is_official_signature
    {
        let ver = mc.version_name.unwrap_or_else(|| "latest".to_string());
        let id = "android-mcpe".to_string();
        let install_dir = mc
            .source_dir
            .as_deref()
            .and_then(|s| Path::new(s).parent())
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "android://com.mojang.minecraftpe".to_string());
        let label = format!("Minecraft Bedrock {ver} (Play Store)");

        db.upsert_bedrock_version(
            &id,
            &ver,
            &ver,
            &label,
            BedrockRuntimeKind::Android,
            &install_dir,
            Some("android://com.mojang.minecraftpe"),
            None,
            true,
            "system_android",
        )?;
        keep_ids.push(id);
    }
    Ok(())
}

fn collect_version_apks(install_dir: &Path) -> Result<(PathBuf, Vec<PathBuf>), LauncherError> {
    let base_apk = install_dir.join("base.apk");
    if !base_apk.is_file() {
        return Err(LauncherError::NotFound(format!(
            "base.apk missing in Android version directory: {}",
            install_dir.display()
        )));
    }
    let mut splits = Vec::new();
    let splits_dir = install_dir.join("splits");
    if splits_dir.is_dir()
        && let Ok(rd) = std::fs::read_dir(&splits_dir)
    {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_file()
                && p.extension()
                    .and_then(|e| e.to_str())
                    .is_some_and(|e| e.eq_ignore_ascii_case("apk"))
            {
                splits.push(p);
            }
        }
    }
    splits.sort();
    Ok((base_apk, splits))
}

pub fn import_android_apk_archive(
    app: &AppHandle,
    db: &LauncherDb,
    data_dir: &Path,
    archive_path: &Path,
    display_name: Option<&str>,
) -> Result<BedrockInstallation, LauncherError> {
    if !archive_path.is_file() {
        return Err(LauncherError::NotFound(format!(
            "APK/APKS file not found: {}",
            archive_path.display()
        )));
    }

    let name_hint = display_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .or_else(|| {
            archive_path
                .file_name()
                .and_then(|s| s.to_str())
                .map(ToOwned::to_owned)
        })
        .unwrap_or_else(|| "minecraft.apk".to_string());
    let lower = name_hint.to_ascii_lowercase();

    let staging_dir = data_dir
        .join("versions")
        .join(format!(".staging_{}", Uuid::new_v4()));
    std::fs::create_dir_all(&staging_dir)?;

    let extract_res: Result<(PathBuf, Vec<PathBuf>), LauncherError> = (|| {
        if lower.ends_with(".apks") || lower.ends_with(".zip") || lower.ends_with(".xapk") {
            let splits_dir = staging_dir.join("splits");
            let file = std::fs::File::open(archive_path)?;
            let mut zip = ZipArchive::new(file)?;
            let mut found_base = false;
            let mut splits = Vec::new();

            for i in 0..zip.len() {
                let mut entry = zip.by_index(i)?;
                if entry.is_dir() {
                    continue;
                }
                let entry_name = entry.name().replace('\\', "/");
                let Some(fname) = Path::new(&entry_name).file_name().and_then(|s| s.to_str()) else {
                    continue;
                };
                if !fname.to_ascii_lowercase().ends_with(".apk") {
                    continue;
                }
                let dst = if fname.eq_ignore_ascii_case("base.apk")
                    || fname.eq_ignore_ascii_case("com.mojang.minecraftpe.apk")
                {
                    found_base = true;
                    staging_dir.join("base.apk")
                } else {
                    std::fs::create_dir_all(&splits_dir)?;
                    splits_dir.join(fname)
                };
                let mut out = std::fs::File::create(&dst)?;
                std::io::copy(&mut entry, &mut out)?;
                out.sync_all()?;
                if dst.parent() == Some(&splits_dir) {
                    splits.push(dst);
                }
            }

            if !found_base {
                return Err(LauncherError::Validation(
                    "APKS bundle does not contain base.apk.".to_string(),
                ));
            }
            splits.sort();
            Ok((staging_dir.join("base.apk"), splits))
        } else {
            let base_dst = staging_dir.join("base.apk");
            std::fs::copy(archive_path, &base_dst)?;
            Ok((base_dst, Vec::new()))
        }
    })();

    let (staged_base, staged_splits) = match extract_res {
        Ok(v) => v,
        Err(e) => {
            let _ = std::fs::remove_dir_all(&staging_dir);
            return Err(e);
        }
    };

    let inspect = android_companion::inspect_apk_archive(app, &staged_base);
    let Ok(info) = inspect else {
        let _ = std::fs::remove_dir_all(&staging_dir);
        return Err(inspect.unwrap_err());
    };
    if !info.valid || info.package_name.as_deref() != Some(MINECRAFT_PACKAGE) {
        let _ = std::fs::remove_dir_all(&staging_dir);
        return Err(LauncherError::Validation(
            "Selected APK is not a valid Minecraft: Bedrock Edition (com.mojang.minecraftpe) package."
                .to_string(),
        ));
    }
    if !info.official_signature {
        let _ = std::fs::remove_dir_all(&staging_dir);
        return Err(LauncherError::Validation(
            "Selected APK is not signed by Mojang AB (unofficial or modified APK cannot be imported)."
                .to_string(),
        ));
    }

    let version_name = info
        .version_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("unknown")
        .to_string();
    let short_id = &Uuid::new_v4().to_string()[..8];
    let folder_name = format!("android-{}-{short_id}", slugify(&version_name));
    let final_dir = data_dir.join("versions").join(folder_name);

    if let Err(e) = std::fs::rename(&staging_dir, &final_dir) {
        let _ = std::fs::remove_dir_all(&staging_dir);
        return Err(e.into());
    }

    let (base_apk, splits) = collect_version_apks(&final_dir)?;
    let mut all_apks = Vec::with_capacity(1 + splits.len());
    all_apks.push(base_apk.clone());
    all_apks.extend(splits);

    let abi = android_companion::get_minecraft_info(app)
        .and_then(|m| m.device_abi)
        .unwrap_or_else(|| "arm64-v8a".to_string());
    if let Err(e) = ensure_android_libs_extracted(&all_apks, &final_dir.join("lib"), &abi) {
        let _ = std::fs::remove_dir_all(&final_dir);
        return Err(e);
    }

    // Clean up temporary file copied by pickApkFile if it sits in cache apk_imports
    if archive_path
        .to_string_lossy()
        .contains("apk_imports")
    {
        let _ = std::fs::remove_file(archive_path);
    }

    let id = format!("android-import-{short_id}");
    let label = format!("Minecraft Bedrock {version_name} (Imported APK)");
    let _ = staged_splits;
    db.upsert_bedrock_version(
        &id,
        &version_name,
        &version_name,
        &label,
        BedrockRuntimeKind::Android,
        &final_dir.to_string_lossy(),
        Some(&base_apk.to_string_lossy()),
        None,
        false,
        "apk_import",
    )
}

pub fn snapshot_android_installed_version(
    app: &AppHandle,
    db: &LauncherDb,
    data_dir: &Path,
) -> Result<BedrockInstallation, LauncherError> {
    let mc = android_companion::get_minecraft_info(app).ok_or_else(|| {
        LauncherError::Runtime("Unable to query installed Minecraft package on Android.".to_string())
    })?;
    if !mc.installed {
        return Err(LauncherError::NotFound(
            "Minecraft: Bedrock Edition (com.mojang.minecraftpe) is not installed.".to_string(),
        ));
    }
    if !mc.is_official_signature {
        return Err(LauncherError::Validation(
            "Installed Minecraft: Bedrock Edition is not signed by Mojang AB (unofficial or modified APK)."
                .to_string(),
        ));
    }
    if !mc.is_play_store {
        return Err(LauncherError::Validation(
            "Installed Minecraft: Bedrock Edition must come from Google Play Store.".to_string(),
        ));
    }
    let source_apk = mc.source_dir.as_deref().map(PathBuf::from).ok_or_else(|| {
        LauncherError::Runtime("Installed Minecraft APK path is unavailable.".to_string())
    })?;
    if !source_apk.is_file() {
        return Err(LauncherError::NotFound(format!(
            "Installed base APK not readable: {}",
            source_apk.display()
        )));
    }

    let version_name = mc
        .version_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("latest")
        .to_string();
    let short_id = &Uuid::new_v4().to_string()[..8];
    let final_dir = data_dir
        .join("versions")
        .join(format!("android-snap-{}-{short_id}", slugify(&version_name)));
    let splits_dir = final_dir.join("splits");
    std::fs::create_dir_all(&splits_dir)?;

    let base_dst = final_dir.join("base.apk");
    std::fs::copy(&source_apk, &base_dst)?;

    let mut all_apks = vec![base_dst.clone()];
    for split in &mc.split_source_dirs {
        let src = Path::new(split);
        if src.is_file()
            && let Some(fname) = src.file_name()
        {
            let dst = splits_dir.join(fname);
            std::fs::copy(src, &dst)?;
            all_apks.push(dst);
        }
    }

    let abi = mc.device_abi.unwrap_or_else(|| "arm64-v8a".to_string());
    if let Err(e) = ensure_android_libs_extracted(&all_apks, &final_dir.join("lib"), &abi) {
        let _ = std::fs::remove_dir_all(&final_dir);
        return Err(e);
    }

    let id = format!("android-snap-{short_id}");
    let label = format!("Minecraft Bedrock {version_name} (Snapshot)");
    db.upsert_bedrock_version(
        &id,
        &version_name,
        &version_name,
        &label,
        BedrockRuntimeKind::Android,
        &final_dir.to_string_lossy(),
        Some(&base_dst.to_string_lossy()),
        None,
        false,
        "snapshot",
    )
}

#[allow(dead_code)]
async fn resolve_android_play_version_code(
    http: &reqwest::Client,
    app: &AppHandle,
    target_version: &str,
    is_preview: bool,
) -> Result<(i64, i32), LauncherError> {
    if let Ok(resp) = http
        .get(catalog::ANDROID_VERSIONDB_URL)
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await
        && resp.status().is_success()
        && let Ok(text) = resp.text().await
        && let Some(code) =
            catalog::find_android_version_code_in_versiondb_json(&text, target_version, is_preview)
    {
        return Ok((code, 1));
    }

    if let Ok(latest) = android_companion::get_latest_play_version(app)
        && latest.version_name.eq_ignore_ascii_case(target_version.trim())
        && latest.version_code > 0
    {
        return Ok((latest.version_code, latest.offer_type.max(1)));
    }

    Err(LauncherError::Runtime(format!(
        "Could not locate Google Play versionCode for Android Bedrock {}{}.",
        target_version,
        if is_preview { " Preview" } else { "" }
    )))
}

#[allow(dead_code)]
pub async fn download_android_play_version(
    http: &reqwest::Client,
    app: &AppHandle,
    db: &LauncherDb,
    data_dir: &Path,
    target_version: &str,
    is_preview: bool,
) -> Result<BedrockInstallation, LauncherError> {
    let channel_str = if is_preview { "preview" } else { "release" };
    windows::emit_download_progress(Some(app), target_version, channel_str, "resolving", 0, None);

    let mut play_status = android_companion::get_google_play_status(app);
    if !play_status.signed_in {
        let login_res = android_companion::start_google_play_login(app)?;
        if !login_res.signed_in {
            return Err(LauncherError::Validation(
                "Google Play sign-in is required to download Android Minecraft versions."
                    .to_string(),
            ));
        }
        play_status = login_res;
    }
    let _ = play_status;

    let (version_code, offer_type) =
        resolve_android_play_version_code(http, app, target_version, is_preview).await?;

    let final_dir = data_dir.join("versions").join(format!(
        "android-play-{}-{version_code}",
        slugify(target_version)
    ));
    let staging_dir = data_dir
        .join("versions")
        .join(format!(".play_dl_{version_code}_{}", &Uuid::new_v4().to_string()[..8]));
    std::fs::create_dir_all(&staging_dir)?;

    let stop_flag = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let relay_stop = stop_flag.clone();
    let relay_app = app.clone();
    let relay_ver = target_version.to_string();
    let relay_ch = channel_str.to_string();
    let relay_handle = tokio::spawn(async move {
        while !relay_stop.load(std::sync::atomic::Ordering::Relaxed) {
            if let Some(p) = android_companion::get_play_download_progress(&relay_app)
                && (p.stage == "downloading" || p.stage == "resolving" || p.stage == "extracting")
            {
                windows::emit_download_progress(
                    Some(&relay_app),
                    &relay_ver,
                    &relay_ch,
                    &p.stage,
                    p.downloaded_bytes,
                    p.total_bytes,
                );
            }
            tokio::time::sleep(std::time::Duration::from_millis(350)).await;
        }
    });

    let dl_app = app.clone();
    let dl_staging = staging_dir.clone();
    let dl_res = tokio::task::spawn_blocking(move || {
        android_companion::download_play_version(&dl_app, version_code, &dl_staging, offer_type)
    })
    .await
    .map_err(|e| LauncherError::Runtime(format!("Download task failed: {e}")))?;

    stop_flag.store(true, std::sync::atomic::Ordering::Relaxed);
    let _ = relay_handle.await;

    let dl = match dl_res {
        Ok(res) => res,
        Err(e) => {
            let _ = std::fs::remove_dir_all(&staging_dir);
            return Err(e);
        }
    };

    windows::emit_download_progress(
        Some(app),
        target_version,
        channel_str,
        "extracting",
        dl.total_bytes,
        (dl.total_bytes > 0).then_some(dl.total_bytes),
    );

    if final_dir.exists() {
        let _ = std::fs::remove_dir_all(&final_dir);
    }
    if let Err(e) = std::fs::rename(&staging_dir, &final_dir) {
        let _ = std::fs::remove_dir_all(&staging_dir);
        return Err(e.into());
    }

    let (base_apk, splits) = collect_version_apks(&final_dir)?;
    let mut all_apks = Vec::with_capacity(1 + splits.len());
    all_apks.push(base_apk.clone());
    all_apks.extend(splits);

    let abi = android_companion::get_minecraft_info(app)
        .and_then(|m| m.device_abi)
        .unwrap_or_else(|| "arm64-v8a".to_string());
    if let Err(e) = ensure_android_libs_extracted(&all_apks, &final_dir.join("lib"), &abi) {
        let _ = std::fs::remove_dir_all(&final_dir);
        return Err(e);
    }

    let id = format!("android-play-{version_code}");
    let label = format!("Minecraft Bedrock {target_version} (Google Play)");
    db.upsert_bedrock_version(
        &id,
        target_version,
        target_version,
        &label,
        BedrockRuntimeKind::Android,
        &final_dir.to_string_lossy(),
        Some(&base_apk.to_string_lossy()),
        None,
        false,
        "google_play",
    )
}

pub fn launch_android_runtime(
    version: &BedrockInstallation,
    data_dir: &Path,
    profile_id: &str,
    instance_dir: Option<&Path>,
    instance_name: &str,
    enabled_pack_count: usize,
    synced_packs: usize,
    app: &AppHandle,
    discord_rpc: Option<&DiscordRpcManager>,
) -> Result<LaunchProfileResult, LauncherError> {
    let mc = android_companion::get_minecraft_info(app).ok_or_else(|| {
        LauncherError::Runtime("Android companion plugin is unavailable.".to_string())
    })?;
    if mc.installed && !mc.is_official_signature {
        return Err(LauncherError::Validation(
            "Installed Minecraft: Bedrock Edition (com.mojang.minecraftpe) is not signed by Mojang AB (unofficial or modified APK detected)."
                .to_string(),
        ));
    }
    let has_official_play_install = mc.installed && mc.is_play_store && mc.is_official_signature;

    let abi = mc.device_abi.unwrap_or_else(|| "arm64-v8a".to_string());

    let (base_apk_path, split_apk_paths, lib_root) = if version.is_system_detected {
        if !mc.installed {
            return Err(LauncherError::Runtime(
                "Minecraft: Bedrock Edition (com.mojang.minecraftpe) is not installed from Google Play on this device."
                    .to_string(),
            ));
        }
        if !mc.is_play_store {
            return Err(LauncherError::Runtime(
                "Minecraft: Bedrock Edition on this device was not installed from Google Play Store."
                    .to_string(),
            ));
        }
        let source_dir = mc.source_dir.ok_or_else(|| {
            LauncherError::Runtime("Installed Minecraft APK path could not be resolved.".to_string())
        })?;
        let base_pb = PathBuf::from(&source_dir);
        let splits_pb: Vec<PathBuf> = mc.split_source_dirs.iter().map(PathBuf::from).collect();
        let lib_root = data_dir
            .join("versions")
            .join(format!("android-system-{}", slugify(&version.version)))
            .join("lib");
        (base_pb, splits_pb, lib_root)
    } else {
        let install_dir = PathBuf::from(&version.install_dir);
        let (base_pb, splits_pb) = collect_version_apks(&install_dir)?;
        let archive_info = android_companion::inspect_apk_archive(app, &base_pb)?;
        if !archive_info.valid
            || archive_info.package_name.as_deref() != Some(MINECRAFT_PACKAGE)
            || !archive_info.official_signature
        {
            return Err(LauncherError::Validation(
                "Cached Minecraft APK is not signed by Mojang AB (unofficial or modified APK detected)."
                    .to_string(),
            ));
        }

        if !has_official_play_install {
            let play_status = android_companion::get_google_play_status(app);
            if !play_status.signed_in {
                let login_res = android_companion::start_google_play_login(app)?;
                if !login_res.signed_in {
                    return Err(LauncherError::Validation(
                        "Minecraft is not installed from Google Play on this device. Sign in with a Google account that owns Minecraft on Google Play to launch."
                            .to_string(),
                    ));
                }
            }
            let ownership = android_companion::verify_google_play_ownership(app)?;
            if !ownership.owned {
                return Err(LauncherError::Validation(ownership.reason.unwrap_or_else(|| {
                    "This Google account has not purchased Minecraft on Google Play.".to_string()
                })));
            }
        }

        (base_pb, splits_pb, install_dir.join("lib"))
    };

    let mut all_apks = Vec::with_capacity(1 + split_apk_paths.len());
    all_apks.push(base_apk_path.clone());
    all_apks.extend(split_apk_paths.iter().cloned());

    let native_lib_dir = ensure_android_libs_extracted(&all_apks, &lib_root, &abi)?;

    let resolved_instance_dir = instance_dir
        .filter(|p| !p.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .unwrap_or_else(|| data_dir.join("instances").join(slugify(profile_id)));

    let games_com_mojang = resolved_instance_dir.join("games").join("com.mojang");
    let android_data_dir = resolved_instance_dir.join("android_data");
    let cache_dir = data_dir.join("cache").join("instances").join(slugify(profile_id));
    std::fs::create_dir_all(&games_com_mojang)?;
    std::fs::create_dir_all(&android_data_dir)?;
    std::fs::create_dir_all(&cache_dir)?;

    let _ = app.emit(
        "bedrock-game-state",
        BedrockGameStateEvent {
            profile_id: profile_id.to_string(),
            state: "running".to_string(),
            pid: None,
        },
    );

    android_companion::launch_minecraft_game(
        app,
        LaunchMinecraftGameArgs {
            profile_id: profile_id.to_string(),
            version_name: version.version.clone(),
            base_apk_path: base_apk_path.to_string_lossy().to_string(),
            split_apk_paths: split_apk_paths
                .into_iter()
                .map(|p| p.to_string_lossy().to_string())
                .collect(),
            native_lib_dir: native_lib_dir.to_string_lossy().to_string(),
            storage_files_dir: resolved_instance_dir.to_string_lossy().to_string(),
            storage_external_files_dir: resolved_instance_dir.to_string_lossy().to_string(),
            storage_data_dir: android_data_dir.to_string_lossy().to_string(),
            storage_cache_dir: cache_dir.to_string_lossy().to_string(),
        },
    )?;

    if let Some(rpc) = discord_rpc {
        rpc.set_playing(instance_name, &version.version, enabled_pack_count);
    }

    // Monitor `:game` process lifecycle and clear Running state when Minecraft exits
    let app_handle = app.clone();
    let pid_owned = profile_id.to_string();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(1800));
        loop {
            match android_companion::is_game_running(&app_handle) {
                Some(status) if status.running => {
                    std::thread::sleep(std::time::Duration::from_millis(1500));
                }
                _ => {
                    let _ = app_handle.emit(
                        "bedrock-game-state",
                        BedrockGameStateEvent {
                            profile_id: pid_owned,
                            state: "stopped".to_string(),
                            pid: None,
                        },
                    );
                    break;
                }
            }
        }
    });

    Ok(LaunchProfileResult {
        profile_id: profile_id.to_string(),
        version_used: version.version.clone(),
        runtime_kind: BedrockRuntimeKind::Android,
        launched_command: format!("android:native:{}", version.version),
        pid: None,
        synced_packs,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_android_elf_strips_pairip_needed_init_and_execute_program() {
        let dir = tempfile::tempdir().unwrap();
        let elf_path = dir.path().join("libtest_mcpe.so");

        // Construct a minimal valid little-endian ELF64 AArch64 shared library in memory
        // Layout:
        // 0x0000..0x0040: Elf64_Ehdr
        // 0x0040..0x00b0: 2 Elf64_Phdr (PT_LOAD @ 0x0, PT_DYNAMIC @ 0x0200)
        // 0x0100..0x0160: .dynstr (" \0libpairipcore.so\0libc.so\0ExecuteProgram\0")
        // 0x0160..0x0190: .dynsym (sym 0 NULL, sym 1 ExecuteProgram)
        // 0x0190..0x01c0: .rela.plt (1 entry: R_AARCH64_JUMP_SLOT -> sym 1)
        // 0x0200..0x02a0: .dynamic (DT_NEEDED pairip, DT_NEEDED libc, DT_STRTAB, DT_STRSZ, DT_SYMTAB, DT_JMPREL, DT_PLTRELSZ, DT_INIT, DT_NULL)
        let mut buf = vec![0u8; 0x0300];

        // ELF header
        buf[0..4].copy_from_slice(b"\x7fELF");
        buf[4] = 2; // EI_CLASS = ELFCLASS64
        buf[5] = 1; // EI_DATA = ELFDATA2LSB
        buf[6] = 1; // EI_VERSION
        buf[16..18].copy_from_slice(&3u16.to_le_bytes()); // ET_DYN
        buf[18..20].copy_from_slice(&183u16.to_le_bytes()); // EM_AARCH64
        buf[20..24].copy_from_slice(&1u32.to_le_bytes());
        buf[32..40].copy_from_slice(&0x40u64.to_le_bytes()); // e_phoff
        buf[52..54].copy_from_slice(&64u16.to_le_bytes()); // e_ehsize
        buf[54..56].copy_from_slice(&56u16.to_le_bytes()); // e_phentsize
        buf[56..58].copy_from_slice(&2u16.to_le_bytes()); // e_phnum

        // Phdr 0: PT_LOAD (vaddr=0, offset=0, filesz=0x300)
        buf[0x40..0x44].copy_from_slice(&PT_LOAD.to_le_bytes());
        buf[0x44..0x48].copy_from_slice(&5u32.to_le_bytes());
        buf[0x48..0x50].copy_from_slice(&0u64.to_le_bytes());
        buf[0x50..0x58].copy_from_slice(&0u64.to_le_bytes());
        buf[0x58..0x60].copy_from_slice(&0u64.to_le_bytes());
        buf[0x60..0x68].copy_from_slice(&0x300u64.to_le_bytes());
        buf[0x68..0x70].copy_from_slice(&0x300u64.to_le_bytes());
        buf[0x70..0x78].copy_from_slice(&0x1000u64.to_le_bytes());

        // Phdr 1: PT_DYNAMIC (offset=0x200, filesz=0x90)
        let dyn_off = 0x200u64;
        let dyn_sz = 9 * 16u64;
        buf[0x78..0x7c].copy_from_slice(&PT_DYNAMIC.to_le_bytes());
        buf[0x7c..0x80].copy_from_slice(&6u32.to_le_bytes());
        buf[0x80..0x88].copy_from_slice(&dyn_off.to_le_bytes());
        buf[0x88..0x90].copy_from_slice(&dyn_off.to_le_bytes());
        buf[0x90..0x98].copy_from_slice(&dyn_off.to_le_bytes());
        buf[0x98..0xa0].copy_from_slice(&dyn_sz.to_le_bytes());
        buf[0xa0..0xa8].copy_from_slice(&dyn_sz.to_le_bytes());
        buf[0xa8..0xb0].copy_from_slice(&8u64.to_le_bytes());

        // .dynstr at 0x100
        let dynstr = b"\0libpairipcore.so\0libc.so\0ExecuteProgram\0";
        buf[0x100..0x100 + dynstr.len()].copy_from_slice(dynstr);
        // off 1 = "libpairipcore.so", off 18 = "libc.so", off 26 = "ExecuteProgram"

        // .dynsym at 0x160 (sym 1 = ExecuteProgram)
        buf[0x160 + 24..0x160 + 28].copy_from_slice(&26u32.to_le_bytes());

        // .rela.plt at 0x190 (entry 0 -> sym 1, R_AARCH64_JUMP_SLOT)
        let r_info = (1u64 << 32) | (R_AARCH64_JUMP_SLOT as u64);
        buf[0x190..0x198].copy_from_slice(&0x280u64.to_le_bytes());
        buf[0x198..0x1a0].copy_from_slice(&r_info.to_le_bytes());

        // .dynamic at 0x200
        let dyn_entries: [(i64, u64); 9] = [
            (DT_NEEDED, 1),
            (DT_NEEDED, 18),
            (DT_STRTAB, 0x100),
            (DT_STRSZ, dynstr.len() as u64),
            (DT_SYMTAB, 0x160),
            (DT_JMPREL, 0x190),
            (DT_PLTRELSZ, 24),
            (DT_INIT, 0x14318000),
            (DT_NULL, 0),
        ];
        for (idx, (t, v)) in dyn_entries.iter().enumerate() {
            let p = 0x200 + idx * 16;
            buf[p..p + 8].copy_from_slice(&t.to_le_bytes());
            buf[p + 8..p + 16].copy_from_slice(&v.to_le_bytes());
        }

        std::fs::write(&elf_path, &buf).unwrap();

        assert!(sanitize_android_elf_in_place(&elf_path).unwrap());
        // Second pass should be a clean no-op
        assert!(!sanitize_android_elf_in_place(&elf_path).unwrap());

        let patched = std::fs::read(&elf_path).unwrap();
        let mut tags = Vec::new();
        for idx in 0..9 {
            let p = 0x200 + idx * 16;
            let t = read_i64_le(&patched, p);
            let v = read_u64_le(&patched, p + 8);
            if t == DT_NULL {
                break;
            }
            tags.push((t, v));
        }
        assert!(!tags.iter().any(|&(t, v)| t == DT_NEEDED && v == 1));
        assert!(tags.iter().any(|&(t, v)| t == DT_NEEDED && v == 18));
        assert!(!tags.iter().any(|&(t, _)| t == DT_INIT));
        assert!(tags.iter().any(|&(t, v)| t == DT_PLTRELSZ && v == 0));
    }
}
