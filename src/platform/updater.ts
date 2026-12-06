import { invoke } from '@tauri-apps/api/core';
import type { PlatformKind } from './types';

export interface AppUpdateInfo {
  version: string;
  currentVersion: string;
  notes: string | null;
  pubDate: string | null;
  downloadUrl: string;
  sha256: string | null;
  isAndroid: boolean;
}

export interface LauncherUpdateCheckResult {
  version: string;
  currentVersion: string;
  notes: string | null;
  canSelfUpdate: boolean;
  isAndroid: boolean;
  downloadUrl: string;
  sha256: string | null;
  installDesktopSelfUpdate?: (
    onProgress?: (downloadedBytes: number, totalBytes: number | null) => void,
  ) => Promise<void>;
}

export async function checkForLauncherUpdate(
  platform: PlatformKind,
): Promise<LauncherUpdateCheckResult | null> {
  if (platform === 'web') return null;

  if (platform === 'windows' || platform === 'linux') {
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check();
      if (update) {
        return {
          version: update.version,
          currentVersion: update.currentVersion,
          notes: update.body ?? null,
          canSelfUpdate: true,
          isAndroid: false,
          downloadUrl: 'https://github.com/Veinry/app/releases/latest',
          sha256: null,
          installDesktopSelfUpdate: async (onProgress) => {
            let downloaded = 0;
            let total: number | null = null;
            await update.downloadAndInstall((event) => {
              if (event.event === 'Started') {
                total = event.data.contentLength ?? null;
                onProgress?.(0, total);
              } else if (event.event === 'Progress') {
                downloaded += event.data.chunkLength;
                onProgress?.(downloaded, total);
              } else if (event.event === 'Finished') {
                onProgress?.(total ?? downloaded, total);
              }
            });
            const { relaunch } = await import('@tauri-apps/plugin-process');
            await relaunch();
          },
        };
      }
    } catch {
      // Fallback to manifest check (e.g. .deb/.rpm/.pkg.tar.zst installs or dev builds)
    }
  }

  try {
    const info = await invoke<AppUpdateInfo | null>('check_app_update');
    if (!info) return null;
    return {
      version: info.version,
      currentVersion: info.currentVersion,
      notes: info.notes,
      canSelfUpdate: info.isAndroid,
      isAndroid: info.isAndroid,
      downloadUrl: info.downloadUrl,
      sha256: info.sha256,
    };
  } catch {
    return null;
  }
}

export async function installLauncherUpdate(
  update: LauncherUpdateCheckResult,
  openExternalUrl: (url: string) => Promise<void>,
  onProgress?: (downloadedBytes: number, totalBytes: number | null) => void,
): Promise<void> {
  if (update.installDesktopSelfUpdate) {
    await update.installDesktopSelfUpdate(onProgress);
    return;
  }
  if (update.isAndroid) {
    await invoke('install_android_app_update', {
      url: update.downloadUrl,
      sha256: update.sha256,
    });
    return;
  }
  await openExternalUrl(update.downloadUrl);
}
