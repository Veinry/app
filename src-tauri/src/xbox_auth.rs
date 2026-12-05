use std::path::Path;

use chrono::{Duration, Utc};
use directories::BaseDirs;
use reqwest::header::{ACCEPT, CONTENT_TYPE, USER_AGENT};
use serde::{Deserialize, Serialize};

use crate::{
    bedrock,
    db::LauncherDb,
    error::LauncherError,
    models::{XboxAccount, XboxDeviceCodePollResult, XboxDeviceCodeSession},
};

const LIVE_DEVICE_CODE_URL: &str = "https://login.live.com/oauth20_connect.srf";
const LIVE_TOKEN_URL: &str = "https://login.live.com/oauth20_token.srf";
const LIVE_SCOPE: &str = "service::user.auth.xboxlive.com::MBI_SSL";

const AAD_DEVICE_CODE_URL: &str =
    "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode";
const AAD_TOKEN_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const AAD_SCOPE: &str = "XboxLive.signin offline_access";

/// Built-in MSAAppId from Minecraft for Windows' `MicrosoftGame.Config` (`<MSAAppId>`).
/// Used as fallback on Linux or when no local `MicrosoftGame.Config` is present yet.
const DEFAULT_MINECRAFT_MSA_APP_ID: &str = "0000000040159362";

const XBL_AUTH_URL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS_AUTH_URL: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const XBOX_PROFILE_URL: &str =
    "https://profile.xboxlive.com/users/me/profile/settings?settings=Gamertag,GameDisplayPicRaw";

const KV_XBOX_CLIENT_ID: &str = "xbox_ms_client_id";

pub fn is_azure_uuid_client_id(client_id: &str) -> bool {
    client_id.len() == 36 && client_id.chars().filter(|c| *c == '-').count() == 4
}

pub fn resolve_xbox_client_id(db: &LauncherDb) -> String {
    if let Ok(Some(saved)) = db.get_kv(KV_XBOX_CLIENT_ID)
        && !saved.trim().is_empty()
    {
        return saved.trim().to_string();
    }
    if let Ok(env_val) = std::env::var("VEINRY_MS_CLIENT_ID")
        && !env_val.trim().is_empty()
    {
        return env_val.trim().to_string();
    }
    if let Ok(versions) = db.list_bedrock_versions() {
        for v in versions {
            if let Some(msa_id) = bedrock::read_msa_app_id_from_install_dir(Path::new(&v.install_dir))
            {
                return msa_id;
            }
        }
    }
    DEFAULT_MINECRAFT_MSA_APP_ID.to_string()
}

pub fn save_xbox_client_id(db: &LauncherDb, client_id: Option<&str>) -> Result<(), LauncherError> {
    let clean = client_id.map(str::trim).filter(|s| !s.is_empty());
    db.set_kv(KV_XBOX_CLIENT_ID, clean)
}

#[derive(Debug, Deserialize)]
struct DeviceCodeResponse {
    device_code: String,
    user_code: String,
    verification_uri: String,
    expires_in: u64,
    #[serde(default = "default_interval")]
    interval: u64,
    message: Option<String>,
}

fn default_interval() -> u64 {
    5
}

#[derive(Debug, Deserialize)]
struct MsTokenSuccess {
    access_token: String,
    refresh_token: Option<String>,
}

#[derive(Debug, Deserialize)]
struct MsTokenError {
    error: String,
    error_description: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "PascalCase")]
struct XblAuthRequest<'a> {
    properties: XblAuthProperties<'a>,
    relying_party: &'a str,
    token_type: &'a str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "PascalCase")]
struct XblAuthProperties<'a> {
    auth_method: &'a str,
    site_name: &'a str,
    rps_ticket: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "PascalCase")]
struct XstsAuthRequest<'a> {
    properties: XstsAuthProperties<'a>,
    relying_party: &'a str,
    token_type: &'a str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "PascalCase")]
