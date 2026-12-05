use std::path::{Path, PathBuf};

#[cfg(target_os = "linux")]
use base64::{Engine as _, engine::general_purpose::STANDARD as B64};
#[cfg(target_os = "linux")]
use chrono::DateTime;
#[cfg(target_os = "linux")]
use serde_json::{Value, json};
#[cfg(target_os = "linux")]
use uuid::Uuid;

use crate::error::LauncherError;

#[cfg(target_os = "linux")]
use super::linux::{MSA_XBL_CLIENT_ID, fetch_xodus_xbl_tickets};

pub fn preauth_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("linux-engine").join("winegdk-preauth")
}

pub fn preauth_device_json_path(data_dir: &Path) -> PathBuf {
    preauth_dir(data_dir).join("device.json")
}

#[cfg(target_os = "linux")]
fn parse_expiry_epoch(iso: &str) -> Option<i64> {
    let trimmed = iso.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(dt.timestamp());
    }
    if let Ok(naive) = chrono::NaiveDateTime::parse_from_str(
        trimmed.trim_end_matches('Z'),
        "%Y-%m-%dT%H:%M:%S%.f",
    ) {
        return Some(naive.and_utc().timestamp());
    }
    None
}

#[cfg(target_os = "linux")]
fn cached_preauth_is_fresh(path: &Path) -> bool {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return false;
    };
    let Ok(v) = serde_json::from_str::<Value>(&raw) else {
        return false;
    };
    let now = chrono::Utc::now().timestamp();
    let min_ttl = 1800;

    for (tok_key, exp_key) in [
        ("device_token", Some("device_token_expiry")),
        ("user_token", Some("user_token_expiry")),
        ("xbl_token", Some("xbl_token_expiry")),
        ("sisu_token", Some("sisu_expiry")),
        ("mp_token", Some("mp_expiry")),
        ("realms_token", Some("realms_expiry")),
    ] {
        if v.get(tok_key)
            .and_then(Value::as_str)
            .is_none_or(|s| s.trim().is_empty())
        {
            return false;
        }
        if let Some(ek) = exp_key {
            let Some(exp_str) = v.get(ek).and_then(Value::as_str) else {
                return false;
            };
            let Some(epoch) = parse_expiry_epoch(exp_str) else {
                return false;
            };
            if epoch <= now + min_ttl {
                return false;
            }
        }
    }
    v.get("xbl_xuid")
        .and_then(Value::as_str)
        .is_some_and(|s| !s.is_empty())
}

#[cfg(target_os = "linux")]
struct DeviceKeyMaterial {
    device_id: String,
    pkey: openssl::pkey::PKey<openssl::pkey::Private>,
    x_bytes: Vec<u8>,
    y_bytes: Vec<u8>,
    ecc_blob_b64: String,
}

