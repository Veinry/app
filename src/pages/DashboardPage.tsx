import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FolderKanban,
  Globe,
  Heart,
  LayoutDashboard,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import {
  resolveTurnstileSiteKey,
  type AnalyticsOverviewResponse,
  type CategoryInfo,
  type ProjectDetail,
  type ProjectOwnerType,
  type ProjectStatus,
  type ProjectType,
  type ProjectVisibility,
  type UserOrganizationSummary,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  AnalyticsDashboardView,
  type AnalyticsDaysOption,
} from '../components/AnalyticsDashboardView';
import {
  AvatarChip,
  MultiSelectInput,
  PrefixTextInput,
  SelectInput,
  type SelectOption,
} from '../components/CustomInputs';
import {
  FieldError,
  fieldInvalidClass,
  validateRequiredLength,
  validateSlugField,
} from '../components/FormFieldError';
import { StatusBadge } from '../components/StatusBadge';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { DISCOVER_CATEGORIES, getDiscoverCategory } from '../constants/discover';
import { Link, useRouter } from '../router/Router';

export type DashboardSection = 'overview' | 'projects' | 'organizations' | 'analytics' | 'revenue';

const DASHBOARD_NAV: Array<{
  id: DashboardSection;
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Dashboard', to: '/creator', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', to: '/creator/projects', icon: FolderKanban },
  { id: 'organizations', label: 'Organizations', to: '/creator/orgs', icon: Building2 },
  { id: 'analytics', label: 'Analytics', to: '/creator/analytics', icon: BarChart3 },
  { id: 'revenue', label: 'Revenue', to: '/creator/revenue', icon: Wallet },
];

const VISIBILITY_OPTIONS: readonly SelectOption<ProjectVisibility>[] = [
  {
    value: 'public',
    label: 'Public',
    description: 'Listed in Discover after review',
  },
  {
    value: 'unlisted',
    label: 'Unlisted',
    description: 'Accessible via direct link only',
  },
  {
    value: 'private',
    label: 'Private',
    description: 'Visible to owner and invited users',
  },
];

const TYPE_OPTIONS: readonly SelectOption<ProjectType>[] = DISCOVER_CATEGORIES.map((cat) => ({
  value: cat.slug,
  label: cat.label,
  description: cat.ext,
}));

const STATUS_FILTER_OPTIONS: readonly SelectOption<'all' | ProjectStatus>[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'under_review', label: 'Under review' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'taken_down', label: 'Taken down' },
];

function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-black text-main">{title}</h1>
        <p className="mt-1 text-base text-muted">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

function formatUpdatedShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function slugifyName(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 64);
}

