import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createPlatformBridge } from './detect';
import type { PlatformBridge, PlatformCapabilities } from './types';

interface PlatformContextValue {
  bridge: PlatformBridge;
  capabilities: PlatformCapabilities;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({
  bridge,
  children,
}: {
  bridge?: PlatformBridge;
  children: ReactNode;
}) {
  const value = useMemo<PlatformContextValue>(() => {
    const resolved = bridge ?? createPlatformBridge();
    return {
      bridge: resolved,
      capabilities: resolved.getCapabilities(),
    };
  }, [bridge]);

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within a PlatformProvider');
  }
  return ctx;
}
