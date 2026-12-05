use std::{
    collections::{HashMap, HashSet},
    io::{Read, Write},
    path::{Path, PathBuf},
};

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use zip::ZipArchive;

use crate::{
    db::{LauncherDb, slugify},
    error::LauncherError,
    models::{
        DownloadInstallRequest, LocalPack, ManifestDependency, MissingManifestDep,
        MissingProjectDep, ParsedPackManifest, ProfileConflictReport, SyncProfileResult,
        UuidConflict,
    },
};

const MANAGED_INDEX_FILE: &str = ".veinry-managed.json";

#[derive(Debug, Default, Serialize, Deserialize)]
struct ManagedComMojangIndex {
    profile_id: String,
    entries: Vec<String>,
}

fn format_version_value(val: Option<&serde_json::Value>) -> Option<String> {
    let v = val?;
    if let Some(arr) = v.as_array()
        && arr.len() >= 3
    {
        let nums: Option<Vec<u64>> = arr.iter().take(3).map(|x| x.as_u64()).collect();
        if let Some(n) = nums {
            return Some(format!("{}.{}.{}", n[0], n[1], n[2]));
        }
    }
    if let Some(s) = v.as_str() {
        let t = s.trim();
        if !t.is_empty() {
            return Some(t.to_string());
        }
    }
    None
}

fn parse_manifest_json_bytes(bytes: &[u8]) -> Option<ParsedPackManifest> {
    // Strip UTF-8 BOM if present
    let clean = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    let parsed: serde_json::Value = serde_json::from_slice(clean).ok()?;
    let header = parsed.get("header")?.as_object()?;
    let uuid = header.get("uuid")?.as_str()?.trim().to_string();
    if uuid.is_empty() {
        return None;
    }
    let name = header
        .get("name")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Bedrock Pack")
        .to_string();
    let version = format_version_value(header.get("version")).unwrap_or_else(|| "1.0.0".to_string());
    let min_engine_version = format_version_value(header.get("min_engine_version"));

    let module_types = parsed
        .get("modules")
        .and_then(|m| m.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| item.get("type").and_then(|t| t.as_str()).map(ToOwned::to_owned))
                .collect()
        })
        .unwrap_or_default();

    let dependencies = parsed
        .get("dependencies")
        .and_then(|d| d.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| {
                    let uuid = item
                        .get("uuid")
                        .and_then(|u| u.as_str())
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty());
                    let module_name = item
                        .get("module_name")
                        .and_then(|m| m.as_str())
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty());
                    if uuid.is_none() && module_name.is_none() {
                        return None;
                    }
                    let version = format_version_value(item.get("version"));
                    Some(ManifestDependency {
                        uuid,
                        module_name,
                        version,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    Some(ParsedPackManifest {
        name,
        uuid,
        version,
        min_engine_version,
        module_types,
        dependencies,
    })
}

fn is_top_level_manifest(entry_name: &str) -> bool {
    let norm = entry_name.replace('\\', "/");
    let trimmed = norm.trim_start_matches('/');
    if trimmed.eq_ignore_ascii_case("manifest.json") {
        return true;
    }
    let parts: Vec<&str> = trimmed.split('/').filter(|s| !s.is_empty()).collect();
    parts.len() == 2 && parts[1].eq_ignore_ascii_case("manifest.json")
}

pub fn inspect_archive_bytes(bytes: &[u8], file_name: &str) -> Result<Vec<ParsedPackManifest>, LauncherError> {
    let lower = file_name.to_ascii_lowercase();
    if lower.ends_with(".png") || lower.ends_with(".mcstructure") {
        return Ok(Vec::new());
    }

    let cursor = std::io::Cursor::new(bytes);
    let mut archive = match ZipArchive::new(cursor) {
        Ok(a) => a,
        Err(_) => return Ok(Vec::new()),
    };

    let mut manifests = Vec::new();
    for i in 0..archive.len() {
        let mut file = archive.by_index(i)?;
        if file.is_dir() {
            continue;
        }
        let name = file.name().replace('\\', "/");
        if is_top_level_manifest(&name) {
            let mut buf = Vec::new();
            file.read_to_end(&mut buf)?;
            if let Some(m) = parse_manifest_json_bytes(&buf) {
                manifests.push(m);
            }
        } else if name.to_ascii_lowercase().ends_with(".mcpack") && !name.contains('/') {
            let mut nested_bytes = Vec::new();
            file.read_to_end(&mut nested_bytes)?;
            let nested_cursor = std::io::Cursor::new(&nested_bytes);
            if let Ok(mut nested_zip) = ZipArchive::new(nested_cursor) {
                for j in 0..nested_zip.len() {
                    let mut nf = nested_zip.by_index(j)?;
                    if nf.is_dir() {
                        continue;
                    }
                    let nname = nf.name().replace('\\', "/");
                    if is_top_level_manifest(&nname) {
                        let mut buf = Vec::new();
                        nf.read_to_end(&mut buf)?;
                        if let Some(m) = parse_manifest_json_bytes(&buf) {
                            manifests.push(m);
                        }
                    }
                }
            }
        }
    }
    Ok(manifests)
}

fn category_folder_for_manifest(
    manifest: Option<&ParsedPackManifest>,
    project_type: &str,
) -> &'static str {
    if let Some(m) = manifest {
        for mt in &m.module_types {
            let lower = mt.to_ascii_lowercase();
            if lower == "data" || lower == "script" {
                return "behavior_packs";
            }
            if lower == "skin_pack" {
                return "skin_packs";
            }
            if lower == "world_template" {
                return "world_templates";
            }
            if lower == "resources" {
                return "resource_packs";
            }
        }
    }
    match project_type {
        "behavior-packs" => "behavior_packs",
        "skins" => "skin_packs",
        "worlds" => "minecraftWorlds",
        "schematics" => "structures",
        _ => "resource_packs",
    }
}