#[cfg(target_os = "linux")]
fn load_or_create_device_key(cache: &Path) -> Result<DeviceKeyMaterial, LauncherError> {
    use openssl::{
        bn::BigNumContext,
        ec::{EcGroup, EcKey, PointConversionForm},
        nid::Nid,
        pkey::PKey,
    };
    use std::os::unix::fs::PermissionsExt;

    std::fs::create_dir_all(cache)?;
    let _ = std::fs::set_permissions(cache, std::fs::Permissions::from_mode(0o700));

    let key_path = cache.join("device-key.pem");
    let id_path = cache.join("device-id.txt");

    let (ec_key, device_id) = if key_path.is_file() && id_path.is_file() {
        let pem = std::fs::read(&key_path)?;
        let did = std::fs::read_to_string(&id_path)?.trim().to_string();
        if let Ok(pkey) = PKey::private_key_from_pem(&pem)
            && let Ok(ec) = pkey.ec_key()
            && !did.is_empty()
        {
            (ec, did)
        } else {
            let group = EcGroup::from_curve_name(Nid::X9_62_PRIME256V1)
                .map_err(|e| LauncherError::Runtime(format!("OpenSSL EC group error: {e}")))?;
            let ec = EcKey::generate(&group)
                .map_err(|e| LauncherError::Runtime(format!("OpenSSL EC generate error: {e}")))?;
            let did = format!("{{{}}}", Uuid::new_v4());
            let pem_bytes = ec
                .private_key_to_pem()
                .map_err(|e| LauncherError::Runtime(format!("OpenSSL PEM encode error: {e}")))?;
            std::fs::write(&key_path, pem_bytes)?;
            std::fs::write(&id_path, &did)?;
            (ec, did)
        }
    } else {
        let group = EcGroup::from_curve_name(Nid::X9_62_PRIME256V1)
            .map_err(|e| LauncherError::Runtime(format!("OpenSSL EC group error: {e}")))?;
        let ec = EcKey::generate(&group)
            .map_err(|e| LauncherError::Runtime(format!("OpenSSL EC generate error: {e}")))?;
        let did = format!("{{{}}}", Uuid::new_v4());
        let pem_bytes = ec
            .private_key_to_pem()
            .map_err(|e| LauncherError::Runtime(format!("OpenSSL PEM encode error: {e}")))?;
        std::fs::write(&key_path, pem_bytes)?;
        std::fs::write(&id_path, &did)?;
        (ec, did)
    };
    let _ = std::fs::set_permissions(&key_path, std::fs::Permissions::from_mode(0o600));

    let mut ctx = BigNumContext::new()
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL BigNumContext error: {e}")))?;
    let pub_uncompressed = ec_key
        .public_key()
        .to_bytes(
            ec_key.group(),
            PointConversionForm::UNCOMPRESSED,
            &mut ctx,
        )
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL pubkey bytes error: {e}")))?;
    if pub_uncompressed.len() != 65 || pub_uncompressed[0] != 0x04 {
        return Err(LauncherError::Runtime(
            "Unexpected P-256 public key format.".to_string(),
        ));
    }
    let x_bytes = pub_uncompressed[1..33].to_vec();
    let y_bytes = pub_uncompressed[33..65].to_vec();
    let d_bytes = ec_key
        .private_key()
        .to_vec_padded(32)
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL privkey bytes error: {e}")))?;

    let mut ecc_blob = Vec::with_capacity(104);
    ecc_blob.extend_from_slice(&0x3253_4345u32.to_le_bytes()); // BCRYPT_ECDSA_PRIVATE_P256_MAGIC
    ecc_blob.extend_from_slice(&32u32.to_le_bytes());
    ecc_blob.extend_from_slice(&x_bytes);
    ecc_blob.extend_from_slice(&y_bytes);
    ecc_blob.extend_from_slice(&d_bytes);

    let pkey = PKey::from_ec_key(ec_key)
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL PKey wrap error: {e}")))?;

    Ok(DeviceKeyMaterial {
        device_id,
        pkey,
        x_bytes,
        y_bytes,
        ecc_blob_b64: B64.encode(ecc_blob),
    })
}

