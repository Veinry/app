import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CategoryInfo,
  ModerationLogItem,
  ModerationLogsResponse,
  ModerationOverviewResponse,
  ModerationProjectItem,
  ModerationProjectsResponse,
  ModerationUserItem,
  ModerationUsersResponse,
  ProjectDetail,
  ProjectType,
  ProjectVisibility,
  ReviewDecision,
  UserRole,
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
import { MarkdownView } from '../components/MarkdownView';
import { Skin3DViewer } from '../components/Skin3DViewer';
import { StatusBadge } from '../components/StatusBadge';
import { DISCOVER_CATEGORIES, getDiscoverCategory } from '../constants/discover';
import { Link } from '../router/Router';

export type ModerationSection = 'overview' | 'projects' | 'categories' | 'users' | 'logs';

const MODERATION_NAV: Array<{
  id: ModerationSection;
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', to: '/moderation', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', to: '/moderation/projects', icon: FolderKanban },
  { id: 'categories', label: 'Categories', to: '/moderation/categories', icon: Tag },
  { id: 'users', label: 'Users', to: '/moderation/users', icon: Users },
  { id: 'logs', label: 'Audit Logs', to: '/moderation/logs', icon: ClipboardList },
];

const PROJECT_STATUS_FILTER_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'under_review', label: 'Under review' },
  { value: 'published', label: 'Published' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'taken_down', label: 'Taken down' },
  { value: 'draft', label: 'Draft' },
  { value: 'all', label: 'All statuses' },
];

const PROJECT_TYPE_FILTER_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'all', label: 'All project types' },
  ...DISCOVER_CATEGORIES.map((cat) => ({
    value: cat.slug,
    label: cat.label,
  })),
];

const VISIBILITY_OPTIONS: readonly SelectOption<ProjectVisibility>[] = [
  { value: 'public', label: 'Public', description: 'Listed in Discover when published' },
  { value: 'unlisted', label: 'Unlisted', description: 'Accessible via direct link only' },
  { value: 'private', label: 'Private', description: 'Visible to owner and invited users' },
];

const CATEGORY_TYPE_OPTIONS: readonly SelectOption<string>[] = DISCOVER_CATEGORIES.map((cat) => ({
  value: cat.slug,
  label: cat.label,
  description: cat.ext,
}));

const USER_FILTER_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'all', label: 'All users' },
  { value: 'moderators', label: 'Moderators' },
  { value: 'suspended', label: 'Suspended' },
];

const LOG_ACTION_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'All actions' },
  { value: 'project_approved', label: 'Project Approved' },
  { value: 'project_rejected', label: 'Project Rejected' },
  { value: 'project_unpublished', label: 'Project Unpublished' },
  { value: 'project_taken_down', label: 'Project Taken Down' },
  { value: 'project_reinstated', label: 'Project Reinstated' },
  { value: 'project_returned_to_draft', label: 'Returned to Draft' },
  { value: 'project_metadata_updated', label: 'Project Metadata Updated' },
  { value: 'project_version_removed', label: 'Version Removed' },
  { value: 'project_gallery_removed', label: 'Gallery Image Removed' },
  { value: 'project_deleted', label: 'Project Deleted' },
  { value: 'category_created', label: 'Category Created' },
  { value: 'category_updated', label: 'Category Updated' },
  { value: 'category_deleted', label: 'Category Deleted' },
  { value: 'user_suspended', label: 'User Suspended' },
  { value: 'user_unsuspended', label: 'User Unsuspended' },
  { value: 'user_role_updated', label: 'User Role Updated' },
];

const LOG_TARGET_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'All targets' },
  { value: 'project', label: 'Projects' },
  { value: 'category', label: 'Categories' },
  { value: 'user', label: 'Users' },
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

function formatRelativeShort(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSeconds < 60) return 'just now';
  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function slugifyName(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40);
}

function projectStatusTone(status: ModerationProjectItem['status']): 'ok' | 'degraded' | 'down' {
  if (status === 'published') return 'ok';
  if (status === 'rejected' || status === 'taken_down') return 'down';
  return 'degraded';
}

function actionLabel(action: string): string {
  switch (action) {
    case 'project_approved':
      return 'Project Approved';
    case 'project_rejected':
      return 'Project Rejected';
    case 'project_unpublished':
      return 'Project Unpublished';
    case 'project_taken_down':
      return 'Project Taken Down';
    case 'project_reinstated':
      return 'Project Reinstated';
    case 'project_returned_to_draft':
      return 'Returned to Draft';
    case 'project_metadata_updated':
      return 'Metadata Updated';
    case 'project_version_removed':
      return 'Version Removed';
    case 'project_gallery_removed':
      return 'Gallery Removed';
    case 'project_deleted':
      return 'Project Deleted';
    case 'category_created':
      return 'Category Created';
    case 'category_updated':
      return 'Category Updated';
    case 'category_deleted':
      return 'Category Deleted';
    case 'user_suspended':
      return 'User Suspended';
    case 'user_unsuspended':
      return 'User Unsuspended';
    case 'user_role_updated':
      return 'Role Updated';
    default:
      return action.replace(/_/g, ' ');
  }
}

function actionBadgeTone(action: string): 'ok' | 'degraded' | 'down' {
  if (
    action.includes('approved') ||
    action.includes('unsuspended') ||
    action.includes('created') ||
    action.includes('reinstated')
  ) {
    return 'ok';
  }
  if (
    action.includes('rejected') ||
    action.includes('unpublished') ||
    action.includes('taken_down') ||
    action.includes('suspended') ||
    action.includes('deleted') ||
    action.includes('removed')
  ) {
    return 'down';
  }
  return 'degraded';
}

function TargetTypeBadge({ targetType }: { targetType: string }) {
  const Icon =
    targetType === 'project' ? FolderKanban : targetType === 'category' ? Tag : Users;
  return (
    <span className="mc-slot inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted uppercase">
      <Icon className="h-3 w-3 shrink-0 text-accent" />
      <span>{targetType}</span>
    </span>
  );
}