fn sanitize_rel_path(raw: &str) -> Option<PathBuf> {
    let mut out = PathBuf::new();
    for comp in Path::new(&raw.replace('\\', "/")).components() {
        match comp {
            std::path::Component::Normal(seg) => out.push(seg),
            std::path::Component::CurDir => {}
            _ => return None,
        }
    }
    if out.as_os_str().is_empty() {
        None
    } else {
        Some(out)
    }
}

fn extract_zip_to_dir(bytes: &[u8], dest_dir: &Path) -> Result<(), LauncherError> {
    std::fs::create_dir_all(dest_dir)?;
    let cursor = std::io::Cursor::new(bytes);
    let mut archive = ZipArchive::new(cursor)?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i)?;
        let Some(rel) = sanitize_rel_path(entry.name()) else {
            continue;
        };
        let target = dest_dir.join(rel);
        if entry.is_dir() {
            std::fs::create_dir_all(&target)?;
        } else {
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let mut out_file = std::fs::File::create(&target)?;
            std::io::copy(&mut entry, &mut out_file)?;
        }
    }
    Ok(())
}

fn deterministic_uuid_from_seed(seed: &str) -> String {
    let digest = Sha256::digest(seed.as_bytes());
    let mut b = [0u8; 16];
    b.copy_from_slice(&digest[..16]);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    uuid::Uuid::from_bytes(b).to_string()
}

fn prepare_png_skin_pack(
    pack_lib_dir: &Path,
    sha256: &str,
    file_name: &str,
    display_name: &str,
    skin_model: Option<&str>,
    bytes: &[u8],
) -> Result<ParsedPackManifest, LauncherError> {
    let custom_dir = pack_lib_dir.join("custom_skins");
    std::fs::create_dir_all(&custom_dir)?;
    std::fs::write(custom_dir.join(file_name), bytes)?;

    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .map(slugify)
        .unwrap_or_else(|| "skin".to_string());
    let pack_dir = pack_lib_dir.join("skin_packs").join(&stem);
    let texts_dir = pack_dir.join("texts");
    std::fs::create_dir_all(&texts_dir)?;

    let header_uuid = deterministic_uuid_from_seed(&format!("veinry-skin-header:{sha256}"));
    let module_uuid = deterministic_uuid_from_seed(&format!("veinry-skin-module:{sha256}"));
    let geometry = if skin_model.is_some_and(|m| m.eq_ignore_ascii_case("slim")) {
        "geometry.humanoid.customSlim"
    } else {
        "geometry.humanoid.custom"
    };

    let manifest = serde_json::json!({
        "format_version": 2,
        "header": {
            "name": display_name,
            "uuid": header_uuid,
            "version": [1, 0, 0]
        },
        "modules": [
            {
                "type": "skin_pack",
                "uuid": module_uuid,
                "version": [1, 0, 0]
            }
        ]
    });
    std::fs::write(
        pack_dir.join("manifest.json"),
        serde_json::to_string_pretty(&manifest)?,
    )?;

    let skins_json = serde_json::json!({
        "geometry": "skins.json",
        "skins": [
            {
                "localization_name": stem,
                "geometry": geometry,
                "texture": "skin.png",
                "type": "free"
            }
        ],
        "serialize_name": stem,
        "localization_name": stem
    });
    std::fs::write(
        pack_dir.join("skins.json"),
        serde_json::to_string_pretty(&skins_json)?,
    )?;

    let lang = format!("skinpack.{stem}={display_name}\nskin.{stem}.{stem}={display_name}\n");
    std::fs::write(texts_dir.join("en_US.lang"), lang)?;
    std::fs::write(pack_dir.join("skin.png"), bytes)?;

    Ok(ParsedPackManifest {
        name: display_name.to_string(),
        uuid: header_uuid,
        version: "1.0.0".to_string(),
        min_engine_version: None,
        module_types: vec!["skin_pack".to_string()],
        dependencies: Vec::new(),
    })
}

