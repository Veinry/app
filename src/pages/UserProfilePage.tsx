import { useEffect, useState } from 'react';
import { LayoutGrid, LayoutList } from 'lucide-react';
import { fetchPublicUserProfile, type PublicUserProfile } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ProjectListingCard } from '../components/ProjectListingCard';
import { Link } from '../router/Router';

function formatJoinedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function UserProfilePage({
  username,
  publicUserFetcher,
}: {
  username: string;
  publicUserFetcher?: (username: string) => Promise<PublicUserProfile>;
}) {
  const { user: currentUser } = useAuth();
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const loader = publicUserFetcher ?? ((u: string) => fetchPublicUserProfile(u));
    loader(username)
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch((err) => {
        if (active) {
          setProfile(null);
          setError(err instanceof Error ? err.message : `User '@${username}' not found`);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [publicUserFetcher, username]);

  if (loading) {
    return (
      <div className="mc-panel w-full p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-base font-bold text-muted">
            Loading @{username}...
          </span>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <section className="mc-panel w-full p-6">
        <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-err uppercase">
          404 • User Not Found
        </span>
        <h1 className="mt-3 text-xl font-black text-main">@{username} does not exist</h1>
        <p className="mt-2 text-base text-muted">
          {error ?? 'No Veinry account matches this username.'}
        </p>
        <Link to="/" className="mc-btn-accent mt-4 px-4 py-2 text-base font-extrabold uppercase">
          Back to Home
        </Link>
      </section>
    );
  }

  const initials = profile.username.slice(0, 2).toUpperCase();
  const isOwner =
    currentUser !== null &&
    currentUser.username.toLowerCase() === profile.username.toLowerCase();

  return (
    <div className="w-full space-y-6">
      {/* Public User Header Card */}
      <section className="mc-panel p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.username}
                className="mc-slot h-24 w-24 shrink-0 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-24 w-24 shrink-0 items-center justify-center font-mono text-3xl font-black text-accent">
                {initials}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-black text-main sm:text-3xl">
                  @{profile.username}
                </h1>
              </div>

              <p className="max-w-2xl text-base leading-relaxed text-muted">
                {profile.bio.trim().length > 0
                  ? profile.bio
                  : 'This user has not added a bio yet.'}
              </p>
            </div>
          </div>

          {isOwner && (
            <div className="flex shrink-0 items-center gap-2.5 self-start">
              <Link
                to="/settings/profile"
                className="mc-btn-accent px-4 py-2 text-sm font-extrabold uppercase tracking-wide"
              >
                Edit in Settings
              </Link>
            </div>
          )}
        </div>

        {/* User Stats Strip */}
        <dl className="mt-6 grid grid-cols-1 gap-3 border-t-2 border-border pt-5 sm:grid-cols-3">
          <div className="mc-slot px-4 py-3">
            <dt className="font-mono text-xs font-bold text-muted uppercase">Total Projects</dt>
            <dd className="mt-1 font-mono text-2xl font-black text-main">
              {profile.total_projects.toLocaleString('en-US')}
            </dd>
          </div>
          <div className="mc-slot px-4 py-3">
            <dt className="font-mono text-xs font-bold text-muted uppercase">Total Downloads</dt>
            <dd className="mt-1 font-mono text-2xl font-black text-accent">
              {profile.total_downloads.toLocaleString('en-US')}
            </dd>
          </div>
          <div className="mc-slot px-4 py-3">
            <dt className="font-mono text-xs font-bold text-muted uppercase">Joined</dt>
            <dd className="mt-1 font-mono text-xl font-bold text-main">
              {formatJoinedDate(profile.joined_at)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Projects Section */}
      <section className="mc-panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
          <div>
            <h2 className="text-xl font-black text-main">Projects</h2>
            <p className="text-base text-muted">
              Add-ons, resource packs, shaders, and worlds published by @{profile.username}.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="mc-slot px-3 py-1 font-mono text-xs font-bold text-logo-secondary">
              {profile.projects.length} PUBLISHED
            </span>
            {profile.projects.length > 0 && (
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
                  className={`cursor-pointer rounded-xs p-1.5 transition ${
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
                  className={`cursor-pointer rounded-xs p-1.5 transition ${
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

        {profile.projects.length === 0 ? (
          <div className="mc-slot mt-5 p-8 text-center">
            <p className="text-base font-bold text-main">No published projects yet</p>
            <p className="mt-1 text-base text-muted">
              Verified projects submitted by @{profile.username} will appear here.
            </p>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'mt-5 grid gap-4 grid-cols-1 md:grid-cols-2'
                : 'mt-5 space-y-3'
            }
          >
            {profile.projects.map((proj) => (
              <ProjectListingCard
                key={proj.id}
                project={proj}
                viewMode={viewMode}
                showTypeBadge
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
