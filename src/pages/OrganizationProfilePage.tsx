import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  BarChart3,
  Building2,
  ChevronDown,
  Eye,
  FolderKanban,
  Globe,
  LayoutGrid,
  LayoutList,
  Lock,
  LogOut,
  Save,
  Settings,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ApiRequestError,
  fetchPublicOrganization,
  type AnalyticsOverviewResponse,
  type OrganizationManageDetail,
  type OrganizationManageMemberInfo,
  type PublicOrganizationProfile,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  AnalyticsDashboardView,
  type AnalyticsDaysOption,
} from '../components/AnalyticsDashboardView';
import {
  AvatarChip,
  CheckboxInput,
  SelectInput,
  type SelectOption,
} from '../components/CustomInputs';
import {
  FieldError,
  fieldInvalidClass,
  validateRequiredLength,
  validateUsernameField,
} from '../components/FormFieldError';
import { StatusBadge } from '../components/StatusBadge';
import { ProjectListingCard } from '../components/ProjectListingCard';
import { getDiscoverCategory } from '../constants/discover';
import { Link, useRouter } from '../router/Router';

export type OrganizationSettingsSection = 'profile' | 'members' | 'projects' | 'analytics';

function formatJoinedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatWeightShare(weight: number, totalWeight: number): string {
  if (totalWeight <= 0 || weight <= 0) return '0%';
  const pct = (weight / totalWeight) * 100;
  return pct >= 10 || Number.isInteger(pct) ? `${Math.round(pct * 10) / 10}%` : `${pct.toFixed(1)}%`;
}

/* -------------------------------------------------------------------------- */
/* 1. Public Organization Profile (/org/{slug})                               */
/* -------------------------------------------------------------------------- */