function AuditLogDrawer({
  log,
  onClose,
}: {
  log: ModerationLogItem;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="mc-modal-backdrop-in fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Audit Log Details"
        onClick={(e) => e.stopPropagation()}
        className="mc-panel mc-drawer-panel-in flex h-full w-full max-w-md flex-col overflow-hidden rounded-none! border-y-0! border-r-0! p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-border pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardList className="h-5 w-5 shrink-0 text-accent" />
            <h2 className="truncate text-xl font-black text-main">Audit Log Details</h2>
          </div>
          <button
            type="button"
            aria-label="Close audit log drawer"
            onClick={onClose}
            className="cursor-pointer rounded-xs border-2 border-transparent p-1 text-muted hover:border-border hover:text-main"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
          <div className="mc-panel-muted p-4 space-y-2.5">
            <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Action
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={actionBadgeTone(log.action)} label={actionLabel(log.action)} />
              <span className="font-mono text-xs text-muted">{log.action}</span>
            </div>
          </div>

          <div className="mc-panel-muted p-4 space-y-3">
            <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Target
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TargetTypeBadge targetType={log.target_type} />
              <span className="text-base font-extrabold text-main">{log.target_label}</span>
            </div>
            <div className="space-y-1 border-t border-border pt-2.5">
              <div className="font-mono text-[11px] text-muted uppercase">Target ID</div>
              <div className="break-all font-mono text-xs text-main">{log.target_id}</div>
            </div>
          </div>

          <div className="mc-panel-muted p-4 space-y-2.5">
            <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Reason / Note
            </div>
            <p className="whitespace-pre-wrap text-base leading-relaxed text-main">
              {log.reason.trim() ? log.reason : 'No reason recorded.'}
            </p>
          </div>

          <div className="mc-panel-muted p-4 space-y-3">
            <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Moderator &amp; Timestamp
            </div>
            <div className="flex items-center justify-between gap-3">
              {log.moderator_username ? (
                <Link
                  to={`/user/${log.moderator_username}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-2 font-mono text-sm font-bold text-main transition hover:text-accent"
                >
                  <AvatarChip
                    name={log.moderator_username}
                    avatarUrl={log.moderator_avatar_url}
                    size={26}
                  />
                  <span>@{log.moderator_username}</span>
                </Link>
              ) : (
                <span className="font-mono text-sm text-muted">system</span>
              )}
              <span className="font-mono text-xs text-muted">
                {formatRelativeShort(log.created_at)}
              </span>
            </div>
            <div className="border-t border-border pt-2.5 font-mono text-xs text-muted">
              Recorded: {formatDateTime(log.created_at)}
            </div>
            <div className="font-mono text-[11px] text-muted break-all">
              Log ID: {log.id}
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t-2 border-border pt-3">
          <button
            type="button"
            onClick={onClose}
            className="mc-btn cursor-pointer px-4 py-2 text-sm font-bold text-main"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
}

function AuditLogList({ logs }: { logs: ModerationLogItem[] }) {
  const [selectedLog, setSelectedLog] = useState<ModerationLogItem | null>(null);

  return (
    <>
      <div className="mc-panel-muted overflow-hidden divide-y divide-border">
        {logs.map((log) => (
          <button
            key={log.id}
            type="button"
            onClick={() => setSelectedLog(log)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-surface/50"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <StatusBadge status={actionBadgeTone(log.action)} label={actionLabel(log.action)} />
              <span className="truncate text-sm font-bold text-main">{log.target_label}</span>
            </div>

            <div className="flex shrink-0 items-center gap-3 text-xs text-muted">
              <span className="hidden font-mono sm:inline">
                {log.moderator_username ? `@${log.moderator_username}` : 'system'}
              </span>
              <span className="font-mono">{formatRelativeShort(log.created_at)}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
            </div>
          </button>
        ))}
      </div>

      {selectedLog && (
        <AuditLogDrawer log={selectedLog} onClose={() => setSelectedLog(null)} />
      )}
    </>
  );
}

function OverviewPanel() {
  const { getModerationOverview } = useAuth();
  const [overview, setOverview] = useState<ModerationOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getModerationOverview()
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load moderation overview');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getModerationOverview]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Moderation Overview"
        description="Monitor review queues, takedowns, category taxonomy, user accounts, and recent moderation activity."
        action={
          <Link to="/moderation/projects" className="mc-btn-accent px-4 py-2 text-base font-bold">
            <FolderKanban className="h-4 w-4 shrink-0" />
            <span>Manage Projects</span>
          </Link>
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="mc-panel-muted h-24 animate-pulse p-4" />
          ))}
        </div>
      ) : overview ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/moderation/projects"
              className="mc-panel-muted p-4 transition hover:border-accent/60"
            >
              <div className="font-mono text-xs font-bold text-muted uppercase">Pending Reviews</div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-3xl font-black text-status-exp">
                  {overview.pending_reviews}
                </span>
                <span className="text-xs font-bold text-accent">Inspect →</span>
              </div>
            </Link>

            <div className="mc-panel-muted p-4">
              <div className="font-mono text-xs font-bold text-muted uppercase">
                Published Projects
              </div>
              <div className="mt-2 text-3xl font-black text-status-ok">
                {overview.published_projects}
              </div>
            </div>

            <div className="mc-panel-muted p-4">
              <div className="font-mono text-xs font-bold text-muted uppercase">
                Rejected Projects
              </div>
              <div className="mt-2 text-3xl font-black text-status-err">
                {overview.rejected_projects}
              </div>
            </div>

            <div className="mc-panel-muted p-4">
              <div className="font-mono text-xs font-bold text-muted uppercase">Taken Down</div>
              <div className="mt-2 text-3xl font-black text-status-err">
                {overview.taken_down_projects}
              </div>
            </div>

            <Link
              to="/moderation/categories"
              className="mc-panel-muted p-4 transition hover:border-accent/60"
            >
              <div className="font-mono text-xs font-bold text-muted uppercase">Categories</div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-3xl font-black text-main">{overview.total_categories}</span>
                <span className="text-xs font-bold text-accent">Manage →</span>
              </div>
            </Link>

            <Link
              to="/moderation/users"
              className="mc-panel-muted p-4 transition hover:border-accent/60"
            >
              <div className="font-mono text-xs font-bold text-muted uppercase">Total Users</div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-3xl font-black text-main">{overview.total_users}</span>
                <span className="text-xs font-bold text-accent">Directory →</span>
              </div>
            </Link>

            <div className="mc-panel-muted p-4">
              <div className="font-mono text-xs font-bold text-muted uppercase">
                Suspended Users
              </div>
              <div className="mt-2 text-3xl font-black text-status-err">
                {overview.suspended_users}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-main">Recent Moderation Activity</h2>
              <Link to="/moderation/logs" className="text-sm font-bold text-accent hover:underline">
                View All Logs →
              </Link>
            </div>
            {overview.recent_logs.length === 0 ? (
              <div className="mc-panel-muted p-5 text-base text-muted">
                No moderation actions recorded yet.
              </div>
            ) : (
              <AuditLogList logs={overview.recent_logs} />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function ReviewInspectorModal({
  projectId,
  onClose,
  onReviewed,
  onDeleted,
}: {
  projectId: string;
  onClose: () => void;
  onReviewed: (updated: ProjectDetail, notice?: string) => void;
  onDeleted: (projectName: string) => void;
}) {
  const {
    getModerationProjectDetail,
    reviewModerationProject,
    updateModerationProject,
    deleteModerationProject,
    removeModerationProjectVersion,
    removeModerationProjectGalleryImage,
    listCategories,
  } = useAuth();

  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [availableCategories, setAvailableCategories] = useState<CategoryInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [editVisibility, setEditVisibility] = useState<ProjectVisibility>('public');
  const [editCategories, setEditCategories] = useState<string[]>([]);
  const [metaNote, setMetaNote] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const [removingTarget, setRemovingTarget] = useState<{
    kind: 'version' | 'gallery';
    id: string;
    label: string;
  } | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removeReasonError, setRemoveReasonError] = useState<string | null>(null);
  const [removingArtifact, setRemovingArtifact] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteReasonError, setDeleteReasonError] = useState<string | null>(null);
  const [deletingProject, setDeletingProject] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getModerationProjectDetail(projectId)
      .then(async (proj) => {
        if (!active) return;
        setDetail(proj);
        setReason(proj.rejection_reason ?? '');
        setEditVisibility(proj.visibility);
        setEditCategories(proj.categories);
        try {
          const cats = await listCategories(proj.project_type);
          if (active) setAvailableCategories(cats);
        } catch {
          // Non-fatal if category list fails in mocked environments
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load project details');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getModerationProjectDetail, listCategories, projectId]);

  const syncUpdatedDetail = (updated: ProjectDetail, msg: string) => {
    setDetail(updated);
    setEditVisibility(updated.visibility);
    setEditCategories(updated.categories);
    setReason(updated.rejection_reason ?? '');
    setLocalNotice(msg);
  };

  const handleDecision = async (decision: ReviewDecision, requireReason: boolean) => {
    if (!detail) return;
    setError(null);
    setLocalNotice(null);
    if (requireReason) {
      const errMsg = validateRequiredLength(reason, 'Moderation reason', 5, 1000);
      if (errMsg) {
        setReasonError(errMsg);
        return;
      }
    }
    setReasonError(null);
    setSubmitting(true);
    try {
      const updated = await reviewModerationProject(detail.id, {
        decision,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      onReviewed(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit moderation decision');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveMetadata = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    setLocalNotice(null);
    setSavingMeta(true);
    try {
      const updated = await updateModerationProject(detail.id, {
        visibility: editVisibility,
        categories: editCategories,
        ...(metaNote.trim() ? { reason: metaNote.trim() } : {}),
      });
      setMetaNote('');
      syncUpdatedDetail(updated, 'Updated project visibility and categories.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update project metadata');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleRemoveArtifact = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !removingTarget) return;
    setError(null);
    setLocalNotice(null);
    const errMsg = validateRequiredLength(removeReason, 'Removal reason', 5, 500);
    if (errMsg) {
      setRemoveReasonError(errMsg);
      return;
    }
    setRemoveReasonError(null);
    setRemovingArtifact(true);
    try {
      const updated =
        removingTarget.kind === 'version'
          ? await removeModerationProjectVersion(detail.id, removingTarget.id, {
              reason: removeReason.trim(),
            })
          : await removeModerationProjectGalleryImage(detail.id, removingTarget.id, {
              reason: removeReason.trim(),
            });
      const label = removingTarget.label;
      setRemovingTarget(null);
      setRemoveReason('');
      syncUpdatedDetail(updated, `Removed "${label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove artifact');
    } finally {
      setRemovingArtifact(false);
    }
  };

  const handleDeleteProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    const errMsg = validateRequiredLength(deleteReason, 'Deletion reason', 5, 500);
    if (errMsg) {
      setDeleteReasonError(errMsg);
      return;
    }
    setDeleteReasonError(null);
    setDeletingProject(true);
    try {
      await deleteModerationProject(detail.id, { reason: deleteReason.trim() });
      onDeleted(detail.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project');
      setDeletingProject(false);
    }
  };

  const primarySkinUrl =
    detail?.project_type === 'skins' ? (detail.versions[0]?.file_url ?? null) : null;

  const categoryOptions: SelectOption<string>[] = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of availableCategories) map.set(c.slug, c.name);
    for (const slug of editCategories) {
      if (!map.has(slug)) map.set(slug, slug);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [availableCategories, editCategories]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project Review Inspector"
      onClick={onClose}
      className="mc-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mc-panel mc-modal-panel-in flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-border px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-5 w-5 shrink-0 text-accent" />
            <h2 className="truncate text-xl font-black text-main">
              {detail ? `Manage & Review: ${detail.name}` : 'Loading Project Inspector...'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="cursor-pointer rounded-xs border-2 border-transparent p-1 text-muted hover:border-border hover:text-main"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {localNotice && (
            <div
              role="status"
              className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
            >
              {localNotice}
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center font-mono text-sm text-muted">
              Loading project moderation details...
            </div>
          ) : detail ? (
            <>
              <div className="mc-panel-muted flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4 min-w-0">
                  {detail.icon_url ? (
                    <img
                      src={detail.icon_url}
                      alt={detail.name}
                      className="mc-slot h-16 w-16 shrink-0 object-cover"
                    />
                  ) : (
                    <div className="mc-slot flex h-16 w-16 shrink-0 items-center justify-center font-mono text-xl font-black text-accent uppercase">
                      {detail.name.slice(0, 2)}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xl font-black text-main">{detail.name}</span>
                      <StatusBadge
                        status={projectStatusTone(detail.status)}
                        label={detail.status.replace('_', ' ')}
                      />
                      <span className="mc-slot px-2 py-0.5 font-mono text-[11px] font-bold text-accent uppercase">
                        {getDiscoverCategory(detail.project_type)?.label ?? detail.project_type}
                      </span>
                      <span className="mc-slot px-2 py-0.5 font-mono text-[11px] font-bold text-muted uppercase">
                        {detail.visibility}
                      </span>
                    </div>
                    <p className="text-base text-muted">{detail.summary}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-main">
                        <AvatarChip
                          name={detail.owner.name}
                          avatarUrl={detail.owner.avatar_url}
                          size={18}
                        />
                        {detail.owner.owner_type === 'organization'
                          ? detail.owner.name
                          : `@${detail.owner.slug}`}
                      </span>
                      <span>•</span>
                      <span className="font-mono">
                        /{detail.project_type}/{detail.slug}
                      </span>
                      {detail.license_id && (
                        <>
                          <span>•</span>
                          <span className="font-mono">License: {detail.license_id}</span>
                        </>
                      )}
                    </div>
                    {detail.categories.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {detail.categories.map((cat) => (
                          <span
                            key={cat}
                            className="mc-slot px-2 py-0.5 font-mono text-[11px] text-main"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <Link
                  to={`/${detail.project_type}/${detail.slug}`}
                  className="mc-btn shrink-0 px-3 py-1.5 text-sm font-bold text-accent"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  <span>Full Page</span>
                </Link>
              </div>

              {detail.project_type === 'skins' && primarySkinUrl && (
                <div className="mc-panel-muted p-4 space-y-2">
                  <div className="font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                    3D Skin Preview
                  </div>
                  <Skin3DViewer skinUrl={primarySkinUrl} alt={detail.name} height={280} />
                </div>
              )}

              {detail.project_type !== 'skins' && detail.description.trim() && (
                <div className="mc-panel-muted p-4 space-y-2">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                    <FileText className="h-3.5 w-3.5" />
                    <span>Description</span>
                  </div>
                  <div className="max-h-56 overflow-y-auto pr-1">
                    <MarkdownView content={detail.description} />
                  </div>
                </div>
              )}

              {detail.gallery.length > 0 && (
                <div className="mc-panel-muted p-4 space-y-3">
                  <div className="font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                    Gallery ({detail.gallery.length})
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {detail.gallery.map((img) => (
                      <div
                        key={img.id}
                        className="overflow-hidden rounded-xs border-2 border-border bg-icon-bg"
                      >
                        <a href={img.image_url} target="_blank" rel="noopener noreferrer">
                          <img
                            src={img.image_url}
                            alt={img.caption || detail.name}
                            className="h-28 w-full object-cover"
                          />
                        </a>
                        <div className="flex items-center justify-between gap-2 border-t border-border px-2.5 py-1.5">
                          <span className="truncate text-xs text-muted">
                            {img.caption || 'Screenshot'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRemovingTarget({
                                kind: 'gallery',
                                id: img.id,
                                label: img.caption || 'Gallery image',
                              });
                              setRemoveReason('');
                              setRemoveReasonError(null);
                            }}
                            className="cursor-pointer font-mono text-xs font-bold text-status-err hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mc-panel-muted p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                  <Layers className="h-3.5 w-3.5" />
                  <span>Uploaded Releases / Files ({detail.versions.length})</span>
                </div>
                {detail.versions.length === 0 ? (
                  <p className="text-sm text-muted">No files uploaded.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border bg-sidebar/70 px-3 py-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-main">
                              {ver.version_number}
                            </span>
                            <span className="text-xs text-muted">{ver.file_name}</span>
                            <span className="font-mono text-xs text-muted">
                              ({formatBytes(ver.file_size)})
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                            <span>SHA256: {ver.sha256.slice(0, 16)}…</span>
                            {ver.game_versions.length > 0 && (
                              <span>• Bedrock: {ver.game_versions.join(', ')}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={ver.file_url}
                            download={ver.file_name}
                            className="mc-btn px-3 py-1.5 text-xs font-bold text-accent"
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            <span>Inspect File</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setRemovingTarget({
                                kind: 'version',
                                id: ver.id,
                                label: `${ver.version_number} (${ver.file_name})`,
                              });
                              setRemoveReason('');
                              setRemoveReasonError(null);
                            }}
                            className="mc-btn-danger cursor-pointer px-2.5 py-1.5 text-xs font-bold"
                          >
                            <Trash2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {removingTarget && (
                  <form
                    noValidate
                    onSubmit={(e) => void handleRemoveArtifact(e)}
                    className="mt-3 space-y-2.5 border-t border-border pt-3"
                  >
                    <label
                      htmlFor="mod-artifact-remove-reason"
                      className="block font-mono text-xs font-bold text-status-err uppercase"
                    >
                      Reason for removing {removingTarget.label} (5–500 chars)
                    </label>
                    <input
                      id="mod-artifact-remove-reason"
                      type="text"
                      value={removeReason}
                      onChange={(e) => {
                        setRemoveReason(e.target.value);
                        if (removeReasonError) setRemoveReasonError(null);
                      }}
                      placeholder="e.g. Corrupted archive, unauthorized asset, or policy violation..."
                      className={`mc-input w-full px-3 py-2 text-base ${fieldInvalidClass(
                        Boolean(removeReasonError),
                      )}`}
                    />
                    <FieldError message={removeReasonError} />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRemovingTarget(null)}
                        className="mc-btn px-3 py-1.5 text-sm font-bold text-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={removingArtifact}
                        className="mc-btn-danger cursor-pointer px-3.5 py-1.5 text-sm font-bold disabled:opacity-60"
                      >
                        {removingArtifact ? 'Removing...' : 'Confirm Removal'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Visibility & Categories Override */}
              <form
                noValidate
                onSubmit={(e) => void handleSaveMetadata(e)}
                className="mc-panel-muted p-4 space-y-3"
              >
                <h3 className="text-base font-extrabold text-main">
                  Visibility &amp; Category Override
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor="mod-proj-visibility"
                      className="block font-mono text-xs font-bold text-muted uppercase"
                    >
                      Visibility
                    </label>
                    <div className="mt-1">
                      <SelectInput
                        id="mod-proj-visibility"
                        ariaLabel="Override project visibility"
                        value={editVisibility}
                        options={VISIBILITY_OPTIONS}
                        onChange={setEditVisibility}
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="mod-proj-categories"
                      className="block font-mono text-xs font-bold text-muted uppercase"
                    >
                      Categories
                    </label>
                    <div className="mt-1">
                      <MultiSelectInput
                        id="mod-proj-categories"
                        ariaLabel="Override project categories"
                        values={editCategories}
                        options={categoryOptions}
                        onChange={setEditCategories}
                        searchPlaceholder="Search categories..."
                        placeholder="Select categories"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    aria-label="Metadata override note"
                    value={metaNote}
                    onChange={(e) => setMetaNote(e.target.value)}
                    placeholder="Optional audit note (e.g. Corrected category classification)"
                    className="mc-input flex-1 px-3 py-2 text-base"
                  />
                  <button
                    type="submit"
                    disabled={savingMeta}
                    className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-accent disabled:opacity-60"
                  >
                    <Save className="h-4 w-4 shrink-0" />
                    <span>{savingMeta ? 'Saving...' : 'Apply Metadata'}</span>
                  </button>
                </div>
              </form>

              {/* Status & Review Moderation Actions */}
              <div className="mc-panel-muted space-y-4 border-accent/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-main">
                      Status &amp; Enforcement Actions
                    </h3>
                    <p className="text-sm text-muted">
                      Reject lets the creator fix and resubmit. Takedown locks public access and
                      blocks resubmission until reinstated.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detail.status !== 'published' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDecision('approve', false)}
                        className="mc-btn-accent cursor-pointer px-3.5 py-2 text-sm font-bold disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{submitting ? 'Processing...' : 'Approve & Publish'}</span>
                      </button>
                    )}
                    {detail.status !== 'draft' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDecision('return_to_draft', false)}
                        className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold text-main disabled:opacity-60"
                      >
                        <RotateCcw className="h-4 w-4 shrink-0" />
                        <span>
                          {detail.status === 'taken_down'
                            ? 'Reinstate to Draft'
                            : 'Return to Draft'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="mod-review-reason"
                    className="block font-mono text-base font-bold text-muted"
                  >
                    Moderation Reason / Creator Feedback (5–1000 chars for Reject / Unpublish /
                    Takedown)
                  </label>
                  <textarea
                    id="mod-review-reason"
                    rows={3}
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      if (reasonError) setReasonError(null);
                    }}
                    placeholder="Explain what needs to be fixed or state the policy violation for takedown..."
                    className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(
                      Boolean(reasonError),
                    )}`}
                  />
                  <FieldError message={reasonError} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-muted"
                  >
                    Close
                  </button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {detail.status === 'published' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDecision('unpublish', true)}
                        className="mc-btn cursor-pointer px-4 py-2 text-base font-bold text-status-exp disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4 shrink-0" />
                        <span>Unpublish</span>
                      </button>
                    )}
                    {(detail.status === 'under_review' || detail.status === 'draft') && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDecision('reject', true)}
                        className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4 shrink-0" />
                        <span>Reject Submission</span>
                      </button>
                    )}
                    {detail.status !== 'taken_down' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDecision('takedown', true)}
                        className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                      >
                        <Ban className="h-4 w-4 shrink-0" />
                        <span>Takedown Project</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Danger Zone: Permanent Delete */}
              <div className="border-2 border-status-err/40 bg-status-err/5 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-status-err">
                      Danger Zone • Permanent Removal
                    </h3>
                    <p className="text-sm text-muted">
                      Permanently delete this project and all releases for severe violations
                      (malware, CSAM, spam).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteOpen((prev) => !prev);
                      setDeleteReason('');
                      setDeleteReasonError(null);
                    }}
                    className="mc-btn-danger cursor-pointer px-3.5 py-2 text-sm font-bold"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" />
                    <span>{deleteOpen ? 'Cancel Delete' : 'Delete Project'}</span>
                  </button>
                </div>

                {deleteOpen && (
                  <form
                    noValidate
                    onSubmit={(e) => void handleDeleteProject(e)}
                    className="space-y-3 border-t border-status-err/30 pt-3"
                  >
                    <div>
                      <label
                        htmlFor="mod-delete-project-reason"
                        className="block font-mono text-sm font-bold text-status-err"
                      >
                        Permanent Deletion Reason (5–500 chars)
                      </label>
                      <textarea
                        id="mod-delete-project-reason"
                        rows={2}
                        value={deleteReason}
                        onChange={(e) => {
                          setDeleteReason(e.target.value);
                          if (deleteReasonError) setDeleteReasonError(null);
                        }}
                        placeholder="Document the severe violation justifying permanent deletion..."
                        className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(
                          Boolean(deleteReasonError),
                        )}`}
                      />
                      <FieldError message={deleteReasonError} />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={deletingProject}
                        className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                      >
                        {deletingProject ? 'Deleting...' : 'Confirm Permanent Delete'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ReviewsPanel() {
  const { listModerationProjects } = useAuth();
  const [statusFilter, setStatusFilter] = useState('under_review');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ModerationProjectsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listModerationProjects({
        status: statusFilter,
        projectType: typeFilter === 'all' ? undefined : (typeFilter as ProjectType),
        q: searchQuery.trim() || undefined,
        page,
        perPage: 20,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load moderation projects');
    } finally {
      setLoading(false);
    }
  }, [listModerationProjects, page, searchQuery, statusFilter, typeFilter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Projects"
        description="Inspect submissions, manage live projects, execute takedowns, reinstate drafts, or remove offending releases."
      />

      {notice && (
        <div
          role="status"
          className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_200px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            aria-label="Search review queue"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by project name, slug, or owner..."
            className="mc-input w-full py-2 pl-9 pr-3 text-base"
          />
        </div>

        <SelectInput
          ariaLabel="Filter queue by status"
          value={statusFilter}
          options={PROJECT_STATUS_FILTER_OPTIONS}
          onChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
        />

        <SelectInput
          ariaLabel="Filter queue by project type"
          value={typeFilter}
          options={PROJECT_TYPE_FILTER_OPTIONS}
          onChange={(val) => {
            setTypeFilter(val);
            setPage(1);
          }}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="mc-panel-muted h-24 animate-pulse p-4" />
          ))}
        </div>
      ) : !data || data.projects.length === 0 ? (
        <div className="mc-panel-muted p-6 text-center text-base text-muted">
          No projects match the selected review filter.
        </div>
      ) : (
        <div className="space-y-3">
          {data.projects.map((proj) => (
            <div
              key={proj.id}
              className="mc-panel-muted flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                {proj.icon_url ? (
                  <img
                    src={proj.icon_url}
                    alt={proj.name}
                    className="mc-slot h-14 w-14 shrink-0 object-cover"
                  />
                ) : (
                  <div className="mc-slot flex h-14 w-14 shrink-0 items-center justify-center font-mono text-base font-black text-accent uppercase">
                    {proj.name.slice(0, 2)}
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-base font-extrabold text-main">{proj.name}</span>
                    <StatusBadge
                      status={projectStatusTone(proj.status)}
                      label={proj.status.replace('_', ' ')}
                    />
                    <span className="mc-slot px-2 py-0.5 font-mono text-[11px] font-bold text-accent uppercase">
                      {getDiscoverCategory(proj.project_type)?.label ?? proj.project_type}
                    </span>
                    <span className="mc-slot px-2 py-0.5 font-mono text-[11px] text-muted uppercase">
                      {proj.visibility}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-sm text-muted">{proj.summary}</p>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
                    <span>
                      by{' '}
                      {proj.owner_type === 'organization' ? proj.owner_name : `@${proj.owner_slug}`}
                    </span>
                    <span>•</span>
                    <span>{proj.version_count} release(s)</span>
                    <span>•</span>
                    <span>Updated {formatDateTime(proj.updated_at)}</span>
                  </div>
                  {proj.rejection_reason && (
                    <p className="text-xs text-status-err">
                      Moderation note: {proj.rejection_reason}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Link
                  to={`/${proj.project_type}/${proj.slug}`}
                  className="mc-btn px-3 py-1.5 text-sm font-bold text-muted hover:text-main"
                >
                  <Eye className="h-4 w-4 shrink-0" />
                  <span>Preview</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setInspectingId(proj.id)}
                  className="mc-btn-accent cursor-pointer px-3.5 py-1.5 text-sm font-bold"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Inspect &amp; Manage</span>
                </button>
              </div>
            </div>
          ))}

          {data.total_pages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="font-mono text-xs text-muted">
                Page {data.page} of {data.total_pages} ({data.total} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="mc-btn px-3 py-1.5 text-sm font-bold disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="mc-btn px-3 py-1.5 text-sm font-bold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {inspectingId && (
        <ReviewInspectorModal
          projectId={inspectingId}
          onClose={() => {
            setInspectingId(null);
            void loadQueue();
          }}
          onReviewed={(updated) => {
            setInspectingId(null);
            setNotice(
              `Updated "${updated.name}" to status "${updated.status.replace('_', ' ')}".`,
            );
            void loadQueue();
          }}
          onDeleted={(projectName) => {
            setInspectingId(null);
            setNotice(`Permanently deleted "${projectName}".`);
            void loadQueue();
          }}
        />
      )}
    </div>
  );
}

function CategoriesPanel() {
  const {
    listCategories,
    createModerationCategory,
    updateModerationCategory,
    deleteModerationCategory,
  } = useAuth();

  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [newTypes, setNewTypes] = useState<string[]>([]);
  const [createErrors, setCreateErrors] = useState<{ name?: string; slug?: string }>({});
  const [creating, setCreating] = useState(false);

  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTypes, setEditTypes] = useState<string[]>([]);
  const [editNameError, setEditNameError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listCategories();
      setCategories(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load categories');
    } finally {
      setLoading(false);
    }
  }, [listCategories]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);

    const nextErrors: { name?: string; slug?: string } = {};
    const nameErr = validateRequiredLength(newName, 'Category name', 2, 40);
    if (nameErr) nextErrors.name = nameErr;
    const slugErr = validateSlugField(newSlug, 'Category slug');
    if (slugErr) nextErrors.slug = slugErr;

    if (Object.keys(nextErrors).length > 0) {
      setCreateErrors(nextErrors);
      return;
    }

    setCreateErrors({});
    setCreating(true);
    try {
      const created = await createModerationCategory({
        name: newName.trim(),
        slug: newSlug.trim(),
        project_types: newTypes as ProjectType[],
      });
      setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setNewName('');
      setNewSlug('');
      setSlugTouched(false);
      setNewTypes([]);
      setNotice(`Category "${created.name}" created.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category');
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (cat: CategoryInfo) => {
    setEditingSlug(cat.slug);
    setEditName(cat.name);
    setEditTypes(cat.project_types);
    setEditNameError(null);
    setConfirmDeleteSlug(null);
  };

  const handleSaveEdit = async (e: FormEvent, slug: string) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const errMsg = validateRequiredLength(editName, 'Category name', 2, 40);
    if (errMsg) {
      setEditNameError(errMsg);
      return;
    }
    setEditNameError(null);
    setSavingEdit(true);
    try {
      const updated = await updateModerationCategory(slug, {
        name: editName.trim(),
        project_types: editTypes as ProjectType[],
      });
      setCategories((prev) =>
        prev
          .map((c) => (c.slug === slug ? updated : c))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setEditingSlug(null);
      setNotice(`Category "${updated.name}" updated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update category');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (slug: string) => {
    setNotice(null);
    setError(null);
    try {
      await deleteModerationCategory(slug);
      setCategories((prev) => prev.filter((c) => c.slug !== slug));
      setConfirmDeleteSlug(null);
      setNotice(`Category "${slug}" deleted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete category');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Category Manager"
        description="Create, edit, or delete discoverable project categories and bind them to content types."
      />

      {notice && (
        <div
          role="status"
          className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      <form
        noValidate
        onSubmit={(e) => void handleCreate(e)}
        className="mc-panel-muted space-y-4 p-5"
      >
        <h2 className="text-lg font-extrabold text-main">Create Category</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="cat-create-name"
              className="block font-mono text-base font-bold text-muted"
            >
              Category Name
            </label>
            <input
              id="cat-create-name"
              type="text"
              value={newName}
              onChange={(e) => {
                const val = e.target.value;
                setNewName(val);
                if (!slugTouched) setNewSlug(slugifyName(val));
                if (createErrors.name) setCreateErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. Redstone Engineering"
              className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(
                Boolean(createErrors.name),
              )}`}
            />
            <FieldError message={createErrors.name} />
          </div>

          <div>
            <label
              htmlFor="cat-create-slug"
              className="block font-mono text-base font-bold text-muted"
            >
              Category Slug
            </label>
            <div className="mt-1">
              <PrefixTextInput
                id="cat-create-slug"
                prefix="cat/"
                value={newSlug}
                hasError={Boolean(createErrors.slug)}
                onChange={(val) => {
                  setSlugTouched(true);
                  setNewSlug(val);
                  if (createErrors.slug) setCreateErrors((prev) => ({ ...prev, slug: undefined }));
                }}
                placeholder="redstone-engineering"
              />
            </div>
            <FieldError message={createErrors.slug} />
          </div>
        </div>

        <div>
          <label
            htmlFor="cat-create-types"
            className="block font-mono text-base font-bold text-muted"
          >
            Allowed Project Types (leave empty for all types)
          </label>
          <div className="mt-1">
            <MultiSelectInput
              id="cat-create-types"
              ariaLabel="Allowed project types for new category"
              values={newTypes}
              options={CATEGORY_TYPE_OPTIONS}
              onChange={setNewTypes}
              searchPlaceholder="Search content types..."
              placeholder="All project types"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{creating ? 'Creating...' : 'Create Category'}</span>
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h2 className="text-lg font-extrabold text-main">
          Existing Categories ({categories.length})
        </h2>

        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="mc-panel-muted h-16 animate-pulse p-4" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="mc-panel-muted p-5 text-base text-muted">No categories defined yet.</div>
        ) : (
          <div className="space-y-2.5">
            {categories.map((cat) => {
              const isEditing = editingSlug === cat.slug;
              const isConfirmingDelete = confirmDeleteSlug === cat.slug;
              return (
                <div key={cat.id} className="mc-panel-muted p-4 space-y-3">
                  {isEditing ? (
                    <form
                      noValidate
                      onSubmit={(e) => void handleSaveEdit(e, cat.slug)}
                      className="space-y-3"
                    >
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`edit-cat-name-${cat.slug}`}
                            className="block font-mono text-xs font-bold text-muted uppercase"
                          >
                            Name
                          </label>
                          <input
                            id={`edit-cat-name-${cat.slug}`}
                            type="text"
                            value={editName}
                            onChange={(e) => {
                              setEditName(e.target.value);
                              if (editNameError) setEditNameError(null);
                            }}
                            className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(
                              Boolean(editNameError),
                            )}`}
                          />
                          <FieldError message={editNameError} />
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-cat-types-${cat.slug}`}
                            className="block font-mono text-xs font-bold text-muted uppercase"
                          >
                            Allowed Project Types
                          </label>
                          <div className="mt-1">
                            <MultiSelectInput
                              id={`edit-cat-types-${cat.slug}`}
                              ariaLabel={`Project types for ${cat.name}`}
                              values={editTypes}
                              options={CATEGORY_TYPE_OPTIONS}
                              onChange={setEditTypes}
                              searchPlaceholder="Search types..."
                              placeholder="All project types"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSlug(null)}
                          className="mc-btn px-3 py-1.5 text-sm font-bold text-muted"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="mc-btn-accent cursor-pointer px-3.5 py-1.5 text-sm font-bold disabled:opacity-60"
                        >
                          {savingEdit ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold text-main">{cat.name}</span>
                          <span className="mc-slot px-2 py-0.5 font-mono text-xs text-muted">
                            {cat.slug}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {cat.project_types.length === 0 ? (
                            <span className="font-mono text-xs text-accent">All project types</span>
                          ) : (
                            cat.project_types.map((pt) => (
                              <span
                                key={pt}
                                className="mc-slot px-2 py-0.5 font-mono text-[11px] font-bold text-muted uppercase"
                              >
                                {getDiscoverCategory(pt)?.label ?? pt}
                              </span>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          className="mc-btn cursor-pointer px-3 py-1.5 text-sm font-bold text-main"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" />
                          <span>Edit</span>
                        </button>
                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDelete(cat.slug)}
                              className="mc-btn-danger cursor-pointer px-3 py-1.5 text-sm font-bold"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSlug(null)}
                              className="mc-btn px-2.5 py-1.5 text-sm font-bold text-muted"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlug(cat.slug)}
                            className="mc-btn-danger cursor-pointer px-3 py-1.5 text-sm font-bold"
                          >
                            <Trash2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function UsersPanel() {
  const {
    user: currentUser,
    listModerationUsers,
    suspendModerationUser,
    unsuspendModerationUser,
    updateModerationUserRole,
  } = useAuth();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ModerationUsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [suspendingUserId, setSuspendingUserId] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendReasonError, setSuspendReasonError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listModerationUsers({
        q: query.trim() || undefined,
        filter,
        page,
        perPage: 20,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [filter, listModerationUsers, page, query]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const replaceUserInList = (updated: ModerationUserItem) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
          }
        : prev,
    );
  };

  const handleSuspendSubmit = async (e: FormEvent, target: ModerationUserItem) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const errMsg = validateRequiredLength(suspendReason, 'Suspension reason', 5, 500);
    if (errMsg) {
      setSuspendReasonError(errMsg);
      return;
    }
    setSuspendReasonError(null);
    setBusyUserId(target.id);
    try {
      const updated = await suspendModerationUser(target.id, { reason: suspendReason.trim() });
      replaceUserInList(updated);
      setSuspendingUserId(null);
      setSuspendReason('');
      setNotice(`Suspended @${updated.username} and revoked active sessions.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to suspend user');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleUnsuspend = async (target: ModerationUserItem) => {
    setNotice(null);
    setError(null);
    setBusyUserId(target.id);
    try {
      const updated = await unsuspendModerationUser(target.id);
      replaceUserInList(updated);
      setNotice(`Lifted suspension for @${updated.username}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unsuspend user');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRoleChange = async (target: ModerationUserItem, nextRole: UserRole) => {
    setNotice(null);
    setError(null);
    setBusyUserId(target.id);
    try {
      const updated = await updateModerationUserRole(target.id, { role: nextRole });
      replaceUserInList(updated);
      setNotice(`Updated @${updated.username} role to ${updated.role}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user role');
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="User Management"
        description="Search accounts, manage moderator privileges, and suspend or reinstate users."
      />

      {notice && (
        <div
          role="status"
          className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            aria-label="Search users"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by username or email..."
            className="mc-input w-full py-2 pl-9 pr-3 text-base"
          />
        </div>

        <SelectInput
          ariaLabel="Filter users"
          value={filter}
          options={USER_FILTER_OPTIONS}
          onChange={(val) => {
            setFilter(val);
            setPage(1);
          }}
        />
      </div>

      {loading ? (
        <div className="mc-panel-muted overflow-hidden divide-y divide-border">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-16 animate-pulse px-4 py-3" />
          ))}
        </div>
      ) : !data || data.users.length === 0 ? (
        <div className="mc-panel-muted p-6 text-center text-base text-muted">
          No users match the selected search or filter.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="mc-panel-muted overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1.5fr)_140px_90px_120px_auto] items-center gap-4 border-b-2 border-border bg-sidebar/80 px-4 py-2.5 font-mono text-[11px] font-extrabold tracking-wider text-muted uppercase lg:grid">
              <span>User</span>
              <span>Role &amp; Status</span>
              <span>Projects</span>
              <span>Joined</span>
              <span className="text-right">Actions</span>
            </div>

            <div className="divide-y divide-border">
              {data.users.map((u) => {
                const isSelf = currentUser?.id === u.id;
                const isBusy = busyUserId === u.id;
                const isSuspendingThis = suspendingUserId === u.id;
                return (
                  <div key={u.id} className="transition hover:bg-surface/40">
                    <div className="grid gap-3 px-4 py-3.5 lg:grid-cols-[minmax(0,1.5fr)_140px_90px_120px_auto] lg:items-center lg:gap-4">
                      {/* User identity */}
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarChip name={u.username} avatarUrl={u.avatar_url} size={36} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/user/${u.username}`}
                              className="truncate text-sm font-extrabold text-main hover:text-accent"
                            >
                              @{u.username}
                            </Link>
                            {isSelf && (
                              <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                                You
                              </span>
                            )}
                          </div>
                          {u.email && (
                            <div className="truncate font-mono text-xs text-muted">{u.email}</div>
                          )}
                          {u.is_suspended && u.suspended_reason && (
                            <p className="mt-0.5 truncate text-xs text-status-err">
                              {u.suspended_reason}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Role & Status */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.role === 'moderator' ? (
                          <StatusBadge status="ok" label="Moderator" />
                        ) : (
                          <span className="mc-slot px-2 py-0.5 font-mono text-[11px] font-bold text-muted uppercase">
                            User
                          </span>
                        )}
                        {u.is_suspended && <StatusBadge status="down" label="Suspended" />}
                      </div>

                      {/* Projects count */}
                      <div className="font-mono text-xs text-muted">
                        <span className="font-bold text-main">{u.project_count}</span>{' '}
                        <span className="lg:hidden">project(s)</span>
                      </div>

                      {/* Joined date */}
                      <div
                        className="font-mono text-xs text-muted"
                        title={formatDateTime(u.created_at)}
                      >
                        {formatDateShort(u.created_at)}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                        {!isSelf ? (
                          <>
                            {u.role === 'moderator' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRoleChange(u, 'user')}
                                className="mc-btn cursor-pointer px-2.5 py-1.5 text-xs font-bold text-muted hover:text-main disabled:opacity-60"
                              >
                                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                                <span>Demote to User</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRoleChange(u, 'moderator')}
                                className="mc-btn cursor-pointer px-2.5 py-1.5 text-xs font-bold text-accent disabled:opacity-60"
                              >
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                <span>Promote to Moderator</span>
                              </button>
                            )}

                            {u.is_suspended ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleUnsuspend(u)}
                                className="mc-btn-accent cursor-pointer px-2.5 py-1.5 text-xs font-bold disabled:opacity-60"
                              >
                                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                                <span>Unsuspend</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setSuspendingUserId(isSuspendingThis ? null : u.id);
                                  setSuspendReason('');
                                  setSuspendReasonError(null);
                                }}
                                className="mc-btn-danger cursor-pointer px-2.5 py-1.5 text-xs font-bold disabled:opacity-60"
                              >
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                                <span>Suspend</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="font-mono text-xs text-muted">—</span>
                        )}
                      </div>
                    </div>

                    {isSuspendingThis && (
                      <form
                        noValidate
                        onSubmit={(e) => void handleSuspendSubmit(e, u)}
                        className="border-t border-border bg-sidebar/40 px-4 py-3 space-y-3"
                      >
                        <div>
                          <label
                            htmlFor={`suspend-reason-${u.id}`}
                            className="block font-mono text-xs font-bold text-muted uppercase"
                          >
                            Suspension Reason for @{u.username} (5–500 chars)
                          </label>
                          <textarea
                            id={`suspend-reason-${u.id}`}
                            rows={2}
                            value={suspendReason}
                            onChange={(e) => {
                              setSuspendReason(e.target.value);
                              if (suspendReasonError) setSuspendReasonError(null);
                            }}
                            placeholder="State the policy violation or reason for suspension..."
                            className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(
                              Boolean(suspendReasonError),
                            )}`}
                          />
                          <FieldError message={suspendReasonError} />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSuspendingUserId(null)}
                            className="mc-btn px-3 py-1.5 text-sm font-bold text-muted"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="mc-btn-danger cursor-pointer px-3.5 py-1.5 text-sm font-bold disabled:opacity-60"
                          >
                            {isBusy ? 'Suspending...' : 'Confirm Suspension'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {data.total_pages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="font-mono text-xs text-muted">
                Page {data.page} of {data.total_pages} ({data.total} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="mc-btn px-3 py-1.5 text-sm font-bold disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="mc-btn px-3 py-1.5 text-sm font-bold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AuditLogsPanel() {
  const { listModerationLogs } = useAuth();
  const [actionFilter, setActionFilter] = useState('');
  const [targetFilter, setTargetFilter] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ModerationLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listModerationLogs({
        action: actionFilter || undefined,
        targetType: targetFilter || undefined,
        page,
        perPage: 25,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [actionFilter, listModerationLogs, page, targetFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Moderation Audit Logs"
        description="Immutable log of project reviews, takedowns, artifact removals, category edits, and user actions."
        action={
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold text-muted hover:text-main"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>Refresh</span>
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

      <div className="grid gap-3 sm:grid-cols-2">
        <SelectInput
          ariaLabel="Filter audit logs by action"
          value={actionFilter}
          options={LOG_ACTION_OPTIONS}
          onChange={(val) => {
            setActionFilter(val);
            setPage(1);
          }}
        />
        <SelectInput
          ariaLabel="Filter audit logs by target type"
          value={targetFilter}
          options={LOG_TARGET_OPTIONS}
          onChange={(val) => {
            setTargetFilter(val);
            setPage(1);
          }}
        />
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="mc-panel-muted h-16 animate-pulse p-4" />
          ))}
        </div>
      ) : !data || data.logs.length === 0 ? (
        <div className="mc-panel-muted p-6 text-center text-base text-muted">
          No audit logs match the selected filters.
        </div>
      ) : (
        <div className="space-y-3">
          <AuditLogList logs={data.logs} />

          {data.total_pages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="font-mono text-xs text-muted">
                Page {data.page} of {data.total_pages} ({data.total} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="mc-btn px-3 py-1.5 text-sm font-bold disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="mc-btn px-3 py-1.5 text-sm font-bold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ModerationPage({ section }: { section: ModerationSection }) {
  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="h-fit space-y-3">
        <Link
          to="/"
          className="mc-btn w-full justify-start! px-3.5 py-2 text-sm font-bold text-muted hover:text-main"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Back to Home</span>
        </Link>

        <aside className="mc-panel p-4 space-y-2" aria-label="Moderation Sidebar">
          <h2 className="px-2 font-mono text-xs font-extrabold tracking-widest text-logo-secondary uppercase">
            Moderation
          </h2>

          <nav className="mt-2 space-y-1" aria-label="Moderation Navigation">
            {MODERATION_NAV.map((item) => {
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
        {section === 'projects' && <ReviewsPanel />}
        {section === 'categories' && <CategoriesPanel />}
        {section === 'users' && <UsersPanel />}
        {section === 'logs' && <AuditLogsPanel />}
      </section>
    </div>
  );
}
