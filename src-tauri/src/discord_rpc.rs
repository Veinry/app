use std::sync::{Arc, Mutex};

#[cfg(not(target_os = "android"))]
use std::{
    sync::mpsc::{self, Sender},
    thread,
    time::{SystemTime, UNIX_EPOCH},
};

#[cfg(not(target_os = "android"))]
use discord_rich_presence::{
    DiscordIpc, DiscordIpcClient,
    activity::{Activity, ActivityType, Assets, Button, Timestamps},
};

use crate::{db::LauncherDb, error::LauncherError, models::DiscordRpcStatus};

const KV_DISCORD_RPC_ENABLED: &str = "discord_rpc_enabled";
const KV_DISCORD_RPC_CLIENT_ID: &str = "discord_rpc_client_id";
/// Built-in public Discord Application ID for Veinry Desktop Launcher.
const DEFAULT_VEINRY_DISCORD_CLIENT_ID: &str = "1578695959490072716";
#[cfg(not(target_os = "android"))]
const VEINRY_LARGE_IMAGE_URL: &str = "https://cdn.veinry.com/brand/app/desktop-256x256.png";
#[cfg(not(target_os = "android"))]
const VEINRY_WEBSITE_URL: &str = "https://veinry.com";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DiscordActivityState {
    Idle,
    Downloading {
        version: String,
    },
    Playing {
        instance_name: String,
        version: String,
        enabled_pack_count: usize,
    },
}

#[derive(Debug, Clone)]
struct RpcRuntimeInfo {
    enabled: bool,
    client_id: Option<String>,
    connected: bool,
    activity_state: String,
    detail: Option<String>,
    #[allow(dead_code)]
    desired: DiscordActivityState,
}

#[cfg(not(target_os = "android"))]
enum RpcCmd {
    SetActivity(DiscordActivityState),
    Reconfigure {
        enabled: bool,
        client_id: Option<String>,
    },
    Reconnect,
}

#[derive(Clone)]
pub struct DiscordRpcManager {
    #[cfg(not(target_os = "android"))]
    tx: Sender<RpcCmd>,
    info: Arc<Mutex<RpcRuntimeInfo>>,
}

#[cfg(not(target_os = "android"))]
fn unix_secs_now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub fn resolve_discord_rpc_config(db: &LauncherDb) -> (bool, Option<String>) {
    let enabled = db
        .get_kv(KV_DISCORD_RPC_ENABLED)
        .ok()
        .flatten()
        .map(|v| v != "false" && v != "0")
        .unwrap_or(true);

    let saved_id = db
        .get_kv(KV_DISCORD_RPC_CLIENT_ID)
        .ok()
        .flatten()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let env_id = std::env::var("VEINRY_DISCORD_CLIENT_ID")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let effective_id = saved_id
        .or(env_id)
        .unwrap_or_else(|| DEFAULT_VEINRY_DISCORD_CLIENT_ID.to_string());

    (enabled, Some(effective_id))
}

pub fn save_discord_rpc_settings(
    db: &LauncherDb,
    enabled: bool,
    client_id: Option<&str>,
) -> Result<Option<String>, LauncherError> {
    let clean_id = client_id.map(str::trim).filter(|s| !s.is_empty());
    if let Some(id) = clean_id
        && (!id.chars().all(|c| c.is_ascii_digit()) || id.len() < 15)
    {
        return Err(LauncherError::Validation(
            "Discord Application ID must be a numeric snowflake ID (17-20 digits).".to_string(),
        ));
    }
    db.set_kv(KV_DISCORD_RPC_ENABLED, Some(if enabled { "true" } else { "false" }))?;
    db.set_kv(KV_DISCORD_RPC_CLIENT_ID, clean_id)?;
    Ok(clean_id.map(ToOwned::to_owned))
}

pub fn format_activity_texts(state: &DiscordActivityState) -> (String, String, &'static str) {
    match state {
        DiscordActivityState::Idle => (
            "Browsing Veinry".to_string(),
            "Idling in Launcher".to_string(),
            "idle",
        ),
        DiscordActivityState::Downloading { version } => (
            "Preparing Instance".to_string(),
            format!("Downloading Bedrock {version}"),
            "downloading",
        ),
        DiscordActivityState::Playing {
            instance_name,
            version,
            enabled_pack_count,
        } => {
            let packs_label = if *enabled_pack_count == 1 {
                "1 pack".to_string()
            } else {
                format!("{enabled_pack_count} packs")
            };
            (
                format!("Playing {instance_name}"),
                format!("Minecraft Bedrock {version} ({packs_label})"),
                "playing",
            )
        }
    }
}

impl DiscordRpcManager {
    #[cfg(target_os = "android")]
    pub fn new(_db: &LauncherDb) -> Self {
        Self {
            info: Arc::new(Mutex::new(RpcRuntimeInfo {
                enabled: false,
                client_id: None,
                connected: false,
                activity_state: "unsupported".to_string(),
                detail: Some("Discord Rich Presence is only available on desktop.".to_string()),
                desired: DiscordActivityState::Idle,
            })),
        }
    }

