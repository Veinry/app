import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Lock,
  Save,
  Settings,
  Trash2,
} from 'lucide-react';
import type { ProjectDetail, ProjectType, ProjectVisibility } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PrefixTextInput, SelectInput, TagInput, type SelectOption } from '../components/CustomInputs';
import { FieldError, fieldInvalidClass, validateRequiredLength } from '../components/FormFieldError';
import { StatusBadge } from '../components/StatusBadge';
import { getDiscoverCategory } from '../constants/discover';
import { Link, useRouter } from '../router/Router';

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

export function ProjectSettingsPage({
  projectType,
  slug,
}: {
  projectType: ProjectType;
  slug: string;
}) {
  const { getProjectByRoute, updateProject, deleteProject } = useAuth();
  const { navigate } = useRouter();

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [visibility, setVisibility] = useState<ProjectVisibility>('public');
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getProjectByRoute(projectType, slug)
      .then((data) => {
        if (active) {
          setProject(data);
          setName(data.name);
          setSummary(data.summary);
          setVisibility(data.visibility);
          setTags(data.tags);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load project');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getProjectByRoute, projectType, slug]);

  if (loading) {
    return (
      <div className="mc-panel w-full p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-base font-bold text-muted">Loading project...</span>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <section className="mc-panel w-full p-6 space-y-4">
        <div className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err">
          {error ?? 'Project not found.'}
        </div>
        <Link to="/creator/projects" className="mc-btn px-4 py-2 text-base font-bold">
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span>Back to Projects</span>
        </Link>
      </section>
    );
  }

  if (!project.can_edit) {
    return (
      <section className="mc-panel w-full p-6 space-y-4">
        <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-err uppercase">
          403 • Forbidden
        </span>
        <h1 className="text-xl font-black text-main">Access Denied</h1>
        <p className="text-base text-muted">
          You do not have permission to manage {project.name}.
        </p>
        <Link
          to={`/${project.project_type}/${project.slug}`}
          className="mc-btn px-4 py-2 text-base font-bold"
        >
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span>Back to Project</span>
        </Link>
      </section>
    );
  }

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const category = getDiscoverCategory(project.project_type);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    const nameErr = validateRequiredLength(name, 'Project name', 2, 80);
    if (nameErr) nextErrors.name = nameErr;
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
    setSaving(true);
    try {
      const updated = await updateProject(project.id, {
        name: name.trim(),
        summary: summary.trim(),
        visibility,
        tags,
      });
      setProject(updated);
      setTags(updated.tags);
      setMessage('Project settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update project');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (deleteConfirmName.trim() !== project.name) {
      setFieldErrors((prev) => ({
        ...prev,
        deleteConfirmName: 'Confirmation project name does not match.',
      }));
      return;
    }

    setFieldErrors({});
    setDeleting(true);
    try {
      await deleteProject(project.id);
      navigate('/creator/projects', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project');
      setDeleting(false);
    }
  };

  const checklistItems = [
    { label: 'Core metadata (Name, Type, URL, Owner, Summary)', done: true },
    { label: 'Upload version (.mcaddon / .mcpack)', done: false },
    { label: 'Full Description (Markdown)', done: false },
    { label: 'Project Icon (WebP)', done: false },
    { label: 'Bedrock Compatibility & License', done: false },
  ];

  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_1fr]">
      <aside className="mc-panel h-fit p-4 space-y-4" aria-label="Project Navigation">
        <div className="border-b-2 border-border pb-3 space-y-1.5">
          <div className="truncate text-base font-black text-main">{project.name}</div>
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

        <nav className="space-y-1">
          <Link
            to={`/${project.project_type}/${project.slug}/settings`}
            className="flex items-center gap-2.5 rounded-xs border-2 border-accent/60 bg-icon-bg px-3 py-2 text-base font-bold text-accent transition"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Settings</span>
          </Link>
        </nav>
      </aside>

      <section className="mc-panel min-w-0 p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
          <div>
            <h1 className="text-2xl font-black text-main">Project Settings</h1>
            <p className="mt-1 text-base text-muted">
              Manage metadata, visibility, and publishing checklist.
            </p>
          </div>

          <Link
            to={`/${project.project_type}/${project.slug}`}
            className="mc-btn px-3.5 py-2 text-sm font-bold text-accent"
          >
            View Public Page ↗
          </Link>
        </div>

        {message && (
          <div
            role="status"
            className="border-2 border-status-ok/45 bg-status-ok/10 px-3 py-2 text-base text-status-ok"
          >
            {message}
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

        {/* Publishing Checklist Preview */}
        <div className="mc-panel-muted p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-main">Publishing Checklist</h2>
            <span className="font-mono text-xs text-muted">1 / 5 COMPLETED</span>
          </div>
          <ul className="space-y-2">
            {checklistItems.map((item) => (
              <li key={item.label} className="flex items-center gap-2.5 text-base">
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 text-status-ok shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-muted shrink-0" />
                )}
                <span className={item.done ? 'text-main font-medium' : 'text-muted'}>
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Metadata Form (Type & URL locked) */}
        <form
          noValidate
          onSubmit={(e) => void handleSave(e)}
          className="mc-panel-muted space-y-4 p-5"
        >
          <h2 className="text-lg font-extrabold text-main">Project Metadata</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                className="flex items-center gap-1.5 font-mono text-base font-bold text-muted"
                htmlFor="edit-proj-type"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Type</span>
              </label>
              <input
                id="edit-proj-type"
                type="text"
                disabled
                value={category?.label ?? project.project_type}
                className="mc-input mt-1 w-full px-3 py-2 text-base opacity-60 cursor-not-allowed"
              />
            </div>

            <div>
              <label
                className="flex items-center gap-1.5 font-mono text-base font-bold text-muted"
                htmlFor="edit-proj-url"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>URL</span>
              </label>
              <div className="mt-1">
                <PrefixTextInput
                  id="edit-proj-url"
                  prefix={`veinry.com/${project.project_type}/`}
                  disabled
                  value={project.slug}
                  onChange={() => {}}
                />
              </div>
            </div>
          </div>
          <p className="text-sm text-muted">
            Project type and URL cannot be changed after creation.
          </p>

          <div>
            <label
              className="block font-mono text-base font-bold text-muted"
              htmlFor="edit-proj-name"
            >
              Name
            </label>
            <input
              id="edit-proj-name"
              type="text"
              aria-invalid={Boolean(fieldErrors.name)}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError('name');
              }}
              placeholder="Enter project name"
              className={`mc-input mt-1 w-full px-3 py-2 text-base ${fieldInvalidClass(Boolean(fieldErrors.name))}`}
            />
            <FieldError message={fieldErrors.name} />
          </div>

          <div>
            <label
              className="block font-mono text-base font-bold text-muted"
              htmlFor="edit-proj-visibility"
            >
              Visibility
            </label>
            <div className="mt-1">
              <SelectInput
                id="edit-proj-visibility"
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

          <div>
            <label
              className="block font-mono text-base font-bold text-muted"
              htmlFor="edit-proj-summary"
            >
              Summary
            </label>
            <textarea
              id="edit-proj-summary"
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
              htmlFor="edit-proj-tags"
            >
              Tags
            </label>
            <div className="mt-1">
              <TagInput
                id="edit-proj-tags"
                tags={tags}
                onChange={setTags}
                placeholder="Add tag and press Enter"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="mc-btn-accent cursor-pointer px-5 py-2.5 text-base font-bold disabled:opacity-60"
            >
              <Save className="h-4 w-4 shrink-0" />
              <span>{saving ? 'Saving...' : 'Save Project'}</span>
            </button>
          </div>
        </form>

        {/* Danger Zone: Delete Project */}
        <div className="border-2 border-status-err/50 bg-status-err/5 p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-status-err">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <h2 className="text-lg font-extrabold">Delete Project</h2>
          </div>
          <p className="text-base text-muted">
            Permanently remove this project and all draft metadata.
          </p>

          {!confirmDeleteOpen ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>Delete Project</span>
              </button>
            </div>
          ) : (
            <form noValidate onSubmit={(e) => void handleDelete(e)} className="space-y-4">
              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="del-proj-confirm"
                >
                  Type <span className="text-main">{project.name}</span> to confirm
                </label>
                <input
                  id="del-proj-confirm"
                  type="text"
                  aria-invalid={Boolean(fieldErrors.deleteConfirmName)}
                  value={deleteConfirmName}
                  onChange={(e) => {
                    setDeleteConfirmName(e.target.value);
                    clearFieldError('deleteConfirmName');
                  }}
                  placeholder={project.name}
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
                  disabled={deleting}
                  className="mc-btn-danger cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  <span>{deleting ? 'Deleting...' : 'Confirm Delete Project'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
