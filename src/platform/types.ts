export type PlatformKind = 'web' | 'windows' | 'linux' | 'android';

export interface PlatformCapabilities {
  platform: PlatformKind;
  isNative: boolean;
  canLaunchGame: boolean;
  canManageProfiles: boolean;
  canImportPackDirectly: boolean;
  canVerifySha256Locally: boolean;
  storageBackend: 'browser' | 'sqlite';
  runtimeLabel: string;
}

export interface PlatformBridge {
  getCapabilities(): PlatformCapabilities;
  openExternalUrl(url: string): Promise<void>;
  downloadPack(url: string, filename: string): Promise<void>;
  getRefreshToken(): string | null;
  setRefreshToken(token: string | null): void;
}
