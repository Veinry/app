import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  Download,
  Gamepad2,
  Loader2,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  fetchDiscoverProjects,
  fetchProjectByRoute,
  type DiscoverProjectItem,
} from '../api/client';
import { XboxAccountModal } from '../components/XboxAccountModal';
import { MinecraftBlockIcon } from '../components/MinecraftBlockIcon';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import { Link, useRouter } from '../router/Router';

function formatLastPlayed(iso: string | null): string {
  if (!iso) return 'Never played';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Never played';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(count);
}

const MAX_JUMP_IN_INSTANCES = 3;

export function LauncherHomePage({ skipInitialFetch = false }: { skipInitialFetch?: boolean }) {
  const { capabilities } = usePlatform();
  const {
    profiles,
    activeProfile,
    setActiveProfileId,
    activeXboxAccount,
    linuxEngineStatus,
    busyAction,
    gameStates,
    installProjectVersion,
    launchActiveProfile,
    setNotice,
  } = useLauncher();
  const { navigate } = useRouter();

  const [popularProjects, setPopularProjects] = useState<DiscoverProjectItem[]>([]);
  const [installingSlug, setInstallingSlug] = useState<string | null>(null);
  const [installedSlugs, setInstalledSlugs] = useState<Record<string, boolean>>({});
  const [xboxPromptOpen, setXboxPromptOpen] = useState(false);

  useEffect(() => {
    if (skipInitialFetch) return;
    let active = true;
    fetchDiscoverProjects('addons', { sort: 'downloads', perPage: 6 })
      .then((res) => {
        if (active) setPopularProjects(res.projects);
      })
      .catch(() => {
        // Offline mode fallback handled gracefully
      });
    return () => {
      active = false;
    };
  }, [skipInitialFetch]);

  const isXboxLoggedIn = Boolean(activeXboxAccount && activeXboxAccount.has_oauth_session);
  const hasLinuxStoreAuth = Boolean(linuxEngineStatus?.xodus_authenticated);
  const jumpInInstances = profiles.slice(0, MAX_JUMP_IN_INSTANCES);

  const handlePlayInstance = (profileId: string) => {
    if (capabilities.platform === 'linux' && !hasLinuxStoreAuth && !isXboxLoggedIn) {
      setNotice({
        tone: 'warn',
        text: 'Sign in with a Microsoft / Xbox account that owns Minecraft to launch on Linux.',
      });
      setXboxPromptOpen(true);
      return;
    }
    void launchActiveProfile(profileId).catch(() => {});
  };

  const handleQuickInstall = async (item: DiscoverProjectItem) => {
    if (!activeProfile) {
      navigate('/instances');
      return;
    }
    setInstallingSlug(item.slug);
    try {
      const detail = await fetchProjectByRoute(item.project_type, item.slug);
      const targetVer =
        detail.versions.find((v) => v.game_versions.includes(activeProfile.bedrock_version)) ??
        detail.versions[0];
      if (!targetVer) return;
      await installProjectVersion({
        profile_id: activeProfile.id,
        file_url: targetVer.file_url,
        file_name: targetVer.file_name,
        expected_sha256: targetVer.sha256,
        project_id: detail.id,
        project_slug: detail.slug,
        project_name: detail.name,
        project_type: detail.project_type,
        version_id: targetVer.id,
        version_number: targetVer.version_number,
        icon_url: detail.icon_url,
        skin_model: detail.project_type === 'skins' ? 'classic' : null,
        dependencies: targetVer.dependencies ?? [],
      });
      setInstalledSlugs((prev) => ({ ...prev, [item.slug]: true }));
    } catch {
      // Notice handled in LauncherContext
    } finally {
      setInstallingSlug(null);
    }
  };

  return (
    <div className="space-y-7">
      {/* Jump In (Recent / Last Played Instances Only — Not All) */}
      <section className="mc-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="h-5 w-5 text-accent" />
            <h1 className="text-lg font-black text-main">Jump back in</h1>
          </div>
          <Link
            to="/instances"
            className="inline-flex items-center gap-1 font-mono text-xs font-bold text-accent hover:underline"
          >
            <span>All instances ({profiles.length})</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {jumpInInstances.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
            <p className="text-sm font-extrabold text-main">No instances yet</p>
            <p className="text-xs text-muted">
              Create your first Bedrock instance with its own isolated directory and version.
            </p>
            <Link
              to="/instances"
              className="mc-btn-accent px-4 py-2 text-xs font-extrabold uppercase"
            >
              <Plus className="h-4 w-4" />
              <span>Create Instance</span>
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {jumpInInstances.map((inst) => (
              <li
                key={inst.id}
                className="flex flex-col gap-3 px-5 py-3.5 transition hover:bg-sidebar/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveProfileId(inst.id);
                    navigate('/instances');
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 text-left"
                >
                  <div className="mc-slot flex h-10 w-10 shrink-0 items-center justify-center">
                    <MinecraftBlockIcon block={inst.icon_color} size={30} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-main">{inst.name}</span>
                      <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] font-bold text-logo-secondary">
                        v{inst.bedrock_version}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
                      <span>{inst.enabled_pack_count} active packs</span>
                      <span>•</span>
                      <span>{formatLastPlayed(inst.last_played_at)}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null || Boolean(gameStates[inst.id])}
                  onClick={() => handlePlayInstance(inst.id)}
                  aria-label={`Play ${inst.name}`}
                  className={`shrink-0 cursor-pointer px-4 py-2 text-xs font-extrabold uppercase tracking-wide disabled:opacity-60 ${
                    gameStates[inst.id] === 'running'
                      ? 'mc-btn border-status-ok/60 text-status-ok'
                      : 'mc-btn-accent'
                  }`}
                >
                  {gameStates[inst.id] === 'launching' ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Launching...</span>
                    </>
                  ) : gameStates[inst.id] === 'running' ? (
                    <>
                      <span className="h-2 w-2 rounded-full bg-status-ok animate-pulse" />
                      <span>Running</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Play</span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Popular Content / Projects */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <h2 className="text-lg font-black text-main">Popular Content</h2>
          </div>
          <Link
            to="/discover/addons"
            className="inline-flex items-center gap-1 font-mono text-xs font-bold text-accent hover:underline"
          >
            <span>Browse Discover</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {popularProjects.length === 0 ? (
          <div className="mc-panel flex flex-col items-center justify-between gap-4 p-5 sm:flex-row">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-main">Explore Veinry Add-ons</div>
              <p className="text-xs text-muted">
                Browse verified Addons, Resource Packs, Behavior Packs, Shaders, Worlds, and Skins.
              </p>
            </div>
            <Link to="/discover/addons" className="mc-btn px-4 py-2 text-xs font-bold text-accent">
              <Compass className="h-4 w-4" />
              <span>Open Discover</span>
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularProjects.map((proj) => {
              const isInstalling = installingSlug === proj.slug;
              const isInstalled = Boolean(installedSlugs[proj.slug]);
              return (
                <article key={proj.id} className="mc-panel flex flex-col justify-between gap-3 p-4">
                  <Link
                    to={`/${proj.project_type}/${proj.slug}`}
                    className="group flex items-start gap-3"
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
                      <div className="truncate text-sm font-extrabold text-main group-hover:text-accent">
                        {proj.name}
                      </div>
                      <p className="line-clamp-2 text-xs text-muted">{proj.summary}</p>
                    </div>
                  </Link>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                    <span className="font-mono text-[11px] text-muted">
                      {formatCompactCount(proj.total_downloads)} downloads
                    </span>
                    <button
                      type="button"
                      disabled={isInstalling || busyAction !== null}
                      onClick={() => void handleQuickInstall(proj)}
                      className={`cursor-pointer px-3 py-1.5 text-xs font-extrabold ${
                        isInstalled ? 'mc-btn border-status-ok/50 text-status-ok' : 'mc-btn-accent'
                      } disabled:opacity-60`}
                    >
                      {isInstalled ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Installed</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          <span>{isInstalling ? 'Installing...' : 'Install'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <XboxAccountModal open={xboxPromptOpen} onClose={() => setXboxPromptOpen(false)} />
    </div>
  );
}
