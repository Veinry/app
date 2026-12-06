import { useCallback, useEffect, useState } from 'react';
import { fetchSystemHealth, getApiBaseUrl, type HealthResponse } from '../api/client';
import { usePlatform } from '../platform/context';
import { StatusBadge } from './StatusBadge';

export interface SystemHealthPanelProps {
  fetcher?: () => Promise<HealthResponse>;
}

export function SystemHealthPanel({ fetcher }: SystemHealthPanelProps) {
  const { capabilities } = usePlatform();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await (fetcher ? fetcher() : fetchSystemHealth());
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Unable to reach veinry-core');
    } finally {
      setLoading(false);
    }
  }, [fetcher]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <div className="space-y-6">
      <section className="mc-panel p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-mono text-xs font-bold tracking-widest text-logo-secondary uppercase">
              Diagnostics • OpenAPI & Runtime Bridge
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-main">
              Veinry Core Status
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted">
              Live telemetry from <code className="text-main">veinry-core</code>, PostgreSQL,
              Redis/Valkey sessions, Cloudflare R2 CDN policy, and active client capabilities.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-center">
            <StatusBadge
              status={loading ? 'loading' : health ? health.status : 'down'}
              label={
                loading
                  ? 'Connecting...'
                  : health
                    ? health.version === 'dev'
                      ? 'Core dev'
                      : `Core v${health.version}`
                    : 'Core Offline'
              }
            />
            <button
              type="button"
              onClick={() => void loadHealth()}
              disabled={loading}
              className="mc-btn-accent cursor-pointer px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Probing...' : 'Re-check Core'}
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mc-panel border-status-err/50 bg-status-err/10 px-4 py-3 text-sm text-status-err"
        >
          <span className="font-semibold">Core API unreachable ({getApiBaseUrl()}):</span> {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <article className="mc-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-main">PostgreSQL 18 + pg_trgm</h2>
            <StatusBadge status={loading ? 'loading' : (health?.postgres.status ?? 'down')} />
          </div>
          <p className="mt-3 font-mono text-xs text-muted">
            Latency:{' '}
            <span className="text-main">
              {health?.postgres.latency_ms != null ? `${health.postgres.latency_ms} ms` : '—'}
            </span>
          </p>
          {health?.postgres.detail && (
            <p className="mt-2 text-xs text-status-err">{health.postgres.detail}</p>
          )}
        </article>

        <article className="mc-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-main">Redis / Valkey</h2>
            <StatusBadge status={loading ? 'loading' : (health?.redis.status ?? 'down')} />
          </div>
          <p className="mt-3 font-mono text-xs text-muted">
            Latency:{' '}
            <span className="text-main">
              {health?.redis.latency_ms != null ? `${health.redis.latency_ms} ms` : '—'}
            </span>
          </p>
          {health?.redis.detail && (
            <p className="mt-2 text-xs text-status-err">{health.redis.detail}</p>
          )}
        </article>

        <article className="mc-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-main">Cloudflare R2 Edge CDN</h2>
            <StatusBadge
              status={
                loading
                  ? 'loading'
                  : health?.storage.configured
                    ? 'ok'
                    : 'degraded'
              }
              label={
                loading
                  ? 'Checking...'
                  : health?.storage.configured
                    ? 'Bucket Linked'
                    : 'CDN Policy Ready'
              }
            />
          </div>
          <p className="mt-3 truncate font-mono text-xs text-muted">
            Origin:{' '}
            <span className="text-main">
              {health?.storage.public_cdn_url ?? 'https://cdn.veinry.com'}
            </span>
          </p>
          <p className="mt-1 truncate font-mono text-[11px] text-logo-secondary">
            {health?.storage.cache_control_policy ?? 'public, max-age=31536000, immutable'}
          </p>
        </article>
      </div>

      <section className="mc-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border pb-3">
          <div>
            <h2 className="text-sm font-extrabold text-main">Active PlatformBridge Capabilities</h2>
            <p className="text-xs text-muted">
              UI actions adapt automatically between Veinry Web, Desktop Launcher, and Android
              Launcher.
            </p>
          </div>
          <span className="mc-slot px-2.5 py-1 font-mono text-xs text-accent">
            {capabilities.runtimeLabel}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div className="mc-slot p-3">
            <dt className="text-muted">Platform</dt>
            <dd className="mt-1 font-mono font-bold text-main uppercase">
              {capabilities.platform}
            </dd>
          </div>
          <div className="mc-slot p-3">
            <dt className="text-muted">Launch Game</dt>
            <dd className="mt-1 font-mono font-bold text-main">
              {capabilities.canLaunchGame ? 'Enabled' : 'Web Disabled'}
            </dd>
          </div>
          <div className="mc-slot p-3">
            <dt className="text-muted">Profile Isolation</dt>
            <dd className="mt-1 font-mono font-bold text-main">
              {capabilities.canManageProfiles ? 'Enabled' : 'Desktop Only'}
            </dd>
          </div>
          <div className="mc-slot p-3">
            <dt className="text-muted">Direct Import</dt>
            <dd className="mt-1 font-mono font-bold text-main">
              {capabilities.canImportPackDirectly ? 'Enabled' : 'Browser DL'}
            </dd>
          </div>
          <div className="mc-slot p-3">
            <dt className="text-muted">Local SHA-256</dt>
            <dd className="mt-1 font-mono font-bold text-main">
              {capabilities.canVerifySha256Locally ? 'Rust Native' : 'Server Verified'}
            </dd>
          </div>
          <div className="mc-slot p-3">
            <dt className="text-muted">Local Store</dt>
            <dd className="mt-1 font-mono font-bold text-main uppercase">
              {capabilities.storageBackend}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