/// Extracts an archive into `<library_dir>/<sha256>/<com_mojang_category>/<pack_folder>/`
/// so it can be cleanly linked into `com.mojang` without copying during profile switches.
pub fn prepare_library_payload(
    library_root: &Path,
    sha256: &str,
    file_name: &str,
    project_type: &str,
    display_name: Option<&str>,
    skin_model: Option<&str>,
    bytes: &[u8],
    manifests: &[ParsedPackManifest],
) -> Result<(PathBuf, Option<ParsedPackManifest>), LauncherError> {
    let pack_lib_dir = library_root.join(sha256);
    let lower = file_name.to_ascii_lowercase();
    if lower.ends_with(".png") {
        std::fs::create_dir_all(&pack_lib_dir)?;
        let label = display_name
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                Path::new(file_name)
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("Veinry Skin")
            });
        let generated_manifest =
            prepare_png_skin_pack(&pack_lib_dir, sha256, file_name, label, skin_model, bytes)?;
        return Ok((pack_lib_dir, Some(generated_manifest)));
    }

    if pack_lib_dir.exists() {
        return Ok((pack_lib_dir, None));
    }
    std::fs::create_dir_all(&pack_lib_dir)?;

    if lower.ends_with(".mcstructure") {
        let folder = pack_lib_dir.join("structures");
        std::fs::create_dir_all(&folder)?;
        std::fs::write(folder.join(file_name), bytes)?;
        return Ok((pack_lib_dir, None));
    }

    let temp_extract = library_root.join(format!(".tmp_{sha256}"));
    if temp_extract.exists() {
        let _ = std::fs::remove_dir_all(&temp_extract);
    }

    if let Err(err) = extract_zip_to_dir(bytes, &temp_extract) {
        let _ = std::fs::remove_dir_all(&temp_extract);
        let _ = std::fs::remove_dir_all(&pack_lib_dir);
        return Err(err);
    }

    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .map(slugify)
        .unwrap_or_else(|| "pack".to_string());

    if project_type == "worlds" || lower.ends_with(".mcworld") || temp_extract.join("level.dat").exists() {
        let dest = pack_lib_dir.join("minecraftWorlds").join(&stem);
        std::fs::create_dir_all(dest.parent().unwrap())?;
        std::fs::rename(&temp_extract, &dest)?;
        return Ok((pack_lib_dir, None));
    }

    // Check for nested .mcpack archives inside an .mcaddon
    let mut nested_mcpacks = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&temp_extract) {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_file()
                && p.extension()
                    .and_then(|e| e.to_str())
                    .is_some_and(|e| e.eq_ignore_ascii_case("mcpack"))
            {
                nested_mcpacks.push(p);
            }
        }
    }

    if !nested_mcpacks.is_empty() {
        for (idx, nested_path) in nested_mcpacks.iter().enumerate() {
            let nested_bytes = std::fs::read(nested_path)?;
            let nested_name = nested_path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("subpack.mcpack");
            let nested_manifests = inspect_archive_bytes(&nested_bytes, nested_name)?;
            let cat = category_folder_for_manifest(nested_manifests.first(), project_type);
            let sub_stem = nested_path
                .file_stem()
                .and_then(|s| s.to_str())
                .map(slugify)
                .unwrap_or_else(|| format!("pack_{idx}"));
            let sub_dest = pack_lib_dir.join(cat).join(format!("{sub_stem}_{idx}"));
            extract_zip_to_dir(&nested_bytes, &sub_dest)?;
            flatten_single_root_if_manifest_nested(&sub_dest)?;
        }
        let _ = std::fs::remove_dir_all(&temp_extract);
        return Ok((pack_lib_dir, None));
    }

    // Check if root has manifest.json directly
    if temp_extract.join("manifest.json").exists() {
        let cat = category_folder_for_manifest(manifests.first(), project_type);
        let dest = pack_lib_dir.join(cat).join(&stem);
        std::fs::create_dir_all(dest.parent().unwrap())?;
        std::fs::rename(&temp_extract, &dest)?;
        return Ok((pack_lib_dir, None));
    }

    // Otherwise look for immediate subdirectories that contain manifest.json (standard .mcaddon layout)
    let mut moved_any = false;
    if let Ok(rd) = std::fs::read_dir(&temp_extract) {
        let mut idx = 0usize;
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_dir() && p.join("manifest.json").is_file() {
                let raw = std::fs::read(p.join("manifest.json"))?;
                let parsed = parse_manifest_json_bytes(&raw);
                let cat = category_folder_for_manifest(parsed.as_ref(), project_type);
                let sub_name = slugify(&entry.file_name().to_string_lossy());
                let dest = pack_lib_dir.join(cat).join(format!("{sub_name}_{idx}"));
                std::fs::create_dir_all(dest.parent().unwrap())?;
                std::fs::rename(&p, &dest)?;
                moved_any = true;
                idx += 1;
            }
        }
    }

    if !moved_any {
        let cat = category_folder_for_manifest(manifests.first(), project_type);
        let dest = pack_lib_dir.join(cat).join(&stem);
        std::fs::create_dir_all(dest.parent().unwrap())?;
        std::fs::rename(&temp_extract, &dest)?;
    } else {
        let _ = std::fs::remove_dir_all(&temp_extract);
    }

    Ok((pack_lib_dir, None))
}

fn flatten_single_root_if_manifest_nested(dir: &Path) -> Result<(), LauncherError> {
    if dir.join("manifest.json").exists() {
        return Ok(());
    }
    let children: Vec<PathBuf> = std::fs::read_dir(dir)?
        .flatten()
        .map(|e| e.path())
        .collect();
    if children.len() == 1 && children[0].is_dir() && children[0].join("manifest.json").exists() {
        let inner = &children[0];
        for entry in std::fs::read_dir(inner)?.flatten() {
            let to = dir.join(entry.file_name());
            std::fs::rename(entry.path(), to)?;
        }
        let _ = std::fs::remove_dir(inner);
    }
    Ok(())
}

