import { useEffect, useState, type FormEvent } from 'react';
import { fetchSystemHealth, type HealthResponse } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { VeinryLogo } from '../components/VeinryLogo';
import { DISCOVER_CATEGORIES, type DiscoverCategory } from '../constants/discover';
import { usePlatform } from '../platform/context';
import { Link, useRouter } from '../router/Router';

export function HomePage({
  healthFetcher,
}: {
  healthFetcher?: () => Promise<HealthResponse>;
}) {
  const { capabilities } = usePlatform();
  const { status, user } = useAuth();
  const { navigate } = useRouter();

  const [query, setQuery] = useState('');
  const [selectedType, setSelectedType] = useState<DiscoverCategory['slug']>('addons');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);

  useEffect(() => {
    let active = true;
    const load = healthFetcher ?? (() => fetchSystemHealth());
    load()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth(null);
      })
      .finally(() => {
        if (active) setLoadingHealth(false);
      });
    return () => {
      active = false;
    };
  }, [healthFetcher]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    const base = `/discover/${selectedType}`;
    navigate(trimmed ? `${base}?q=${encodeURIComponent(trimmed)}` : base);
  };

  return (
    <div className="space-y-8">
      {/* Minecraft Bedrock Discovery Hero */}
      <section className="mc-panel p-6 sm:p-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="mc-slot px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-logo-secondary uppercase">
                Minecraft: Bedrock Edition
              </span>
              <StatusBadge
                status={loadingHealth ? 'loading' : health ? health.status : 'down'}
                label={
                  loadingHealth
                    ? 'Connecting...'
                    : health
                      ? `Core v${health.version}`
                      : 'Core Offline'
                }
              />
            </div>

            <h1 className="text-3xl font-black tracking-tight text-main sm:text-4xl">
              Discover, verify, and launch{' '}
              <span className="text-accent">Bedrock add-ons</span> without adwalls.
            </h1>

            <p className="text-sm leading-relaxed text-muted sm:text-base">
              Built for Windows, Linux, Android, and Web. Every{' '}
              <code className="text-main">.mcaddon</code> and{' '}
              <code className="text-main">.mcpack</code> is checked for archive safety,{' '}
              <code className="text-main">manifest.json</code> UUID conflicts, and SHA-256
              integrity before reaching your world.
            </p>

            {/* Quick Search Bar */}
            <form onSubmit={handleSearch} className="flex flex-col gap-2.5 pt-1 sm:flex-row">
              <select
                aria-label="Content category"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as DiscoverCategory['slug'])}
                className="mc-input px-3 py-2.5 font-mono text-xs font-bold text-main"
              >
                {DISCOVER_CATEGORIES.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.label}
                  </option>
                ))}
              </select>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search addons, resource packs, shaders, or worlds..."
                className="mc-input flex-1 px-3.5 py-2.5 text-sm placeholder:text-muted/60"
              />
              <button
                type="submit"
                className="mc-btn-accent cursor-pointer px-5 py-2.5 text-xs font-extrabold tracking-wide uppercase"
              >
                Search
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/download"
                className="mc-btn px-4 py-2 text-xs font-bold tracking-wide uppercase"
              >
                Get Veinry App
              </Link>

              {status === 'authenticated' && user ? (
                <Link
                  to={`/user/${user.username}`}
                  className="mc-btn px-4 py-2 text-xs font-bold tracking-wide text-accent uppercase"
                >
                  Open Profile (@{user.username})
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="mc-btn px-4 py-2 text-xs font-bold tracking-wide uppercase"
                >
                  Sign In / Creator Account
                </Link>
              )}

              {capabilities.canManageProfiles && (
                <Link
                  to="/profiles"
                  className="mc-btn px-4 py-2 text-xs font-bold tracking-wide text-logo-secondary uppercase"
                >
                  Manage Launcher Profiles
                </Link>
              )}
            </div>
          </div>

          {/* Right Brand & Runtime Block */}
          <div className="mc-panel-muted flex flex-col items-center gap-4 p-5 lg:w-72 shrink-0">
            <VeinryLogo size={96} />
            <div className="w-full space-y-2 text-center">
              <div className="font-mono text-xs font-bold tracking-wider text-main uppercase">
                {capabilities.runtimeLabel}
              </div>
              <div className="mc-slot w-full px-3 py-2 font-mono text-[11px] text-muted">
                CDN:{' '}
                <span className="text-logo-secondary">
                  {health?.storage.public_cdn_url ?? 'https://cdn.veinry.com'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-muted">Local Store:</span>
                <span className="text-main uppercase">{capabilities.storageBackend}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-muted">Direct Launch:</span>
                <span className={capabilities.canLaunchGame ? 'text-status-ok' : 'text-muted'}>
                  {capabilities.canLaunchGame ? 'ENABLED' : 'APP ONLY'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pack Category Slots */}
      <section className="space-y-3">
        <h2 className="font-mono text-xs font-extrabold tracking-widest text-logo-secondary uppercase">
          Browse By Content Type
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DISCOVER_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              to={`/discover/${cat.slug}`}
              className="mc-panel group flex flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-accent/70"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-accent">
                    {cat.ext}
                  </span>
                  <span className="font-mono text-[10px] text-muted group-hover:text-accent">
                    OPEN →
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-extrabold text-main">{cat.label}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{cat.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Core Guarantees Strip */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="mc-panel-muted p-4">
          <div className="font-mono text-[11px] font-bold text-accent uppercase">
            01 • Zero Link Shorteners
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Direct immutable edge downloads from <code className="text-main">cdn.veinry.com</code>{' '}
            with SHA-256 verification.
          </p>
        </div>
        <div className="mc-panel-muted p-4">
          <div className="font-mono text-[11px] font-bold text-accent uppercase">
            02 • UUID Conflict Checks
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Validates <code className="text-main">manifest.json</code> headers, dependencies, and
            pack pairs before import.
          </p>
        </div>
        <div className="mc-panel-muted p-4">
          <div className="font-mono text-[11px] font-bold text-accent uppercase">
            03 • Legitimate Accounts
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Veinry accounts stay separate from your Microsoft/Xbox Bedrock ownership
            authentication.
          </p>
        </div>
      </section>
    </div>
  );
}
