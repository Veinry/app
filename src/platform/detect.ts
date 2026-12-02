import { TauriPlatformBridge } from './tauri-bridge';
import type { PlatformBridge, PlatformKind } from './types';
import { WebPlatformBridge } from './web-bridge';

interface TauriWindow extends Window {
  __TAURI_INTERNALS__?: unknown;
}

export function detectNativeOs(userAgent: string): Exclude<PlatformKind, 'web'> {
  const ua = userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('windows')) return 'windows';
  return 'linux';
}

export function createPlatformBridge(): PlatformBridge {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in (window as TauriWindow)) {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    return new TauriPlatformBridge(detectNativeOs(ua));
  }
  return new WebPlatformBridge();
}
