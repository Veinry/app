import { Download, Globe, Heart, History, Monitor, Server } from 'lucide-react';
import type { DiscoverProjectItem, ProjectEnvironment } from '../api/client';
import { getDiscoverCategory, getProjectTypeCapabilities } from '../constants/discover';
import { Link } from '../router/Router';
import { Skin3DViewer } from './Skin3DViewer';

const ACRONYMS = new Set(['ui', 'hud', 'pvp', 'pve', 'pbr', 'rpg', 'fps', 'api']);

export function formatCategoryDisplayLabel(
  slug: string,
  categoryNameMap?: Record<string, string>,
): string {
  const mapped = categoryNameMap?.[slug];
  if (mapped) return mapped;
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) =>
      ACRONYMS.has(part.toLowerCase())
        ? part.toUpperCase()
        : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join(' ');
}

export function formatEnvironmentLabel(env: ProjectEnvironment): string {
  if (env === 'client_or_server') return 'Client or server';
  if (env === 'client_only') return 'Client only';
  if (env === 'server_only') return 'Server only';
  return 'Client & server';
}

export function EnvironmentIcon({ env }: { env: ProjectEnvironment }) {
  if (env === 'client_only') return <Monitor className="h-3.5 w-3.5 shrink-0" />;
  if (env === 'server_only') return <Server className="h-3.5 w-3.5 shrink-0" />;
  return <Globe className="h-3.5 w-3.5 shrink-0" />;
}

export function formatCompactCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(count);
}

