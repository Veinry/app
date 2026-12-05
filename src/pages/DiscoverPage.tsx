import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  Heart,
  History,
  LayoutGrid,
  LayoutList,
  Monitor,
  Search,
  Server,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  fetchDiscoverProjects,
  type BedrockVersionOption,
  type CategoryInfo,
  type DiscoverQueryInput,
  type DiscoverResponse,
  type DiscoverSort,
  type ProjectEnvironment,
  type ProjectType,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { CheckboxInput, SelectInput, type SelectOption } from '../components/CustomInputs';
import { Skin3DViewer } from '../components/Skin3DViewer';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import {
  DISCOVER_CATEGORIES,
  getDiscoverCategory,
  getProjectTypeCapabilities,
} from '../constants/discover';
import { Link, useRouter } from '../router/Router';
import { resolveRouteSeo } from '../seo/routeMeta';

const ENVIRONMENT_FILTER_OPTIONS: ReadonlyArray<{ value: ProjectEnvironment; label: string }> = [
  { value: 'client_and_server', label: 'Client & server' },
  { value: 'client_or_server', label: 'Client or server' },
  { value: 'client_only', label: 'Client only' },
  { value: 'server_only', label: 'Server only' },
];

const SORT_OPTIONS: readonly SelectOption<DiscoverSort>[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'downloads', label: 'Downloads' },
  { value: 'follows', label: 'Follows' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'newest', label: 'Newest' },
];

function formatEnvironmentLabel(env: ProjectEnvironment): string {
  return ENVIRONMENT_FILTER_OPTIONS.find((o) => o.value === env)?.label ?? 'Client & server';
}