struct XstsAuthProperties<'a> {
    sandbox_id: &'a str,
    user_tokens: Vec<&'a str>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct XboxAuthTokenResponse {
    pub token: String,
    pub not_after: Option<String>,
    pub display_claims: XboxDisplayClaims,
}

#[derive(Debug, Deserialize)]
pub struct XboxDisplayClaims {
    pub xui: Vec<XboxXuiClaim>,
}

#[derive(Debug, Deserialize)]
pub struct XboxXuiClaim {
    pub uhs: String,
    pub xid: Option<String>,
    pub gtg: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxErrorPayload {
    x_err: Option<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct XboxProfileResponse {
    profile_users: Vec<XboxProfileUser>,
}

#[derive(Debug, Deserialize)]
struct XboxProfileUser {
    id: String,
    settings: Vec<XboxProfileSetting>,
}

#[derive(Debug, Deserialize)]
struct XboxProfileSetting {
    id: String,
    value: String,
}

pub fn explain_xsts_error(xerr: u64) -> &'static str {
    match xerr {
        2148916233 => {
            "This Microsoft account does not have an Xbox Live profile yet. Sign in at xbox.com once to create a Gamertag."
        }
        2148916235 => "Xbox Live is not available in this account's country/region.",
        2148916236 | 2148916237 => {
            "Adult verification is required for this Xbox Live account."
        }
        2148916238 => {
            "This is a child/teen account and must be added to a Microsoft Family by an adult."
        }
        _ => "Xbox Live XSTS authorization rejected the token.",
    }
}

pub async fn start_device_code_flow(
    http: &reqwest::Client,
    db: &LauncherDb,
) -> Result<XboxDeviceCodeSession, LauncherError> {
    let client_id = resolve_xbox_client_id(db);
    let use_aad = is_azure_uuid_client_id(&client_id);

    let (endpoint, form_params): (&str, Vec<(&str, &str)>) = if use_aad {
        (
            AAD_DEVICE_CODE_URL,
            vec![("client_id", client_id.as_str()), ("scope", AAD_SCOPE)],
        )
    } else {
        (
            LIVE_DEVICE_CODE_URL,
            vec![
                ("client_id", client_id.as_str()),
                ("scope", LIVE_SCOPE),
                ("response_type", "device_code"),
            ],
        )
    };

    let resp = http
        .post(endpoint)
        .header(USER_AGENT, "veinry-launcher/0.1")
        .form(&form_params)
        .send()
        .await?;

    if !resp.status().is_success() {
        let txt = resp.text().await.unwrap_or_default();
        return Err(LauncherError::XboxAuth(format!(
            "Failed to start Microsoft device code flow: {txt}"
        )));
    }

    let parsed: DeviceCodeResponse = resp.json().await?;
    let message = parsed.message.unwrap_or_else(|| {
        format!(
            "To sign in, open {} and enter code {}.",
            parsed.verification_uri, parsed.user_code
        )
    });

    Ok(XboxDeviceCodeSession {
        device_code: parsed.device_code,
        user_code: parsed.user_code,
        verification_uri: parsed.verification_uri,
        expires_in: parsed.expires_in,
        interval: parsed.interval,
        message,
    })
}

pub async fn poll_device_code_flow(
    http: &reqwest::Client,
    db: &LauncherDb,
    device_code: &str,
) -> Result<XboxDeviceCodePollResult, LauncherError> {
    let client_id = resolve_xbox_client_id(db);
    let use_aad = is_azure_uuid_client_id(&client_id);
    let token_url = if use_aad {
        AAD_TOKEN_URL
    } else {
        LIVE_TOKEN_URL
    };

    let resp = http
        .post(token_url)
        .header(USER_AGENT, "veinry-launcher/0.1")
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("client_id", client_id.as_str()),
            ("device_code", device_code),
        ])
        .send()
        .await?;

    let status = resp.status();
    let body_text = resp.text().await.unwrap_or_default();

    if !status.is_success() {
        if let Ok(err) = serde_json::from_str::<MsTokenError>(&body_text) {
            return match err.error.as_str() {
                "authorization_pending" => Ok(XboxDeviceCodePollResult {
                    status: "pending".to_string(),
                    account: None,
                    detail: err.error_description,
                }),
                "slow_down" => Ok(XboxDeviceCodePollResult {
                    status: "slow_down".to_string(),
                    account: None,
                    detail: err.error_description,
                }),
                "expired_token" => Ok(XboxDeviceCodePollResult {
                    status: "expired".to_string(),
                    account: None,
                    detail: err.error_description,
                }),
                _ => Ok(XboxDeviceCodePollResult {
                    status: "error".to_string(),
                    account: None,
                    detail: err.error_description.or(Some(err.error)),
                }),
            };
        }
        return Err(LauncherError::XboxAuth(format!(
            "Microsoft token endpoint returned {status}: {body_text}"
        )));
    }

    let ms_tokens: MsTokenSuccess = serde_json::from_str(&body_text)?;
    let rps_prefix = if use_aad { "d=" } else { "t=" };
    let account = exchange_ms_token_for_xbox_account(
        http,
        db,
        &ms_tokens.access_token,
        ms_tokens.refresh_token.as_deref(),
        rps_prefix,
    )
    .await?;

    Ok(XboxDeviceCodePollResult {
        status: "authorized".to_string(),
        account: Some(account),
        detail: None,
    })
}

