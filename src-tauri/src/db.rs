use std::{path::Path, sync::Mutex};

use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, params};
use uuid::Uuid;

use crate::{
    error::LauncherError,
    models::{
        BedrockInstallation, BedrockRuntimeKind, LocalPack, PackProjectDependency,
        ParsedPackManifest, ProfilePackEntry, ProfileSummary, XboxAccount,
    },
};

pub struct LauncherDb {
    conn: Mutex<Connection>,
}

impl LauncherDb {
    pub fn open(db_path: &Path) -> Result<Self, LauncherError> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(db_path)?;
        Self::from_connection(conn)
    }

    pub fn open_in_memory() -> Result<Self, LauncherError> {
        let conn = Connection::open_in_memory()?;
        Self::from_connection(conn)
    }

    fn from_connection(conn: Connection) -> Result<Self, LauncherError> {
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS app_kv (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS xbox_accounts (
                xuid TEXT PRIMARY KEY,
                gamertag TEXT NOT NULL,
                user_hash TEXT,
                gamerpic_url TEXT,
                ms_refresh_token TEXT,
                xsts_token TEXT,
                xsts_expires_at TEXT,
                is_local_detected INTEGER NOT NULL DEFAULT 0,
                owns_minecraft INTEGER NOT NULL DEFAULT 0,
                is_active INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS bedrock_versions (
                id TEXT PRIMARY KEY,
                version TEXT NOT NULL,
                raw_version TEXT NOT NULL,
                label TEXT NOT NULL,
                runtime_kind TEXT NOT NULL,
                install_dir TEXT NOT NULL,
                executable_path TEXT,
                com_mojang_dir TEXT,
                is_system_detected INTEGER NOT NULL DEFAULT 0,
                is_active INTEGER NOT NULL DEFAULT 0,
                source TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS profiles (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                slug TEXT NOT NULL,
                bedrock_version TEXT NOT NULL,
                version_id TEXT,
                instance_dir TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '',
                icon_color TEXT NOT NULL DEFAULT '#5EB2E5',
                last_played_at TEXT,
                play_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS local_packs (
                id TEXT PRIMARY KEY,
                sha256 TEXT NOT NULL UNIQUE,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                project_id TEXT,
                project_slug TEXT,
                project_name TEXT,
                project_type TEXT NOT NULL,
                version_id TEXT,
                version_number TEXT,
                icon_url TEXT,
                manifests_json TEXT NOT NULL,
                dependencies_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS profile_packs (
                profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
                pack_id TEXT NOT NULL REFERENCES local_packs(id) ON DELETE CASCADE,
                enabled INTEGER NOT NULL DEFAULT 1,
                sort_order INTEGER NOT NULL DEFAULT 0,
                added_at TEXT NOT NULL,
                PRIMARY KEY (profile_id, pack_id)
            );
            ",
        )?;
        // Safe additive migrations for existing local SQLite databases
        let _ = conn.execute(
            "ALTER TABLE xbox_accounts ADD COLUMN owns_minecraft INTEGER NOT NULL DEFAULT 0",
            [],
        );
        let _ = conn.execute(
            "ALTER TABLE profiles ADD COLUMN instance_dir TEXT NOT NULL DEFAULT ''",
            [],
        );
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn get_kv(&self, key: &str) -> Result<Option<String>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let val = conn
            .query_row(
                "SELECT value FROM app_kv WHERE key = ?1",
                params![key],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        Ok(val)
    }

    pub fn set_kv(&self, key: &str, value: Option<&str>) -> Result<(), LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        if let Some(val) = value {
            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO app_kv (key, value, updated_at) VALUES (?1, ?2, ?3)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                params![key, val, now],
            )?;
        } else {
            conn.execute("DELETE FROM app_kv WHERE key = ?1", params![key])?;
        }
        Ok(())
    }

    pub fn upsert_xbox_account(
        &self,
        xuid: &str,
        gamertag: &str,
        user_hash: Option<&str>,
        gamerpic_url: Option<&str>,
        ms_refresh_token: Option<&str>,
        xsts_token: Option<&str>,
        xsts_expires_at: Option<&str>,
        is_local_detected: bool,
        owns_minecraft: bool,
        make_active: bool,
    ) -> Result<XboxAccount, LauncherError> {
        let mut conn = self.conn.lock().expect("db lock poisoned");
        let tx = conn.transaction()?;
        let now = Utc::now().to_rfc3339();

        if make_active {
            tx.execute("UPDATE xbox_accounts SET is_active = 0", [])?;
        }

        let existing_active: Option<i64> = tx
            .query_row(
                "SELECT is_active FROM xbox_accounts WHERE xuid = ?1",
                params![xuid],
                |r| r.get(0),
            )
            .optional()?;

        let has_any_active: i64 =
            tx.query_row("SELECT COUNT(*) FROM xbox_accounts WHERE is_active = 1", [], |r| {
                r.get(0)
            })?;

        let active_flag =
            if make_active || (!is_local_detected && existing_active.is_none() && has_any_active == 0) {
                1
            } else {
                existing_active.unwrap_or(0)
            };

        tx.execute(
            "INSERT INTO xbox_accounts (
                xuid, gamertag, user_hash, gamerpic_url, ms_refresh_token, xsts_token,
                xsts_expires_at, is_local_detected, owns_minecraft, is_active, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(xuid) DO UPDATE SET
                gamertag = CASE
                    WHEN excluded.gamertag != '' THEN excluded.gamertag
                    ELSE xbox_accounts.gamertag
                END,
                user_hash = COALESCE(excluded.user_hash, xbox_accounts.user_hash),
                gamerpic_url = COALESCE(excluded.gamerpic_url, xbox_accounts.gamerpic_url),
                ms_refresh_token = COALESCE(excluded.ms_refresh_token, xbox_accounts.ms_refresh_token),
                xsts_token = COALESCE(excluded.xsts_token, xbox_accounts.xsts_token),
                xsts_expires_at = COALESCE(excluded.xsts_expires_at, xbox_accounts.xsts_expires_at),
                is_local_detected = CASE
                    WHEN xbox_accounts.ms_refresh_token IS NOT NULL THEN 0
                    ELSE excluded.is_local_detected
                END,
                owns_minecraft = CASE
                    WHEN excluded.owns_minecraft = 1 THEN 1
                    ELSE xbox_accounts.owns_minecraft
                END,
                is_active = CASE WHEN ?10 = 1 THEN 1 ELSE xbox_accounts.is_active END,
                updated_at = excluded.updated_at",
            params![
                xuid,
                gamertag,
                user_hash,
                gamerpic_url,
                ms_refresh_token,
                xsts_token,
                xsts_expires_at,
                if is_local_detected { 1 } else { 0 },
                if owns_minecraft { 1 } else { 0 },
                active_flag,
                now,
            ],
        )?;

        tx.commit()?;
        drop(conn);
        self.get_xbox_account(xuid)?
            .ok_or_else(|| LauncherError::NotFound("xbox account missing after upsert".to_string()))
    }

    pub fn get_xbox_account(&self, xuid: &str) -> Result<Option<XboxAccount>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let acc = conn
            .query_row(
                "SELECT xuid, gamertag, user_hash, gamerpic_url, ms_refresh_token,
                        is_local_detected, owns_minecraft, is_active, xsts_expires_at, updated_at
                 FROM xbox_accounts WHERE xuid = ?1",
                params![xuid],
                |row| {
                    let rt: Option<String> = row.get(4)?;
                    Ok(XboxAccount {
                        xuid: row.get(0)?,
                        gamertag: row.get(1)?,
                        user_hash: row.get(2)?,
                        gamerpic_url: row.get(3)?,
                        has_oauth_session: rt.as_deref().is_some_and(|s| !s.is_empty()),
                        is_local_detected: row.get::<_, i64>(5)? != 0,
                        owns_minecraft: row.get::<_, i64>(6)? != 0,
                        is_active: row.get::<_, i64>(7)? != 0,
                        xsts_expires_at: row.get(8)?,
                        updated_at: row.get(9)?,
                    })
                },
            )
            .optional()?;
        Ok(acc)
    }

    pub fn get_xbox_refresh_token(&self, xuid: &str) -> Result<Option<String>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let rt = conn
            .query_row(
                "SELECT ms_refresh_token FROM xbox_accounts WHERE xuid = ?1",
                params![xuid],
                |row| row.get::<_, Option<String>>(0),
            )
            .optional()?
            .flatten();
        Ok(rt)
    }

    pub fn list_xbox_accounts(&self) -> Result<Vec<XboxAccount>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt = conn.prepare(
            "SELECT xuid, gamertag, user_hash, gamerpic_url, ms_refresh_token,
                    is_local_detected, owns_minecraft, is_active, xsts_expires_at, updated_at
             FROM xbox_accounts
             ORDER BY is_active DESC, updated_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            let rt: Option<String> = row.get(4)?;
            Ok(XboxAccount {
                xuid: row.get(0)?,
                gamertag: row.get(1)?,
                user_hash: row.get(2)?,
                gamerpic_url: row.get(3)?,
                has_oauth_session: rt.as_deref().is_some_and(|s| !s.is_empty()),
                is_local_detected: row.get::<_, i64>(5)? != 0,
                owns_minecraft: row.get::<_, i64>(6)? != 0,
                is_active: row.get::<_, i64>(7)? != 0,
                xsts_expires_at: row.get(8)?,
                updated_at: row.get(9)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn set_active_xbox_account(&self, xuid: &str) -> Result<XboxAccount, LauncherError> {
        let mut conn = self.conn.lock().expect("db lock poisoned");
        let tx = conn.transaction()?;
        let affected = tx.execute("UPDATE xbox_accounts SET is_active = 0", [])?;
        let _ = affected;
        let updated = tx.execute(
            "UPDATE xbox_accounts SET is_active = 1 WHERE xuid = ?1",
            params![xuid],
        )?;
        if updated == 0 {
            return Err(LauncherError::NotFound(format!(
                "Xbox account '{xuid}' not found"
            )));
        }
        tx.commit()?;
        drop(conn);
        self.get_xbox_account(xuid)?
            .ok_or_else(|| LauncherError::NotFound(format!("Xbox account '{xuid}' not found")))
    }

    pub fn remove_xbox_account(&self, xuid: &str) -> Result<(), LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        conn.execute("DELETE FROM xbox_accounts WHERE xuid = ?1", params![xuid])?;
        Ok(())
    }

    pub fn upsert_bedrock_version(
        &self,
        id: &str,
        version: &str,
        raw_version: &str,
        label: &str,
        runtime_kind: BedrockRuntimeKind,
        install_dir: &str,
        executable_path: Option<&str>,
        com_mojang_dir: Option<&str>,
        is_system_detected: bool,
        source: &str,
    ) -> Result<BedrockInstallation, LauncherError> {
        let mut conn = self.conn.lock().expect("db lock poisoned");
        let tx = conn.transaction()?;
        let now = Utc::now().to_rfc3339();

        let has_active: i64 =
            tx.query_row("SELECT COUNT(*) FROM bedrock_versions WHERE is_active = 1", [], |r| {
                r.get(0)
            })?;
        let is_active = if has_active == 0 { 1 } else { 0 };

        tx.execute(
            "INSERT INTO bedrock_versions (
                id, version, raw_version, label, runtime_kind, install_dir,
                executable_path, com_mojang_dir, is_system_detected, is_active, source, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
             ON CONFLICT(id) DO UPDATE SET
                version = excluded.version,
                raw_version = excluded.raw_version,
                label = excluded.label,
                runtime_kind = excluded.runtime_kind,
                install_dir = excluded.install_dir,
                executable_path = excluded.executable_path,
                com_mojang_dir = COALESCE(excluded.com_mojang_dir, bedrock_versions.com_mojang_dir),
                is_system_detected = excluded.is_system_detected,
                source = excluded.source",
            params![
                id,
                version,
                raw_version,
                label,
                runtime_kind.as_str(),
                install_dir,
                executable_path,
                com_mojang_dir,
                if is_system_detected { 1 } else { 0 },
                is_active,
                source,
                now,
            ],
        )?;
        tx.commit()?;
        drop(conn);
        self.get_bedrock_version(id)?
            .ok_or_else(|| LauncherError::NotFound("bedrock version missing".to_string()))
    }

    pub fn get_bedrock_version(&self, id: &str) -> Result<Option<BedrockInstallation>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let res = conn
            .query_row(
                "SELECT id, version, raw_version, label, runtime_kind, install_dir,
                        executable_path, com_mojang_dir, is_system_detected, is_active, source, created_at
                 FROM bedrock_versions WHERE id = ?1",
                params![id],
                |row| {
                    let kind_str: String = row.get(4)?;
                    Ok(BedrockInstallation {
                        id: row.get(0)?,
                        version: row.get(1)?,
                        raw_version: row.get(2)?,
                        label: row.get(3)?,
                        runtime_kind: BedrockRuntimeKind::from_str(&kind_str),
                        install_dir: row.get(5)?,
                        executable_path: row.get(6)?,
                        com_mojang_dir: row.get(7)?,
                        is_system_detected: row.get::<_, i64>(8)? != 0,
                        is_active: row.get::<_, i64>(9)? != 0,
                        source: row.get(10)?,
                        created_at: row.get(11)?,
                    })
                },
            )
            .optional()?;
        Ok(res)
    }

    pub fn list_bedrock_versions(&self) -> Result<Vec<BedrockInstallation>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, version, raw_version, label, runtime_kind, install_dir,
                    executable_path, com_mojang_dir, is_system_detected, is_active, source, created_at
             FROM bedrock_versions
             ORDER BY is_system_detected DESC, created_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            let kind_str: String = row.get(4)?;
            Ok(BedrockInstallation {
                id: row.get(0)?,
                version: row.get(1)?,
                raw_version: row.get(2)?,
                label: row.get(3)?,
                runtime_kind: BedrockRuntimeKind::from_str(&kind_str),
                install_dir: row.get(5)?,
                executable_path: row.get(6)?,
                com_mojang_dir: row.get(7)?,
                is_system_detected: row.get::<_, i64>(8)? != 0,
                is_active: row.get::<_, i64>(9)? != 0,
                source: row.get(10)?,
                created_at: row.get(11)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn remove_bedrock_version(&self, id: &str) -> Result<(), LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let rows = conn.execute(
            "DELETE FROM bedrock_versions WHERE id = ?1 AND is_system_detected = 0",
            params![id],
        )?;
        if rows == 0 {
            return Err(LauncherError::Validation(
                "Only user-registered or snapshot versions can be removed.".to_string(),
            ));
        }
        Ok(())
    }

    pub fn clear_stale_system_versions(&self, keep_ids: &[String]) -> Result<(), LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt = conn.prepare("SELECT id FROM bedrock_versions WHERE is_system_detected = 1")?;
        let existing: Vec<String> = stmt
            .query_map([], |r| r.get::<_, String>(0))?
            .filter_map(Result::ok)
            .collect();
        drop(stmt);
        for id in existing {
            if !keep_ids.contains(&id) {
                conn.execute("DELETE FROM bedrock_versions WHERE id = ?1", params![id])?;
            }
        }
        Ok(())
    }

    pub fn create_profile(
        &self,
        name: &str,
        bedrock_version: &str,
        version_id: Option<&str>,
        instance_root: Option<&Path>,
        description: &str,
        icon_color: &str,
    ) -> Result<ProfileSummary, LauncherError> {
        let trimmed = name.trim();
        if trimmed.is_empty() || trimmed.len() > 64 {
            return Err(LauncherError::Validation(
                "Instance name must be between 1 and 64 characters.".to_string(),
            ));
        }
        let id = Uuid::new_v4().to_string();
        let slug = slugify(trimmed);
        let instance_dir = if let Some(root) = instance_root {
            let dir = root.join(format!("{slug}_{}", &id[..8]));
            let com_mojang = dir.join("games").join("com.mojang");
            for sub in [
                "resource_packs",
                "behavior_packs",
                "skin_packs",
                "minecraftWorlds",
            ] {
                std::fs::create_dir_all(com_mojang.join(sub))?;
            }
            dir.to_string_lossy().to_string()
        } else {
            String::new()
        };
        let now = Utc::now().to_rfc3339();
        let conn = self.conn.lock().expect("db lock poisoned");
        conn.execute(
            "INSERT INTO profiles (
                id, name, slug, bedrock_version, version_id, instance_dir, description, icon_color,
                play_count, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?10)",
            params![
                id,
                trimmed,
                slug,
                bedrock_version.trim(),
                version_id,
                instance_dir,
                description.trim(),
                icon_color.trim(),
                now,
                now,
            ],
        )?;
        drop(conn);
        self.get_profile_summary(&id)?
            .ok_or_else(|| LauncherError::NotFound("created instance missing".to_string()))
    }

    pub fn update_profile(
        &self,
        id: &str,
        name: Option<&str>,
        bedrock_version: Option<&str>,
        version_id: Option<Option<&str>>,
        description: Option<&str>,
        icon_color: Option<&str>,
    ) -> Result<ProfileSummary, LauncherError> {
        let existing = self
            .get_profile_summary(id)?
            .ok_or_else(|| LauncherError::NotFound(format!("Profile '{id}' not found")))?;

        let next_name = match name {
            Some(n) => {
                let t = n.trim();
                if t.is_empty() || t.len() > 64 {
                    return Err(LauncherError::Validation(
                        "Profile name must be between 1 and 64 characters.".to_string(),
                    ));
                }
                t.to_string()
            }
            None => existing.name,
        };
        let next_slug = slugify(&next_name);
        let next_bv = bedrock_version
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
            .unwrap_or(existing.bedrock_version);
        let next_vid = match version_id {
            Some(v) => v.map(ToOwned::to_owned),
            None => existing.version_id,
        };
        let next_desc = description
            .map(|s| s.trim().to_string())
            .unwrap_or(existing.description);
        let next_color = icon_color
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or(existing.icon_color);
        let now = Utc::now().to_rfc3339();

        let conn = self.conn.lock().expect("db lock poisoned");
        conn.execute(
            "UPDATE profiles
             SET name = ?2, slug = ?3, bedrock_version = ?4, version_id = ?5,
                 description = ?6, icon_color = ?7, updated_at = ?8
             WHERE id = ?1",
            params![
                id,
                next_name,
                next_slug,
                next_bv,
                next_vid,
                next_desc,
                next_color,
                now
            ],
        )?;
        drop(conn);
        self.get_profile_summary(id)?
            .ok_or_else(|| LauncherError::NotFound(format!("Profile '{id}' not found")))
    }

    pub fn backfill_missing_instance_dirs(&self, instances_root: &Path) -> Result<usize, LauncherError> {
        let mut updates = Vec::new();
        {
            let conn = self.conn.lock().expect("db lock poisoned");
            let mut stmt = conn.prepare(
                "SELECT id, slug FROM profiles WHERE TRIM(instance_dir) = ''",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })?;
            for row in rows {
                let (id, slug) = row?;
                let short_id = &id[..id.len().min(8)];
                let dir = instances_root.join(format!("{slug}_{short_id}"));
                let _ = std::fs::create_dir_all(dir.join("games").join("com.mojang"));
                updates.push((id, dir.to_string_lossy().to_string()));
            }
        }
        let count = updates.len();
        if count > 0 {
            let conn = self.conn.lock().expect("db lock poisoned");
            for (id, dir) in updates {
                conn.execute(
                    "UPDATE profiles SET instance_dir = ?2 WHERE id = ?1",
                    params![id, dir],
                )?;
            }
        }
        Ok(count)
    }

    pub fn delete_profile(&self, id: &str) -> Result<(), LauncherError> {
        let active_id = self.get_kv("active_profile_id")?;
        if active_id.as_deref() == Some(id) {
            self.set_kv("active_profile_id", None)?;
        }
        let conn = self.conn.lock().expect("db lock poisoned");
        let rows = conn.execute("DELETE FROM profiles WHERE id = ?1", params![id])?;
        if rows == 0 {
            return Err(LauncherError::NotFound(format!("Profile '{id}' not found")));
        }
        Ok(())
    }

    pub fn record_profile_launch(&self, id: &str) -> Result<(), LauncherError> {
        let now = Utc::now().to_rfc3339();
        let conn = self.conn.lock().expect("db lock poisoned");
        conn.execute(
            "UPDATE profiles SET last_played_at = ?2, play_count = play_count + 1, updated_at = ?2 WHERE id = ?1",
            params![id, now],
        )?;
        Ok(())
    }

    pub fn get_profile_summary(&self, id: &str) -> Result<Option<ProfileSummary>, LauncherError> {
        let active_profile_id = self.get_kv("active_profile_id")?;
        let conn = self.conn.lock().expect("db lock poisoned");
        let res = conn
            .query_row(
                "SELECT p.id, p.name, p.slug, p.bedrock_version, p.version_id, p.instance_dir,
                        p.description, p.icon_color, p.last_played_at, p.play_count, p.created_at, p.updated_at,
                        (SELECT COUNT(*) FROM profile_packs pp WHERE pp.profile_id = p.id),
                        (SELECT COUNT(*) FROM profile_packs pp WHERE pp.profile_id = p.id AND pp.enabled = 1)
                 FROM profiles p WHERE p.id = ?1",
                params![id],
                |row| {
                    let pid: String = row.get(0)?;
                    Ok(ProfileSummary {
                        is_synced: active_profile_id.as_deref() == Some(pid.as_str()),
                        id: pid,
                        name: row.get(1)?,
                        slug: row.get(2)?,
                        bedrock_version: row.get(3)?,
                        version_id: row.get(4)?,
                        instance_dir: row.get(5)?,
                        description: row.get(6)?,
                        icon_color: row.get(7)?,
                        last_played_at: row.get(8)?,
                        play_count: row.get::<_, i64>(9)?.max(0) as u64,
                        created_at: row.get(10)?,
                        updated_at: row.get(11)?,
                        pack_count: row.get::<_, i64>(12)?.max(0) as usize,
                        enabled_pack_count: row.get::<_, i64>(13)?.max(0) as usize,
                    })
                },
            )
            .optional()?;
        Ok(res)
    }

    pub fn list_profiles(&self) -> Result<Vec<ProfileSummary>, LauncherError> {
        let active_profile_id = self.get_kv("active_profile_id")?;
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt = conn.prepare(
            "SELECT p.id, p.name, p.slug, p.bedrock_version, p.version_id, p.instance_dir,
                    p.description, p.icon_color, p.last_played_at, p.play_count, p.created_at, p.updated_at,
                    (SELECT COUNT(*) FROM profile_packs pp WHERE pp.profile_id = p.id),
                    (SELECT COUNT(*) FROM profile_packs pp WHERE pp.profile_id = p.id AND pp.enabled = 1)
             FROM profiles p
             ORDER BY COALESCE(p.last_played_at, p.updated_at) DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            let pid: String = row.get(0)?;
            Ok(ProfileSummary {
                is_synced: active_profile_id.as_deref() == Some(pid.as_str()),
                id: pid,
                name: row.get(1)?,
                slug: row.get(2)?,
                bedrock_version: row.get(3)?,
                version_id: row.get(4)?,
                instance_dir: row.get(5)?,
                description: row.get(6)?,
                icon_color: row.get(7)?,
                last_played_at: row.get(8)?,
                play_count: row.get::<_, i64>(9)?.max(0) as u64,
                created_at: row.get(10)?,
                updated_at: row.get(11)?,
                pack_count: row.get::<_, i64>(12)?.max(0) as usize,
                enabled_pack_count: row.get::<_, i64>(13)?.max(0) as usize,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn upsert_local_pack(
        &self,
        sha256: &str,
        file_name: &str,
        file_path: &str,
        file_size: u64,
        project_id: Option<&str>,
        project_slug: Option<&str>,
        project_name: Option<&str>,
        project_type: &str,
        version_id: Option<&str>,
        version_number: Option<&str>,
        icon_url: Option<&str>,
        manifests: &[ParsedPackManifest],
        dependencies: &[PackProjectDependency],
    ) -> Result<LocalPack, LauncherError> {
        let now = Utc::now().to_rfc3339();
        let manifests_json = serde_json::to_string(manifests)?;
        let deps_json = serde_json::to_string(dependencies)?;
        let id = Uuid::new_v4().to_string();

        let conn = self.conn.lock().expect("db lock poisoned");
        conn.execute(
            "INSERT INTO local_packs (
                id, sha256, file_name, file_path, file_size,
                project_id, project_slug, project_name, project_type,
                version_id, version_number, icon_url, manifests_json, dependencies_json, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
             ON CONFLICT(sha256) DO UPDATE SET
                file_name = excluded.file_name,
                file_path = excluded.file_path,
                file_size = excluded.file_size,
                project_id = COALESCE(excluded.project_id, local_packs.project_id),
                project_slug = COALESCE(excluded.project_slug, local_packs.project_slug),
                project_name = COALESCE(excluded.project_name, local_packs.project_name),
                project_type = excluded.project_type,
                version_id = COALESCE(excluded.version_id, local_packs.version_id),
                version_number = COALESCE(excluded.version_number, local_packs.version_number),
                icon_url = COALESCE(excluded.icon_url, local_packs.icon_url),
                manifests_json = excluded.manifests_json,
                dependencies_json = CASE
                    WHEN excluded.dependencies_json != '[]' THEN excluded.dependencies_json
                    ELSE local_packs.dependencies_json
                END",
            params![
                id,
                sha256,
                file_name,
                file_path,
                file_size as i64,
                project_id,
                project_slug,
                project_name,
                project_type,
                version_id,
                version_number,
                icon_url,
                manifests_json,
                deps_json,
                now,
            ],
        )?;
        drop(conn);
        self.find_pack_by_sha256(sha256)?
            .ok_or_else(|| LauncherError::NotFound("local pack missing after upsert".to_string()))
    }

    pub fn find_pack_by_sha256(&self, sha256: &str) -> Result<Option<LocalPack>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let pack = conn
            .query_row(
                "SELECT id, sha256, file_name, file_path, file_size,
                        project_id, project_slug, project_name, project_type,
                        version_id, version_number, icon_url, manifests_json, dependencies_json, created_at
                 FROM local_packs WHERE sha256 = ?1",
                params![sha256],
                map_local_pack_row,
            )
            .optional()?;
        Ok(pack)
    }

    pub fn get_local_pack(&self, pack_id: &str) -> Result<Option<LocalPack>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let pack = conn
            .query_row(
                "SELECT id, sha256, file_name, file_path, file_size,
                        project_id, project_slug, project_name, project_type,
                        version_id, version_number, icon_url, manifests_json, dependencies_json, created_at
                 FROM local_packs WHERE id = ?1",
                params![pack_id],
                map_local_pack_row,
            )
            .optional()?;
        Ok(pack)
    }

    pub fn list_local_packs(&self) -> Result<Vec<LocalPack>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, sha256, file_name, file_path, file_size,
                    project_id, project_slug, project_name, project_type,
                    version_id, version_number, icon_url, manifests_json, dependencies_json, created_at
             FROM local_packs ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], map_local_pack_row)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_unused_local_packs(&self) -> Result<Vec<LocalPack>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, sha256, file_name, file_path, file_size,
                    project_id, project_slug, project_name, project_type,
                    version_id, version_number, icon_url, manifests_json, dependencies_json, created_at
             FROM local_packs
             WHERE id NOT IN (SELECT pack_id FROM profile_packs)
             ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], map_local_pack_row)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_profiles_referencing_pack(&self, pack_id: &str) -> Result<Vec<String>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt =
            conn.prepare("SELECT profile_id FROM profile_packs WHERE pack_id = ?1")?;
        let rows = stmt.query_map(params![pack_id], |row| row.get::<_, String>(0))?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn delete_local_pack(&self, pack_id: &str) -> Result<Option<LocalPack>, LauncherError> {
        let existing = self.get_local_pack(pack_id)?;
        if existing.is_none() {
            return Ok(None);
        }
        let conn = self.conn.lock().expect("db lock poisoned");
        conn.execute("DELETE FROM local_packs WHERE id = ?1", params![pack_id])?;
        Ok(existing)
    }

    pub fn add_pack_to_profile(
        &self,
        profile_id: &str,
        pack_id: &str,
        enabled: bool,
    ) -> Result<(), LauncherError> {
        let now = Utc::now().to_rfc3339();
        let conn = self.conn.lock().expect("db lock poisoned");
        let next_order: i64 = conn.query_row(
            "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM profile_packs WHERE profile_id = ?1",
            params![profile_id],
            |r| r.get(0),
        )?;
        conn.execute(
            "INSERT INTO profile_packs (profile_id, pack_id, enabled, sort_order, added_at)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(profile_id, pack_id) DO UPDATE SET enabled = excluded.enabled",
            params![profile_id, pack_id, if enabled { 1 } else { 0 }, next_order, now],
        )?;
        conn.execute(
            "UPDATE profiles SET updated_at = ?2 WHERE id = ?1",
            params![profile_id, now],
        )?;
        Ok(())
    }

    pub fn toggle_profile_pack(
        &self,
        profile_id: &str,
        pack_id: &str,
        enabled: bool,
    ) -> Result<(), LauncherError> {
        let now = Utc::now().to_rfc3339();
        let conn = self.conn.lock().expect("db lock poisoned");
        let rows = conn.execute(
            "UPDATE profile_packs SET enabled = ?3 WHERE profile_id = ?1 AND pack_id = ?2",
            params![profile_id, pack_id, if enabled { 1 } else { 0 }],
        )?;
        if rows == 0 {
            return Err(LauncherError::NotFound(
                "Pack is not installed in this profile.".to_string(),
            ));
        }
        conn.execute(
            "UPDATE profiles SET updated_at = ?2 WHERE id = ?1",
            params![profile_id, now],
        )?;
        Ok(())
    }

    pub fn remove_pack_from_profile(
        &self,
        profile_id: &str,
        pack_id: &str,
    ) -> Result<(), LauncherError> {
        let now = Utc::now().to_rfc3339();
        let conn = self.conn.lock().expect("db lock poisoned");
        conn.execute(
            "DELETE FROM profile_packs WHERE profile_id = ?1 AND pack_id = ?2",
            params![profile_id, pack_id],
        )?;
        conn.execute(
            "UPDATE profiles SET updated_at = ?2 WHERE id = ?1",
            params![profile_id, now],
        )?;
        Ok(())
    }

    pub fn list_profile_packs(
        &self,
        profile_id: &str,
    ) -> Result<Vec<ProfilePackEntry>, LauncherError> {
        let conn = self.conn.lock().expect("db lock poisoned");
        let mut stmt = conn.prepare(
            "SELECT lp.id, lp.sha256, lp.file_name, lp.file_path, lp.file_size,
                    lp.project_id, lp.project_slug, lp.project_name, lp.project_type,
                    lp.version_id, lp.version_number, lp.icon_url, lp.manifests_json,
                    lp.dependencies_json, lp.created_at,
                    pp.enabled, pp.sort_order, pp.added_at
             FROM profile_packs pp
             JOIN local_packs lp ON lp.id = pp.pack_id
             WHERE pp.profile_id = ?1
             ORDER BY pp.sort_order ASC, pp.added_at DESC",
        )?;
        let rows = stmt.query_map(params![profile_id], |row| {
            let pack = map_local_pack_row(row)?;
            Ok(ProfilePackEntry {
                pack,
                enabled: row.get::<_, i64>(15)? != 0,
                sort_order: row.get(16)?,
                added_at: row.get(17)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }
}

fn map_local_pack_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<LocalPack> {
    let manifests_raw: String = row.get(12)?;
    let deps_raw: String = row.get(13)?;
    let manifests = serde_json::from_str(&manifests_raw).unwrap_or_default();
    let dependencies = serde_json::from_str(&deps_raw).unwrap_or_default();
    Ok(LocalPack {
        id: row.get(0)?,
        sha256: row.get(1)?,
        file_name: row.get(2)?,
        file_path: row.get(3)?,
        file_size: row.get::<_, i64>(4)?.max(0) as u64,
        project_id: row.get(5)?,
        project_slug: row.get(6)?,
        project_name: row.get(7)?,
        project_type: row.get(8)?,
        version_id: row.get(9)?,
        version_number: row.get(10)?,
        icon_url: row.get(11)?,
        manifests,
        dependencies,
        created_at: row.get(14)?,
    })
}

pub fn slugify(input: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = true;
    for ch in input.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash {
            out.push('-');
            prev_dash = true;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "profile".to_string()
    } else {
        trimmed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_kv_profiles_versions_xbox_and_pack_links() {
        let db = LauncherDb::open_in_memory().unwrap();
        db.set_kv("refresh_token", Some("rt-secret-123")).unwrap();
        assert_eq!(
            db.get_kv("refresh_token").unwrap().as_deref(),
            Some("rt-secret-123")
        );

        let acc = db
            .upsert_xbox_account(
                "2533274790000001",
                "NordCrafter",
                Some("uhs-1"),
                None,
                Some("ms-rt-1"),
                Some("xsts-1"),
                None,
                false,
                true,
                true,
            )
            .unwrap();
        assert!(acc.is_active);
        assert!(acc.has_oauth_session);
        assert!(acc.owns_minecraft);

        let ver = db
            .upsert_bedrock_version(
                "sys-gdk-26.65",
                "26.65",
                "1.26.6501.0",
                "Minecraft Bedrock 26.65 (GDK)",
                BedrockRuntimeKind::Gdk,
                "C:\\XboxGames\\Minecraft for Windows\\Content",
                Some("C:\\XboxGames\\Minecraft for Windows\\Content\\Minecraft.Windows.exe"),
                None,
                true,
                "system_gdk",
            )
            .unwrap();
        assert_eq!(ver.version, "26.65");

        let profile = db
            .create_profile("Frost Survival", "26.65", Some(&ver.id), None, "Test world", "#5EB2E5")
            .unwrap();
        assert_eq!(profile.slug, "frost-survival");
        assert!(profile.instance_dir.is_empty());

        let tmp_instances = tempfile::tempdir().unwrap();
        let backfilled = db.backfill_missing_instance_dirs(tmp_instances.path()).unwrap();
        assert_eq!(backfilled, 1);
        let updated = db.get_profile_summary(&profile.id).unwrap().unwrap();
        assert!(!updated.instance_dir.is_empty());
        assert!(std::path::Path::new(&updated.instance_dir).is_dir());

        let pack = db
            .upsert_local_pack(
                "deadbeef",
                "frost-hud.mcpack",
                "C:\\Veinry\\packs\\frost-hud.mcpack",
                1024,
                Some("proj-1"),
                Some("frost-hud"),
                Some("Frost HUD"),
                "resource-packs",
                Some("ver-1"),
                Some("1.0.0"),
                None,
                &[],
                &[],
            )
            .unwrap();
        db.add_pack_to_profile(&profile.id, &pack.id, true).unwrap();
        let entries = db.list_profile_packs(&profile.id).unwrap();
        assert_eq!(entries.len(), 1);
        assert!(entries[0].enabled);

        db.toggle_profile_pack(&profile.id, &pack.id, false).unwrap();
        let entries = db.list_profile_packs(&profile.id).unwrap();
        assert!(!entries[0].enabled);

        assert!(db.list_unused_local_packs().unwrap().is_empty());
        assert_eq!(db.list_profiles_referencing_pack(&pack.id).unwrap(), vec![profile.id.clone()]);
        db.remove_pack_from_profile(&profile.id, &pack.id).unwrap();
        let unused = db.list_unused_local_packs().unwrap();
        assert_eq!(unused.len(), 1);
        assert!(db.delete_local_pack(&pack.id).unwrap().is_some());
        assert!(db.list_local_packs().unwrap().is_empty());
    }
}
