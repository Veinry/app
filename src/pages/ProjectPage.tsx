import { useEffect, useState } from 'react';
import { Building2, Eye, Globe, Lock, Settings, User } from 'lucide-react';
import type { ProjectDetail, ProjectType } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { getDiscoverCategory } from '../constants/discover';
import { Link } from '../router/Router';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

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

  return (
    <div className="w-full space-y-6">
      <section className="mc-panel p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-accent uppercase">
                {category?.label ?? project.project_type}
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
            </div>
          </div>

          {project.can_edit && (
            <Link
              to={`/${project.project_type}/${project.slug}/settings`}
              className="mc-btn-accent shrink-0 px-4 py-2 text-sm font-bold"
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>Manage Project</span>
            </Link>
          )}
        </div>
      </section>

      <section className="mc-panel p-6">
        <h2 className="text-xl font-black text-main">Publishing &amp; Releases</h2>
        <p className="mt-2 text-base text-muted">
          {project.status === 'draft'
            ? 'This project is currently a draft. Complete the publishing checklist (versions, description, icon, compatibility, license) in your dashboard to submit for review.'
            : 'Uploaded versions, full markdown description, compatibility matrix, and license details will appear here.'}
        </p>
      </section>
    </div>
  );
}
