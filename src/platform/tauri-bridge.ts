import type { PlatformBridge, PlatformCapabilities, PlatformKind } from './types';

export class TauriPlatformBridge implements PlatformBridge {
  private readonly capabilities: PlatformCapabilities;
  private memoryRefreshToken: string | null = null;

  constructor(os: Exclude<PlatformKind, 'web'>) {
    const isAndroid = os === 'android';
    this.capabilities = {
      platform: os,
      isNative: true,
      canLaunchGame: true,
      canManageProfiles: !isAndroid,
      canImportPackDirectly: true,
      canVerifySha256Locally: true,
      storageBackend: 'sqlite',
      runtimeLabel: isAndroid
        ? 'Tauri v2 Android Companion'
        : `Tauri v2 Desktop (${os === 'windows' ? 'Windows' : 'Linux'})`,
    };
  }

  getCapabilities(): PlatformCapabilities {
    return this.capabilities;
  }

  async openExternalUrl(url: string): Promise<void> {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async downloadPack(_url: string, _filename: string): Promise<void> {
    throw new Error('Native Tauri download manager is not initialized yet.');
  }

  getRefreshToken(): string | null {
    return this.memoryRefreshToken;
  }

  setRefreshToken(token: string | null): void {
    this.memoryRefreshToken = token;
  }
}
