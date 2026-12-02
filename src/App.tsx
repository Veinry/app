import { useState } from 'react';
import { AppShell, type NavSection } from './components/AppShell';
import { SystemHealthPanel } from './components/SystemHealthPanel';
import type { HealthResponse } from './api/client';
import { PlatformProvider } from './platform/context';
import type { PlatformBridge } from './platform/types';

export interface AppProps {
  bridge?: PlatformBridge;
  healthFetcher?: () => Promise<HealthResponse>;
}

export function App({ bridge, healthFetcher }: AppProps) {
  const [section, setSection] = useState<NavSection>('diagnostics');

  return (
    <PlatformProvider bridge={bridge}>
      <AppShell activeSection={section} onSelectSection={setSection}>
        {section === 'diagnostics' && <SystemHealthPanel fetcher={healthFetcher} />}

        {section === 'catalog' && (
          <section className="frost-card rounded-lg p-6">
            <h1 className="text-lg font-bold text-main">Add-on Catalog (Slice #2)</h1>
            <p className="mt-2 text-sm text-muted">
              Full-text PostgreSQL search (<code className="text-main">tsvector + pg_trgm</code>)
              and verified <code className="text-main">.mcaddon / .mcpack</code> downloads from{' '}
              <code className="text-logo-secondary">cdn.veinry.com</code> will land in the next
              vertical slice.
            </p>
          </section>
        )}

        {section === 'profiles' && (
          <section className="frost-card rounded-lg p-6">
            <h1 className="text-lg font-bold text-main">Bedrock Profiles (Desktop Launcher)</h1>
            <p className="mt-2 text-sm text-muted">
              Isolated profile management and Microsoft/Xbox game launching powered by Tauri v2
              Rust runtime.
            </p>
          </section>
        )}
      </AppShell>
    </PlatformProvider>
  );
}

export default App;
