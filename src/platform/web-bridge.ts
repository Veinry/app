import type { PlatformBridge, PlatformCapabilities } from './types';

const REFRESH_TOKEN_KEY = 'veinry.refresh_token';

export class WebPlatformBridge implements PlatformBridge {
  private readonly capabilities: PlatformCapabilities = {
    platform: 'web',
    isNative: false,
    canLaunchGame: false,
    canManageProfiles: false,
    canImportPackDirectly: false,
    canVerifySha256Locally: false,
    storageBackend: 'browser',
    runtimeLabel: 'Veinry Web',
  };

  getCapabilities(): PlatformCapabilities {
    return this.capabilities;
  }

  async openExternalUrl(url: string): Promise<void> {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async downloadPack(url: string, filename: string): Promise<void> {
    if (typeof document === 'undefined') return;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  }

  setRefreshToken(token: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      if (token) {
        window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
      } else {
        window.localStorage.removeItem(REFRESH_TOKEN_KEY);
      }
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
}
