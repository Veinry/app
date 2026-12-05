use std::path::Path;

use crate::{
    error::LauncherError,
    models::{BedrockVersionCatalog, DownloadBedrockVersionInput},
};

pub const MC_W10_VERSIONDB_URL: &str =
    "https://raw.githubusercontent.com/MCMrARM/mc-w10-versiondb/master/versions.json.min";
pub const UWP_RAYTH_VERSIONDB_URL: &str = "https://www.raythnetwork.co.uk/versions.php?type=json";
pub const GDK_VERSIONDB_GITHUB_URL: &str =
    "https://raw.githubusercontent.com/LiteLDev/minecraft-windows-gdk-version-db/refs/heads/main/historical_versions.json";
pub const GDK_VERSIONDB_PROXY_URL: &str =
    "https://github.bibk.top/LiteLDev/minecraft-windows-gdk-version-db/raw/refs/heads/main/historical_versions.json";
pub const GDK_LINKS_URL: &str =
    "https://raw.githubusercontent.com/MinecraftBedrockArchiver/GdkLinks/refs/heads/master/urls.json";
pub const ANDROID_VERSIONDB_URL: &str =
    "https://raw.githubusercontent.com/minecraft-linux/mcpelauncher-versiondb/master/versions.arm64-v8a.json.min";

pub enum ResolvedBedrockPackage {
    GdkMsixvc { urls: Vec<String> },
    UwpAppx { url: String },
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
    let section = root
        .get(if is_preview { "preview" } else { "release" })?
        .as_object()?;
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

pub async fn resolve_bedrock_package_source(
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

    if let Some(urls) = lookup_gdk_msixvc_urls(http, clean_version, is_preview_channel).await {
        return Ok(ResolvedBedrockPackage::GdkMsixvc { urls });
    }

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

pub fn parse_android_versiondb_catalog_json(json_str: &str) -> Option<BedrockVersionCatalog> {
    let rows: Vec<serde_json::Value> = serde_json::from_str(json_str).ok()?;
    let mut release_pairs: Vec<(String, (u32, u32, u32, u32))> = Vec::new();
    let mut preview_pairs: Vec<(String, (u32, u32, u32, u32))> = Vec::new();
    let mut seen_rel = std::collections::HashSet::new();
    let mut seen_prev = std::collections::HashSet::new();

    for row in rows {
        let Some(arr) = row.as_array() else {
            continue;
        };
        if arr.len() < 3 {
            continue;
        }
        let Some(code) = arr[0].as_i64() else {
            continue;
        };
        let Some(ver) = arr[1].as_str().map(str::trim).filter(|s| !s.is_empty()) else {
            continue;
        };
        if code <= 0 {
            continue;
        }
        let sort_key = version_sort_key(ver);
        if sort_key < (1, 21, 80, 0) {
            continue;
        }
        let is_beta = arr[2].as_i64().unwrap_or(0) == 1;
        if is_beta {
            if seen_prev.insert(ver.to_string()) {
                preview_pairs.push((ver.to_string(), sort_key));
            }
        } else if seen_rel.insert(ver.to_string()) {
            release_pairs.push((ver.to_string(), sort_key));
        }
    }

    if release_pairs.is_empty() && preview_pairs.is_empty() {
        return None;
    }

    release_pairs.sort_by(|a, b| b.1.cmp(&a.1));
    preview_pairs.sort_by(|a, b| b.1.cmp(&a.1));

    Some(BedrockVersionCatalog {
        release: release_pairs.into_iter().map(|(v, _)| v).collect(),
        preview: preview_pairs.into_iter().map(|(v, _)| v).collect(),
        source: "mcpelauncher-versiondb-arm64".to_string(),
    })
}

pub fn find_android_version_code_in_versiondb_json(
    json_str: &str,
    target_version: &str,
    is_preview: bool,
) -> Option<i64> {
    let target = target_version.trim();
    if target.is_empty() {
        return None;
    }
    let rows: Vec<serde_json::Value> = serde_json::from_str(json_str).ok()?;
    let mut fallback_match: Option<i64> = None;

    for row in rows.into_iter().rev() {
        let Some(arr) = row.as_array() else {
            continue;
        };
        if arr.len() < 3 {
            continue;
        }
        let Some(code) = arr[0].as_i64() else {
            continue;
        };
        let Some(ver) = arr[1].as_str().map(str::trim) else {
            continue;
        };
        if code <= 0 || !ver.eq_ignore_ascii_case(target) {
            continue;
        }
        let row_is_beta = arr[2].as_i64().unwrap_or(0) == 1;
        if row_is_beta == is_preview {
            return Some(code);
        }
        if fallback_match.is_none() {
            fallback_match = Some(code);
        }
    }
    fallback_match
}

pub fn fallback_bedrock_version_catalog() -> BedrockVersionCatalog {
    #[cfg(target_os = "android")]
    {
        return BedrockVersionCatalog {
            release: vec![
                "1.26.66.1",
                "1.26.62.1",
                "1.26.60.4",
                "1.26.52.3",
                "1.26.51.1",
                "1.26.50.4",
                "1.26.45.1",
                "1.21.132.1",
                "1.21.131.1",
                "1.21.130.3",
                "1.21.124.2",
                "1.21.120.4",
                "1.21.114.1",
                "1.21.101.1",
                "1.21.94.1",
                "1.21.82.1",
            ]
            .into_iter()
            .map(ToOwned::to_owned)
            .collect(),
            preview: vec![
                "1.26.70.26",
                "1.26.70.24",
                "1.26.70.20",
                "1.26.60.30",
                "1.26.50.27",
            ]
            .into_iter()
            .map(ToOwned::to_owned)
            .collect(),
            source: "android-fallback".to_string(),
        };
    }

    #[cfg(not(target_os = "android"))]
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
    #[cfg(target_os = "android")]
    {
        if let Ok(resp) = http
            .get(ANDROID_VERSIONDB_URL)
            .timeout(std::time::Duration::from_secs(8))
            .send()
            .await
            && resp.status().is_success()
            && let Ok(text) = resp.text().await
            && let Some(parsed) = parse_android_versiondb_catalog_json(&text)
        {
            return parsed;
        }
        return fallback_bedrock_version_catalog();
    }

    #[cfg(not(target_os = "android"))]
    {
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

    #[test]
    fn parses_android_versiondb_catalog_and_version_codes() {
        let json = r#"[
            [943160002, "1.16.0.2", 0],
            [972108001, "1.21.80.3", 0],
            [972606601, "1.26.66.1", 0],
            [972607026, "1.26.70.26", 1]
        ]"#;
        let cat = parse_android_versiondb_catalog_json(json).unwrap();
        assert_eq!(cat.release, vec!["1.26.66.1", "1.21.80.3"]);
        assert_eq!(cat.preview, vec!["1.26.70.26"]);
        assert_eq!(
            find_android_version_code_in_versiondb_json(json, "1.26.66.1", false),
            Some(972606601)
        );
        assert_eq!(
            find_android_version_code_in_versiondb_json(json, "1.26.70.26", true),
            Some(972607026)
        );
    }
}