    #[cfg(not(target_os = "android"))]
    pub fn new(db: &LauncherDb) -> Self {
        let (enabled, client_id) = resolve_discord_rpc_config(db);
        let (tx, rx) = mpsc::channel::<RpcCmd>();
        let initial_state = if !enabled {
            "disabled".to_string()
        } else if client_id.is_none() {
            "needs_client_id".to_string()
        } else {
            "idle".to_string()
        };

        let info = Arc::new(Mutex::new(RpcRuntimeInfo {
            enabled,
            client_id: client_id.clone(),
            connected: false,
            activity_state: initial_state,
            detail: None,
            desired: DiscordActivityState::Idle,
        }));

        let info_worker = Arc::clone(&info);
        thread::spawn(move || {
            let mut client: Option<DiscordIpcClient> = None;
            let launcher_started_at = unix_secs_now();
            let mut active_client_id = client_id;
            let mut is_enabled = enabled;
            let mut current_desired = DiscordActivityState::Idle;
            let mut current_start_ts = launcher_started_at;

            let apply_presence = |client_opt: &mut Option<DiscordIpcClient>,
                                  cid_opt: &Option<String>,
                                  enabled_flag: bool,
                                  desired: &DiscordActivityState,
                                  start_ts: i64,
                                  info_ref: &Arc<Mutex<RpcRuntimeInfo>>| {
                if !enabled_flag {
                    if let Some(mut c) = client_opt.take() {
                        let _ = c.clear_activity();
                        let _ = c.close();
                    }
                    if let Ok(mut guard) = info_ref.lock() {
                        guard.connected = false;
                        guard.activity_state = "disabled".to_string();
                        guard.detail = None;
                    }
                    return;
                }

                let Some(cid) = cid_opt.as_deref().filter(|s| !s.is_empty()) else {
                    if let Some(mut c) = client_opt.take() {
                        let _ = c.clear_activity();
                        let _ = c.close();
                    }
                    if let Ok(mut guard) = info_ref.lock() {
                        guard.connected = false;
                        guard.activity_state = "needs_client_id".to_string();
                        guard.detail = Some("Set a Discord Application ID in Settings.".to_string());
                    }
                    return;
                };

                if client_opt.is_none() {
                    let mut ipc = DiscordIpcClient::new(cid);
                    match ipc.connect() {
                        Ok(()) => {
                            *client_opt = Some(ipc);
                        }
                        Err(err) => {
                            if let Ok(mut guard) = info_ref.lock() {
                                guard.connected = false;
                                guard.activity_state = "disconnected".to_string();
                                guard.detail = Some(format!("Discord client unavailable: {err}"));
                            }
                            return;
                        }
                    }
                }

                let (details, state_text, state_key) = format_activity_texts(desired);
                let build_activity = || {
                    Activity::new()
                        .activity_type(ActivityType::Playing)
                        .details(&details)
                        .state(&state_text)
                        .timestamps(Timestamps::new().start(start_ts))
                        .assets(
                            Assets::new()
                                .large_image(VEINRY_LARGE_IMAGE_URL)
                                .large_text("Veinry Bedrock Launcher"),
                        )
                        .buttons(vec![Button::new("Veinry Hub", VEINRY_WEBSITE_URL)])
                };

                if let Some(c) = client_opt.as_mut() {
                    let res = c.set_activity(build_activity()).or_else(|_| {
                        let _ = c.reconnect();
                        c.set_activity(build_activity())
                    });
                    match res {
                        Ok(()) => {
                            if let Ok(mut guard) = info_ref.lock() {
                                guard.connected = true;
                                guard.activity_state = state_key.to_string();
                                guard.detail = Some(format!("{details} — {state_text}"));
                            }
                        }
                        Err(err) => {
                            let _ = c.close();
                            *client_opt = None;
                            if let Ok(mut guard) = info_ref.lock() {
                                guard.connected = false;
                                guard.activity_state = "disconnected".to_string();
                                guard.detail = Some(format!("Discord IPC disconnected: {err}"));
                            }
                        }
                    }
                }
            };

            // Initial connect attempt on startup (non-blocking for main thread)
            apply_presence(
                &mut client,
                &active_client_id,
                is_enabled,
                &current_desired,
                current_start_ts,
                &info_worker,
            );

            while let Ok(cmd) = rx.recv() {
                match cmd {
                    RpcCmd::SetActivity(next) => {
                        if matches!(next, DiscordActivityState::Playing { .. }) {
                            current_start_ts = unix_secs_now();
                        } else if matches!(next, DiscordActivityState::Idle)
                            && matches!(current_desired, DiscordActivityState::Playing { .. })
                        {
                            current_start_ts = launcher_started_at;
                        }
                        current_desired = next;
                        if let Ok(mut guard) = info_worker.lock() {
                            guard.desired = current_desired.clone();
                        }
                        apply_presence(
                            &mut client,
                            &active_client_id,
                            is_enabled,
                            &current_desired,
                            current_start_ts,
                            &info_worker,
                        );
                    }
                    RpcCmd::Reconfigure {
                        enabled: next_enabled,
                        client_id: next_cid,
                    } => {
                        if active_client_id != next_cid
                            && let Some(mut old) = client.take()
                        {
                            let _ = old.clear_activity();
                            let _ = old.close();
                        }
                        is_enabled = next_enabled;
                        active_client_id = next_cid;
                        if let Ok(mut guard) = info_worker.lock() {
                            guard.enabled = is_enabled;
                            guard.client_id = active_client_id.clone();
                        }
                        apply_presence(
                            &mut client,
                            &active_client_id,
                            is_enabled,
                            &current_desired,
                            current_start_ts,
                            &info_worker,
                        );
                    }
                    RpcCmd::Reconnect => {
                        if let Some(mut old) = client.take() {
                            let _ = old.close();
                        }
                        apply_presence(
                            &mut client,
                            &active_client_id,
                            is_enabled,
                            &current_desired,
                            current_start_ts,
                            &info_worker,
                        );
                    }
                }
            }
        });

        Self { tx, info }
    }