function ProjectsPanel() {
  const { user, listProjects, listOrganizations, listCategories, createProject } = useAuth();
  const { navigate } = useRouter();

  const [projects, setProjects] = useState<ProjectDetail[]>([]);
  const [orgs, setOrgs] = useState<UserOrganizationSummary[]>([]);
  const [availableCategories, setAvailableCategories] = useState<CategoryInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('addons');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [ownerValue, setOwnerValue] = useState('user');
  const [visibility, setVisibility] = useState<ProjectVisibility>('public');
  const [summary, setSummary] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [turnstileUnsupported, setTurnstileUnsupported] = useState(false);

  useEffect(() => {
    let active = true;
    void resolveTurnstileSiteKey().then((key) => {
      if (active && key) setTurnstileSiteKey(key);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [projList, orgList] = await Promise.all([listProjects(), listOrganizations()]);
      setProjects(projList);
      setOrgs(orgList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    let active = true;
    listCategories(projectType)
      .then((cats) => {
        if (active) setAvailableCategories(cats);
      })
      .catch(() => {
        if (active) setAvailableCategories([]);
      });
    return () => {
      active = false;
    };
  }, [createOpen, listCategories, projectType]);

  useEffect(() => {
    if (!createOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreateOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [createOpen]);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleOpenCreate = () => {
    setName('');
    setProjectType('addons');
    setSlug('');
    setSlugEdited(false);
    setOwnerValue('user');
    setVisibility('public');
    setSummary('');
    setCategories([]);
    setModalError(null);
    setFieldErrors({});
    setTurnstileToken(null);
    setTurnstileResetKey((prev) => prev + 1);
    setCreateOpen(true);
  };

  const handleNameChange = (value: string) => {
    setName(value);
    clearFieldError('name');
    if (!slugEdited) {
      setSlug(slugifyName(value));
      clearFieldError('slug');
    }
  };

  const manageableOrgs = orgs.filter((o) => o.is_owner || o.can_manage_projects);

  const ownerOptions: SelectOption<string>[] = [
    {
      value: 'user',
      label: user?.username ?? 'Account',
      avatarName: user?.username ?? 'Account',
      avatarUrl: user?.avatar_url,
    },
    ...manageableOrgs.map((org) => ({
      value: `org:${org.id}`,
      label: org.name,
      avatarName: org.name,
      avatarUrl: org.avatar_url,
    })),
  ];

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const nextErrors: Record<string, string> = {};
    const nameErr = validateRequiredLength(name, 'Project name', 2, 80);
    if (nameErr) nextErrors.name = nameErr;
    if (!getDiscoverCategory(projectType)) {
      nextErrors.projectType = 'Please choose a valid project type.';
    }
    const slugErr = validateSlugField(slug, 'Project URL');
    if (slugErr) nextErrors.slug = slugErr;
    if (!ownerOptions.some((opt) => opt.value === ownerValue)) {
      nextErrors.owner = 'Please choose a valid owner.';
    }
    if (!VISIBILITY_OPTIONS.some((opt) => opt.value === visibility)) {
      nextErrors.visibility = 'Please choose a valid visibility option.';
    }
    const sumErr = validateRequiredLength(summary, 'Summary', 10, 280);
    if (sumErr) nextErrors.summary = sumErr;
    if (turnstileSiteKey && !turnstileUnsupported && !turnstileToken) {
      nextErrors.turnstile = 'Please complete the human verification check.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const isOrg = ownerValue.startsWith('org:');
      const ownerType: ProjectOwnerType = isOrg ? 'organization' : 'user';
      const ownerOrgId = isOrg ? ownerValue.slice(4) : null;

      const created = await createProject({
        name: name.trim(),
        project_type: projectType,
        slug: slug.trim().toLowerCase(),
        owner_type: ownerType,
        owner_org_id: ownerOrgId,
        visibility,
        summary: summary.trim(),
        categories,
        turnstile_token: turnstileToken,
      });
      setCreateOpen(false);
      navigate(`/${created.project_type}/${created.slug}/settings`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to create project');
      setTurnstileToken(null);
      setTurnstileResetKey((prev) => prev + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((proj) => {
      if (statusFilter !== 'all' && proj.status !== statusFilter) return false;
      if (q) {
        const matches =
          proj.name.toLowerCase().includes(q) ||
          proj.slug.toLowerCase().includes(q) ||
          proj.summary.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [projects, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Projects"
        description="Create draft projects, configure metadata, and prepare releases for review."
        action={
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Create Project</span>
          </button>
        }
      />

      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      {!loading && projects.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              aria-label="Filter your projects"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter your projects..."
              className="mc-input w-full py-2 pl-9 pr-3 text-base placeholder:text-muted/60"
            />
          </div>
          <div className="w-full sm:w-48 shrink-0">
            <SelectInput
              ariaLabel="Filter by status"
              value={statusFilter}
              options={STATUS_FILTER_OPTIONS}
              onChange={setStatusFilter}
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="mc-slot p-4 text-base text-muted">Loading projects...</div>
      ) : projects.length === 0 ? (
        <div className="mc-slot p-8 text-center space-y-3">
          <p className="text-base font-bold text-main">You have no projects yet</p>
          <p className="text-base text-muted">
            Start with basic project details (Step 1), then upload your pack and submit for review.
          </p>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="mc-slot p-8 text-center space-y-2">
          <p className="text-base font-bold text-main">No matching projects</p>
          <p className="text-sm text-muted">Try clearing the search query or status filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map((proj) => {
            const category = getDiscoverCategory(proj.project_type);
            const visibilityLabel =
              proj.visibility.charAt(0).toUpperCase() + proj.visibility.slice(1);
            const VisibilityIcon =
              proj.visibility === 'private'
                ? Lock
                : proj.visibility === 'unlisted'
                  ? Eye
                  : Globe;

            return (
              <article
                key={proj.id}
                className="mc-panel-muted flex flex-col gap-4 p-4 transition hover:border-accent/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  {proj.icon_url ? (
                    <img
                      src={proj.icon_url}
                      alt={proj.name}
                      className="mc-slot h-14 w-14 shrink-0 object-cover sm:h-16 sm:w-16"
                    />
                  ) : (
                    <div className="mc-slot flex h-14 w-14 shrink-0 items-center justify-center font-mono text-base font-black text-accent uppercase sm:h-16 sm:w-16">
                      {proj.name.slice(0, 2)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/${proj.project_type}/${proj.slug}/settings`}
                        className="truncate text-lg font-extrabold text-main hover:text-accent"
                      >
                        {proj.name}
                      </Link>
                      <StatusBadge
                        status={
                          proj.status === 'published'
                            ? 'ok'
                            : proj.status === 'rejected' || proj.status === 'taken_down'
                              ? 'down'
                              : 'degraded'
                        }
                        label={proj.status.replace('_', ' ')}
                      />
                    </div>

                    <p className="line-clamp-2 text-sm text-muted">{proj.summary}</p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 text-xs text-muted">
                      <span className="mc-slot px-2 py-0.5 font-mono font-bold text-logo-secondary">
                        {category?.label ?? proj.project_type}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <VisibilityIcon className="h-3.5 w-3.5" />
                        <span>{visibilityLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <AvatarChip
                          name={proj.owner.name}
                          avatarUrl={proj.owner.avatar_url}
                          size={16}
                        />
                        <span className="font-mono font-semibold text-main/85">
                          {proj.owner.name}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Download className="h-3.5 w-3.5 text-accent" />
                        <span>{proj.total_downloads.toLocaleString()}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Heart className="h-3.5 w-3.5 text-accent" />
                        <span>{proj.total_follows.toLocaleString()}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{formatUpdatedShort(proj.updated_at)}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/${proj.project_type}/${proj.slug}`}
                    aria-label={`View ${proj.name}`}
                    title="View public page"
                    className="mc-btn p-2 text-muted hover:text-main"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                  <Link
                    to={`/${proj.project_type}/${proj.slug}/settings`}
                    className="mc-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-accent"
                  >
                    <span>Manage</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Project Step 1 Modal */}
      {createOpen && (
        <div
          className="mc-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-project-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel mc-modal-panel-in max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b-2 border-border pb-3">
              <div>
                <h2 id="create-project-modal-title" className="text-xl font-black text-main">
                  Create Project
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  Type and URL cannot be changed once the project is created.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer rounded-xs border-2 border-transparent p-1 text-muted hover:border-border hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
              >
                {modalError}
              </div>
            )}

            <form noValidate onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    className="block font-mono text-base font-bold text-muted"
                    htmlFor="proj-name"
                  >
                    Name
                  </label>
                  <input
                    id="proj-name"
                    type="text"
                    aria-invalid={Boolean(fieldErrors.name)}
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Enter project name"
                    className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.name))}`}
                  />
                  <FieldError message={fieldErrors.name} />
                </div>

                <div>
                  <label
                    className="block font-mono text-base font-bold text-muted"
                    htmlFor="proj-type"
                  >
                    Type
                  </label>
                  <div className="mt-1">
                    <SelectInput
                      id="proj-type"
                      ariaLabel="Type"
                      searchable
                      searchPlaceholder="Filter content type..."
                      value={projectType}
                      hasError={Boolean(fieldErrors.projectType)}
                      options={TYPE_OPTIONS}
                      onChange={(val) => {
                        setProjectType(val);
                        setCategories([]);
                        clearFieldError('projectType');
                      }}
                    />
                  </div>
                  <FieldError message={fieldErrors.projectType} />
                </div>
              </div>

              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="proj-slug"
                >
                  URL
                </label>
                <div className="mt-1">
                  <PrefixTextInput
                    id="proj-slug"
                    prefix={`veinry.com/${projectType}/`}
                    value={slug}
                    hasError={Boolean(fieldErrors.slug)}
                    placeholder="project-url"
                    onChange={(val) => {
                      setSlugEdited(true);
                      setSlug(val.toLowerCase());
                      clearFieldError('slug');
                    }}
                  />
                </div>
                <FieldError message={fieldErrors.slug} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    className="block font-mono text-base font-bold text-muted"
                    htmlFor="proj-owner"
                  >
                    Owner
                  </label>
                  <div className="mt-1">
                    <SelectInput
                      id="proj-owner"
                      ariaLabel="Owner"
                      searchable
                      searchPlaceholder="Search owner..."
                      value={ownerValue}
                      hasError={Boolean(fieldErrors.owner)}
                      options={ownerOptions}
                      onChange={(val) => {
                        setOwnerValue(val);
                        clearFieldError('owner');
                      }}
                    />
                  </div>
                  <FieldError message={fieldErrors.owner} />
                </div>

                <div>
                  <label
                    className="block font-mono text-base font-bold text-muted"
                    htmlFor="proj-visibility"
                  >
                    Visibility
                  </label>
                  <div className="mt-1">
                    <SelectInput
                      id="proj-visibility"
                      ariaLabel="Visibility"
                      value={visibility}
                      hasError={Boolean(fieldErrors.visibility)}
                      options={VISIBILITY_OPTIONS}
                      onChange={(val) => {
                        setVisibility(val);
                        clearFieldError('visibility');
                      }}
                    />
                  </div>
                  <FieldError message={fieldErrors.visibility} />
                </div>
              </div>

              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="proj-summary"
                >
                  Summary
                </label>
                <textarea
                  id="proj-summary"
                  rows={3}
                  aria-invalid={Boolean(fieldErrors.summary)}
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    clearFieldError('summary');
                  }}
                  placeholder="Enter a short summary of your project"
                  className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.summary))}`}
                />
                <FieldError message={fieldErrors.summary} />
              </div>

              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="proj-categories"
                >
                  Categories
                </label>
                <div className="mt-1">
                  <MultiSelectInput
                    id="proj-categories"
                    ariaLabel="Categories"
                    placeholder="Select up to 5 categories"
                    searchPlaceholder="Search categories..."
                    values={categories}
                    options={availableCategories.map((c) => ({
                      value: c.slug,
                      label: c.name,
                    }))}
                    onChange={(next) => setCategories(next.slice(0, 5))}
                  />
                </div>
              </div>

              {turnstileSiteKey && (
                <div>
                  <TurnstileWidget
                    siteKey={turnstileSiteKey}
                    resetKey={turnstileResetKey}
                    onToken={(tok) => {
                      setTurnstileToken(tok);
                      if (tok) clearFieldError('turnstile');
                    }}
                    onUnsupported={() => setTurnstileUnsupported(true)}
                  />
                  <FieldError message={fieldErrors.turnstile} />
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="mc-btn-accent cursor-pointer px-5 py-2 text-base font-bold disabled:opacity-60"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>{submitting ? 'Creating...' : 'Create Draft Project'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function OrganizationsPanel() {
  const { listOrganizations, createOrganization } = useAuth();
  const { navigate } = useRouter();
  const [orgs, setOrgs] = useState<UserOrganizationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [bio, setBio] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [turnstileUnsupported, setTurnstileUnsupported] = useState(false);

  useEffect(() => {
    let active = true;
    void resolveTurnstileSiteKey().then((key) => {
      if (active && key) setTurnstileSiteKey(key);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listOrganizations()
      .then((list) => {
        if (active) setOrgs(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load organizations');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [listOrganizations]);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleOpenCreate = () => {
    setName('');
    setSlug('');
    setSlugEdited(false);
    setBio('');
    setModalError(null);
    setFieldErrors({});
    setTurnstileToken(null);
    setTurnstileResetKey((prev) => prev + 1);
    setCreateOpen(true);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const nextErrors: Record<string, string> = {};
    const nameErr = validateRequiredLength(name, 'Organization name', 2, 64);
    if (nameErr) nextErrors.name = nameErr;
    const slugErr = validateSlugField(slug, 'Organization URL');
    if (slugErr) nextErrors.slug = slugErr;
    if (bio.trim().length > 500) {
      nextErrors.bio = 'Bio cannot exceed 500 characters.';
    }
    if (turnstileSiteKey && !turnstileUnsupported && !turnstileToken) {
      nextErrors.turnstile = 'Please complete the human verification check.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const created = await createOrganization({
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        bio: bio.trim(),
        turnstile_token: turnstileToken,
      });
      setOrgs((prev) => [...prev, created]);
      setCreateOpen(false);
      navigate(`/org/${created.slug}/settings`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to create organization');
      setTurnstileToken(null);
      setTurnstileResetKey((prev) => prev + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Organizations"
        description="Create team organizations, manage members, and transfer ownership."
        action={
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Create Organization</span>
          </button>
        }
      />

      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mc-slot p-4 text-base text-muted">Loading organizations...</div>
      ) : orgs.length === 0 ? (
        <div className="mc-slot p-8 text-center space-y-2">
          <p className="text-base font-bold text-main">No organizations yet</p>
          <p className="text-base text-muted">
            Create an organization to collaborate with co-creators and publish projects under a team
            profile.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orgs.map((org) => (
            <article
              key={org.id}
              className="mc-panel-muted flex flex-col gap-4 p-4 transition hover:border-accent/70 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-1 items-start gap-4">
                <AvatarChip name={org.name} avatarUrl={org.avatar_url} size={52} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/org/${org.slug}/settings`}
                      className="truncate text-lg font-extrabold text-main hover:text-accent"
                    >
                      {org.name}
                    </Link>
                    <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-logo-secondary">
                      {org.role_title}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-sm text-muted">
                    {org.bio || 'No bio added.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 text-xs text-muted font-mono">
                    <span className="text-main/80">@{org.slug}</span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-accent" />
                      <span>
                        {org.is_owner
                          ? 'Owner'
                          : org.can_manage_projects
                            ? 'Project access'
                            : 'Member'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Joined {formatUpdatedShort(org.created_at)}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to={`/org/${org.slug}`}
                  aria-label={`View ${org.name}`}
                  title="View public profile"
                  className="mc-btn p-2 text-muted hover:text-main"
                >
                  <ExternalLink className="h-4 w-4" />
                </Link>
                <Link
                  to={`/org/${org.slug}/settings`}
                  className="mc-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-accent"
                >
                  <span>Manage</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {createOpen && (
        <div
          className="mc-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-org-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel mc-modal-panel-in w-full max-w-lg p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b-2 border-border pb-3">
              <h2 id="create-org-modal-title" className="text-xl font-black text-main">
                Create Organization
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer rounded-xs border-2 border-transparent p-1 text-muted hover:border-border hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
              >
                {modalError}
              </div>
            )}

            <form noValidate onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div>
                <label className="block font-mono text-base font-bold text-muted" htmlFor="org-name">
                  Organization Name
                </label>
                <input
                  id="org-name"
                  type="text"
                  aria-invalid={Boolean(fieldErrors.name)}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                    if (!slugEdited) {
                      setSlug(slugifyName(e.target.value));
                      clearFieldError('slug');
                    }
                  }}
                  placeholder="Enter organization name"
                  className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.name))}`}
                />
                <FieldError message={fieldErrors.name} />
              </div>

              <div>
                <label className="block font-mono text-base font-bold text-muted" htmlFor="org-slug">
                  URL
                </label>
                <div className="mt-1">
                  <PrefixTextInput
                    id="org-slug"
                    prefix="veinry.com/org/"
                    value={slug}
                    hasError={Boolean(fieldErrors.slug)}
                    placeholder="organization-url"
                    onChange={(val) => {
                      setSlugEdited(true);
                      setSlug(val.toLowerCase());
                      clearFieldError('slug');
                    }}
                  />
                </div>
                <FieldError message={fieldErrors.slug} />
              </div>

              <div>
                <label className="block font-mono text-base font-bold text-muted" htmlFor="org-bio">
                  Bio
                </label>
                <textarea
                  id="org-bio"
                  rows={3}
                  aria-invalid={Boolean(fieldErrors.bio)}
                  value={bio}
                  onChange={(e) => {
                    setBio(e.target.value);
                    clearFieldError('bio');
                  }}
                  placeholder="Enter a short bio for your organization"
                  className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.bio))}`}
                />
                <FieldError message={fieldErrors.bio} />
              </div>

              {turnstileSiteKey && (
                <div>
                  <TurnstileWidget
                    siteKey={turnstileSiteKey}
                    resetKey={turnstileResetKey}
                    onToken={(tok) => {
                      setTurnstileToken(tok);
                      if (tok) clearFieldError('turnstile');
                    }}
                    onUnsupported={() => setTurnstileUnsupported(true)}
                  />
                  <FieldError message={fieldErrors.turnstile} />
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="mc-btn-accent cursor-pointer px-5 py-2 text-base font-bold disabled:opacity-60"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>{submitting ? 'Creating...' : 'Create Organization'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function OverviewPanel() {
  const { listProjects, listOrganizations } = useAuth();
  const [projects, setProjects] = useState<ProjectDetail[]>([]);
  const [orgs, setOrgs] = useState<UserOrganizationSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([listProjects(), listOrganizations()])
      .then(([projList, orgList]) => {
        if (!active) return;
        setProjects(projList);
        setOrgs(orgList);
      })
      .catch(() => {
        // Non-blocking summary fallback
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [listOrganizations, listProjects]);

  const totalDownloads = projects.reduce((sum, p) => sum + p.total_downloads, 0);
  const totalFollows = projects.reduce((sum, p) => sum + p.total_follows, 0);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Creator Dashboard"
        description="Manage your Bedrock packs, team organizations, and upcoming creator tools from one workspace."
        action={
          <Link to="/creator/projects" className="mc-btn-accent px-4 py-2 text-base font-bold">
            <FolderKanban className="h-4 w-4 shrink-0" />
            <span>Manage Projects</span>
          </Link>
        }
      />

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="mc-slot px-4 py-3">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Projects</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-main">
            {loading ? '—' : projects.length}
          </dd>
        </div>
        <div className="mc-slot px-4 py-3">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Organizations</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-main">
            {loading ? '—' : orgs.length}
          </dd>
        </div>
        <div className="mc-slot px-4 py-3">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Total Downloads</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-accent">
            {loading ? '—' : totalDownloads.toLocaleString()}
          </dd>
        </div>
        <div className="mc-slot px-4 py-3">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Total Followers</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-logo-secondary">
            {loading ? '—' : totalFollows.toLocaleString()}
          </dd>
        </div>
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="mc-panel-muted p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-extrabold tracking-wider text-logo-secondary uppercase">
              Recent Projects
            </h2>
            <Link
              to="/creator/projects"
              className="font-mono text-xs font-bold text-accent hover:underline"
            >
              View all
            </Link>
          </div>
          {loading ? (
            <p className="text-sm text-muted">Loading projects...</p>
          ) : projects.length === 0 ? (
            <p className="text-sm text-muted">
              No projects created yet. Start your first Bedrock pack under Projects.
            </p>
          ) : (
            <div className="space-y-2">
              {projects.slice(0, 3).map((proj) => (
                <Link
                  key={proj.id}
                  to={`/${proj.project_type}/${proj.slug}/settings`}
                  className="mc-slot flex items-center justify-between gap-3 px-3 py-2 transition hover:border-accent"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-main">{proj.name}</div>
                    <div className="font-mono text-xs text-muted">
                      {proj.status.replace('_', ' ')} • {proj.total_downloads.toLocaleString()}{' '}
                      downloads
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-accent" />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="mc-panel-muted p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-extrabold tracking-wider text-logo-secondary uppercase">
              Organizations
            </h2>
            <Link
              to="/creator/orgs"
              className="font-mono text-xs font-bold text-accent hover:underline"
            >
              View all
            </Link>
          </div>
          {loading ? (
            <p className="text-sm text-muted">Loading organizations...</p>
          ) : orgs.length === 0 ? (
            <p className="text-sm text-muted">
              No organizations yet. Create a team workspace to collaborate with co-creators.
            </p>
          ) : (
            <div className="space-y-2">
              {orgs.slice(0, 3).map((org) => (
                <Link
                  key={org.id}
                  to={`/org/${org.slug}/settings`}
                  className="mc-slot flex items-center justify-between gap-3 px-3 py-2 transition hover:border-accent"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarChip name={org.name} avatarUrl={org.avatar_url} size={28} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-main">{org.name}</div>
                      <div className="font-mono text-xs text-muted">
                        {org.role_title} • @{org.slug}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-accent" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to="/creator/projects" className="mc-btn px-4 py-2 text-sm font-bold">
          <FolderKanban className="h-4 w-4 shrink-0 text-accent" />
          <span>Projects</span>
        </Link>
        <Link to="/creator/orgs" className="mc-btn px-4 py-2 text-sm font-bold">
          <Building2 className="h-4 w-4 shrink-0 text-accent" />
          <span>Manage Organizations</span>
        </Link>
      </div>
    </div>
  );
}

function AnalyticsPanel() {
  const { getCreatorAnalytics, listProjects } = useAuth();
  const [days, setDays] = useState<AnalyticsDaysOption>(30);
  const [selectedProjectId, setSelectedProjectId] = useState('all');
  const [projects, setProjects] = useState<ProjectDetail[]>([]);
  const [data, setData] = useState<AnalyticsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listProjects()
      .then((list) => {
        if (active) setProjects(list);
      })
      .catch(() => {
        // Non-fatal if project list fails
      });
    return () => {
      active = false;
    };
  }, [listProjects]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getCreatorAnalytics(days, selectedProjectId === 'all' ? undefined : selectedProjectId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load creator analytics');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days, getCreatorAnalytics, selectedProjectId]);

  const projectOptions = useMemo<SelectOption<string>[]>(
    () => [
      { value: 'all', label: 'All Projects' },
      ...projects.map((p) => ({
        value: p.id,
        label: p.name,
        description: `/${p.project_type}/${p.slug}`,
      })),
    ],
    [projects],
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Analytics"
        description="Deduplicated views, downloads, Bedrock version adoption, and platform breakdowns across your projects."
      />

      <AnalyticsDashboardView
        data={data}
        loading={loading}
        error={error}
        days={days}
        onDaysChange={setDays}
        projectOptions={projectOptions}
        selectedProjectId={selectedProjectId}
        onProjectChange={setSelectedProjectId}
      />
    </div>
  );
}

function RevenuePanel() {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Revenue"
        description="Creator revenue pool distributions, collaborator splits, and double-entry payout ledger."
        action={
          <span className="mc-slot inline-flex items-center gap-1.5 px-3 py-1 font-mono text-xs font-bold text-status-exp uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Beta • Coming Soon</span>
          </span>
        }
      />

      <div className="mc-panel-muted p-4 space-y-1.5 border-status-exp/40">
        <p className="text-sm font-bold text-main">
          Revenue sharing activates when Veinry graduates from Beta to Stable
        </p>
        <p className="text-sm leading-relaxed text-muted">
          During the initial Beta period, Veinry focuses on core pack publishing, discovery, and
          community growth—so the monetization pool and payouts remain paused. Once community
          adoption reaches a healthy Stable baseline, the revenue pool and organization collaborator
          splits will go live here.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="mc-slot px-4 py-3 opacity-80">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Available Balance</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-main">$0.00</dd>
          <p className="mt-1 text-xs text-muted">Paused in Beta</p>
        </div>
        <div className="mc-slot px-4 py-3 opacity-80">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Est. Pool Share</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-accent">—</dd>
          <p className="mt-1 text-xs text-muted">Activates at Stable</p>
        </div>
        <div className="mc-slot px-4 py-3 opacity-80">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Collaborator Splits</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-logo-secondary">Ready</dd>
          <p className="mt-1 text-xs text-muted">Configured per org</p>
        </div>
        <div className="mc-slot px-4 py-3 opacity-80">
          <dt className="font-mono text-xs font-bold text-muted uppercase">Payout Status</dt>
          <dd className="mt-1 font-mono text-2xl font-black text-status-exp">Beta</dd>
          <p className="mt-1 text-xs text-muted">Awaiting Stable release</p>
        </div>
      </dl>

      <div className="mc-panel-muted p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-xs font-extrabold tracking-wider text-logo-secondary uppercase">
            Payout Ledger Preview
          </h2>
          <span className="font-mono text-xs text-muted">Double-entry ledger • Coming Soon</span>
        </div>

        <div className="mc-slot p-6 text-center space-y-1.5">
          <p className="text-sm font-bold text-main">No payout cycles yet</p>
          <p className="text-xs text-muted">
            You can already configure member monetization weights inside your Organization settings
            so splits are ready once Revenue goes live in Stable.
          </p>
        </div>
      </div>
    </div>
  );
}

export function DashboardPage({ section }: { section: DashboardSection }) {
  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="h-fit space-y-3">
        {section !== 'overview' && (
          <Link
            to="/creator"
            className="mc-btn w-full justify-start! px-3.5 py-2 text-sm font-bold text-muted hover:text-main"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Back to Dashboard</span>
          </Link>
        )}

        <aside className="mc-panel p-4 space-y-2" aria-label="Dashboard Navigation">
        <h2 className="px-2 font-mono text-xs font-extrabold tracking-widest text-logo-secondary uppercase">
          Creator
        </h2>
        <nav className="mt-2 space-y-1">
          {DASHBOARD_NAV.map((item) => {
            const active = section === item.id;
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-xs border-2 px-3 py-2 text-base font-bold transition ${
                  active
                    ? 'border-accent/60 bg-icon-bg text-accent'
                    : 'border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
      </div>

      <section className="mc-panel min-w-0 p-6">
        {section === 'overview' && <OverviewPanel />}
        {section === 'projects' && <ProjectsPanel />}
        {section === 'organizations' && <OrganizationsPanel />}
        {section === 'analytics' && <AnalyticsPanel />}
        {section === 'revenue' && <RevenuePanel />}
      </section>
    </div>
  );
}