pub async fn refresh_xbox_account_session(
    http: &reqwest::Client,
    db: &LauncherDb,
    xuid: &str,
) -> Result<XboxAccount, LauncherError> {
    let client_id = resolve_xbox_client_id(db);
    let use_aad = is_azure_uuid_client_id(&client_id);
    let token_url = if use_aad {
        AAD_TOKEN_URL
    } else {
        LIVE_TOKEN_URL
    };
    let scope = if use_aad { AAD_SCOPE } else { LIVE_SCOPE };

    let refresh_token = db
        .get_xbox_refresh_token(xuid)?
        .ok_or_else(|| LauncherError::XboxAuth("No saved Microsoft OAuth refresh token for this account.".to_string()))?;

    let resp = http
        .post(token_url)
        .header(USER_AGENT, "veinry-launcher/0.1")
        .form(&[
            ("grant_type", "refresh_token"),
            ("client_id", client_id.as_str()),
            ("refresh_token", refresh_token.as_str()),
            ("scope", scope),
        ])
        .send()
        .await?;

    if !resp.status().is_success() {
        let txt = resp.text().await.unwrap_or_default();
        return Err(LauncherError::XboxAuth(format!(
            "Microsoft refresh failed: {txt}"
        )));
    }

    let ms_tokens: MsTokenSuccess = resp.json().await?;
    let rps_prefix = if use_aad { "d=" } else { "t=" };
    exchange_ms_token_for_xbox_account(
        http,
        db,
        &ms_tokens.access_token,
        ms_tokens.refresh_token.as_deref().or(Some(&refresh_token)),
        rps_prefix,
    )
    .await
}