pub async fn download_and_install_pack(
    http: &reqwest::Client,
    db: &LauncherDb,
    data_dir: &Path,
    req: DownloadInstallRequest,
) -> Result<LocalPack, LauncherError> {
    let sanitized_name = Path::new(&req.file_name)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| LauncherError::Validation("Invalid file_name".to_string()))?
        .to_string();

    // Fast path: if expected_sha256 is given and already verified locally, reuse it
    if let Some(expected) = req.expected_sha256.as_deref().map(str::trim).filter(|s| !s.is_empty())
        && let Some(existing) = db.find_pack_by_sha256(expected)?
        && Path::new(&existing.file_path).is_file()
    {
        let mut next_manifests = existing.manifests.clone();
        if sanitized_name.to_ascii_lowercase().ends_with(".png")
            && let Ok(bytes) = std::fs::read(&existing.file_path)
            && let Ok((_, Some(gm))) = prepare_library_payload(
                &data_dir.join("library"),
                &existing.sha256,
                &sanitized_name,
                &req.project_type,
                req.project_name.as_deref(),
                req.skin_model.as_deref(),
                &bytes,
                &existing.manifests,
            )
            && next_manifests.is_empty()
        {
            next_manifests.push(gm);
        }
        let updated = db.upsert_local_pack(
            &existing.sha256,
            &sanitized_name,
            &existing.file_path,
            existing.file_size,
            req.project_id.as_deref(),
            req.project_slug.as_deref(),
            req.project_name.as_deref(),
            &req.project_type,
            req.version_id.as_deref(),
            req.version_number.as_deref(),
            req.icon_url.as_deref(),
            &next_manifests,
            &req.dependencies,
        )?;
        if let Some(pid) = req.profile_id.as_deref() {
            db.add_pack_to_profile(pid, &updated.id, true)?;
        }
        return Ok(updated);
    }

    let tmp_dir = data_dir.join("tmp");
    std::fs::create_dir_all(&tmp_dir)?;
    let tmp_path = tmp_dir.join(format!("{}_{}", uuid::Uuid::new_v4(), sanitized_name));

    let response = http.get(&req.file_url).send().await?;
    if !response.status().is_success() {
        return Err(LauncherError::Validation(format!(
            "Download returned HTTP {}",
            response.status()
        )));
    }

    let mut file = std::fs::File::create(&tmp_path)?;
    let mut hasher = Sha256::new();
    let mut total_size: u64 = 0;
    let mut stream = response.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res?;
        file.write_all(&chunk)?;
        hasher.update(&chunk);
        total_size += chunk.len() as u64;
    }
    file.flush()?;
    drop(file);

    let actual_sha256 = hex::encode(hasher.finalize());
    if let Some(expected) = req.expected_sha256.as_deref().map(str::trim).filter(|s| !s.is_empty())
        && !actual_sha256.eq_ignore_ascii_case(expected)
    {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(LauncherError::ChecksumMismatch {
            expected: expected.to_string(),
            actual: actual_sha256,
        });
    }

    let pack_storage_dir = data_dir.join("packs").join(&actual_sha256);
    std::fs::create_dir_all(&pack_storage_dir)?;
    let final_path = pack_storage_dir.join(&sanitized_name);
    if !final_path.exists() {
        std::fs::rename(&tmp_path, &final_path)?;
    } else {
        let _ = std::fs::remove_file(&tmp_path);
    }

    let bytes = std::fs::read(&final_path)?;
    let mut manifests = inspect_archive_bytes(&bytes, &sanitized_name)?;
    let library_root = data_dir.join("library");
    let (_, generated_manifest) = prepare_library_payload(
        &library_root,
        &actual_sha256,
        &sanitized_name,
        &req.project_type,
        req.project_name.as_deref(),
        req.skin_model.as_deref(),
        &bytes,
        &manifests,
    )?;
    if let Some(gm) = generated_manifest {
        manifests.push(gm);
    }

    let local_pack = db.upsert_local_pack(
        &actual_sha256,
        &sanitized_name,
        &final_path.to_string_lossy(),
        total_size,
        req.project_id.as_deref(),
        req.project_slug.as_deref(),
        req.project_name.as_deref(),
        &req.project_type,
        req.version_id.as_deref(),
        req.version_number.as_deref(),
        req.icon_url.as_deref(),
        &manifests,
        &req.dependencies,
    )?;

    if let Some(pid) = req.profile_id.as_deref() {
        db.add_pack_to_profile(pid, &local_pack.id, true)?;
    }

    Ok(local_pack)
}

pub fn import_local_pack_file(
    db: &LauncherDb,
    data_dir: &Path,
    source_path: &Path,
    project_type_hint: Option<&str>,
    profile_id: Option<&str>,
) -> Result<LocalPack, LauncherError> {
    if !source_path.is_file() {
        return Err(LauncherError::NotFound(format!(
            "File not found: {}",
            source_path.display()
        )));
    }
    let file_name = source_path
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| LauncherError::Validation("Invalid file name".to_string()))?
        .to_string();

    let bytes = std::fs::read(source_path)?;
    import_local_pack_bytes(
        db,
        data_dir,
        &file_name,
        &bytes,
        project_type_hint,
        None,
        profile_id,
    )
}

pub fn import_local_pack_bytes(
    db: &LauncherDb,
    data_dir: &Path,
    raw_file_name: &str,
    bytes: &[u8],
    project_type_hint: Option<&str>,
    skin_model: Option<&str>,
    profile_id: Option<&str>,
) -> Result<LocalPack, LauncherError> {
    if bytes.is_empty() {
        return Err(LauncherError::Validation(
            "Imported pack file is empty".to_string(),
        ));
    }

    let file_name = Path::new(raw_file_name)
        .file_name()
        .and_then(|s| s.to_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| LauncherError::Validation("Invalid file name".to_string()))?
        .to_string();

    let lower = file_name.to_ascii_lowercase();
    let supported = lower.ends_with(".mcpack")
        || lower.ends_with(".mcaddon")
        || lower.ends_with(".mcworld")
        || lower.ends_with(".mcstructure")
        || lower.ends_with(".png")
        || lower.ends_with(".zip");
    if !supported {
        return Err(LauncherError::Validation(format!(
            "Unsupported file type \"{file_name}\". Supported: .mcpack, .mcaddon, .mcworld, .mcstructure, .png, .zip"
        )));
    }

    let file_size = bytes.len() as u64;
    let sha256 = hex::encode(Sha256::digest(bytes));
    let mut manifests = inspect_archive_bytes(bytes, &file_name)?;

    let inferred_type = project_type_hint
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| infer_project_type(&file_name, &manifests));

    let pack_storage_dir = data_dir.join("packs").join(&sha256);
    std::fs::create_dir_all(&pack_storage_dir)?;
    let final_path = pack_storage_dir.join(&file_name);
    if !final_path.exists() {
        std::fs::write(&final_path, bytes)?;
    }

    let (_, generated_manifest) = prepare_library_payload(
        &data_dir.join("library"),
        &sha256,
        &file_name,
        &inferred_type,
        None,
        skin_model,
        bytes,
        &manifests,
    )?;
    if let Some(gm) = generated_manifest {
        manifests.push(gm);
    }

    if manifests.is_empty()
        && let Some(existing) = db.find_pack_by_sha256(&sha256)?
        && !existing.manifests.is_empty()
    {
        manifests = existing.manifests;
    }

    let display_name = manifests
        .first()
        .map(|m| m.name.clone())
        .unwrap_or_else(|| file_name.clone());

    let local_pack = db.upsert_local_pack(
        &sha256,
        &file_name,
        &final_path.to_string_lossy(),
        file_size,
        None,
        None,
        Some(&display_name),
        &inferred_type,
        None,
        manifests.first().map(|m| m.version.as_str()),
        None,
        &manifests,
        &[],
    )?;

    if let Some(pid) = profile_id {
        db.add_pack_to_profile(pid, &local_pack.id, true)?;
    }

    Ok(local_pack)
}

