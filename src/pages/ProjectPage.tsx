import { useEffect, useState } from 'react';
import {
  Building2,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Lock,
  Scale,
  Settings,
  User,
} from 'lucide-react';
import type { ProjectDetail, ProjectType } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { MarkdownView } from '../components/MarkdownView';
import { StatusBadge } from '../components/StatusBadge';
import { getDiscoverCategory } from '../constants/discover';
import { Link } from '../router/Router';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProjectPage({
  projectType,
  slug,
  projectRouteFetcher,
}: {
  projectType: ProjectType;
  slug: string;
  projectRouteFetcher?: (projectType: ProjectType, slug: string) => Promise<ProjectDetail>;
}) {
  const { getProjectByRoute } = useAuth();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [activeTab, setActiveTab] = useState<'description' | 'versions' | 'gallery'>('description');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setActiveTab('description');

    const loader =
      projectRouteFetcher ??
      ((t: ProjectType, s: string) => getProjectByRoute(t, s));

    loader(projectType, slug)
      .then((data) => {
        if (active) setProject(data);
      })
      .catch((err) => {
        if (active) {
          setProject(null);
          setError(err instanceof Error ? err.message : 'Project not found');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [getProjectByRoute, projectRouteFetcher, projectType, slug]);

  if (loading) {
    return (
      <div className="mc-panel w-full p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-base font-bold text-muted">
            Loading /{projectType}/{slug}...
          </span>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <section className="mc-panel w-full p-6">
        <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-err uppercase">
          404 • Not Found
        </span>
        <h1 className="mt-3 text-xl font-black text-main">Project Not Found</h1>
        <p className="mt-2 text-base text-muted">
          No Veinry project is available at{' '}
          <code className="text-main">/{projectType}/{slug}</code>.
        </p>
        <Link to="/" className="mc-btn-accent mt-4 px-4 py-2 text-base font-extrabold uppercase">
          Back to Home
        </Link>
      </section>
    );
  }

  const category = getDiscoverCategory(project.project_type);
  const ownerUrl =
    project.owner.owner_type === 'organization'
      ? `/org/${project.owner.slug}`
      : `/user/${project.owner.slug}`;

  const visibilityIcon =
    project.visibility === 'private' ? (
      <Lock className="h-3.5 w-3.5" />
    ) : project.visibility === 'unlisted' ? (
      <Eye className="h-3.5 w-3.5" />
    ) : (
      <Globe className="h-3.5 w-3.5" />
    );

  const environmentLabel =
    project.environment === 'client_or_server'
      ? 'Client or Server'
      : project.environment === 'client_only'
        ? 'Client Only'
        : project.environment === 'server_only'
          ? 'Server Only'
          : 'Client & Server';

  const latestVersion = project.versions[0] ?? null;
  const externalLinks = [
    { label: 'Source', url: project.source_url },
    { label: 'Issues', url: project.issues_url },
    { label: 'Wiki', url: project.wiki_url },
    { label: 'Discord', url: project.discord_url },
    ...(project.custom_links ?? []),
  ].filter((l): l is { label: string; url: string } => Boolean(l.url));

  return (
    <div className="w-full space-y-6">
      <section className="mc-panel p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            {project.icon_url ? (
              <img
                src={project.icon_url}
                alt={project.name}
                className="mc-slot h-24 w-24 shrink-0 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-24 w-24 shrink-0 items-center justify-center font-mono text-3xl font-black text-accent uppercase">
                {project.name.slice(0, 2)}
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-accent uppercase">
                  {category?.label ?? project.project_type}
                </span>
                <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary uppercase">
                  {environmentLabel}
                </span>
                <span className="mc-slot inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary uppercase">
                  {visibilityIcon}
                  {project.visibility}
                </span>
                <StatusBadge
                  status={
                    project.status === 'published'
                      ? 'ok'
                      : project.status === 'rejected'
                        ? 'down'
                        : 'degraded'
                  }
                  label={project.status.replace('_', ' ')}
                />
                {project.license_id && (
                  <span className="mc-slot inline-flex items-center gap-1 px-2.5 py-1 font-mono text-xs font-bold text-main">
                    <Scale className="h-3 w-3 text-accent" />
                    {project.license_id === 'custom' && project.license_url ? (
                      <a
                        href={project.license_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-accent hover:underline"
                      >
                        Custom License
                      </a>
                    ) : (
                      project.license_id
                    )}
                  </span>
                )}
              </div>

              <h1 className="text-3xl font-black tracking-tight text-main">{project.name}</h1>
              <p className="max-w-3xl text-base leading-relaxed text-muted">{project.summary}</p>

              {project.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {project.tags.map((tag) => (
                    <span
                      key={tag}
                      className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-accent"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1 text-sm text-muted">
                <Link
                  to={ownerUrl}
                  className="inline-flex items-center gap-2 font-mono font-bold text-main hover:text-accent"
                >
                  {project.owner.owner_type === 'organization' ? (
                    <Building2 className="h-4 w-4 text-accent" />
                  ) : (
                    <User className="h-4 w-4 text-accent" />
                  )}
                  <span>
                    {project.owner.owner_type === 'organization'
                      ? project.owner.name
                      : `@${project.owner.slug}`}
                  </span>
                </Link>
                <span>•</span>
                <span className="font-mono">
                  {project.total_downloads.toLocaleString()} downloads
                </span>
                {externalLinks.length > 0 && (
                  <>
                    <span>•</span>
                    <div className="flex flex-wrap items-center gap-3">
                      {externalLinks.map((link) => (
                        <a
                          key={link.label}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-xs font-bold text-accent hover:underline"
                        >
                          <span>{link.label}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {latestVersion && (
              <a
                href={latestVersion.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mc-btn-accent px-4 py-2 text-sm font-bold"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>Download {latestVersion.version_number}</span>
              </a>
            )}
            {project.can_edit && (
              <Link
                to={`/${project.project_type}/${project.slug}/settings`}
                className="mc-btn px-4 py-2 text-sm font-bold text-accent"
              >
                <Settings className="h-4 w-4 shrink-0" />
                <span>Manage Project</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="mc-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2 border-b-2 border-border pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('description')}
            className={`cursor-pointer rounded-xs border-2 px-3.5 py-1.5 text-sm font-bold transition ${
              activeTab === 'description'
                ? 'border-accent/60 bg-icon-bg text-accent'
                : 'border-transparent text-muted hover:text-main'
            }`}
          >
            Description
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('versions')}
            className={`cursor-pointer rounded-xs border-2 px-3.5 py-1.5 text-sm font-bold transition ${
              activeTab === 'versions'
                ? 'border-accent/60 bg-icon-bg text-accent'
                : 'border-transparent text-muted hover:text-main'
            }`}
          >
            Versions ({project.versions.length})
          </button>
          {project.gallery.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('gallery')}
              className={`cursor-pointer rounded-xs border-2 px-3.5 py-1.5 text-sm font-bold transition ${
                activeTab === 'gallery'
                  ? 'border-accent/60 bg-icon-bg text-accent'
                  : 'border-transparent text-muted hover:text-main'
              }`}
            >
              Gallery ({project.gallery.length})
            </button>
          )}
        </div>

        {activeTab === 'description' && (
          project.description.trim().length > 0 ? (
            <MarkdownView content={project.description} />
          ) : (
            <p className="text-base text-muted">
              {project.status === 'draft'
                ? 'This project is currently a draft. Complete the publishing checklist in settings to submit for review.'
                : 'No description provided yet.'}
            </p>
          )
        )}

        {activeTab === 'versions' && (
          project.versions.length === 0 ? (
            <div className="mc-slot p-6 text-center text-base text-muted">
              No release files have been uploaded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {project.versions.map((ver) => (
                <div
                  key={ver.id}
                  className="mc-panel-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-lg font-black text-main">
                        {ver.version_number}
                      </span>
                      <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-accent uppercase">
                        {ver.channel}
                      </span>
                      <span className="font-mono text-xs text-muted">
                        {ver.file_name} ({formatBytes(ver.file_size)})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ver.game_versions.map((gv) => (
                        <span
                          key={gv}
                          className="mc-slot px-2 py-0.5 font-mono text-xs text-logo-secondary"
                        >
                          {gv}
                        </span>
                      ))}
                    </div>
                    {ver.dependencies && ver.dependencies.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="font-mono text-xs font-bold text-muted">
                          Dependencies:
                        </span>
                        {ver.dependencies.map((dep) => (
                          <Link
                            key={dep.id}
                            to={`/${dep.project_type}/${dep.slug}`}
                            className="mc-slot inline-flex items-center gap-1.5 px-2 py-0.5 text-xs hover:border-accent"
                          >
                            <span className="font-bold text-main">{dep.name}</span>
                            <span className="font-mono text-[10px] uppercase text-accent">
                              {dep.dependency_type}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                    <div className="font-mono text-xs text-muted break-all">
                      SHA-256: {ver.sha256}
                    </div>
                    {ver.changelog && (
                      <div className="pt-1">
                        <MarkdownView content={ver.changelog} />
                      </div>
                    )}
                  </div>

                  <a
                    href={ver.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mc-btn-accent shrink-0 px-4 py-2 text-sm font-bold"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>Download</span>
                  </a>
                </div>
              ))}
            </div>
          )
        )}

        {activeTab === 'gallery' && (
          <div className="grid gap-4 md:grid-cols-2">
            {project.gallery.map((img) => (
              <figure key={img.id} className="mc-slot p-3 space-y-2">
                <img
                  src={img.image_url}
                  alt={img.caption || project.name}
                  className="w-full rounded-xs object-cover border border-border"
                />
                {img.caption && (
                  <figcaption className="text-sm text-muted">{img.caption}</figcaption>
                )}
              </figure>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