pub async fn exchange_ms_token_for_xbox_account(
    http: &reqwest::Client,
    db: &LauncherDb,
    ms_access_token: &str,
    ms_refresh_token: Option<&str>,
    rps_prefix: &str,
) -> Result<XboxAccount, LauncherError> {
    let xbl_req = XblAuthRequest {
        properties: XblAuthProperties {
            auth_method: "RPS",
            site_name: "user.auth.xboxlive.com",
            rps_ticket: format!("{rps_prefix}{ms_access_token}"),
        },
        relying_party: "http://auth.xboxlive.com",
        token_type: "JWT",
    };

    let xbl_res = http
        .post(XBL_AUTH_URL)
        .header(CONTENT_TYPE, "application/json")
        .header(ACCEPT, "application/json")
        .header(USER_AGENT, "veinry-launcher/0.1")
        .json(&xbl_req)
        .send()
        .await?;

    if !xbl_res.status().is_success() {
        let txt = xbl_res.text().await.unwrap_or_default();
        return Err(LauncherError::XboxAuth(format!(
            "Xbox Live authenticate failed: {txt}"
        )));
    }

    let xbl_body: XboxAuthTokenResponse = xbl_res.json().await?;

    let xsts_req = XstsAuthRequest {
        properties: XstsAuthProperties {
            sandbox_id: "RETAIL",
            user_tokens: vec![&xbl_body.token],
        },
        relying_party: "http://xboxlive.com",
        token_type: "JWT",
    };

    let xsts_res = http
        .post(XSTS_AUTH_URL)
        .header(CONTENT_TYPE, "application/json")
        .header(ACCEPT, "application/json")
        .header(USER_AGENT, "veinry-launcher/0.1")
        .json(&xsts_req)
        .send()
        .await?;

    if !xsts_res.status().is_success() {
        let txt = xsts_res.text().await.unwrap_or_default();
        if let Ok(err) = serde_json::from_str::<XboxErrorPayload>(&txt)
            && let Some(code) = err.x_err
        {
            return Err(LauncherError::XboxAuth(format!(
                "{} (XErr {})",
                explain_xsts_error(code),
                code
            )));
        }
        return Err(LauncherError::XboxAuth(format!(
            "XSTS authorization failed: {txt}"
        )));
    }

    let xsts_body: XboxAuthTokenResponse = xsts_res.json().await?;
    let claim = xsts_body.display_claims.xui.first().ok_or_else(|| {
        LauncherError::XboxAuth("XSTS response did not include xui claims.".to_string())
    })?;

    let user_hash = claim.uhs.clone();
    let mut xuid = claim.xid.clone().unwrap_or_default();
    let mut gamertag = claim.gtg.clone().unwrap_or_default();
    let mut gamerpic_url: Option<String> = None;

    let xbl_auth_header = format!("XBL3.0 x={};{}", user_hash, xsts_body.token);

    let profile_res = http
        .get(XBOX_PROFILE_URL)
        .header("Authorization", &xbl_auth_header)
        .header("x-xbl-contract-version", "2")
        .header(ACCEPT, "application/json")
        .send()
        .await;

    if let Ok(resp) = profile_res
        && resp.status().is_success()
        && let Ok(profile) = resp.json::<XboxProfileResponse>().await
        && let Some(user) = profile.profile_users.first()
    {
        if xuid.is_empty() {
            xuid = user.id.clone();
        }
        for setting in &user.settings {
            if setting.id == "Gamertag" && !setting.value.trim().is_empty() {
                gamertag = setting.value.clone();
            } else if setting.id == "GameDisplayPicRaw" && !setting.value.trim().is_empty() {
                gamerpic_url = Some(setting.value.clone());
            }
        }
    }

    if xuid.is_empty() {
        xuid = user_hash.clone();
    }
    if gamertag.is_empty() {
        gamertag = format!("XboxUser_{}", &xuid[..xuid.len().min(6)]);
    }

    let owns_minecraft = check_minecraft_bedrock_entitlement(http, &xuid, &xbl_auth_header).await;

    let expires_at = xsts_body
        .not_after
        .unwrap_or_else(|| (Utc::now() + Duration::hours(12)).to_rfc3339());

    db.upsert_xbox_account(
        &xuid,
        &gamertag,
        Some(&user_hash),
        gamerpic_url.as_deref(),
        ms_refresh_token,
        Some(&xsts_body.token),
        Some(&expires_at),
        false,
        owns_minecraft,
        true,
    )
}

