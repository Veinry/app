import { describe, expect, it } from 'vitest';
import { createPlatformBridge, detectNativeOs } from './detect';
import { TauriPlatformBridge } from './tauri-bridge';
import { WebPlatformBridge } from './web-bridge';

describe('PlatformBridge detection and capabilities', () => {
  it('defaults to WebPlatformBridge in standard browser/SSR context', () => {
    const bridge = createPlatformBridge();
    expect(bridge).toBeInstanceOf(WebPlatformBridge);
    const caps = bridge.getCapabilities();
    expect(caps.platform).toBe('web');
    expect(caps.isNative).toBe(false);
    expect(caps.canLaunchGame).toBe(false);
    expect(caps.canManageProfiles).toBe(false);
    expect(caps.storageBackend).toBe('browser');
  });

  it('maps native OS user agents accurately for Tauri v2 desktop and Android', () => {
    expect(detectNativeOs('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android');
    expect(detectNativeOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(detectNativeOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');

    const androidCaps = new TauriPlatformBridge('android').getCapabilities();
    expect(androidCaps.isNative).toBe(true);
    expect(androidCaps.canImportPackDirectly).toBe(true);
    expect(androidCaps.canManageProfiles).toBe(false);

    const linuxCaps = new TauriPlatformBridge('linux').getCapabilities();
    expect(linuxCaps.canLaunchGame).toBe(true);
    expect(linuxCaps.canManageProfiles).toBe(true);
    expect(linuxCaps.storageBackend).toBe('sqlite');
  });
});