fn infer_project_type(file_name: &str, manifests: &[ParsedPackManifest]) -> String {
    let lower = file_name.to_ascii_lowercase();
    if lower.ends_with(".mcworld") {
        return "worlds".to_string();
    }
    if lower.ends_with(".mcstructure") {
        return "schematics".to_string();
    }
    if lower.ends_with(".png") {
        return "skins".to_string();
    }
    if lower.ends_with(".mcaddon") || manifests.len() > 1 {
        return "addons".to_string();
    }
    if let Some(m) = manifests.first() {
        if m.module_types.iter().any(|t| t == "skin_pack") {
            return "skins".to_string();
        }
        if m.module_types
            .iter()
            .any(|t| t == "data" || t == "script")
        {
            return "behavior-packs".to_string();
        }
    }
    "resource-packs".to_string()
}

pub fn analyze_profile_conflicts(db: &LauncherDb, profile_id: &str) -> Result<ProfileConflictReport, LauncherError> {
    let entries = db.list_profile_packs(profile_id)?;
    let enabled_packs: Vec<&LocalPack> = entries
        .iter()
        .filter(|e| e.enabled)
        .map(|e| &e.pack)
        .collect();

    let mut uuid_owners: HashMap<String, Vec<(&str, String)>> = HashMap::new();
    let mut present_uuids: HashSet<String> = HashSet::new();
    let mut present_project_ids: HashSet<String> = HashSet::new();

    for pack in &enabled_packs {
        if let Some(pid) = &pack.project_id {
            present_project_ids.insert(pid.clone());
        }
        let pack_label = pack
            .project_name
            .as_deref()
            .unwrap_or(&pack.file_name)
            .to_string();

        for m in &pack.manifests {
            let norm_uuid = m.uuid.trim().to_ascii_lowercase();
            if norm_uuid.is_empty() {
                continue;
            }
            present_uuids.insert(norm_uuid.clone());
            uuid_owners
                .entry(norm_uuid)
                .or_default()
                .push((&pack.id, pack_label.clone()));
        }
    }

    let mut duplicate_uuids = Vec::new();
    for (uuid, owners) in uuid_owners {
        let unique_pack_ids: HashSet<&str> = owners.iter().map(|(id, _)| *id).collect();
        if unique_pack_ids.len() > 1 {
            duplicate_uuids.push(UuidConflict {
                uuid,
                pack_ids: owners.iter().map(|(id, _)| (*id).to_string()).collect(),
                pack_names: owners.into_iter().map(|(_, name)| name).collect(),
            });
        }
    }

    let mut missing_manifest_dependencies = Vec::new();
    let mut missing_project_dependencies = Vec::new();

    for pack in &enabled_packs {
        let pack_label = pack
            .project_name
            .as_deref()
            .unwrap_or(&pack.file_name)
            .to_string();

        for m in &pack.manifests {
            for dep in &m.dependencies {
                if let Some(req_uuid) = &dep.uuid {
                    let norm_req = req_uuid.trim().to_ascii_lowercase();
                    if !norm_req.is_empty() && !present_uuids.contains(&norm_req) {
                        missing_manifest_dependencies.push(MissingManifestDep {
                            pack_id: pack.id.clone(),
                            pack_name: pack_label.clone(),
                            required_uuid: req_uuid.clone(),
                            required_version: dep.version.clone(),
                        });
                    }
                }
            }
        }

        for proj_dep in &pack.dependencies {
            if proj_dep.dependency_type == "required"
                && !present_project_ids.contains(&proj_dep.project_id)
            {
                missing_project_dependencies.push(MissingProjectDep {
                    pack_id: pack.id.clone(),
                    pack_name: pack_label.clone(),
                    project_id: proj_dep.project_id.clone(),
                    slug: proj_dep.slug.clone(),
                    name: proj_dep.name.clone(),
                    project_type: proj_dep.project_type.clone(),
                });
            }
        }
    }

    let has_errors = !duplicate_uuids.is_empty()
        || !missing_manifest_dependencies.is_empty()
        || !missing_project_dependencies.is_empty();

    Ok(ProfileConflictReport {
        has_errors,
        duplicate_uuids,
        missing_manifest_dependencies,
        missing_project_dependencies,
    })
}

fn create_dir_link(target: &Path, link_path: &Path) -> Result<(), LauncherError> {
    if let Some(parent) = link_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    #[cfg(target_os = "windows")]
    {
        if junction::create(target, link_path).is_ok() {
            return Ok(());
        }
        // Fallback copy if target is on a filesystem that rejects junctions
        copy_dir_fallback(target, link_path)
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::os::unix::fs::symlink(target, link_path)?;
        Ok(())
    }
}