#[derive(Debug, Deserialize)]
struct TitleHistoryResponse {
    #[serde(default)]
    titles: Vec<TitleHistoryEntry>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TitleHistoryEntry {
    title_id: Option<String>,
    name: Option<String>,
    #[serde(default)]
    devices: Vec<String>,
}

async fn check_minecraft_bedrock_entitlement(
    http: &reqwest::Client,
    xuid: &str,
    xbl_auth_header: &str,
) -> bool {
    let url = format!(
        "https://titlehub.xboxlive.com/users/xuid({xuid})/titles/titlehistory/decoration/detail"
    );
    let res = http
        .get(url)
        .header("Authorization", xbl_auth_header)
        .header("x-xbl-contract-version", "2")
        .header(ACCEPT, "application/json")
        .send()
        .await;

    if let Ok(resp) = res
        && resp.status().is_success()
        && let Ok(history) = resp.json::<TitleHistoryResponse>().await
    {
        for t in history.titles {
            let tid = t.title_id.as_deref().unwrap_or("");
            let name = t.name.as_deref().unwrap_or("").to_ascii_lowercase();
            let is_win = t.devices.is_empty()
                || t.devices
                    .iter()
                    .any(|d| d.eq_ignore_ascii_case("Win32") || d.eq_ignore_ascii_case("PC"));
            if tid == "896928775" || (is_win && name.contains("minecraft")) {
                return true;
            }
        }
        return false;
    }

    true
}

pub fn require_authenticated_xbox_account(db: &LauncherDb) -> Result<XboxAccount, LauncherError> {
    let accounts = db.list_xbox_accounts()?;
    let active = accounts
        .into_iter()
        .find(|a| a.is_active && a.has_oauth_session)
        .ok_or_else(|| {
            LauncherError::XboxAuth(
                "Microsoft / Xbox Live sign-in is required for this action.".to_string(),
            )
        })?;
    if !active.owns_minecraft {
        return Err(LauncherError::XboxAuth(format!(
            "Xbox account '{}' does not appear to own Minecraft for Windows.",
            active.gamertag
        )));
    }
    Ok(active)
}

pub fn scan_local_windows_xbox_accounts(db: &LauncherDb) -> Result<Vec<XboxAccount>, LauncherError> {
    if let Some(base) = BaseDirs::new() {
        let users_dir = base.config_dir().join("Minecraft Bedrock").join("Users");
        if users_dir.is_dir()
            && let Ok(entries) = std::fs::read_dir(&users_dir)
        {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() {
                    continue;
                }
                let name = entry.file_name().to_string_lossy().to_string();
                if name == "Shared" || !name.chars().all(|c| c.is_ascii_digit()) {
                    continue;
                }
                let label = format!("Windows Bedrock Profile ({name})");
                let _ = db.upsert_xbox_account(
                    &name,
                    &label,
                    None,
                    None,
                    None,
                    None,
                    None,
                    true,
                    false,
                    false,
                );
            }
        }
    }
    db.list_xbox_accounts()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_xsts_claims_and_resolves_builtin_msa_app_id() {
        let json = r#"{
            "IssueInstant": "2026-12-05T00:00:00Z",
            "NotAfter": "2026-12-05T16:00:00Z",
            "Token": "xsts-jwt-token",
            "DisplayClaims": {
                "xui": [{ "uhs": "1234567890", "xid": "2533274790000001", "gtg": "FrostPlayer" }]
            }
        }"#;
        let parsed: XboxAuthTokenResponse = serde_json::from_str(json).unwrap();
        assert_eq!(parsed.token, "xsts-jwt-token");
        assert_eq!(parsed.display_claims.xui[0].uhs, "1234567890");
        assert_eq!(
            parsed.display_claims.xui[0].gtg.as_deref(),
            Some("FrostPlayer")
        );
        assert!(explain_xsts_error(2148916233).contains("Gamertag"));
        assert!(explain_xsts_error(2148916238).contains("Family"));

        let db = LauncherDb::open_in_memory().unwrap();
        let resolved = resolve_xbox_client_id(&db);
        assert!(!resolved.is_empty());
        assert!(!is_azure_uuid_client_id(&resolved));
        assert!(is_azure_uuid_client_id("11111111-2222-3333-4444-555555555555"));
    }
}
