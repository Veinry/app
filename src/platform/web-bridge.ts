import type { PlatformBridge, PlatformCapabilities } from './types';

export class WebPlatformBridge implements PlatformBridge {
  private readonly capabilities: PlatformCapabilities = {
    platform: 'web',
    isNative: false,
    canLaunchGame: false,
    canManageProfiles: false,
    canImportPackDirectly: false,
    canVerifySha256Locally: false,
    storageBackend: 'browser',
    runtimeLabel: 'Web Hub (Thin SSR)',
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
}