function EnvironmentIcon({ env }: { env: ProjectEnvironment }) {
  if (env === 'client_only') return <Monitor className="h-3.5 w-3.5 shrink-0" />;
  if (env === 'server_only') return <Server className="h-3.5 w-3.5 shrink-0" />;
  return <Globe className="h-3.5 w-3.5 shrink-0" />;
}

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(count);
}

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const ts = date.getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSeconds < 60) return 'just now';
  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ${months === 1 ? 'month' : 'months'} ago`;
  const years = Math.floor(days / 365);
  return `${years} ${years === 1 ? 'year' : 'years'} ago`;
}

function toggleListItem<T extends string>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function DiscoverPage({
  projectType,
  discoverFetcher,
}: {
  projectType: ProjectType;
  discoverFetcher?: (projectType: ProjectType, query: DiscoverQueryInput) => Promise<DiscoverResponse>;
}) {
  const { capabilities } = usePlatform();
  const { activeProfile } = useLauncher();
  const { listCategories, listBedrockVersions } = useAuth();
  const { searchParams, navigate } = useRouter();
  const categoryMeta = getDiscoverCategory(projectType);
  const typeCaps = getProjectTypeCapabilities(projectType);
  const isSkinsDiscover = projectType === 'skins';

  const initialQ = searchParams.get('q') ?? '';
  const initialCategories = (searchParams.get('category') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const [searchInput, setSearchInput] = useState(initialQ);
  const [appliedQuery, setAppliedQuery] = useState(initialQ);
  const [selectedEnvs, setSelectedEnvs] = useState<ProjectEnvironment[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(initialCategories);
  const [selectedVersions, setSelectedVersions] = useState<string[]>([]);
  const [versionFilterQuery, setVersionFilterQuery] = useState('');
  const [sort, setSort] = useState<DiscoverSort>('relevance');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [openFilterCards, setOpenFilterCards] = useState({
    version: true,
    environment: true,
    category: true,
  });
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [bedrockVersions, setBedrockVersions] = useState<BedrockVersionOption[]>([]);
  const [data, setData] = useState<DiscoverResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync URL query params when navigating between /discover/{type} categories
  useEffect(() => {
    const q = searchParams.get('q') ?? '';
    const cats = (searchParams.get('category') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setSearchInput(q);
    setAppliedQuery(q);
    setSelectedCategories(cats);
    setSelectedEnvs([]);
    setSelectedVersions([]);
    setPage(1);
  }, [projectType, searchParams]);

  // Load sidebar filter options (Categories & Bedrock versions)
  useEffect(() => {
    let active = true;
    listCategories(projectType)
      .then((cats) => {
        if (active) setCategories(cats);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    if (typeCaps.supportsGameVersions) {
      listBedrockVersions()
        .then((vers) => {
          if (active) setBedrockVersions(vers);
        })
        .catch(() => {
          if (active) setBedrockVersions([]);
        });
    } else {
      setBedrockVersions([]);
    }
    return () => {
      active = false;
    };
  }, [listBedrockVersions, listCategories, projectType, typeCaps.supportsGameVersions]);

  // Fetch discover results
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const loader = discoverFetcher ?? ((pt: ProjectType, q: DiscoverQueryInput) => fetchDiscoverProjects(pt, q));
    loader(projectType, {
      q: appliedQuery,
      environments: selectedEnvs,
      categories: selectedCategories,
      versions: selectedVersions,
      sort,
      page,
      perPage: 20,
    })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setData(null);
          setError(err instanceof Error ? err.message : 'Failed to load projects');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    appliedQuery,
    discoverFetcher,
    page,
    projectType,
    selectedCategories,
    selectedEnvs,
    selectedVersions,
    sort,
  ]);

  const filteredVersions = useMemo(() => {
    const q = versionFilterQuery.trim().toLowerCase();
    if (!q) return bedrockVersions;
    return bedrockVersions.filter(
      (v) => v.label.toLowerCase().includes(q) || v.value.toLowerCase().includes(q),
    );
  }, [bedrockVersions, versionFilterQuery]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.slug] = c.name;
    return map;
  }, [categories]);

  const singleSelectedCategoryName =
    selectedCategories.length === 1 &&
    !appliedQuery.trim() &&
    selectedEnvs.length === 0 &&
    selectedVersions.length === 0
      ? (categoryNameMap[selectedCategories[0]] ?? null)
      : null;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const params = new URLSearchParams();
    if (appliedQuery.trim()) params.set('q', appliedQuery.trim());
    if (selectedCategories.length > 0) params.set('category', selectedCategories.join(','));
    if (selectedEnvs.length > 0) params.set('environment', selectedEnvs.join(','));
    if (selectedVersions.length > 0) params.set('version', selectedVersions.join(','));
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    const seo = resolveRouteSeo(`/discover/${projectType}${qs ? `?${qs}` : ''}`, undefined, {
      categories,
    });
    document.title = seo.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute('content', seo.description);
    }
  }, [
    appliedQuery,
    categories,
    page,
    projectType,
    selectedCategories,
    selectedEnvs,
    selectedVersions,
  ]);

  const activeFilterCount =
    (appliedQuery.trim().length > 0 ? 1 : 0) +
    selectedEnvs.length +
    selectedCategories.length +
    selectedVersions.length;
  const hasActiveFilters = activeFilterCount > 0;

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    setAppliedQuery(trimmed);
    setPage(1);
    const params = new URLSearchParams();
    if (trimmed) params.set('q', trimmed);
    if (selectedCategories.length > 0) params.set('category', selectedCategories.join(','));
    const qs = params.toString();
    navigate(`/discover/${projectType}${qs ? `?${qs}` : ''}`, { replace: true });
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setAppliedQuery('');
    setSelectedEnvs([]);
    setSelectedCategories([]);
    setSelectedVersions([]);
    setVersionFilterQuery('');
    setPage(1);
    navigate(`/discover/${projectType}`, { replace: true });
  };

  const totalPages = data?.total_pages ?? 1;
  const currentPage = data?.page ?? page;
  const projects = data?.projects ?? [];

  return (
    <div className="@container w-full space-y-4">
      {capabilities.canManageProfiles && activeProfile && (
        <div className="mc-panel-muted flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-status-ok" />
            <span className="text-muted">Installing packs into:</span>
            <span className="truncate font-bold text-main">{activeProfile.name}</span>
            <span className="mc-slot shrink-0 px-1.5 py-0.5 font-mono text-[10px] font-bold text-logo-secondary">
              v{activeProfile.bedrock_version}
            </span>
          </div>
          <Link to="/instances" className="shrink-0 font-mono font-bold text-accent hover:underline">
            Switch Instance →
          </Link>
        </div>
      )}

      {/* Bedrock Content-Type Quick Switcher */}
      <nav
        aria-label="Bedrock content types"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {DISCOVER_CATEGORIES.map((cat) => {
          const active = cat.slug === projectType;
          return (
            <Link
              key={cat.slug}
              to={`/discover/${cat.slug}`}
              className={`inline-flex shrink-0 items-center rounded-xs border-2 px-3 py-1.5 text-xs @lg:px-3.5 @lg:py-2 @lg:text-sm font-bold transition ${
                active
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border bg-sidebar text-muted hover:border-border hover:bg-surface/70 hover:text-main'
              }`}
            >
              <span>{cat.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="grid w-full gap-5 @3xl:grid-cols-[240px_minmax(0,1fr)]">
        {/* Compact / Narrow-Container Filters Toggle */}
        <div className="flex items-center justify-between @3xl:hidden">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="mc-btn cursor-pointer px-4 py-2 text-sm font-bold"
          >
            <SlidersHorizontal className="h-4 w-4 text-accent" />
            <span>{mobileFiltersOpen ? 'Hide Filters' : 'Filters'}</span>
            {activeFilterCount > 0 && (
              <span className="rounded-xs bg-accent px-2 py-0.5 font-mono text-xs font-black text-accent-text">
                {activeFilterCount}
              </span>
            )}
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex cursor-pointer items-center gap-1 font-mono text-xs font-bold text-accent hover:underline"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>

        {/* Separate Filter Cards Sidebar */}
        <aside
          aria-label="Discover Filters"
          className={`h-fit space-y-3 ${
            mobileFiltersOpen ? 'block' : 'hidden @3xl:block'
          }`}
        >
          {hasActiveFilters && (
            <div className="mc-panel flex items-center justify-between px-3.5 py-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-accent" />
                <span className="font-mono text-xs font-extrabold tracking-widest text-logo-secondary uppercase">
                  {activeFilterCount} Active
                </span>
              </div>
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex cursor-pointer items-center gap-1 font-mono text-xs font-bold text-accent hover:underline"
              >
                <X className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            </div>
          )}

          {/* Bedrock Version Card */}
          {typeCaps.supportsGameVersions && (
            <section className="mc-panel p-3.5 space-y-2">
              <button
                type="button"
                aria-expanded={openFilterCards.version}
                onClick={() =>
                  setOpenFilterCards((prev) => ({ ...prev, version: !prev.version }))
                }
                className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
              >
                <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                  Bedrock Version
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-muted transition-transform ${
                    openFilterCards.version ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFilterCards.version && (
                <>
                  <div className="flex items-center gap-2 rounded-xs border-2 border-border bg-input px-2.5 py-1.5">
                    <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <input
                      type="text"
                      aria-label="Filter Bedrock versions"
                      value={versionFilterQuery}
                      onChange={(e) => setVersionFilterQuery(e.target.value)}
                      placeholder="Search versions..."
                      className="w-full bg-transparent text-xs text-main placeholder:text-muted/60 focus:outline-none"
                    />
                  </div>
                  <div className="max-h-[168px] overflow-y-auto space-y-1 pr-1">
                    {filteredVersions.length === 0 ? (
                      <p className="text-xs text-muted">No matching versions.</p>
                    ) : (
                      filteredVersions.map((ver) => (
                        <div key={ver.value} className="text-sm">
                          <CheckboxInput
                            id={`filter-ver-${ver.value}`}
                            checked={selectedVersions.includes(ver.value)}
                            onChange={() => {
                              setSelectedVersions((prev) => toggleListItem(prev, ver.value));
                              setPage(1);
                            }}
                            label={ver.label}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </section>
          )}

          {/* Environment Card */}
          {typeCaps.supportsEnvironment && (
            <section className="mc-panel p-3.5 space-y-2">
              <button
                type="button"
                aria-expanded={openFilterCards.environment}
                onClick={() =>
                  setOpenFilterCards((prev) => ({ ...prev, environment: !prev.environment }))
                }
                className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
              >
                <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                  Environment
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-muted transition-transform ${
                    openFilterCards.environment ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFilterCards.environment && (
                <div className="space-y-1">
                  {ENVIRONMENT_FILTER_OPTIONS.map((env) => (
                    <div key={env.value} className="text-sm">
                      <CheckboxInput
                        id={`filter-env-${env.value}`}
                        checked={selectedEnvs.includes(env.value)}
                        onChange={() => {
                          setSelectedEnvs((prev) => toggleListItem(prev, env.value));
                          setPage(1);
                        }}
                        label={env.label}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Category Card */}
          <section className="mc-panel p-3.5 space-y-2">
            <button
              type="button"
              aria-expanded={openFilterCards.category}
              onClick={() =>
                setOpenFilterCards((prev) => ({ ...prev, category: !prev.category }))
              }
              className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
            >
              <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                Category
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-muted transition-transform ${
                  openFilterCards.category ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openFilterCards.category &&
              (categories.length === 0 ? (
                <p className="text-xs text-muted">No categories available.</p>
              ) : (
                <div className="max-h-[276px] overflow-y-auto space-y-1 pr-1">
                  {categories.map((cat) => (
                    <div key={cat.slug} className="text-sm">
                      <CheckboxInput
                        id={`filter-cat-${cat.slug}`}
                        checked={selectedCategories.includes(cat.slug)}
                        onChange={() => {
                          setSelectedCategories((prev) => toggleListItem(prev, cat.slug));
                          setPage(1);
                        }}
                        label={cat.name}
                      />
                    </div>
                  ))}
                </div>
              ))}
          </section>
        </aside>

        {/* Main Results Area */}
        <div className="min-w-0 space-y-4">
          <section className="mc-panel p-4 @lg:p-6 space-y-3.5">
            <div>
              <h1 className="text-xl @lg:text-2xl font-black text-main">
                {singleSelectedCategoryName
                  ? `${singleSelectedCategoryName} - ${categoryMeta?.label ?? projectType}`
                  : (categoryMeta?.label ?? projectType)}
              </h1>
              <p className="mt-1 text-sm @lg:text-base text-muted">{categoryMeta?.desc}</p>
            </div>

            {/* Search + Sort by + View Toggle */}
            <div className="flex flex-col gap-2.5 @2xl:flex-row @2xl:items-center">
              <form noValidate onSubmit={handleSearchSubmit} className="flex min-w-0 flex-1 gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    aria-label={`Search ${categoryMeta?.label ?? projectType}`}
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={`Search ${categoryMeta?.label.toLowerCase() ?? projectType}...`}
                    className="mc-input w-full min-w-0 py-2 pl-9 pr-3 text-sm @lg:text-base placeholder:text-muted/60"
                  />
                </div>
                <button
                  type="submit"
                  className="mc-btn-accent cursor-pointer px-3.5 py-2 text-sm font-bold shrink-0"
                >
                  Search
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="min-w-0 flex-1 @lg:w-48 @lg:flex-none">
                  <SelectInput
                    ariaLabel="Sort by"
                    value={sort}
                    options={SORT_OPTIONS}
                    onChange={(val) => {
                      setSort(val);
                      setPage(1);
                    }}
                  />
                </div>

                {!isSkinsDiscover && (
                  <div
                    role="group"
                    aria-label="View mode"
                    className="inline-flex rounded-xs border-2 border-border bg-icon-bg p-0.5"
                  >
                    <button
                      type="button"
                      aria-label="List view"
                      aria-pressed={viewMode === 'list'}
                      onClick={() => setViewMode('list')}
                      className={`cursor-pointer rounded-xs p-2 transition ${
                        viewMode === 'list'
                          ? 'bg-surface text-accent'
                          : 'text-muted hover:text-main'
                      }`}
                    >
                      <LayoutList className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Grid view"
                      aria-pressed={viewMode === 'grid'}
                      onClick={() => setViewMode('grid')}
                      className={`cursor-pointer rounded-xs p-2 transition ${
                        viewMode === 'grid'
                          ? 'bg-surface text-accent'
                          : 'text-muted hover:text-main'
                      }`}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Active Filter Chips */}
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                <span className="mr-1 font-mono text-[11px] font-bold uppercase tracking-wider text-muted">
                  Active:
                </span>
                {appliedQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setAppliedQuery('');
                      setPage(1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-accent/50 bg-accent/15 px-2.5 py-0.5 font-mono text-xs font-bold text-accent"
                  >
                    <span>&quot;{appliedQuery.trim()}&quot;</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
                {selectedVersions.map((ver) => (
                  <button
                    key={`chip-ver-${ver}`}
                    type="button"
                    onClick={() => {
                      setSelectedVersions((prev) => prev.filter((x) => x !== ver));
                      setPage(1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-icon-bg px-2.5 py-0.5 font-mono text-xs font-semibold text-logo-secondary hover:border-accent"
                  >
                    <span>Bedrock {ver}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
                {selectedEnvs.map((env) => (
                  <button
                    key={`chip-env-${env}`}
                    type="button"
                    onClick={() => {
                      setSelectedEnvs((prev) => prev.filter((x) => x !== env));
                      setPage(1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-icon-bg px-2.5 py-0.5 text-xs font-semibold text-muted hover:border-accent hover:text-main"
                  >
                    <span>{formatEnvironmentLabel(env)}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
                {selectedCategories.map((catSlug) => (
                  <button
                    key={`chip-cat-${catSlug}`}
                    type="button"
                    onClick={() => {
                      setSelectedCategories((prev) => prev.filter((x) => x !== catSlug));
                      setPage(1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-icon-bg px-2.5 py-0.5 text-xs font-semibold text-accent hover:border-accent"
                  >
                    <span>{categoryNameMap[catSlug] ?? catSlug}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}
          </section>

        {error && (
          <div
            role="alert"
            className="border-2 border-status-err/45 bg-status-err/10 px-4 py-3 text-base text-status-err"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="mc-panel p-6">
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 animate-pulse bg-accent" />
              <span className="font-mono text-base font-bold text-muted">
                Searching {categoryMeta?.label.toLowerCase() ?? projectType}...
              </span>
            </div>
          </div>
        ) : projects.length === 0 ? (
          <div className="mc-panel p-10 text-center space-y-3">
            <p className="text-lg font-extrabold text-main">No projects found</p>
            <p className="text-base text-muted">
              Try adjusting your search query or clearing some filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mc-btn cursor-pointer px-4 py-2 text-sm font-bold text-accent"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : isSkinsDiscover ? (
          <div className="grid gap-4 grid-cols-1 @md:grid-cols-2 @3xl:grid-cols-3">
            {projects.map((proj) => (
              <Link
                key={proj.id}
                to={`/${proj.project_type}/${proj.slug}`}
                className="mc-panel group flex flex-col justify-between overflow-hidden transition hover:border-accent/70"
              >
                {/* Full-width Large 3D Skin Showcase Stage */}
                <div className="flex h-56 @lg:h-72 w-full items-center justify-center overflow-hidden border-b-2 border-border bg-icon-bg px-3 py-3 transition group-hover:bg-icon-bg/80">
                  {proj.skin_url ? (
                    <Skin3DViewer
                      skinUrl={proj.skin_url}
                      alt={proj.name}
                      width={190}
                      height={224}
                    />
                  ) : proj.icon_url ? (
                    <img
                      src={proj.icon_url}
                      alt={proj.name}
                      style={{ imageRendering: 'pixelated' }}
                      className="h-36 w-36 object-contain"
                    />
                  ) : (
                    <div className="flex h-36 items-center justify-center font-mono text-3xl font-black text-accent uppercase">
                      {proj.name.slice(0, 2)}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-extrabold text-main group-hover:text-accent">
                        {proj.name}
                      </h2>
                      <p className="truncate text-xs text-muted">by {proj.owner_name}</p>
                    </div>

                    {proj.categories.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {proj.categories.map((catSlug) => (
                          <span
                            key={catSlug}
                            className="mc-slot inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-logo-secondary"
                          >
                            {categoryNameMap[catSlug] ?? catSlug}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted">
                    <div className="flex items-center gap-3 font-mono font-bold text-main">
                      <span
                        className="inline-flex items-center gap-1"
                        title={`${proj.total_downloads.toLocaleString()} downloads`}
                      >
                        <Download className="h-3.5 w-3.5 text-muted" />
                        <span>{formatCompactCount(proj.total_downloads)}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1"
                        title={`${proj.total_follows.toLocaleString()} followers`}
                      >
                        <Heart className="h-3.5 w-3.5 text-muted" />
                        <span>{formatCompactCount(proj.total_follows)}</span>
                      </span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1"
                      title={`Updated ${formatUpdatedDate(proj.updated_at)}`}
                    >
                      <History className="h-3.5 w-3.5 shrink-0" />
                      <span>{formatRelativeTime(proj.updated_at)}</span>
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid' ? 'grid gap-4 grid-cols-1 @lg:grid-cols-2' : 'space-y-3'
            }
          >
            {projects.map((proj) =>
              viewMode === 'list' ? (
                <Link
                  key={proj.id}
                  to={`/${proj.project_type}/${proj.slug}`}
                  className="mc-panel flex flex-col gap-3 p-3.5 @lg:p-4 transition hover:border-accent/70 @lg:flex-row @lg:items-stretch @lg:justify-between @lg:gap-5"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3 @lg:gap-4">
                    {proj.project_type === 'skins' && proj.skin_url ? (
                      <div className="mc-slot flex h-20 w-16 shrink-0 items-center justify-center p-1 @lg:h-24 @lg:w-[88px]">
                        <Skin3DViewer
                          skinUrl={proj.skin_url}
                          alt={proj.name}
                          width={72}
                          height={86}
                        />
                      </div>
                    ) : proj.icon_url ? (
                      <img
                        src={proj.icon_url}
                        alt={proj.name}
                        className="mc-slot h-16 w-16 shrink-0 object-cover @lg:h-[88px] @lg:w-[88px]"
                      />
                    ) : (
                      <div className="mc-slot flex h-16 w-16 shrink-0 items-center justify-center font-mono text-lg font-black text-accent uppercase @lg:h-[88px] @lg:w-[88px]">
                        {proj.name.slice(0, 2)}
                      </div>
                    )}

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h2 className="truncate text-base @lg:text-lg font-extrabold text-main">{proj.name}</h2>
                          <span className="text-xs @lg:text-sm text-muted">by {proj.owner_name}</span>
                        </div>
                        <p className="line-clamp-2 text-xs @lg:text-sm leading-relaxed text-muted">
                          {proj.summary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {typeCaps.supportsEnvironment && (
                          <span className="mc-slot inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold text-muted">
                            <EnvironmentIcon env={proj.environment} />
                            <span>{formatEnvironmentLabel(proj.environment)}</span>
                          </span>
                        )}
                        {proj.categories.map((catSlug) => (
                          <span
                            key={catSlug}
                            className="mc-slot inline-flex items-center px-2 py-0.5 text-xs font-semibold text-logo-secondary"
                          >
                            {categoryNameMap[catSlug] ?? catSlug}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-t border-border pt-2 text-xs @lg:text-sm text-muted @lg:flex-col @lg:items-end @lg:justify-start @lg:gap-2 @lg:border-t-0 @lg:pt-0 @lg:text-right">
                    <div className="flex items-center gap-4 font-mono text-sm font-bold text-main">
                      <span
                        className="inline-flex items-center gap-1.5"
                        title={`${proj.total_downloads.toLocaleString()} downloads`}
                      >
                        <Download className="h-4 w-4 text-muted" />
                        <span>{formatCompactCount(proj.total_downloads)}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5"
                        title={`${proj.total_follows.toLocaleString()} followers`}
                      >
                        <Heart className="h-4 w-4 text-muted" />
                        <span>{formatCompactCount(proj.total_follows)}</span>
                      </span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1.5 text-xs text-muted"
                      title={`Updated ${formatUpdatedDate(proj.updated_at)}`}
                    >
                      <History className="h-3.5 w-3.5 shrink-0" />
                      <span>{formatRelativeTime(proj.updated_at)}</span>
                    </span>
                  </div>
                </Link>
              ) : (
                <Link
                  key={proj.id}
                  to={`/${proj.project_type}/${proj.slug}`}
                  className="mc-panel flex flex-col justify-between gap-3.5 p-4 transition hover:border-accent/70"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {proj.project_type === 'skins' && proj.skin_url ? (
                        <div className="mc-slot flex h-20 w-16 shrink-0 items-center justify-center p-1">
                          <Skin3DViewer
                            skinUrl={proj.skin_url}
                            alt={proj.name}
                            width={54}
                            height={68}
                          />
                        </div>
                      ) : proj.icon_url ? (
                        <img
                          src={proj.icon_url}
                          alt={proj.name}
                          className="mc-slot h-16 w-16 shrink-0 object-cover"
                        />
                      ) : (
                        <div className="mc-slot flex h-16 w-16 shrink-0 items-center justify-center font-mono text-lg font-black text-accent uppercase">
                          {proj.name.slice(0, 2)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-lg font-extrabold text-main">{proj.name}</h2>
                        <p className="truncate text-sm text-muted">by {proj.owner_name}</p>
                      </div>
                    </div>

                    <p className="line-clamp-2 text-sm leading-relaxed text-muted">
                      {proj.summary}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {typeCaps.supportsEnvironment && (
                        <span className="mc-slot inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold text-muted">
                          <EnvironmentIcon env={proj.environment} />
                          <span>{formatEnvironmentLabel(proj.environment)}</span>
                        </span>
                      )}
                      {proj.categories.map((catSlug) => (
                        <span
                          key={catSlug}
                          className="mc-slot inline-flex items-center px-2 py-0.5 text-xs font-semibold text-logo-secondary"
                        >
                          {categoryNameMap[catSlug] ?? catSlug}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-2.5 text-xs text-muted">
                    <div className="flex items-center gap-3.5 font-mono font-bold text-main">
                      <span
                        className="inline-flex items-center gap-1"
                        title={`${proj.total_downloads.toLocaleString()} downloads`}
                      >
                        <Download className="h-3.5 w-3.5 text-muted" />
                        <span>{formatCompactCount(proj.total_downloads)}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1"
                        title={`${proj.total_follows.toLocaleString()} followers`}
                      >
                        <Heart className="h-3.5 w-3.5 text-muted" />
                        <span>{formatCompactCount(proj.total_follows)}</span>
                      </span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1"
                      title={`Updated ${formatUpdatedDate(proj.updated_at)}`}
                    >
                      <History className="h-3.5 w-3.5 shrink-0" />
                      <span>{formatRelativeTime(proj.updated_at)}</span>
                    </span>
                  </div>
                </Link>
              ),
            )}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="mc-panel flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <span className="font-mono text-xs text-muted">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="mc-btn cursor-pointer px-3 py-1.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="mc-btn cursor-pointer px-3 py-1.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </nav>
        )}
      </div>
      </div>
    </div>
  );
}