#[cfg(target_os = "windows")]
fn copy_dir_fallback(src: &Path, dst: &Path) -> Result<(), LauncherError> {
    std::fs::create_dir_all(dst)?;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir_fallback(&from, &to)?;
        } else if entry.file_type()?.is_file() {
            std::fs::copy(&from, &to)?;
        }
    }
    Ok(())
}

fn remove_managed_entry(path: &Path) {
    if !path.exists() && path.symlink_metadata().is_err() {
        return;
    }
    #[cfg(target_os = "windows")]
    {
        if junction::exists(path).unwrap_or(false) {
            let _ = junction::delete(path);
            let _ = std::fs::remove_dir(path);
            return;
        }
    }
    if let Ok(meta) = path.symlink_metadata() {
        if meta.file_type().is_symlink() {
            let _ = std::fs::remove_file(path).or_else(|_| std::fs::remove_dir(path));
        } else if meta.is_dir() {
            let _ = std::fs::remove_dir_all(path);
        } else {
            let _ = std::fs::remove_file(path);
        }
    }
}

pub fn sync_profile_to_com_mojang(
    db: &LauncherDb,
    data_dir: &Path,
    profile_id: &str,
    com_mojang_dir: &Path,
) -> Result<SyncProfileResult, LauncherError> {
    sync_profile_dir_internal(db, data_dir, profile_id, com_mojang_dir, true, false)
}

pub fn sync_instance_dir_only(
    db: &LauncherDb,
    data_dir: &Path,
    profile_id: &str,
    instance_dir: &Path,
) -> Result<SyncProfileResult, LauncherError> {
    let inst_com_mojang = instance_dir.join("games").join("com.mojang");
    sync_profile_dir_internal(db, data_dir, profile_id, &inst_com_mojang, false, false)
}

fn zip_dir_recursive(
    base_dir: &Path,
    current_dir: &Path,
    writer: &mut zip::ZipWriter<std::fs::File>,
    options: zip::write::SimpleFileOptions,
) -> Result<(), LauncherError> {
    for entry in std::fs::read_dir(current_dir)? {
        let entry = entry?;
        let path = entry.path();
        let rel = path
            .strip_prefix(base_dir)
            .map_err(|e| LauncherError::Runtime(e.to_string()))?;
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        if path.is_dir() {
            writer.add_directory(format!("{rel_str}/"), options)?;
            zip_dir_recursive(base_dir, &path, writer, options)?;
        } else if path.is_file() {
            writer.start_file(rel_str, options)?;
            let mut f = std::fs::File::open(&path)?;
            std::io::copy(&mut f, writer)?;
        }
    }
    Ok(())
}

pub fn prepare_android_import_file(data_dir: &Path, pack: &LocalPack) -> Result<PathBuf, LauncherError> {
    let src = PathBuf::from(&pack.file_path);
    let lower = pack.file_name.to_ascii_lowercase();
    if lower.ends_with(".mcpack")
        || lower.ends_with(".mcaddon")
        || lower.ends_with(".mcworld")
        || lower.ends_with(".mctemplate")
    {
        return Ok(src);
    }

    // PNG skin (or .zip): zip the prepared library payload into a .mcpack archive so
    // com.mojang.minecraftpe's Intent filter accepts it directly via FileProvider.
    let lib_dir = data_dir.join("library").join(&pack.sha256);
    if lib_dir.is_dir() {
        let stem = Path::new(&pack.file_name)
            .file_stem()
            .and_then(|s| s.to_str())
            .map(slugify)
            .unwrap_or_else(|| "veinry-pack".to_string());
        let dest = data_dir
            .join("packs")
            .join(&pack.sha256)
            .join(format!("{stem}.mcpack"));
        if !dest.is_file() {
            if let Some(parent) = dest.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let file = std::fs::File::create(&dest)?;
            let mut writer = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Deflated);
            zip_dir_recursive(&lib_dir, &lib_dir, &mut writer, options)?;
            writer.finish()?;
        }
        return Ok(dest);
    }

    Ok(src)
}

pub fn sync_worlds_to_user_com_mojang(
    db: &LauncherDb,
    data_dir: &Path,
    profile_id: &str,
    user_com_mojang_dir: &Path,
) -> Result<SyncProfileResult, LauncherError> {
    sync_profile_dir_internal(db, data_dir, profile_id, user_com_mojang_dir, false, true)
}