export function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatRelativeTime(iso: string): string {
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

function ProjectBadgesRow({
  project,
  categoryNameMap,
  showTypeBadge,
}: {
  project: DiscoverProjectItem;
  categoryNameMap?: Record<string, string>;
  showTypeBadge: boolean;
}) {
  const typeCaps = getProjectTypeCapabilities(project.project_type);
  const typeLabel = getDiscoverCategory(project.project_type)?.label ?? project.project_type;
  const hasAny =
    showTypeBadge || typeCaps.supportsEnvironment || project.categories.length > 0;
  if (!hasAny) return null;

  return (
    <div className="flex max-h-[54px] flex-wrap items-start gap-1.5 overflow-hidden pt-0.5 md:max-h-6">
      {showTypeBadge && (
        <span className="mc-slot inline-flex h-6 shrink-0 items-center whitespace-nowrap px-2 font-mono text-xs font-bold text-accent uppercase">
          {typeLabel}
        </span>
      )}
      {typeCaps.supportsEnvironment && (
        <span className="mc-slot inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap px-2 text-xs font-semibold text-muted">
          <EnvironmentIcon env={project.environment} />
          <span>{formatEnvironmentLabel(project.environment)}</span>
        </span>
      )}
      {project.categories.map((catSlug) => (
        <span
          key={catSlug}
          className="mc-slot inline-flex h-6 shrink-0 items-center whitespace-nowrap px-2 text-xs font-semibold text-logo-secondary"
        >
          {formatCategoryDisplayLabel(catSlug, categoryNameMap)}
        </span>
      ))}
    </div>
  );
}

export function ProjectListingCard({
  project,
  viewMode = 'list',
  categoryNameMap,
  showTypeBadge = false,
}: {
  project: DiscoverProjectItem;
  viewMode?: 'list' | 'grid';
  categoryNameMap?: Record<string, string>;
  showTypeBadge?: boolean;
}) {
  if (viewMode === 'grid') {
    return (
      <Link
        to={`/${project.project_type}/${project.slug}`}
        className="mc-panel group flex flex-col justify-between gap-3.5 p-4 transition hover:border-accent/70"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-3.5 min-w-0">
            {project.project_type === 'skins' && project.skin_url ? (
              <div className="mc-slot flex h-20 w-16 shrink-0 items-center justify-center p-1">
                <Skin3DViewer
                  skinUrl={project.skin_url}
                  alt={project.name}
                  width={54}
                  height={68}
                />
              </div>
            ) : project.icon_url ? (
              <img
                src={project.icon_url}
                alt={project.name}
                className="mc-slot h-16 w-16 shrink-0 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-16 w-16 shrink-0 items-center justify-center font-mono text-lg font-black text-accent uppercase">
                {project.name.slice(0, 2)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-extrabold text-main group-hover:text-accent">
                {project.name}
              </h2>
              <p className="truncate text-sm text-muted">by {project.owner_name}</p>
            </div>
          </div>

          <p className="line-clamp-2 text-sm leading-relaxed text-muted">{project.summary}</p>

          <ProjectBadgesRow
            project={project}
            categoryNameMap={categoryNameMap}
            showTypeBadge={showTypeBadge}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-2.5 text-xs text-muted">
          <div className="flex items-center gap-3.5 font-mono font-bold text-main">
            <span
              className="inline-flex items-center gap-1"
              title={`${project.total_downloads.toLocaleString()} downloads`}
            >
              <Download className="h-3.5 w-3.5 text-muted" />
              <span>{formatCompactCount(project.total_downloads)}</span>
            </span>
            <span
              className="inline-flex items-center gap-1"
              title={`${project.total_follows.toLocaleString()} followers`}
            >
              <Heart className="h-3.5 w-3.5 text-muted" />
              <span>{formatCompactCount(project.total_follows)}</span>
            </span>
          </div>
          <span
            className="inline-flex items-center gap-1"
            title={`Updated ${formatUpdatedDate(project.updated_at)}`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>{formatRelativeTime(project.updated_at)}</span>
          </span>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={`/${project.project_type}/${project.slug}`}
      className="mc-panel group flex flex-col gap-3 p-3.5 @lg:p-4 transition hover:border-accent/70 md:flex-row md:items-stretch md:justify-between md:gap-5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 md:gap-4">
        {project.project_type === 'skins' && project.skin_url ? (
          <div className="mc-slot flex h-20 w-16 shrink-0 items-center justify-center p-1 md:h-24 md:w-[88px]">
            <Skin3DViewer
              skinUrl={project.skin_url}
              alt={project.name}
              width={72}
              height={86}
            />
          </div>
        ) : project.icon_url ? (
          <img
            src={project.icon_url}
            alt={project.name}
            className="mc-slot h-16 w-16 shrink-0 object-cover md:h-[88px] md:w-[88px]"
          />
        ) : (
          <div className="mc-slot flex h-16 w-16 shrink-0 items-center justify-center font-mono text-lg font-black text-accent uppercase md:h-[88px] md:w-[88px]">
            {project.name.slice(0, 2)}
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h2 className="truncate text-base md:text-lg font-extrabold text-main group-hover:text-accent">
                {project.name}
              </h2>
              <span className="text-xs md:text-sm text-muted">by {project.owner_name}</span>
            </div>
            <p className="line-clamp-2 text-xs md:text-sm leading-relaxed text-muted">
              {project.summary}
            </p>
          </div>

          <ProjectBadgesRow
            project={project}
            categoryNameMap={categoryNameMap}
            showTypeBadge={showTypeBadge}
          />
        </div>
      </div>

      <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-t border-border pt-2 text-xs md:text-sm text-muted md:flex-col md:items-end md:justify-start md:gap-2 md:border-t-0 md:pt-0 md:text-right">
        <div className="flex items-center gap-4 font-mono text-sm font-bold text-main">
          <span
            className="inline-flex items-center gap-1.5"
            title={`${project.total_downloads.toLocaleString()} downloads`}
          >
            <Download className="h-4 w-4 text-muted" />
            <span>{formatCompactCount(project.total_downloads)}</span>
          </span>
          <span
            className="inline-flex items-center gap-1.5"
            title={`${project.total_follows.toLocaleString()} followers`}
          >
            <Heart className="h-4 w-4 text-muted" />
            <span>{formatCompactCount(project.total_follows)}</span>
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1.5 text-xs text-muted"
          title={`Updated ${formatUpdatedDate(project.updated_at)}`}
        >
          <History className="h-3.5 w-3.5 shrink-0" />
          <span>{formatRelativeTime(project.updated_at)}</span>
        </span>
      </div>
    </Link>
  );
}
