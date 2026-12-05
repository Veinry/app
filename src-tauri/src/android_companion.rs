use std::path::Path;

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Runtime,
    plugin::{Builder, TauriPlugin},
};

#[cfg(target_os = "android")]
use tauri::{Manager, plugin::PluginHandle};

use crate::error::LauncherError;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidMinecraftInfo {
    pub installed: bool,
    pub version_name: Option<String>,
    pub package_name: String,
}

#[cfg(target_os = "android")]
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ImportPackArgs {
    file_path: String,
}

#[cfg(target_os = "android")]
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenUrlArgs {
    url: String,
}

#[cfg(target_os = "android")]
pub struct AndroidCompanionState<R: Runtime>(pub PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("veinry-android")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            {
                let handle =
                    _api.register_android_plugin("com.veinry.app", "VeinryCompanionPlugin")?;
                _app.manage(AndroidCompanionState(handle));
            }
            Ok(())
        })
        .build()
}

pub fn get_minecraft_info<R: Runtime>(app: &AppHandle<R>) -> Option<AndroidMinecraftInfo> {
    #[cfg(target_os = "android")]
    {
        let state = app.try_state::<AndroidCompanionState<R>>()?;
        state
            .0
            .run_mobile_plugin::<AndroidMinecraftInfo>("getMinecraftInfo", ())
            .ok()
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        None
    }
}

pub fn launch_minecraft<R: Runtime>(app: &AppHandle<R>) -> Result<(), LauncherError> {
    #[cfg(target_os = "android")]
    {
        let state = app.try_state::<AndroidCompanionState<R>>().ok_or_else(|| {
            LauncherError::Runtime("Android companion plugin is not initialized.".to_string())
        })?;
        state
            .0
            .run_mobile_plugin::<serde_json::Value>("launchMinecraft", ())
            .map_err(|e| LauncherError::Runtime(format!("Failed to launch Minecraft: {e}")))?;
        Ok(())
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err(LauncherError::Runtime(
            "Android launch is only supported on Android.".to_string(),
        ))
    }
}

pub fn import_pack<R: Runtime>(app: &AppHandle<R>, file_path: &Path) -> Result<(), LauncherError> {
    #[cfg(target_os = "android")]
    {
        let state = app.try_state::<AndroidCompanionState<R>>().ok_or_else(|| {
            LauncherError::Runtime("Android companion plugin is not initialized.".to_string())
        })?;
        state
            .0
            .run_mobile_plugin::<serde_json::Value>(
                "importPack",
                ImportPackArgs {
                    file_path: file_path.to_string_lossy().to_string(),
                },
            )
            .map_err(|e| LauncherError::Runtime(format!("Failed to import pack to Minecraft: {e}")))?;
        Ok(())
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, file_path);
        Err(LauncherError::Runtime(
            "Android pack import is only supported on Android.".to_string(),
        ))
    }
}

pub fn open_url<R: Runtime>(app: &AppHandle<R>, url: &str) -> Result<(), LauncherError> {
    #[cfg(target_os = "android")]
    {
        let state = app.try_state::<AndroidCompanionState<R>>().ok_or_else(|| {
            LauncherError::Runtime("Android companion plugin is not initialized.".to_string())
        })?;
        state
            .0
            .run_mobile_plugin::<serde_json::Value>(
                "openUrl",
                OpenUrlArgs {
                    url: url.to_string(),
                },
            )
            .map_err(|e| LauncherError::Runtime(format!("Failed to open URL: {e}")))?;
        Ok(())
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, url);
        Ok(())
    }
}