fn sync_profile_dir_internal(
    db: &LauncherDb,
    data_dir: &Path,
    profile_id: &str,
    com_mojang_dir: &Path,
    mark_active: bool,
    worlds_only: bool,
) -> Result<SyncProfileResult, LauncherError> {
    let entries = db.list_profile_packs(profile_id)?;
    let conflicts = analyze_profile_conflicts(db, profile_id)?;
    std::fs::create_dir_all(com_mojang_dir)?;

    let index_path = com_mojang_dir.join(MANAGED_INDEX_FILE);
    let mut removed_previous_count = 0usize;
    if index_path.is_file()
        && let Ok(raw) = std::fs::read_to_string(&index_path)
        && let Ok(prev) = serde_json::from_str::<ManagedComMojangIndex>(&raw)
    {
        for rel in prev.entries {
            if let Some(clean_rel) = sanitize_rel_path(&rel) {
                remove_managed_entry(&com_mojang_dir.join(clean_rel));
                removed_previous_count += 1;
            }
        }
    }

    let mut new_managed_entries = Vec::new();
    let library_root = data_dir.join("library");
    let category_dirs: &[&str] = if worlds_only {
        &["minecraftWorlds"]
    } else {
        &[
            "resource_packs",
            "behavior_packs",
            "skin_packs",
            "world_templates",
            "minecraftWorlds",
        ]
    };

    for entry in entries.iter().filter(|e| e.enabled) {
        let pack = &entry.pack;
        let pack_lib_dir = library_root.join(&pack.sha256);
        if !pack_lib_dir.is_dir() {
            continue;
        }
        let short_hash = &pack.sha256[..pack.sha256.len().min(8)];

        for category_dir in category_dirs {
            let src_cat_dir = pack_lib_dir.join(category_dir);
            if !src_cat_dir.is_dir() {
                continue;
            }
            if let Ok(rd) = std::fs::read_dir(&src_cat_dir) {
                for sub in rd.flatten() {
                    let src_sub = sub.path();
                    if !src_sub.is_dir() {
                        continue;
                    }
                    let sub_name = slugify(&sub.file_name().to_string_lossy());
                    let link_name = format!("vr_{short_hash}_{sub_name}");
                    let rel_str = format!("{category_dir}/{link_name}");
                    let dst_path = com_mojang_dir.join(category_dir).join(&link_name);
                    remove_managed_entry(&dst_path);
                    create_dir_link(&src_sub, &dst_path)?;
                    new_managed_entries.push(rel_str);
                }
            }
        }

        if !worlds_only {
            // Single-file assets (skins PNG / schematics)
            for file_cat in ["custom_skins", "structures"] {
                let src_cat = pack_lib_dir.join(file_cat);
                if !src_cat.is_dir() {
                    continue;
                }
                if let Ok(rd) = std::fs::read_dir(&src_cat) {
                    for f in rd.flatten() {
                        let src_file = f.path();
                        if !src_file.is_file() {
                            continue;
                        }
                        let fname = f.file_name().to_string_lossy().to_string();
                        let link_name = format!("vr_{short_hash}_{fname}");
                        let dst_cat = com_mojang_dir.join(file_cat);
                        std::fs::create_dir_all(&dst_cat)?;
                        std::fs::copy(&src_file, dst_cat.join(&link_name))?;
                        new_managed_entries.push(format!("{file_cat}/{link_name}"));
                    }
                }
            }
        }
    }

    let linked_count = new_managed_entries.len();
    let next_index = ManagedComMojangIndex {
        profile_id: profile_id.to_string(),
        entries: new_managed_entries,
    };
    std::fs::write(&index_path, serde_json::to_string_pretty(&next_index)?)?;
    if mark_active {
        db.set_kv("active_profile_id", Some(profile_id))?;
    }

    Ok(SyncProfileResult {
        profile_id: profile_id.to_string(),
        com_mojang_dir: com_mojang_dir.to_string_lossy().to_string(),
        linked_count,
        removed_previous_count,
        conflicts,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use zip::write::SimpleFileOptions;

    fn build_test_mcpack(name: &str, uuid: &str, module_type: &str, dep_uuid: Option<&str>) -> Vec<u8> {
        let mut cursor = std::io::Cursor::new(Vec::new());
        {
            let mut zip = zip::ZipWriter::new(&mut cursor);
            let opts = SimpleFileOptions::default();
            zip.start_file("manifest.json", opts).unwrap();
            let deps_json = if let Some(du) = dep_uuid {
                serde_json::json!([{ "uuid": du, "version": [1, 0, 0] }])
            } else {
                serde_json::json!([])
            };
            let manifest = serde_json::json!({
                "format_version": 2,
                "header": {
                    "name": name,
                    "uuid": uuid,
                    "version": [1, 0, 0],
                    "min_engine_version": [1, 21, 0]
                },
                "modules": [{ "type": module_type, "uuid": uuid::Uuid::new_v4().to_string(), "version": [1, 0, 0] }],
                "dependencies": deps_json
            });
            zip.write_all(manifest.to_string().as_bytes()).unwrap();
            zip.start_file("textures/ui/sample.txt", opts).unwrap();
            zip.write_all(b"frost-cobalt").unwrap();
            zip.finish().unwrap();
        }
        cursor.into_inner()
    }

    #[test]
    fn imports_packs_detects_uuid_conflicts_and_syncs_safely() {
        let temp = tempfile::tempdir().unwrap();
        let data_dir = temp.path().join("veinry_data");
        let com_mojang = temp.path().join("com.mojang");

        // Pre-existing user pack that Veinry must NEVER delete
        let user_pack_dir = com_mojang.join("resource_packs").join("my_personal_pack");
        std::fs::create_dir_all(&user_pack_dir).unwrap();
        std::fs::write(user_pack_dir.join("keep.txt"), b"important").unwrap();

        let db = LauncherDb::open_in_memory().unwrap();
        let profile = db
            .create_profile("Test Profile", "26.65", None, None, "", "#5EB2E5")
            .unwrap();

        let rp_bytes = build_test_mcpack("Frost RP", "11111111-1111-1111-1111-111111111111", "resources", None);
        let rp_src = temp.path().join("frost-rp.mcpack");
        std::fs::write(&rp_src, &rp_bytes).unwrap();

        let bp_bytes = build_test_mcpack(
            "Frost BP",
            "22222222-2222-2222-2222-222222222222",
            "data",
            Some("11111111-1111-1111-1111-111111111111"),
        );
        let bp_src = temp.path().join("frost-bp.mcpack");
        std::fs::write(&bp_src, &bp_bytes).unwrap();

        let rp_pack = import_local_pack_file(&db, &data_dir, &rp_src, None, Some(&profile.id)).unwrap();
        let _bp_pack = import_local_pack_file(&db, &data_dir, &bp_src, None, Some(&profile.id)).unwrap();

        let clean_report = analyze_profile_conflicts(&db, &profile.id).unwrap();
        assert!(!clean_report.has_errors);

        let sync1 = sync_profile_to_com_mojang(&db, &data_dir, &profile.id, &com_mojang).unwrap();
        assert_eq!(sync1.linked_count, 2);
        assert!(user_pack_dir.join("keep.txt").is_file());

        // Add duplicate UUID pack -> conflict detected
        let dup_bytes = build_test_mcpack("Dup RP", "11111111-1111-1111-1111-111111111111", "resources", None);
        let dup_src = temp.path().join("dup-rp.mcpack");
        std::fs::write(&dup_src, &dup_bytes).unwrap();
        let _dup = import_local_pack_file(&db, &data_dir, &dup_src, None, Some(&profile.id)).unwrap();

        let dup_report = analyze_profile_conflicts(&db, &profile.id).unwrap();
        assert!(dup_report.has_errors);
        assert_eq!(dup_report.duplicate_uuids.len(), 1);

        // Disable original RP -> missing dependency for BP detected
        db.toggle_profile_pack(&profile.id, &rp_pack.id, false).unwrap();
        let sync2 = sync_profile_to_com_mojang(&db, &data_dir, &profile.id, &com_mojang).unwrap();
        assert_eq!(sync2.removed_previous_count, 2);
        assert!(user_pack_dir.join("keep.txt").is_file());
    }

    #[test]
    fn converts_png_skin_into_bedrock_skin_pack_on_install() {
        let temp = tempfile::tempdir().unwrap();
        let data_dir = temp.path().join("veinry_data");
        let com_mojang = temp.path().join("com.mojang");

        let db = LauncherDb::open_in_memory().unwrap();
        let profile = db
            .create_profile("Skin Test", "26.65", None, None, "", "#5EB2E5")
            .unwrap();

        let png_src = temp.path().join("frost-knight.png");
        std::fs::write(&png_src, b"\x89PNG\r\n\x1a\nfakepngdata").unwrap();

        let skin_pack =
            import_local_pack_file(&db, &data_dir, &png_src, Some("skins"), Some(&profile.id))
                .unwrap();
        assert_eq!(skin_pack.project_type, "skins");
        assert_eq!(skin_pack.manifests.len(), 1);
        assert_eq!(skin_pack.manifests[0].module_types, vec!["skin_pack"]);

        let sync = sync_profile_to_com_mojang(&db, &data_dir, &profile.id, &com_mojang).unwrap();
        assert!(sync.linked_count >= 2);
        let skin_packs_dir = com_mojang.join("skin_packs");
        assert!(skin_packs_dir.is_dir());
        let linked_pack = std::fs::read_dir(&skin_packs_dir)
            .unwrap()
            .flatten()
            .next()
            .unwrap()
            .path();
        assert!(linked_pack.join("manifest.json").is_file());
        assert!(linked_pack.join("skins.json").is_file());
        assert!(linked_pack.join("skin.png").is_file());
        assert!(linked_pack.join("texts").join("en_US.lang").is_file());

        // Disable pack and sync instance dir -> unlinked from instance com.mojang, preserved in library/
        db.toggle_profile_pack(&profile.id, &skin_pack.id, false).unwrap();
        let instance_dir = temp.path().join("instances").join("skin-test");
        let sync_off = sync_instance_dir_only(&db, &data_dir, &profile.id, &instance_dir).unwrap();
        assert_eq!(sync_off.linked_count, 0);
        assert!(data_dir.join("library").join(&skin_pack.sha256).is_dir());

        // Re-enable -> immediately linked into instance com.mojang again
        db.toggle_profile_pack(&profile.id, &skin_pack.id, true).unwrap();
        let sync_on = sync_instance_dir_only(&db, &data_dir, &profile.id, &instance_dir).unwrap();
        assert!(sync_on.linked_count >= 2);
        assert!(instance_dir.join("games").join("com.mojang").join("skin_packs").is_dir());
    }

    #[test]
    fn imports_external_pack_and_slim_skin_from_raw_bytes() {
        let temp = tempfile::tempdir().unwrap();
        let data_dir = temp.path().join("veinry_data");
        let db = LauncherDb::open_in_memory().unwrap();
        let profile = db
            .create_profile("Byte Import", "26.65", None, None, "", "grass")
            .unwrap();

        let mcpack_bytes = build_test_mcpack(
            "External Shader",
            "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            "resources",
            None,
        );
        let imported_pack = import_local_pack_bytes(
            &db,
            &data_dir,
            "external-shader.mcpack",
            &mcpack_bytes,
            None,
            None,
            Some(&profile.id),
        )
        .unwrap();
        assert_eq!(imported_pack.project_type, "resource-packs");
        assert_eq!(imported_pack.project_name.as_deref(), Some("External Shader"));

        let imported_skin = import_local_pack_bytes(
            &db,
            &data_dir,
            "alex-frost.png",
            b"\x89PNG\r\n\x1a\nslimskin",
            None,
            Some("slim"),
            Some(&profile.id),
        )
        .unwrap();
        assert_eq!(imported_skin.project_type, "skins");
        assert_eq!(db.list_profile_packs(&profile.id).unwrap().len(), 2);

        let skins_json = std::fs::read_to_string(
            data_dir
                .join("library")
                .join(&imported_skin.sha256)
                .join("skin_packs")
                .join("alex-frost")
                .join("skins.json"),
        )
        .unwrap();
        assert!(skins_json.contains("geometry.humanoid.customSlim"));
    }
}
