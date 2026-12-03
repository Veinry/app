import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Eye,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Lock,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CategoryInfo,
  ProjectDetail,
  ProjectOwnerType,
  ProjectType,
  ProjectVisibility,
  UserOrganizationSummary,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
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
      });
      setCreateOpen(false);
      navigate(`/${created.project_type}/${created.slug}/settings`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to create project');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
        <div>
          <h1 className="text-2xl font-black text-main">Projects</h1>
          <p className="mt-1 text-base text-muted">
            Create draft projects, configure metadata, and prepare releases for review.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Create Project</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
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
      ) : (
        <div className="space-y-3">
          {projects.map((proj) => {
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
              <Link
                key={proj.id}
                to={`/${proj.project_type}/${proj.slug}/settings`}
                className="mc-panel-muted flex flex-col gap-3 p-4 transition hover:border-accent/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {proj.icon_url ? (
                    <img
                      src={proj.icon_url}
                      alt={proj.name}
                      className="mc-slot h-11 w-11 shrink-0 object-cover"
                    />
                  ) : (
                    <div className="mc-slot flex h-11 w-11 shrink-0 items-center justify-center font-mono text-sm font-black text-accent uppercase">
                      {proj.name.slice(0, 2)}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-lg font-extrabold text-main">{proj.name}</span>
                      <StatusBadge
                        status={
                          proj.status === 'published'
                            ? 'ok'
                            : proj.status === 'rejected'
                              ? 'down'
                              : 'degraded'
                        }
                        label={proj.status.replace('_', ' ')}
                      />
                    </div>
                    <p className="truncate text-sm text-muted">{proj.summary}</p>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted">
                      <span className="font-mono font-semibold text-main/80">
                        {category?.label ?? proj.project_type}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <VisibilityIcon className="h-3.5 w-3.5" />
                        <span>{visibilityLabel}</span>
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1.5">
                        <AvatarChip
                          name={proj.owner.name}
                          avatarUrl={proj.owner.avatar_url}
                          size={16}
                        />
                        <span>{proj.owner.name}</span>
                      </span>
                    </div>
                  </div>
                </div>
                <span className="mc-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-accent shrink-0">
                  <span>Manage</span>
                  <ArrowRight className="h-5 w-5 shrink-0" />
                </span>
              </Link>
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
      });
      setOrgs((prev) => [...prev, created]);
      setCreateOpen(false);
      navigate(`/org/${created.slug}/settings`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to create organization');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
        <div>
          <h1 className="text-2xl font-black text-main">Organizations</h1>
          <p className="mt-1 text-base text-muted">
            Create team organizations, manage members, and transfer ownership.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Create Organization</span>
        </button>
      </div>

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
            <Link
              key={org.id}
              to={`/org/${org.slug}/settings`}
              className="mc-panel-muted flex flex-col gap-3 p-4 transition hover:border-accent/70 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <AvatarChip name={org.name} avatarUrl={org.avatar_url} size={44} />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-main">{org.name}</span>
                    <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-logo-secondary">
                      {org.role_title}
                    </span>
                  </div>
                  <p className="truncate text-base text-muted">{org.bio || 'No bio added.'}</p>
                </div>
              </div>
              <span className="mc-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-accent shrink-0">
                <span>Manage</span>
                <ArrowRight className="h-5 w-5 shrink-0" />
              </span>
            </Link>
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

export function DashboardPage({ section }: { section: DashboardSection }) {
  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_1fr]">
      <aside className="mc-panel h-fit p-4 space-y-2" aria-label="Dashboard Navigation">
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

      <section className="mc-panel min-w-0 p-6">
        {section === 'overview' && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-accent uppercase">
              Overview
            </span>
            <h1 className="text-2xl font-black text-main">Creator Dashboard</h1>
            <p className="text-base text-muted">
              Manage your published Bedrock packs, team organizations, download analytics, and
              revenue pool payouts from one workspace.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/creator/projects"
                className="mc-btn-accent px-4 py-2 text-base font-bold"
              >
                <FolderKanban className="h-4 w-4 shrink-0" />
                <span>Manage Projects</span>
              </Link>
              <Link to="/creator/orgs" className="mc-btn px-4 py-2 text-base font-bold">
                <Building2 className="h-4 w-4 shrink-0" />
                <span>Manage Organizations</span>
              </Link>
            </div>
          </div>
        )}

        {section === 'projects' && <ProjectsPanel />}
        {section === 'organizations' && <OrganizationsPanel />}

        {section === 'analytics' && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary uppercase">
              Metrics
            </span>
            <h1 className="text-2xl font-black text-main">Analytics</h1>
            <p className="text-base text-muted">
              Deduplicated download metrics, version adoption, and platform breakdowns across
              Windows, Linux, Android, and Web.
            </p>
          </div>
        )}

        {section === 'revenue' && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-status-ok uppercase">
              Monetization
            </span>
            <h1 className="text-2xl font-black text-main">Revenue</h1>
            <p className="text-base text-muted">
              Ad revenue pool distributions, collaborator splits, and double-entry ledger payout
              history.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