export function OrganizationPublicPage({
  slug,
  publicOrgFetcher,
}: {
  slug: string;
  publicOrgFetcher?: (slug: string) => Promise<PublicOrganizationProfile>;
}) {
  const { status: authStatus, getOrganizationManage } = useAuth();
  const [org, setOrg] = useState<PublicOrganizationProfile | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setCanManage(false);

    const loader = publicOrgFetcher ?? ((s: string) => fetchPublicOrganization(s));
    loader(slug)
      .then((data) => {
        if (active) setOrg(data);
      })
      .catch((err) => {
        if (active) {
          setOrg(null);
          setError(err instanceof Error ? err.message : `Organization '${slug}' not found`);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [publicOrgFetcher, slug]);

  useEffect(() => {
    if (!org || typeof document === 'undefined') return;
    document.title = `${org.name} - Veinry`;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl && org.bio.trim()) {
      descEl.setAttribute('content', org.bio.trim());
    }
  }, [org]);

  useEffect(() => {
    if (authStatus !== 'authenticated') {
      setCanManage(false);
      return;
    }
    let active = true;
    getOrganizationManage(slug)
      .then(() => {
        if (active) setCanManage(true);
      })
      .catch(() => {
        if (active) setCanManage(false);
      });
    return () => {
      active = false;
    };
  }, [authStatus, getOrganizationManage, slug]);

  if (loading) {
    return (
      <div className="mc-panel w-full p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-base font-bold text-muted">
            Loading organization...
          </span>
        </div>
      </div>
    );
  }

  if (error || !org) {
    return (
      <section className="mc-panel w-full p-6">
        <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-err uppercase">
          404 • Organization Not Found
        </span>
        <h1 className="mt-3 text-xl font-black text-main">Organization does not exist</h1>
        <p className="mt-2 text-base text-muted">
          {error ?? 'No Veinry organization matches this URL.'}
        </p>
        <Link to="/" className="mc-btn-accent mt-4 px-4 py-2 text-base font-extrabold uppercase">
          Back to Home
        </Link>
      </section>
    );
  }

  const initials = org.name.slice(0, 2).toUpperCase();

  return (
    <div className="w-full space-y-6">
      <section className="mc-panel p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            {org.avatar_url ? (
              <img
                src={org.avatar_url}
                alt={org.name}
                className="mc-slot h-24 w-24 shrink-0 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-24 w-24 shrink-0 items-center justify-center font-mono text-3xl font-black text-accent">
                {initials}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-black text-main sm:text-3xl">{org.name}</h1>
                <span className="mc-slot inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-xs font-bold text-logo-secondary uppercase">
                  <Building2 className="h-3.5 w-3.5" />
                  Organization
                </span>
              </div>
              <p className="max-w-2xl text-base leading-relaxed text-muted">
                {org.bio.trim().length > 0
                  ? org.bio
                  : 'This organization has not added a bio yet.'}
              </p>
            </div>
          </div>

          {canManage && (
            <Link
              to={`/org/${org.slug}/settings`}
              className="mc-btn-accent shrink-0 px-4 py-2 text-sm font-bold"
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>Manage Organization</span>
            </Link>
          )}
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-3 border-t-2 border-border pt-5 sm:grid-cols-3">
          <div className="mc-slot px-4 py-3">
            <dt className="font-mono text-xs font-bold text-muted uppercase">Total Projects</dt>
            <dd className="mt-1 font-mono text-2xl font-black text-main">
              {org.total_projects.toLocaleString()}
            </dd>
          </div>
          <div className="mc-slot px-4 py-3">
            <dt className="font-mono text-xs font-bold text-muted uppercase">Total Downloads</dt>
            <dd className="mt-1 font-mono text-2xl font-black text-accent">
              {org.total_downloads.toLocaleString()}
            </dd>
          </div>
          <div className="mc-slot px-4 py-3">
            <dt className="font-mono text-xs font-bold text-muted uppercase">Created</dt>
            <dd className="mt-1 font-mono text-xl font-bold text-main">
              {formatJoinedDate(org.created_at)}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="mc-panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
            <h2 className="text-xl font-black text-main">Projects</h2>
            <div className="flex items-center gap-2.5">
              <span className="mc-slot px-3 py-1 font-mono text-xs font-bold text-logo-secondary">
                {org.projects.length} PUBLISHED
              </span>
              {org.projects.length > 0 && (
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

          {org.projects.length === 0 ? (
            <div className="mc-slot mt-5 p-8 text-center">
              <p className="text-base font-bold text-main">No published projects yet</p>
              <p className="mt-1 text-base text-muted">
                Verified projects owned by {org.name} will appear here.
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
              {org.projects.map((proj) => (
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

        <aside className="mc-panel h-fit p-6 space-y-4">
          <div className="flex items-center gap-2 border-b-2 border-border pb-3">
            <Users className="h-5 w-5 text-accent" />
            <h2 className="text-lg font-black text-main">Members</h2>
          </div>
          <div className="space-y-2.5">
            {org.members.map((m) => (
              <Link
                key={m.user_id}
                to={`/user/${m.username}`}
                className="mc-panel-muted flex items-center justify-between gap-3 p-3 transition hover:border-accent/70"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarChip name={m.username} avatarUrl={m.avatar_url} size={28} />
                  <span className="truncate font-mono text-sm font-bold text-main">
                    @{m.username}
                  </span>
                </div>
                <span className="mc-slot shrink-0 px-2 py-0.5 font-mono text-xs font-bold text-logo-secondary">
                  {m.role_title}
                </span>
              </Link>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Organization Settings Workspace (/org/{slug}/settings/*)                */
/* -------------------------------------------------------------------------- */

function MemberAccordionRow({
  member,
  isSelf,
  viewerIsOwner,
  totalWeight,
  onSaveMember,
  onRemoveMember,
  onTransferOwnership,
  onLeaveOrg,
}: {
  member: OrganizationManageMemberInfo;
  isSelf: boolean;
  viewerIsOwner: boolean;
  totalWeight: number;
  onSaveMember?: (
    userId: string,
    payload: { role_title: string; can_manage_projects: boolean; monetization_weight: number },
  ) => Promise<void>;
  onRemoveMember?: (userId: string) => Promise<void>;
  onTransferOwnership?: (userId: string) => Promise<void>;
  onLeaveOrg?: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [roleTitle, setRoleTitle] = useState(member.role_title);
  const [weightStr, setWeightStr] = useState(String(member.monetization_weight));
  const [canManageProjects, setCanManageProjects] = useState(member.can_manage_projects);
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    setRoleTitle(member.role_title);
    setWeightStr(String(member.monetization_weight));
    setCanManageProjects(member.can_manage_projects);
  }, [member.can_manage_projects, member.monetization_weight, member.role_title]);

  const shareLabel = formatWeightShare(member.monetization_weight, totalWeight);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveMember) return;
    setRowError(null);
    const trimmedTitle = roleTitle.trim();
    if (trimmedTitle.length < 1 || trimmedTitle.length > 40) {
      setRowError('Role title must be between 1 and 40 characters.');
      return;
    }
    const parsedWeight = Number.parseInt(weightStr.trim(), 10);
    if (Number.isNaN(parsedWeight) || parsedWeight < 0 || parsedWeight > 100_000) {
      setRowError('Monetization weight must be a number between 0 and 100,000.');
      return;
    }

    setSaving(true);
    try {
      await onSaveMember(member.user_id, {
        role_title: trimmedTitle,
        can_manage_projects: member.is_owner ? true : canManageProjects,
        monetization_weight: parsedWeight,
      });
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Failed to update member');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mc-panel-muted overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 p-4 text-left transition hover:bg-icon-bg/50"
      >
        <div className="flex min-w-0 items-center gap-3">
          <AvatarChip name={member.username} avatarUrl={member.avatar_url} size={34} />
          <span className="truncate font-mono text-base font-bold text-main">
            @{member.username}
          </span>
          <span className="mc-slot shrink-0 px-2 py-0.5 font-mono text-xs font-bold text-logo-secondary">
            {member.role_title}
          </span>
        </div>

        <ChevronDown
          className={`h-5 w-5 shrink-0 text-muted transition-transform duration-150 ${
            expanded ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="border-t-2 border-border bg-surface/40 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <div className="flex flex-wrap items-center gap-3">
              <span>Joined {formatJoinedDate(member.joined_at)}</span>
              <span>•</span>
              <span>
                Weight:{' '}
                <strong className="font-mono text-main">{member.monetization_weight}</strong> (
                {shareLabel})
              </span>
              <span>•</span>
              <span>
                {member.is_owner
                  ? 'Organization Owner'
                  : member.can_manage_projects
                    ? 'Can manage projects'
                    : 'View only'}
              </span>
            </div>
            <Link
              to={`/user/${member.username}`}
              className="mc-btn px-3 py-1.5 text-sm font-bold text-accent"
            >
              <span>View Profile</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </div>

          {rowError && (
            <div
              role="alert"
              className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-sm text-status-err"
            >
              {rowError}
            </div>
          )}

          {viewerIsOwner && onSaveMember && (
            <form noValidate onSubmit={(e) => void handleSave(e)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    className="block font-mono text-sm font-bold text-muted"
                    htmlFor={`member-role-${member.user_id}`}
                  >
                    Display Role
                  </label>
                  <input
                    id={`member-role-${member.user_id}`}
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Enter role title"
                    className="mc-input mt-1 w-full px-3 py-2 text-base"
                  />
                </div>

                <div>
                  <label
                    className="block font-mono text-sm font-bold text-muted"
                    htmlFor={`member-weight-${member.user_id}`}
                  >
                    Monetization Weight ({shareLabel} share)
                  </label>
                  <input
                    id={`member-weight-${member.user_id}`}
                    type="number"
                    min={0}
                    max={100000}
                    value={weightStr}
                    onChange={(e) => setWeightStr(e.target.value)}
                    className="mc-input mt-1 w-full px-3 py-2 font-mono text-base"
                  />
                </div>
              </div>

              {!member.is_owner && (
                <div>
                  <CheckboxInput
                    id={`member-perm-${member.user_id}`}
                    checked={canManageProjects}
                    onChange={setCanManageProjects}
                    label="Allow creating and managing organization projects"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!member.is_owner && onTransferOwnership && (
                    <button
                      type="button"
                      onClick={() => void onTransferOwnership(member.user_id)}
                      className="mc-btn cursor-pointer px-3 py-2 text-sm font-bold text-accent"
                    >
                      <ArrowRightLeft className="h-4 w-4 shrink-0" />
                      <span>Transfer Ownership</span>
                    </button>
                  )}
                  {!member.is_owner && onRemoveMember && (
                    <button
                      type="button"
                      onClick={() => void onRemoveMember(member.user_id)}
                      className="mc-btn-danger cursor-pointer px-3 py-2 text-sm font-bold"
                    >
                      <Trash2 className="h-4 w-4 shrink-0" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-sm font-bold disabled:opacity-60"
                >
                  <Save className="h-4 w-4 shrink-0" />
                  <span>{saving ? 'Saving...' : 'Save Member'}</span>
                </button>
              </div>
            </form>
          )}

          {!viewerIsOwner && isSelf && !member.is_owner && onLeaveOrg && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void onLeaveOrg()}
                className="mc-btn-danger cursor-pointer px-4 py-2 text-sm font-bold"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Leave Organization</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function OrganizationSettingsPage({
  slug,
  section,
}: {
  slug: string;
  section: OrganizationSettingsSection;
}) {
  const {
    user,
    getOrganizationManage,
    getOrganizationAnalytics,
    updateOrganization,
    deleteOrganization,
    leaveOrganization,
    uploadOrganizationAvatar,
    removeOrganizationAvatar,
    addOrganizationMember,
    updateOrganizationMember,
    removeOrganizationMember,
    transferOrganizationOwnership,
  } = useAuth();
  const { navigate } = useRouter();

  const [manageOrg, setManageOrg] = useState<OrganizationManageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orgAnalyticsDays, setOrgAnalyticsDays] = useState<AnalyticsDaysOption>(30);
  const [orgAnalytics, setOrgAnalytics] = useState<AnalyticsOverviewResponse | null>(null);
  const [orgAnalyticsLoading, setOrgAnalyticsLoading] = useState(false);
  const [orgAnalyticsError, setOrgAnalyticsError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteRoleTitle, setInviteRoleTitle] = useState('Member');
  const [inviteWeight, setInviteWeight] = useState('0');
  const [inviteCanManage, setInviteCanManage] = useState(false);
  const [addingMember, setAddingMember] = useState(false);

  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deletingOrg, setDeletingOrg] = useState(false);

  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leavingOrg, setLeavingOrg] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setForbidden(false);
    setError(null);
    setMessage(null);
    setActionError(null);

    getOrganizationManage(slug)
      .then((detail) => {
        if (!active) return;
        setManageOrg(detail);
        setName(detail.name);
        setBio(detail.bio);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 403) {
          setForbidden(true);
        }
        setManageOrg(null);
        setError(err instanceof Error ? err.message : `Failed to load organization '${slug}'`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [getOrganizationManage, slug]);

  useEffect(() => {
    if (section !== 'analytics' || !manageOrg) return;
    let active = true;
    setOrgAnalyticsLoading(true);
    setOrgAnalyticsError(null);
    getOrganizationAnalytics(slug, orgAnalyticsDays)
      .then((res) => {
        if (active) setOrgAnalytics(res);
      })
      .catch((err) => {
        if (active) {
          setOrgAnalyticsError(
            err instanceof Error ? err.message : 'Failed to load organization analytics',
          );
        }
      })
      .finally(() => {
        if (active) setOrgAnalyticsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getOrganizationAnalytics, manageOrg, orgAnalyticsDays, section, slug]);

  if (loading) {
    return (
      <div className="mc-panel w-full p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-base font-bold text-muted">
            Loading organization settings...
          </span>
        </div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <section className="mc-panel w-full p-6 space-y-4">
        <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-err uppercase">
          403 • Forbidden
        </span>
        <h1 className="text-xl font-black text-main">Members Only</h1>
        <p className="text-base text-muted">
          You must be a member of this organization to access its settings.
        </p>
        <Link to={`/org/${slug}`} className="mc-btn px-4 py-2 text-base font-bold">
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span>Back to Organization</span>
        </Link>
      </section>
    );
  }

  if (error || !manageOrg) {
    return (
      <section className="mc-panel w-full p-6 space-y-4">
        <div className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err">
          {error ?? 'Organization not found.'}
        </div>
        <Link to="/creator/orgs" className="mc-btn px-4 py-2 text-base font-bold">
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span>Back to Organizations</span>
        </Link>
      </section>
    );
  }

  const isOwner = manageOrg.my_is_owner;
  const initials = manageOrg.name.slice(0, 2).toUpperCase();

  const nextNameChangeAt = manageOrg.next_name_change_at
    ? new Date(manageOrg.next_name_change_at)
    : null;
  const isNameLocked = Boolean(
    nextNameChangeAt && nextNameChangeAt.getTime() > Date.now(),
  );
  const remainingDays = nextNameChangeAt
    ? Math.max(1, Math.ceil((nextNameChangeAt.getTime() - Date.now()) / 86_400_000))
    : 0;

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const applyManageUpdate = (updated: OrganizationManageDetail, statusMsg: string) => {
    setManageOrg(updated);
    setName(updated.name);
    setBio(updated.bio);
    setMessage(statusMsg);
  };

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setActionError(null);

    const nextErrors: Record<string, string> = {};
    if (!isNameLocked) {
      const nameErr = validateRequiredLength(name, 'Organization name', 2, 64);
      if (nameErr) nextErrors.name = nameErr;
    }
    if (bio.trim().length > 500) {
      nextErrors.bio = 'Bio cannot exceed 500 characters.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingOrg(true);
    try {
      const updated = await updateOrganization(manageOrg.slug, {
        name: isNameLocked ? undefined : name.trim(),
        bio: bio.trim(),
      });
      applyManageUpdate(updated, 'Organization saved.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save organization');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    setMessage(null);
    setActionError(null);
    try {
      const updated = await uploadOrganizationAvatar(manageOrg.slug, file);
      applyManageUpdate(updated, 'Organization avatar updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to upload avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    setMessage(null);
    setActionError(null);
    try {
      const updated = await removeOrganizationAvatar(manageOrg.slug);
      applyManageUpdate(updated, 'Organization avatar removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setActionError(null);

    const nextErrors: Record<string, string> = {};
    const uErr = validateUsernameField(inviteUsername);
    if (uErr) nextErrors.inviteUsername = uErr;
    const rErr = validateRequiredLength(inviteRoleTitle, 'Display role', 1, 40);
    if (rErr) nextErrors.inviteRoleTitle = rErr;
    const parsedWeight = Number.parseInt(inviteWeight.trim(), 10);
    if (Number.isNaN(parsedWeight) || parsedWeight < 0 || parsedWeight > 100_000) {
      nextErrors.inviteWeight = 'Weight must be between 0 and 100,000.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setAddingMember(true);
    try {
      const updated = await addOrganizationMember(manageOrg.slug, {
        username: inviteUsername.trim(),
        role_title: inviteRoleTitle.trim(),
        can_manage_projects: inviteCanManage,
        monetization_weight: parsedWeight,
      });
      setInviteUsername('');
      setInviteRoleTitle('Member');
      setInviteWeight('0');
      setInviteCanManage(false);
      applyManageUpdate(updated, 'Member added to organization.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleSaveMember = async (
    userId: string,
    payload: { role_title: string; can_manage_projects: boolean; monetization_weight: number },
  ) => {
    setMessage(null);
    setActionError(null);
    const updated = await updateOrganizationMember(manageOrg.slug, userId, payload);
    applyManageUpdate(updated, 'Member settings updated.');
  };

  const handleRemoveMember = async (userId: string) => {
    setMessage(null);
    setActionError(null);
    try {
      const updated = await removeOrganizationMember(manageOrg.slug, userId);
      applyManageUpdate(updated, 'Member removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove member');
    }
  };

  const handleTransferOwnershipTo = async (targetUserId: string) => {
    setMessage(null);
    setActionError(null);
    setTransferring(true);
    try {
      const updated = await transferOrganizationOwnership(manageOrg.slug, targetUserId);
      setTransferTargetId('');
      applyManageUpdate(updated, 'Organization ownership transferred.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to transfer ownership');
    } finally {
      setTransferring(false);
    }
  };

  const handleTransferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!transferTargetId) {
      setFieldErrors({ transferTargetId: 'Select a member to transfer ownership to.' });
      return;
    }
    setFieldErrors({});
    await handleTransferOwnershipTo(transferTargetId);
  };

  const handleLeaveOrg = async () => {
    setLeavingOrg(true);
    setActionError(null);
    try {
      await leaveOrganization(manageOrg.slug);
      navigate('/creator/orgs', { replace: true });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to leave organization');
      setLeavingOrg(false);
    }
  };

  const handleDeleteOrg = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (deleteConfirmName.trim() !== manageOrg.name) {
      setFieldErrors({ deleteConfirmName: 'Confirmation organization name does not match.' });
      return;
    }
    setFieldErrors({});
    setDeletingOrg(true);
    try {
      await deleteOrganization(manageOrg.slug);
      navigate('/creator/orgs', { replace: true });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete organization');
      setDeletingOrg(false);
    }
  };

  const navItems: Array<{
    id: OrganizationSettingsSection;
    label: string;
    to: string;
    icon: typeof Building2;
  }> = [
    {
      id: 'profile',
      label: 'Profile',
      to: `/org/${manageOrg.slug}/settings`,
      icon: Building2,
    },
    {
      id: 'members',
      label: 'Members',
      to: `/org/${manageOrg.slug}/settings/members`,
      icon: Users,
    },
    {
      id: 'projects',
      label: 'Projects',
      to: `/org/${manageOrg.slug}/settings/projects`,
      icon: FolderKanban,
    },
    {
      id: 'analytics',
      label: 'Analytics',
      to: `/org/${manageOrg.slug}/settings/analytics`,
      icon: BarChart3,
    },
  ];

  const transferableMembers = manageOrg.members.filter((m) => !m.is_owner);
  const transferOptions: SelectOption<string>[] = transferableMembers.map((m) => ({
    value: m.user_id,
    label: m.username,
    description: m.role_title,
    avatarName: m.username,
    avatarUrl: m.avatar_url,
  }));

  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="h-fit space-y-3">
        <Link
          to="/creator/orgs"
          className="mc-btn w-full justify-start! px-3.5 py-2 text-sm font-bold text-muted hover:text-main"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Back to Organizations</span>
        </Link>

        <aside className="mc-panel p-4 space-y-4" aria-label="Organization Navigation">
        <div className="flex items-center gap-3 border-b-2 border-border pb-3">
          <AvatarChip name={manageOrg.name} avatarUrl={manageOrg.avatar_url} size={38} />
          <div className="min-w-0">
            <div className="truncate text-base font-black text-main">{manageOrg.name}</div>
          </div>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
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

      <section className="mc-panel min-w-0 p-6 space-y-6">
        {message && (
          <div
            role="status"
            className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
          >
            {message}
          </div>
        )}
        {actionError && (
          <div
            role="alert"
            className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
          >
            {actionError}
          </div>
        )}

        {/* PROFILE SECTION */}
        {section === 'profile' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
              <div>
                <h1 className="text-2xl font-black text-main">Profile Settings</h1>
                <p className="mt-1 text-base text-muted">
                  Customize your organization avatar, name, and bio.
                </p>
              </div>
              <Link
                to={`/org/${manageOrg.slug}`}
                className="mc-btn px-3.5 py-2 text-sm font-bold text-accent"
              >
                View Public Profile ↗
              </Link>
            </div>

            <div className="space-y-2">
              <div className="block font-mono text-base font-bold text-muted">
                Organization Avatar
              </div>
              <div className="mc-panel-muted flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  {manageOrg.avatar_url ? (
                    <img
                      src={manageOrg.avatar_url}
                      alt={manageOrg.name}
                      className="mc-slot h-20 w-20 shrink-0 object-cover"
                    />
                  ) : (
                    <div className="mc-slot flex h-20 w-20 shrink-0 items-center justify-center font-mono text-2xl font-black text-accent">
                      {initials}
                    </div>
                  )}
                </div>

                {isOwner && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      aria-label="Upload organization avatar"
                      onChange={(e) => void handleAvatarSelected(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => fileInputRef.current?.click()}
                      className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold disabled:opacity-60"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>{uploadingAvatar ? 'Uploading...' : 'Upload Image'}</span>
                    </button>
                    {manageOrg.avatar_url && (
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => void handleRemoveAvatar()}
                        className="mc-btn-danger cursor-pointer px-3.5 py-2 text-sm font-bold disabled:opacity-60"
                      >
                        <Trash2 className="h-4 w-4 shrink-0" />
                        <span>Remove Image</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {isOwner ? (
              <>
                <form noValidate onSubmit={(e) => void handleSaveOrg(e)} className="space-y-4">
                  <div>
                    <label
                      className="block font-mono text-base font-bold text-muted"
                      htmlFor="edit-org-name"
                    >
                      Organization Name
                    </label>
                    <input
                      id="edit-org-name"
                      type="text"
                      disabled={isNameLocked}
                      aria-invalid={Boolean(fieldErrors.name)}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearFieldError('name');
                      }}
                      className={`mc-input mt-1 w-full px-3 py-2 text-base disabled:cursor-not-allowed disabled:opacity-60 ${fieldInvalidClass(Boolean(fieldErrors.name))}`}
                    />
                    <FieldError message={fieldErrors.name} />
                    <p className="mt-1.5 text-sm text-muted">
                      {isNameLocked && nextNameChangeAt
                        ? `Organization name can only be changed once every 90 days. Next change available on ${nextNameChangeAt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })} (in ${remainingDays} day${remainingDays === 1 ? '' : 's'}).`
                        : 'Organization name can be changed once every 90 days.'}
                    </p>
                  </div>

                  <div>
                    <label
                      className="block font-mono text-base font-bold text-muted"
                      htmlFor="edit-org-bio"
                    >
                      Bio
                    </label>
                    <textarea
                      id="edit-org-bio"
                      rows={4}
                      aria-invalid={Boolean(fieldErrors.bio)}
                      value={bio}
                      onChange={(e) => {
                        setBio(e.target.value);
                        clearFieldError('bio');
                      }}
                      placeholder="Enter a short bio for your organization"
                      className={`mc-input mt-1 w-full px-3 py-2 text-base placeholder:text-muted/60 ${fieldInvalidClass(Boolean(fieldErrors.bio))}`}
                    />
                    <FieldError message={fieldErrors.bio} />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingOrg}
                      className="mc-btn-accent cursor-pointer px-5 py-2.5 text-base font-bold disabled:opacity-60"
                    >
                      <Save className="h-4 w-4 shrink-0" />
                      <span>{savingOrg ? 'Saving...' : 'Save Profile'}</span>
                    </button>
                  </div>
                </form>

                {/* Transfer Ownership */}
                <div className="border-2 border-status-err/50 bg-status-err/5 p-5 space-y-4">
                  <div className="flex items-center gap-2.5 text-status-err">
                    <ArrowRightLeft className="h-5 w-5 shrink-0" />
                    <h2 className="text-lg font-extrabold">Transfer Ownership</h2>
                  </div>
                  <p className="text-base text-muted">
                    Transfer primary ownership of this organization to another existing member. You
                    will become a regular member.
                  </p>

                  {transferOptions.length === 0 ? (
                    <div className="mc-slot p-3 text-base text-muted">
                      Add at least one member in the Members tab before transferring ownership.
                    </div>
                  ) : (
                    <form
                      noValidate
                      onSubmit={(e) => void handleTransferSubmit(e)}
                      className="flex flex-col gap-3 sm:flex-row sm:items-start"
                    >
                      <div className="flex-1">
                        <SelectInput
                          id="org-transfer-target"
                          ariaLabel="New organization owner"
                          searchable
                          searchPlaceholder="Search member..."
                          placeholder="Select new owner"
                          value={transferTargetId}
                          hasError={Boolean(fieldErrors.transferTargetId)}
                          options={transferOptions}
                          onChange={(val) => {
                            setTransferTargetId(val);
                            clearFieldError('transferTargetId');
                          }}
                        />
                        <FieldError message={fieldErrors.transferTargetId} />
                      </div>
                      <button
                        type="submit"
                        disabled={transferring}
                        className="mc-btn-danger shrink-0 cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                      >
                        <ArrowRightLeft className="h-4 w-4 shrink-0" />
                        <span>{transferring ? 'Transferring...' : 'Transfer Ownership'}</span>
                      </button>
                    </form>
                  )}
                </div>

                {/* Delete Organization */}
                <div className="border-2 border-status-err/50 bg-status-err/5 p-5 space-y-4">
                  <div className="flex items-center gap-2.5 text-status-err">
                    <AlertTriangle className="h-5 w-5 shrink-0" />
                    <h2 className="text-lg font-extrabold">Delete Organization</h2>
                  </div>
                  <p className="text-base text-muted">
                    Permanently delete this organization. All projects owned by this organization
                    must be deleted first.
                  </p>

                  {!confirmDeleteOpen ? (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold"
                      >
                        <Trash2 className="h-4 w-4 shrink-0" />
                        <span>Delete Organization</span>
                      </button>
                    </div>
                  ) : (
                    <form
                      noValidate
                      onSubmit={(e) => void handleDeleteOrg(e)}
                      className="space-y-4"
                    >
                      <div>
                        <label
                          className="block font-mono text-base font-bold text-muted"
                          htmlFor="del-org-confirm"
                        >
                          Type <span className="text-main">{manageOrg.name}</span> to confirm
                        </label>
                        <input
                          id="del-org-confirm"
                          type="text"
                          aria-invalid={Boolean(fieldErrors.deleteConfirmName)}
                          value={deleteConfirmName}
                          onChange={(e) => {
                            setDeleteConfirmName(e.target.value);
                            clearFieldError('deleteConfirmName');
                          }}
                          placeholder={manageOrg.name}
                          className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.deleteConfirmName))}`}
                        />
                        <FieldError message={fieldErrors.deleteConfirmName} />
                      </div>
                      <div className="flex flex-wrap justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteOpen(false);
                            setDeleteConfirmName('');
                            clearFieldError('deleteConfirmName');
                          }}
                          className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-muted"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={deletingOrg}
                          className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                        >
                          <Trash2 className="h-4 w-4 shrink-0" />
                          <span>
                            {deletingOrg ? 'Deleting...' : 'Confirm Delete Organization'}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="space-y-4">
                  <div>
                    <div className="block font-mono text-base font-bold text-muted">
                      Organization Name
                    </div>
                    <div className="mc-input mt-1 w-full px-3 py-2 text-base opacity-75">
                      {manageOrg.name}
                    </div>
                  </div>
                  <div>
                    <div className="block font-mono text-base font-bold text-muted">Bio</div>
                    <div className="mc-input mt-1 min-h-[88px] w-full px-3 py-2 text-base text-muted">
                      {manageOrg.bio.trim().length > 0
                        ? manageOrg.bio
                        : 'This organization has not added a bio yet.'}
                    </div>
                  </div>
                </div>

                {/* Non-owner Member Leave Organization */}
                <div className="border-2 border-status-err/50 bg-status-err/5 p-5 space-y-4">
                  <div className="flex items-center gap-2.5 text-status-err">
                    <LogOut className="h-5 w-5 shrink-0" />
                    <h2 className="text-lg font-extrabold">Leave Organization</h2>
                  </div>
                  <p className="text-base text-muted">
                    Remove yourself from {manageOrg.name}. You will lose access to internal projects
                    and analytics unless re-invited by the owner.
                  </p>

                  {!confirmLeaveOpen ? (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveOpen(true)}
                        className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>Leave Organization</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveOpen(false)}
                        className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={leavingOrg}
                        onClick={() => void handleLeaveOrg()}
                        className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>{leavingOrg ? 'Leaving...' : 'Confirm Leave Organization'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* MEMBERS SECTION */}
        {section === 'members' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
              <div>
                <h1 className="text-2xl font-black text-main">Members</h1>
                <p className="mt-1 text-base text-muted">
                  Inspect team roles, project permissions, and monetization revenue split weights.
                </p>
              </div>
              <span className="mc-slot px-3 py-1 font-mono text-xs font-bold text-logo-secondary">
                {manageOrg.members.length} MEMBERS
              </span>
            </div>

            {isOwner && (
              <form
                noValidate
                onSubmit={(e) => void handleAddMember(e)}
                className="mc-panel-muted space-y-4 p-5"
              >
                <h2 className="text-lg font-extrabold text-main">Add Member</h2>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      className="block font-mono text-sm font-bold text-muted"
                      htmlFor="org-invite-username"
                    >
                      Username
                    </label>
                    <input
                      id="org-invite-username"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.inviteUsername)}
                      value={inviteUsername}
                      onChange={(e) => {
                        setInviteUsername(e.target.value);
                        clearFieldError('inviteUsername');
                      }}
                      placeholder="Enter username"
                      className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.inviteUsername))}`}
                    />
                    <FieldError message={fieldErrors.inviteUsername} />
                  </div>

                  <div>
                    <label
                      className="block font-mono text-sm font-bold text-muted"
                      htmlFor="org-invite-role"
                    >
                      Display Role
                    </label>
                    <input
                      id="org-invite-role"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.inviteRoleTitle)}
                      value={inviteRoleTitle}
                      onChange={(e) => {
                        setInviteRoleTitle(e.target.value);
                        clearFieldError('inviteRoleTitle');
                      }}
                      placeholder="Enter role title"
                      className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.inviteRoleTitle))}`}
                    />
                    <FieldError message={fieldErrors.inviteRoleTitle} />
                  </div>

                  <div>
                    <label
                      className="block font-mono text-sm font-bold text-muted"
                      htmlFor="org-invite-weight"
                    >
                      Monetization Weight
                    </label>
                    <input
                      id="org-invite-weight"
                      type="number"
                      min={0}
                      max={100000}
                      aria-invalid={Boolean(fieldErrors.inviteWeight)}
                      value={inviteWeight}
                      onChange={(e) => {
                        setInviteWeight(e.target.value);
                        clearFieldError('inviteWeight');
                      }}
                      className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.inviteWeight))}`}
                    />
                    <FieldError message={fieldErrors.inviteWeight} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CheckboxInput
                    id="org-invite-perm"
                    checked={inviteCanManage}
                    onChange={setInviteCanManage}
                    label="Allow creating and managing organization projects"
                  />

                  <button
                    type="submit"
                    disabled={addingMember}
                    className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>{addingMember ? 'Adding...' : 'Add Member'}</span>
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {manageOrg.members.map((m) => (
                <MemberAccordionRow
                  key={m.user_id}
                  member={m}
                  isSelf={user?.id === m.user_id}
                  viewerIsOwner={isOwner}
                  totalWeight={manageOrg.total_monetization_weight}
                  onSaveMember={isOwner ? handleSaveMember : undefined}
                  onRemoveMember={isOwner ? handleRemoveMember : undefined}
                  onTransferOwnership={isOwner ? handleTransferOwnershipTo : undefined}
                  onLeaveOrg={!isOwner ? handleLeaveOrg : undefined}
                />
              ))}
            </div>
          </div>
        )}

        {/* PROJECTS SECTION */}
        {section === 'projects' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
              <div>
                <h1 className="text-2xl font-black text-main">Projects</h1>
                <p className="mt-1 text-base text-muted">
                  All projects owned by this organization.
                </p>
              </div>

              {manageOrg.my_can_manage_projects && (
                <Link
                  to="/creator/projects"
                  className="mc-btn-accent px-4 py-2 text-sm font-bold"
                >
                  <span>Creator</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              )}
            </div>

            {manageOrg.projects.length === 0 ? (
              <div className="mc-slot p-8 text-center space-y-2">
                <p className="text-base font-bold text-main">No projects yet</p>
                <p className="text-base text-muted">
                  Projects created under {manageOrg.name} will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {manageOrg.projects.map((proj) => {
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
                    <div
                      key={proj.id}
                      className="mc-panel-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="mc-slot flex h-11 w-11 shrink-0 items-center justify-center font-mono text-sm font-black text-accent uppercase">
                          {proj.name.slice(0, 2)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <Link
                              to={`/${proj.project_type}/${proj.slug}`}
                              className="text-lg font-extrabold text-main hover:text-accent"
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
                            <span className="font-mono">
                              {proj.total_downloads.toLocaleString()} downloads
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {proj.can_edit && (
                          <Link
                            to={`/${proj.project_type}/${proj.slug}/settings`}
                            className="mc-btn px-3.5 py-2 text-sm font-bold text-accent"
                          >
                            <span>Manage</span>
                            <ArrowRight className="h-5 w-5 shrink-0" />
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ANALYTICS SECTION */}
        {section === 'analytics' && (
          <div className="space-y-6">
            <div className="border-b-2 border-border pb-4">
              <h1 className="text-2xl font-black text-main">Analytics</h1>
              <p className="mt-1 text-base text-muted">
                Deduplicated views, downloads, and monetization split weights across {manageOrg.name}.
              </p>
            </div>

            <AnalyticsDashboardView
              data={orgAnalytics}
              loading={orgAnalyticsLoading}
              error={orgAnalyticsError}
              days={orgAnalyticsDays}
              onDaysChange={setOrgAnalyticsDays}
            />

            <div className="mc-panel-muted p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-main">Monetization Split Weights</h2>
                <span className="font-mono text-xs text-muted">
                  Total Weight: {manageOrg.total_monetization_weight.toLocaleString()}
                </span>
              </div>
              <div className="space-y-2.5">
                {manageOrg.members.map((m) => (
                  <div
                    key={m.user_id}
                    className="mc-slot flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarChip name={m.username} avatarUrl={m.avatar_url} size={26} />
                      <span className="truncate font-mono text-sm font-bold text-main">
                        @{m.username}
                      </span>
                      <span className="font-mono text-xs text-muted">{m.role_title}</span>
                    </div>
                    <span className="font-mono text-sm font-bold text-accent shrink-0">
                      {m.monetization_weight} (
                      {formatWeightShare(m.monetization_weight, manageOrg.total_monetization_weight)}
                      )
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