#[cfg(target_os = "linux")]
fn sign_xbl_request(
    pkey: &openssl::pkey::PKey<openssl::pkey::Private>,
    method: &str,
    path: &str,
    body_bytes: &[u8],
) -> Result<String, LauncherError> {
    use openssl::{ecdsa::EcdsaSig, hash::MessageDigest, sign::Signer};

    let now_unix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs_f64();
    let now_ft = ((now_unix + 11_644_473_600.0) * 1e7) as u64;
    let ver = 1u32.to_be_bytes();
    let ts = now_ft.to_be_bytes();

    let mut hash_input = Vec::with_capacity(64 + body_bytes.len());
    hash_input.extend_from_slice(&ver);
    hash_input.push(0);
    hash_input.extend_from_slice(&ts);
    hash_input.push(0);
    hash_input.extend_from_slice(method.as_bytes());
    hash_input.push(0);
    hash_input.extend_from_slice(path.as_bytes());
    hash_input.push(0);
    hash_input.push(0);
    hash_input.extend_from_slice(body_bytes);
    hash_input.push(0);

    let mut signer = Signer::new(MessageDigest::sha256(), pkey)
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL Signer error: {e}")))?;
    signer
        .update(&hash_input)
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL Signer update error: {e}")))?;
    let der = signer
        .sign_to_vec()
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL sign error: {e}")))?;
    let sig = EcdsaSig::from_der(&der)
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL EcdsaSig error: {e}")))?;
    let r = sig
        .r()
        .to_vec_padded(32)
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL r pad error: {e}")))?;
    let s = sig
        .s()
        .to_vec_padded(32)
        .map_err(|e| LauncherError::Runtime(format!("OpenSSL s pad error: {e}")))?;

    let mut raw = Vec::with_capacity(76);
    raw.extend_from_slice(&ver);
    raw.extend_from_slice(&ts);
    raw.extend_from_slice(&r);
    raw.extend_from_slice(&s);
    Ok(B64.encode(raw))
}

#[cfg(target_os = "linux")]
async fn xbl_post_json(
    http: &reqwest::Client,
    pkey: &openssl::pkey::PKey<openssl::pkey::Private>,
    url: &str,
    body: &Value,
) -> Option<(u16, Value)> {
    let body_bytes = serde_json::to_vec(body).ok()?;
    let path = reqwest::Url::parse(url).ok()?.path().to_string();
    let sig = sign_xbl_request(pkey, "POST", &path, &body_bytes).ok()?;

    let resp = http
        .post(url)
        .header("User-Agent", "XAL Xbox Live Game (Windows; SDK; 1.0.0.0)")
        .header("Content-Type", "application/json")
        .header("x-xbl-contract-version", "1")
        .header("Signature", sig)
        .body(body_bytes)
        .timeout(std::time::Duration::from_secs(15))
        .send()
        .await
        .ok()?;
    let status = resp.status().as_u16();
    let parsed = resp.json::<Value>().await.unwrap_or(Value::Null);
    Some((status, parsed))
}

#[cfg(target_os = "linux")]
fn normalize_xbl_privileges(raw: Option<&Value>) -> Option<String> {
    let mut nums = std::collections::BTreeSet::new();
    match raw {
        Some(Value::String(s)) => {
            for part in s.split(|c: char| c.is_whitespace() || c == ',') {
                if let Ok(n) = part.trim().parse::<u32>() {
                    nums.insert(n);
                }
            }
        }
        Some(Value::Array(arr)) => {
            for item in arr {
                if let Some(n) = item
                    .as_u64()
                    .and_then(|v| u32::try_from(v).ok())
                    .or_else(|| item.as_str().and_then(|s| s.parse::<u32>().ok()))
                {
                    nums.insert(n);
                }
            }
        }
        _ => return None,
    }
    if nums.is_empty() {
        None
    } else {
        Some(
            nums.into_iter()
                .map(|n| n.to_string())
                .collect::<Vec<_>>()
                .join(" "),
        )
    }
}

