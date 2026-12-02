import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';
import type { HealthResponse } from './api/client';
import { render as renderSsr } from './entry-server';
import { TauriPlatformBridge } from './platform/tauri-bridge';
import { WebPlatformBridge } from './platform/web-bridge';

const MOCK_HEALTH: HealthResponse = {
  service: 'veinry-core',
  version: '0.1.0',
  status: 'ok',
  timestamp: '2026-12-02T00:00:00Z',
  postgres: { status: 'ok', latency_ms: 2, detail: null },
  redis: { status: 'ok', latency_ms: 1, detail: null },
  storage: {
    configured: false,
    bucket: 'veinry-assets',
    public_cdn_url: 'https://cdn.veinry.com',
    cache_control_policy: 'public, max-age=31536000, immutable',
  },
};

describe('Veinry App Vertical Slice #1', () => {
  it('renders core health telemetry and hides desktop profiles on WebPlatformBridge', async () => {
    render(
      <App
        bridge={new WebPlatformBridge()}
        healthFetcher={async () => MOCK_HEALTH}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Core v0.1.0')).toBeInTheDocument();
    });

    expect(screen.getByText('2 ms')).toBeInTheDocument();
    expect(screen.getByText('1 ms')).toBeInTheDocument();
    expect(screen.getByText('https://cdn.veinry.com')).toBeInTheDocument();
    expect(screen.queryByText('Bedrock Profiles')).not.toBeInTheDocument();
  });

  it('exposes desktop profile navigation when running under Tauri desktop bridge', async () => {
    render(
      <App
        bridge={new TauriPlatformBridge('linux')}
        healthFetcher={async () => MOCK_HEALTH}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Core v0.1.0')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Bedrock Profiles').length).toBeGreaterThan(0);
    expect(screen.getByText('Rust Native')).toBeInTheDocument();
  });

  it('renders clean thin-SSR HTML and OpenGraph head tags', () => {
    const result = renderSsr('/');
    expect(result.html).toContain('Veinry Platform Foundation');
    expect(result.head).toContain('og:title');
    expect(result.head).toContain('#181C24');
  });
});
