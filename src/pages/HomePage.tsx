import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Cpu,
  Download,
  Gamepad2,
  Globe,
  Layers,
  Palette,
  Puzzle,
  Search,
  Shirt,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { fetchDiscoverProjects, type DiscoverProjectItem } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { SelectInput } from '../components/CustomInputs';
import { DISCOVER_CATEGORIES, type DiscoverCategory } from '../constants/discover';
import { usePlatform } from '../platform/context';
import { Link, useRouter } from '../router/Router';

const CATEGORY_ICONS: Record<DiscoverCategory['slug'], LucideIcon> = {
  addons: Puzzle,
  'resource-packs': Palette,
  'behavior-packs': Cpu,
  shaders: Sparkles,
  worlds: Globe,
  schematics: Layers,
  skins: Shirt,
};

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(count);
}

export function HomePage({ skipInitialFetch = false }: { skipInitialFetch?: boolean }) {
  const { capabilities } = usePlatform();
  const { status, user } = useAuth();
  const { navigate } = useRouter();

  const [query, setQuery] = useState('');
  const [selectedType, setSelectedType] = useState<DiscoverCategory['slug']>('addons');
  const [featuredAddons, setFeaturedAddons] = useState<DiscoverProjectItem[]>([]);

  useEffect(() => {
    if (skipInitialFetch) return;
    let active = true;
    fetchDiscoverProjects('addons', { sort: 'downloads', perPage: 6 })
      .then((res) => {
        if (active) setFeaturedAddons(res.projects);
      })
      .catch(() => {
        // Silently ignore when API is unreachable
      });
    return () => {
      active = false;
    };
  }, [skipInitialFetch]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    const base = `/discover/${selectedType}`;
    navigate(trimmed ? `${base}?q=${encodeURIComponent(trimmed)}` : base);
  };

  return (
    <div className="space-y-12 py-4 sm:py-10">
      {/* Open, Minimal Hero */}
      <section className="mx-auto max-w-3xl space-y-6 text-center">
        <h1 className="text-3xl font-black tracking-tight text-main sm:text-5xl">
          Find and share <span className="text-accent">Bedrock add-ons</span>.
        </h1>

        <p className="mx-auto max-w-xl text-base leading-relaxed text-muted">
          Direct downloads, clean versioning, and a cross-platform launcher for Minecraft: Bedrock
          Edition.
        </p>

        {/* Focused Search */}
        <form
          noValidate
          onSubmit={handleSearch}
          className="mx-auto flex max-w-2xl flex-col gap-2.5 sm:flex-row"
        >
          <div className="sm:w-44 shrink-0 text-left">
            <SelectInput
              ariaLabel="Content category"
              value={selectedType}
              options={DISCOVER_CATEGORIES.map((cat) => ({
                value: cat.slug,
                label: cat.label,
              }))}
              onChange={(val) => setSelectedType(val)}
            />
          </div>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search addons, packs, shaders, worlds..."
              className="mc-input w-full py-2.5 pl-10 pr-3.5 text-base placeholder:text-muted/60"
            />
          </div>
          <button
            type="submit"
            className="mc-btn-accent cursor-pointer px-5 py-2.5 text-base font-bold"
          >
            Search
          </button>
        </form>

        {/* Direct Category Links */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {DISCOVER_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.slug];
            return (
              <Link
                key={cat.slug}
                to={`/discover/${cat.slug}`}
                className="mc-slot inline-flex items-center gap-2 px-3 py-1.5 text-sm font-bold text-muted transition hover:border-accent/60 hover:text-main"
              >
                <Icon className="h-3.5 w-3.5 text-accent shrink-0" />
                <span>{cat.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Popular Published Addons (shown only when live projects exist) */}
      {featuredAddons.length > 0 && (
        <section className="mx-auto max-w-5xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-main">Popular Addons</h2>
            <Link
              to="/discover/addons"
              className="inline-flex items-center gap-1 text-sm font-bold text-accent hover:underline"
            >
              <span>Browse all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredAddons.map((proj) => (
              <Link
                key={proj.id}
                to={`/${proj.project_type}/${proj.slug}`}
                className="mc-panel flex items-start gap-3 p-4 transition hover:border-accent/60"
              >
                {proj.icon_url ? (
                  <img
                    src={proj.icon_url}
                    alt={proj.name}
                    className="mc-slot h-12 w-12 shrink-0 object-cover"
                  />
                ) : (
                  <div className="mc-slot flex h-12 w-12 shrink-0 items-center justify-center font-mono text-sm font-black text-accent uppercase">
                    {proj.name.slice(0, 2)}
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="truncate text-base font-extrabold text-main">{proj.name}</div>
                  <p className="line-clamp-2 text-sm text-muted">{proj.summary}</p>
                  <div className="flex items-center gap-2 font-mono text-xs text-muted">
                    <span>{proj.owner_name}</span>
                    <span>•</span>
                    <span>{formatCompactCount(proj.total_downloads)} downloads</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Simple Direct Actions */}
      <section className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-2">
        <Link
          to="/download"
          className="mc-panel flex items-center justify-between gap-4 p-5 transition hover:border-accent/60"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-base font-extrabold text-main">
              <Download className="h-4 w-4 text-accent shrink-0" />
              <span>Veinry Desktop</span>
            </div>
            <p className="text-sm text-muted">
              Isolated Bedrock profiles and one-click pack installs.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
        </Link>

        {capabilities.canManageProfiles ? (
          <Link
            to="/profiles"
            className="mc-panel flex items-center justify-between gap-4 p-5 transition hover:border-accent/60"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-extrabold text-main">
                <Gamepad2 className="h-4 w-4 text-accent shrink-0" />
                <span>Bedrock Profiles</span>
              </div>
              <p className="text-sm text-muted">
                Manage local game instances and launch directly.
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
          </Link>
        ) : (
          <Link
            to={status === 'authenticated' && user ? '/creator/projects' : '/login'}
            className="mc-panel flex items-center justify-between gap-4 p-5 transition hover:border-accent/60"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-extrabold text-main">
                <Puzzle className="h-4 w-4 text-accent shrink-0" />
                <span>{status === 'authenticated' ? 'Creator Projects' : 'Publish on Veinry'}</span>
              </div>
              <p className="text-sm text-muted">
                {status === 'authenticated'
                  ? 'Upload packs, manage releases, and collaborate.'
                  : 'Sign in to publish addons, maps, shaders, or skins.'}
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
          </Link>
        )}
      </section>
    </div>
  );
}