#[cfg(target_os = "linux")]
pub async fn ensure_winegdk_preauth(
    http: &reqwest::Client,
    data_dir: &Path,
) -> Result<Option<PathBuf>, LauncherError> {
    let cache = preauth_dir(data_dir);
    let out_path = preauth_device_json_path(data_dir);
    if cached_preauth_is_fresh(&out_path) {
        return Ok(Some(out_path));
    }

    let tickets = match fetch_xodus_xbl_tickets(data_dir).await {
        Ok(t) => t,
        Err(_) => {
            return Ok(out_path.is_file().then_some(out_path));
        }
    };

    let dev_key = load_or_create_device_key(&cache)?;
    let proof_key = json!({
        "alg": "ES256",
        "crv": "P-256",
        "kty": "EC",
        "use": "sig",
        "x": B64.encode(&dev_key.x_bytes),
        "y": B64.encode(&dev_key.y_bytes),
    });

    let device_props = if !tickets.device_rps.trim().is_empty() {
        json!({
            "AuthMethod": "RPS",
            "SiteName": "user.auth.xboxlive.com",
            "RpsTicket": format!("d={}", tickets.device_rps),
            "DeviceType": "Win32",
            "Version": "10.0.22631",
            "ProofKey": proof_key,
        })
    } else {
        json!({
            "AuthMethod": "ProofOfPossession",
            "Id": dev_key.device_id,
            "DeviceType": "Win32",
            "Version": "10.0.22631",
            "ProofKey": proof_key,
        })
    };

    let Some((dev_status, dev_json)) = xbl_post_json(
        http,
        &dev_key.pkey,
        "https://device.auth.xboxlive.com/device/authenticate",
        &json!({
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT",
            "Properties": device_props,
        }),
    )
    .await
    else {
        return Ok(out_path.is_file().then_some(out_path));
    };
    if dev_status != 200 {
        return Ok(out_path.is_file().then_some(out_path));
    }
    let Some(device_token) = dev_json.get("Token").and_then(Value::as_str).map(str::to_string) else {
        return Ok(out_path.is_file().then_some(out_path));
    };
    let device_token_expiry = dev_json
        .get("NotAfter")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    let mut user_token_jwt: Option<String> = None;
    let mut user_token_expiry = String::new();
    if let Some((200, uj)) = xbl_post_json(
        http,
        &dev_key.pkey,
        "https://user.auth.xboxlive.com/user/authenticate",
        &json!({
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT",
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("t={}", tickets.user_token),
            }
        }),
    )
    .await
    {
        if let Some(tok) = uj.get("Token").and_then(Value::as_str) {
            user_token_jwt = Some(tok.to_string());
            user_token_expiry = uj
                .get("NotAfter")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
        }
    }

    let xsts_user = |user_tok: Option<String>, rp: &'static str, device_bound: bool| {
        let dev_tok = device_token.clone();
        let pk = proof_key.clone();
        let pkey = &dev_key.pkey;
        async move {
            let ut = user_tok?;
            let mut props = json!({
                "SandboxId": "RETAIL",
                "UserTokens": [ut],
            });
            if device_bound {
                props["DeviceToken"] = json!(dev_tok);
                props["ProofKey"] = pk;
            }
            let (status, body) = xbl_post_json(
                http,
                pkey,
                "https://xsts.auth.xboxlive.com/xsts/authorize",
                &json!({
                    "RelyingParty": rp,
                    "TokenType": "JWT",
                    "Properties": props,
                }),
            )
            .await?;
            (status == 200).then_some(body)
        }
    };

    let sisu_auth = |rp: &'static str| {
        let msa_tok = tickets.user_token.clone();
        let dev_tok = device_token.clone();
        let pk = proof_key.clone();
        let pkey = &dev_key.pkey;
        async move {
            let (status, body) = xbl_post_json(
                http,
                pkey,
                "https://sisu.xboxlive.com/authorize",
                &json!({
                    "AccessToken": format!("t={msa_tok}"),
                    "AppId": MSA_XBL_CLIENT_ID,
                    "deviceToken": dev_tok,
                    "Sandbox": "RETAIL",
                    "UseModernGamertag": true,
                    "SiteName": "user.auth.xboxlive.com",
                    "RelyingParty": rp,
                    "OfferTermsAcceptance": true,
                    "AcceptOffers": true,
                    "ProofKey": pk,
                }),
            )
            .await?;
            (status == 200).then_some(body)
        }
    };

    let (ach_res, sisu_prof, sisu_pf, sisu_mp, sisu_realms, sisu_lic) = tokio::join!(
        xsts_user(user_token_jwt.clone(), "http://xboxlive.com", false),
        sisu_auth("http://xboxlive.com"),
        sisu_auth("https://b980a380.minecraft.playfabapi.com/"),
        sisu_auth("https://multiplayer.minecraft.net/"),
        sisu_auth("https://pocket.realms.minecraft.net/"),
        sisu_auth("http://licensing.xboxlive.com"),
    );

    let mut title_token: Option<String> = None;
    let mut title_token_expiry = String::new();
    for sisu in [
        &sisu_prof,
        &sisu_pf,
        &sisu_mp,
        &sisu_realms,
        &sisu_lic,
    ]
    .into_iter()
    .flatten()
    {
        if title_token.is_none()
            && let Some(tt) = sisu.get("TitleToken")
            && let Some(tok) = tt.get("Token").and_then(Value::as_str)
            && !tok.is_empty()
        {
            title_token = Some(tok.to_string());
            title_token_expiry = tt
                .get("NotAfter")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
        }
        if user_token_jwt.is_none()
            && let Some(ut) = sisu.get("UserToken")
            && let Some(tok) = ut.get("Token").and_then(Value::as_str)
            && !tok.is_empty()
        {
            user_token_jwt = Some(tok.to_string());
            user_token_expiry = ut
                .get("NotAfter")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
        }
    }

    let user_tok_final = user_token_jwt.clone();
    let resolve_audience = |sisu_opt: Option<Value>, rp: &'static str| {
        let ut = user_tok_final.clone();
        async move {
            if let Some(sisu) = sisu_opt
                && let Some(auth) = sisu.get("AuthorizationToken")
                && auth.get("Token").and_then(Value::as_str).is_some_and(|s| !s.is_empty())
            {
                return Some(auth.clone());
            }
            if let Some(c) = xsts_user(ut.clone(), rp, true).await
                && c.get("Token").and_then(Value::as_str).is_some_and(|s| !s.is_empty())
            {
                return Some(c);
            }
            xsts_user(ut, rp, false).await
        }
    };

    let (xbl_auth, pf_auth, mp_auth, realms_auth, lic_auth) = tokio::join!(
        resolve_audience(sisu_prof, "http://xboxlive.com"),
        resolve_audience(sisu_pf, "https://b980a380.minecraft.playfabapi.com/"),
        resolve_audience(sisu_mp, "https://multiplayer.minecraft.net/"),
        resolve_audience(sisu_realms, "https://pocket.realms.minecraft.net/"),
        resolve_audience(sisu_lic, "http://licensing.xboxlive.com"),
    );

    let extract_uhs = |auth: &Option<Value>| -> Option<String> {
        auth.as_ref()?
            .get("DisplayClaims")?
            .get("xui")?
            .get(0)?
            .get("uhs")?
            .as_str()
            .map(str::to_string)
    };
    let extract_tok = |auth: &Option<Value>| -> Option<String> {
        auth.as_ref()?
            .get("Token")?
            .as_str()
            .map(str::to_string)
    };
    let extract_exp = |auth: &Option<Value>| -> String {
        auth.as_ref()
            .and_then(|v| v.get("NotAfter"))
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string()
    };

    let xbl_claims = xbl_auth
        .as_ref()
        .and_then(|v| v.get("DisplayClaims"))
        .and_then(|v| v.get("xui"))
        .and_then(|v| v.get(0))
        .cloned()
        .unwrap_or(Value::Null);

    let mut payload = json!({
        "_account_epoch": "legacy",
        "app_id": MSA_XBL_CLIENT_ID,
        "device_id": dev_key.device_id,
        "ecc_private_blob_b64": dev_key.ecc_blob_b64,
        "device_token": device_token,
        "device_token_expiry": device_token_expiry,
        "title_token": title_token,
        "title_token_expiry": title_token_expiry,
        "user_token": user_token_jwt,
        "user_token_expiry": user_token_expiry,
        "xbl_token": extract_tok(&xbl_auth),
        "xbl_token_expiry": extract_exp(&xbl_auth),
        "xbl_xuid": xbl_claims.get("xid").and_then(Value::as_str),
        "xbl_gamertag": xbl_claims.get("gtg").and_then(Value::as_str),
        "xbl_age_group": xbl_claims.get("agg").and_then(Value::as_str),
        "xbl_uhs": xbl_claims.get("uhs").and_then(Value::as_str),
        "sisu_rp": pf_auth.as_ref().map(|_| "https://b980a380.minecraft.playfabapi.com/"),
        "sisu_token": extract_tok(&pf_auth),
        "sisu_uhs": extract_uhs(&pf_auth),
        "sisu_expiry": extract_exp(&pf_auth),
        "mp_rp": mp_auth.as_ref().map(|_| "https://multiplayer.minecraft.net/"),
        "mp_token": extract_tok(&mp_auth),
        "mp_uhs": extract_uhs(&mp_auth),
        "mp_expiry": extract_exp(&mp_auth),
        "realms_rp": realms_auth.as_ref().map(|_| "https://pocket.realms.minecraft.net/"),
        "realms_token": extract_tok(&realms_auth),
        "realms_uhs": extract_uhs(&realms_auth),
        "realms_expiry": extract_exp(&realms_auth),
        "lic_rp": lic_auth.as_ref().map(|_| "http://licensing.xboxlive.com"),
        "lic_token": extract_tok(&lic_auth),
        "lic_uhs": extract_uhs(&lic_auth),
        "lic_expiry": extract_exp(&lic_auth),
        "obtained": chrono::Utc::now().timestamp(),
    });

    if let Some(ach_tok) = extract_tok(&ach_res)
        && let Some(ach_uhs) = extract_uhs(&ach_res)
    {
        let ach_exp = extract_exp(&ach_res);
        payload["achievements_token"] = json!(ach_tok);
        payload["achievements_uhs"] = json!(ach_uhs);
        payload["achievements_expiry"] = json!(ach_exp);
    }

    for (claim, field) in [
        ("mgt", "xbl_modern_gamertag"),
        ("mgs", "xbl_modern_gamertag_suffix"),
        ("umg", "xbl_unique_modern_gamertag"),
    ] {
        if let Some(val) = xbl_claims.get(claim).and_then(Value::as_str) {
            payload[field] = json!(val);
        }
    }
    if xbl_claims.get("prv").is_some() {
        let privs = normalize_xbl_privileges(xbl_claims.get("prv")).unwrap_or_default();
        payload["xbl_privileges"] = json!(privs);
    }

    // Add WineGDK epoch fields
    for (iso_field, epoch_field) in [
        ("user_token_expiry", "user_token_expiry_epoch"),
        ("xbl_token_expiry", "xbl_token_expiry_epoch"),
        ("achievements_expiry", "achievements_expiry_epoch"),
        ("sisu_expiry", "sisu_expiry_epoch"),
        ("mp_expiry", "mp_expiry_epoch"),
        ("realms_expiry", "realms_expiry_epoch"),
        ("lic_expiry", "lic_expiry_epoch"),
    ] {
        if let Some(iso) = payload.get(iso_field).and_then(Value::as_str)
            && let Some(ep) = parse_expiry_epoch(iso)
        {
            payload[epoch_field] = json!(ep.to_string());
        }
    }

    let tmp_path = cache.join(".device.json.tmp");
    std::fs::write(&tmp_path, serde_json::to_string_pretty(&payload)?)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&tmp_path, std::fs::Permissions::from_mode(0o600));
    }
    std::fs::rename(&tmp_path, &out_path)?;
    Ok(Some(out_path))
}

#[cfg(not(target_os = "linux"))]
pub async fn ensure_winegdk_preauth(
    _http: &reqwest::Client,
    _data_dir: &Path,
) -> Result<Option<PathBuf>, LauncherError> {
    Ok(None)
}