    pub fn set_idle(&self) {
        #[cfg(not(target_os = "android"))]
        let _ = self.tx.send(RpcCmd::SetActivity(DiscordActivityState::Idle));
    }

    pub fn set_downloading(&self, version: &str) {
        #[cfg(not(target_os = "android"))]
        let _ = self
            .tx
            .send(RpcCmd::SetActivity(DiscordActivityState::Downloading {
                version: version.to_string(),
            }));
        #[cfg(target_os = "android")]
        let _ = version;
    }

    pub fn set_playing(&self, instance_name: &str, version: &str, enabled_pack_count: usize) {
        #[cfg(not(target_os = "android"))]
        let _ = self
            .tx
            .send(RpcCmd::SetActivity(DiscordActivityState::Playing {
                instance_name: instance_name.to_string(),
                version: version.to_string(),
                enabled_pack_count,
            }));
        #[cfg(target_os = "android")]
        let _ = (instance_name, version, enabled_pack_count);
    }

    pub fn reconfigure(&self, enabled: bool, client_id: Option<String>) {
        #[cfg(not(target_os = "android"))]
        let _ = self.tx.send(RpcCmd::Reconfigure { enabled, client_id });
        #[cfg(target_os = "android")]
        let _ = (enabled, client_id);
    }

    pub fn reconnect(&self) {
        #[cfg(not(target_os = "android"))]
        let _ = self.tx.send(RpcCmd::Reconnect);
    }

    pub fn status(&self) -> DiscordRpcStatus {
        match self.info.lock() {
            Ok(guard) => DiscordRpcStatus {
                enabled: guard.enabled,
                client_id: guard.client_id.clone(),
                connected: guard.connected,
                activity_state: guard.activity_state.clone(),
                detail: guard.detail.clone(),
            },
            Err(_) => DiscordRpcStatus {
                enabled: false,
                client_id: None,
                connected: false,
                activity_state: "disconnected".to_string(),
                detail: None,
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persists_discord_rpc_settings_and_formats_activity_states() {
        let db = LauncherDb::open_in_memory().unwrap();
        let (enabled, cid) = resolve_discord_rpc_config(&db);
        assert!(enabled);
        assert_eq!(cid.as_deref(), Some(DEFAULT_VEINRY_DISCORD_CLIENT_ID));

        // Rejects non-numeric client ID
        assert!(save_discord_rpc_settings(&db, true, Some("not-a-snowflake")).is_err());

        let saved = save_discord_rpc_settings(&db, true, Some("1578695959490072716")).unwrap();
        assert_eq!(saved.as_deref(), Some("1578695959490072716"));

        let (enabled2, cid2) = resolve_discord_rpc_config(&db);
        assert!(enabled2);
        assert_eq!(cid2.as_deref(), Some("1578695959490072716"));

        let (details, state, key) = format_activity_texts(&DiscordActivityState::Playing {
            instance_name: "Frost SMP".to_string(),
            version: "26.65".to_string(),
            enabled_pack_count: 3,
        });
        assert_eq!(details, "Playing Frost SMP");
        assert_eq!(state, "Minecraft Bedrock 26.65 (3 packs)");
        assert_eq!(key, "playing");

        let (dl_det, dl_st, dl_key) = format_activity_texts(&DiscordActivityState::Downloading {
            version: "1.21.132".to_string(),
        });
        assert_eq!(dl_det, "Preparing Instance");
        assert_eq!(dl_st, "Downloading Bedrock 1.21.132");
        assert_eq!(dl_key, "downloading");
    }
}
