import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BedrockVersionOption,
  CategoryInfo,
  DependencyType,
  ProjectCustomLink,
  ProjectDetail,
  ProjectEnvironment,
  ProjectLookupItem,
  ProjectType,
  ProjectVisibility,
  VersionChannel,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  MultiSelectInput,
  PrefixTextInput,
  SelectInput,
  type SelectOption,
} from '../components/CustomInputs';
import { FieldError, fieldInvalidClass, validateRequiredLength } from '../components/FormFieldError';
import { MarkdownEditor } from '../components/MarkdownEditor';
import { Skin3DViewer } from '../components/Skin3DViewer';
import { StatusBadge } from '../components/StatusBadge';
import { getDiscoverCategory, getProjectTypeCapabilities } from '../constants/discover';
import { Link, useRouter } from '../router/Router';
import { inspectPackFile, type PackInspectionResult } from '../utils/packInspector';

export type ProjectSettingsSection =
  | 'settings'
  | 'description'
  | 'versions'
  | 'gallery'
  | 'license'
  | 'links';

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

const ENVIRONMENT_OPTIONS: readonly SelectOption<ProjectEnvironment>[] = [
  {
    value: 'client_and_server',
    label: 'Client & Server',
    description: 'Required on both client and server',
  },
  {
    value: 'client_or_server',
    label: 'Client or Server',
    description: 'Singleplayer client, or server-only in multiplayer',
  },
  {
    value: 'client_only',
    label: 'Client Only',
    description: 'Runs on the player client only',
  },
  {
    value: 'server_only',
    label: 'Server Only',
    description: 'Dedicated server only, not for singleplayer',
  },
];

const LICENSE_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'MIT', label: 'MIT License', description: 'Permissive open-source license' },
  { value: 'Apache-2.0', label: 'Apache License 2.0', description: 'Permissive with patent grant' },
  { value: 'GPL-3.0', label: 'GNU GPL v3.0', description: 'Strong copyleft license' },
  { value: 'LGPL-3.0', label: 'GNU LGPL v3.0', description: 'Weak copyleft license' },
  { value: 'BSD-3-Clause', label: 'BSD 3-Clause', description: 'Permissive open-source license' },
  { value: 'MPL-2.0', label: 'Mozilla Public License 2.0', description: 'File-level copyleft' },
  { value: 'CC-BY-4.0', label: 'CC BY 4.0', description: 'Attribution required' },
  {
    value: 'CC-BY-NC-4.0',
    label: 'CC BY-NC 4.0',
    description: 'Attribution, non-commercial',
  },
  { value: 'CC0-1.0', label: 'CC0 1.0 Public Domain', description: 'No rights reserved' },
  { value: 'ARR', label: 'All Rights Reserved', description: 'Proprietary / closed rights' },
  { value: 'custom', label: 'Custom License URL', description: 'Link to external license terms' },
];

const CHANNEL_OPTIONS: readonly SelectOption<VersionChannel>[] = [
  { value: 'release', label: 'Release' },
  { value: 'beta', label: 'Beta' },
  { value: 'alpha', label: 'Alpha' },
];

const DEPENDENCY_TYPE_OPTIONS: readonly SelectOption<DependencyType>[] = [
  { value: 'required', label: 'Required', description: 'Must be installed for this version to work' },
  { value: 'optional', label: 'Optional', description: 'Recommended companion pack or addon' },
  { value: 'incompatible', label: 'Incompatible', description: 'Conflicts with this release' },
  { value: 'embedded', label: 'Embedded', description: 'Bundled inside this package' },
];

function expectedPackExtension(projectType: ProjectType): string {
  switch (projectType) {
    case 'addons':
      return '.mcaddon';
    case 'worlds':
      return '.mcworld';
    case 'schematics':
      return '.mcstructure';
    case 'skins':
      return '.png';
    default:
      return '.mcpack';
  }
}

interface DraftDependencyRow {
  project_id: string;
  dependency_type: DependencyType;
}

function DependencyListEditor({
  idPrefix,
  dependencies,
  onChange,
  lookupOptions,
  lookupCache,
  onSearch,
  fieldErrors,
  clearFieldError,
}: {
  idPrefix: string;
  dependencies: DraftDependencyRow[];
  onChange: (next: DraftDependencyRow[]) => void;
  lookupOptions: SelectOption<string>[];
  lookupCache: Record<string, SelectOption<string>>;
  onSearch: (q: string) => void;
  fieldErrors: Record<string, string>;
  clearFieldError: (field: string) => void;
}) {
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-main">Dependencies (Optional)</h3>
          <p className="text-xs text-muted">
            Link required, optional, incompatible, or embedded companion projects.
          </p>
        </div>
        <button
          type="button"
          disabled={dependencies.length >= 16}
          onClick={() =>
            onChange([...dependencies, { project_id: '', dependency_type: 'optional' }])
          }
          className="mc-btn cursor-pointer px-3 py-1.5 text-sm font-bold disabled:opacity-50"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Add Dependency</span>
        </button>
      </div>

      {dependencies.length > 0 && (
        <div className="space-y-2.5">
          {dependencies.map((dep, idx) => {
            const errKey = `${idPrefix}_dep_${idx}`;
            return (
              <div
                key={idx}
                className="mc-slot grid gap-3 p-3 sm:grid-cols-[1fr_180px_auto] sm:items-start"
              >
                <div>
                  <label
                    className="block font-mono text-xs font-bold text-muted"
                    htmlFor={`${idPrefix}-dep-proj-${idx}`}
                  >
                    Project
                  </label>
                  <div className="mt-1">
                    <SelectInput
                      id={`${idPrefix}-dep-proj-${idx}`}
                      ariaLabel={`Dependency project ${idx + 1}`}
                      searchable
                      searchPlaceholder="Search projects by name or slug..."
                      placeholder="Select a project"
                      value={dep.project_id}
                      selectedOption={dep.project_id ? lookupCache[dep.project_id] ?? null : null}
                      options={lookupOptions}
                      onSearchChange={onSearch}
                      hasError={Boolean(fieldErrors[errKey])}
                      onChange={(val) => {
                        onChange(
                          dependencies.map((row, rIdx) =>
                            rIdx === idx ? { ...row, project_id: val } : row,
                          ),
                        );
                        clearFieldError(errKey);
                      }}
                    />
                  </div>
                  <FieldError message={fieldErrors[errKey]} />
                </div>

                <div>
                  <label
                    className="block font-mono text-xs font-bold text-muted"
                    htmlFor={`${idPrefix}-dep-type-${idx}`}
                  >
                    Type
                  </label>
                  <div className="mt-1">
                    <SelectInput<DependencyType>
                      id={`${idPrefix}-dep-type-${idx}`}
                      ariaLabel={`Dependency type ${idx + 1}`}
                      value={dep.dependency_type}
                      options={DEPENDENCY_TYPE_OPTIONS}
                      onChange={(val) =>
                        onChange(
                          dependencies.map((row, rIdx) =>
                            rIdx === idx ? { ...row, dependency_type: val } : row,
                          ),
                        )
                      }
                    />
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Remove dependency ${idx + 1}`}
                  onClick={() => onChange(dependencies.filter((_, rIdx) => rIdx !== idx))}
                  className="mc-btn-danger sm:mt-5 cursor-pointer px-2.5 py-2 text-sm font-bold"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateOptionalHttpUrl(raw: string, label: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${label} must start with http:// or https://.`;
    }
    return null;
  } catch {
    return `${label} must be a valid URL.`;
  }
}

export function ProjectSettingsPage({
  projectType,
  slug,
  section = 'settings',
}: {
  projectType: ProjectType;
  slug: string;
  section?: ProjectSettingsSection;
}) {
  const {
    getProjectByRoute,
    updateProject,
    deleteProject,
    listBedrockVersions,
    listCategories,
    lookupProjects,
    uploadProjectIcon,
    removeProjectIcon,
    uploadProjectGalleryImage,
    deleteProjectGalleryImage,
    uploadProjectVersion,
    updateProjectVersion,
    deleteProjectVersion,
    submitProjectForReview,
    withdrawProjectSubmission,
  } = useAuth();
  const { navigate } = useRouter();

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [bedrockVersions, setBedrockVersions] = useState<BedrockVersionOption[]>([]);
  const [availableCategories, setAvailableCategories] = useState<CategoryInfo[]>([]);

  // Settings tab state
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [environment, setEnvironment] = useState<ProjectEnvironment>('client_and_server');
  const [visibility, setVisibility] = useState<ProjectVisibility>('public');
  const [categories, setCategories] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const iconInputRef = useRef<HTMLInputElement>(null);

  // Description tab state
  const [description, setDescription] = useState('');
  const [savingDesc, setSavingDesc] = useState(false);

  // Gallery tab state
  const [galleryCaption, setGalleryCaption] = useState('');
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // License tab state
  const [licenseId, setLicenseId] = useState('');
  const [licenseUrl, setLicenseUrl] = useState('');
  const [savingLicense, setSavingLicense] = useState(false);

  // Links tab state
  const [sourceUrl, setSourceUrl] = useState('');
  const [issuesUrl, setIssuesUrl] = useState('');
  const [wikiUrl, setWikiUrl] = useState('');
  const [discordUrl, setDiscordUrl] = useState('');
  const [customLinks, setCustomLinks] = useState<ProjectCustomLink[]>([]);
  const [savingLinks, setSavingLinks] = useState(false);

  // Versions tab state
  const [versionNumber, setVersionNumber] = useState('');
  const [versionChannel, setVersionChannel] = useState<VersionChannel>('release');
  const [selectedGameVersions, setSelectedGameVersions] = useState<string[]>([]);
  const [changelog, setChangelog] = useState('');
  const [draftDependencies, setDraftDependencies] = useState<DraftDependencyRow[]>([]);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [packInspection, setPackInspection] = useState<PackInspectionResult | null>(null);
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const versionFileInputRef = useRef<HTMLInputElement>(null);

  // Dependency lookup state
  const [lookupResults, setLookupResults] = useState<ProjectLookupItem[]>([]);
  const [lookupCache, setLookupCache] = useState<Record<string, SelectOption<string>>>({});

  // Inline edit version state
  const [editingVersionId, setEditingVersionId] = useState<string | null>(null);
  const [editVerChangelog, setEditVerChangelog] = useState('');
  const [editVerGameVersions, setEditVerGameVersions] = useState<string[]>([]);
  const [editVerDependencies, setEditVerDependencies] = useState<DraftDependencyRow[]>([]);
  const [savingVersionEdit, setSavingVersionEdit] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const syncFromProject = (data: ProjectDetail) => {
    setProject(data);
    setName(data.name);
    setSummary(data.summary);
    setEnvironment(data.environment);
    setVisibility(data.visibility);
    setCategories(data.categories);
    setDescription(data.description);
    setLicenseId(data.license_id);
    setLicenseUrl(data.license_url ?? '');
    setSourceUrl(data.source_url ?? '');
    setIssuesUrl(data.issues_url ?? '');
    setWikiUrl(data.wiki_url ?? '');
    setDiscordUrl(data.discord_url ?? '');
    setCustomLinks(data.custom_links ?? []);
    const fromDeps: Record<string, SelectOption<string>> = {};
    for (const v of data.versions) {
      for (const d of v.dependencies ?? []) {
        fromDeps[d.project_id] = {
          value: d.project_id,
          label: d.name,
          description: getDiscoverCategory(d.project_type)?.label ?? d.project_type,
          avatarName: d.name,
          avatarUrl: d.icon_url,
        };
      }
    }
    if (Object.keys(fromDeps).length > 0) {
      setLookupCache((prev) => ({ ...prev, ...fromDeps }));
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setMessage(null);
    setFieldErrors({});
    getProjectByRoute(projectType, slug)
      .then((data) => {
        if (active) syncFromProject(data);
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

  useEffect(() => {
    let active = true;
    listBedrockVersions()
      .then((versions) => {
        if (active) setBedrockVersions(versions);
      })
      .catch(() => {
        // Non-blocking fallback
      });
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
  }, [listBedrockVersions, listCategories, projectType]);

  const runProjectLookup = (q: string) => {
    if (!project) return;
    lookupProjects(q, project.id)
      .then((items) => {
        setLookupResults(items);
        setLookupCache((prev) => {
          const next = { ...prev };
          for (const item of items) {
            next[item.id] = {
              value: item.id,
              label: item.name,
              description: `${getDiscoverCategory(item.project_type)?.label ?? item.project_type} • ${item.owner_name}`,
              avatarName: item.name,
              avatarUrl: item.icon_url,
            };
          }
          return next;
        });
      })
      .catch(() => {
        // Keep previous options on transient error
      });
  };

  useEffect(() => {
    if (project && section === 'versions' && getProjectTypeCapabilities(project.project_type).supportsDependencies) {
      runProjectLookup('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, project?.project_type, section]);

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
  const typeCaps = getProjectTypeCapabilities(project.project_type);
  const basePath = `/${project.project_type}/${project.slug}/settings`;

  const hasDescription = project.description.trim().length >= 20;
  const hasIcon = Boolean(project.icon_url);
  const hasCompatibleVersion = typeCaps.supportsGameVersions
    ? project.versions.length > 0 && project.versions.some((v) => v.game_versions.length > 0)
    : project.versions.length > 0;
  const hasLicense =
    project.license_id.trim().length > 0 &&
    (project.license_id !== 'custom' || Boolean(project.license_url));
  const hasLinks = Boolean(
    project.source_url ||
      project.issues_url ||
      project.wiki_url ||
      project.discord_url ||
      (project.custom_links && project.custom_links.length > 0),
  );
  const hasGallery = project.gallery.length > 0;

  const step4Label =
    project.project_type === 'skins'
      ? 'Upload Skin File (.png)'
      : project.project_type === 'schematics'
        ? 'Schematic File & Bedrock Compatibility'
        : typeCaps.isWorld
          ? 'World Release & Bedrock Compatibility'
          : 'Release Version & Bedrock Compatibility';

  const isSkinProject = project.project_type === 'skins';
  const requiredItems = [
    {
      label: 'Core metadata (Name, Type, URL, Summary)',
      done: true,
      to: basePath,
    },
    ...(!isSkinProject
      ? [
          {
            label: 'Project Icon (WebP)',
            done: hasIcon,
            to: basePath,
          },
          {
            label: 'Full Description (Markdown, min 20 chars)',
            done: hasDescription,
            to: `${basePath}/description`,
          },
        ]
      : []),
    {
      label: step4Label,
      done: hasCompatibleVersion,
      to: `${basePath}/versions`,
    },
  ];

  const optionalItems = [
    {
      label: 'License (SPDX or Custom URL)',
      done: hasLicense,
      to: `${basePath}/license`,
    },
    {
      label: 'External Links (Source, Wiki, Discord, or Custom)',
      done: hasLinks,
      to: `${basePath}/links`,
    },
    ...(!isSkinProject
      ? [
          {
            label: 'Gallery Screenshots',
            done: hasGallery,
            to: `${basePath}/gallery`,
          },
        ]
      : []),
  ];

  const requiredCompleted = requiredItems.filter((c) => c.done).length;
  const optionalCompleted = optionalItems.filter((c) => c.done).length;
  const requiredPct = Math.round((requiredCompleted / requiredItems.length) * 100);
  const canSubmit =
    requiredCompleted === requiredItems.length &&
    (project.status === 'draft' || project.status === 'rejected');

  const handleSaveMetadata = async (e: FormEvent) => {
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
        ...(typeCaps.supportsEnvironment ? { environment } : {}),
        visibility,
        categories,
      });
      syncFromProject(updated);
      setMessage('Project settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update project');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDescription = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (description.trim().length > 50_000) {
      setFieldErrors({ description: 'Description cannot exceed 50,000 characters.' });
      return;
    }
    setFieldErrors({});
    setSavingDesc(true);
    try {
      const updated = await updateProject(project.id, { description });
      syncFromProject(updated);
      setMessage('Description saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save description');
    } finally {
      setSavingDesc(false);
    }
  };

  const handleIconSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingIcon(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await uploadProjectIcon(project.id, file);
      syncFromProject(updated);
      setMessage('Project icon uploaded as WebP.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload project icon');
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleRemoveIcon = async () => {
    setUploadingIcon(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await removeProjectIcon(project.id);
      syncFromProject(updated);
      setMessage('Project icon removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove project icon');
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleGallerySelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingGallery(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await uploadProjectGalleryImage(project.id, file, galleryCaption.trim());
      setGalleryCaption('');
      syncFromProject(updated);
      setMessage('Gallery image uploaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload gallery image');
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleDeleteGallery = async (imageId: string) => {
    setMessage(null);
    setError(null);
    try {
      const updated = await deleteProjectGalleryImage(project.id, imageId);
      syncFromProject(updated);
      setMessage('Gallery image removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove gallery image');
    }
  };

  const handleSaveLicense = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (licenseId === 'custom') {
      if (!licenseUrl.trim()) {
        nextErrors.licenseUrl = 'License URL is required when Custom License is selected.';
      } else {
        const luErr = validateOptionalHttpUrl(licenseUrl, 'License URL');
        if (luErr) nextErrors.licenseUrl = luErr;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingLicense(true);
    try {
      const updated = await updateProject(project.id, {
        license_id: licenseId,
        license_url: licenseId === 'custom' ? licenseUrl.trim() : '',
      });
      syncFromProject(updated);
      setMessage('License saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save license');
    } finally {
      setSavingLicense(false);
    }
  };

  const handleSaveLinks = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    const suErr = validateOptionalHttpUrl(sourceUrl, 'Source URL');
    if (suErr) nextErrors.sourceUrl = suErr;
    const iuErr = validateOptionalHttpUrl(issuesUrl, 'Issues URL');
    if (iuErr) nextErrors.issuesUrl = iuErr;
    const wuErr = validateOptionalHttpUrl(wikiUrl, 'Wiki URL');
    if (wuErr) nextErrors.wikiUrl = wuErr;
    const duErr = validateOptionalHttpUrl(discordUrl, 'Discord URL');
    if (duErr) nextErrors.discordUrl = duErr;

    const cleanedCustom: ProjectCustomLink[] = [];
    customLinks.forEach((item, idx) => {
      const lbl = item.label.trim();
      const urlVal = item.url.trim();
      if (!lbl && !urlVal) return;
      if (!lbl || lbl.length > 32) {
        nextErrors[`customLabel_${idx}`] = 'Label must be 1 to 32 characters.';
      }
      if (!urlVal) {
        nextErrors[`customUrl_${idx}`] = 'URL is required.';
      } else {
        const uErr = validateOptionalHttpUrl(urlVal, 'Custom URL');
        if (uErr) nextErrors[`customUrl_${idx}`] = uErr;
      }
      cleanedCustom.push({ label: lbl, url: urlVal });
    });

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingLinks(true);
    try {
      const updated = await updateProject(project.id, {
        source_url: sourceUrl.trim(),
        issues_url: issuesUrl.trim(),
        wiki_url: wikiUrl.trim(),
        discord_url: discordUrl.trim(),
        custom_links: cleanedCustom,
      });
      syncFromProject(updated);
      setMessage('External links saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save external links');
    } finally {
      setSavingLinks(false);
    }
  };

  const resetVersionForm = () => {
    setVersionNumber('');
    setChangelog('');
    setSelectedGameVersions([]);
    setDraftDependencies([]);
    setVersionFile(null);
    setPackInspection(null);
    clearFieldError('versionFile');
    clearFieldError('versionNumber');
    clearFieldError('gameVersions');
    if (versionFileInputRef.current) versionFileInputRef.current.value = '';
  };

  const handleVersionFileSelected = async (file: File | null) => {
    clearFieldError('versionFile');
    if (!file) {
      resetVersionForm();
      return;
    }

    const reqExt = expectedPackExtension(project.project_type);
    if (!file.name.trim().toLowerCase().endsWith(reqExt)) {
      setVersionFile(null);
      setPackInspection(null);
      if (versionFileInputRef.current) versionFileInputRef.current.value = '';
      setFieldErrors((prev) => ({
        ...prev,
        versionFile: `${category?.label ?? project.project_type} require a ${reqExt} file.`,
      }));
      return;
    }

    setVersionFile(file);
    const inspection = await inspectPackFile(file, project.project_type, bedrockVersions);
    setPackInspection(inspection);
    if (inspection.suggestedVersion) {
      setVersionNumber(inspection.suggestedVersion);
      clearFieldError('versionNumber');
    }
    if (inspection.suggestedBedrockVersions.length > 0 && selectedGameVersions.length === 0) {
      setSelectedGameVersions(inspection.suggestedBedrockVersions);
      clearFieldError('gameVersions');
    }
  };

  const handleUploadVersion = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (!versionFile) {
      nextErrors.versionFile = `Select a ${expectedPackExtension(project.project_type)} file to upload.`;
    } else if (typeCaps.isSingleAsset && packInspection?.warning) {
      nextErrors.versionFile = packInspection.warning;
    }

    if (!typeCaps.isSingleAsset && !versionNumber.trim()) {
      nextErrors.versionNumber = 'Version number is required.';
    }
    if (typeCaps.supportsGameVersions && selectedGameVersions.length === 0) {
      nextErrors.gameVersions = 'Select at least one compatible Bedrock version.';
    }

    if (typeCaps.supportsDependencies) {
      const seenDeps = new Set<string>();
      draftDependencies.forEach((d, idx) => {
        if (!d.project_id) {
          nextErrors[`new_dep_${idx}`] = 'Select a dependency project or remove this row.';
        } else if (seenDeps.has(d.project_id)) {
          nextErrors[`new_dep_${idx}`] = 'Duplicate dependency project.';
        } else {
          seenDeps.add(d.project_id);
        }
      });
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setUploadingVersion(true);
    try {
      const updated = await uploadProjectVersion(project.id, {
        file: versionFile!,
        version_number: typeCaps.isSingleAsset ? '1.0.0' : versionNumber.trim(),
        channel: typeCaps.supportsChannels ? versionChannel : 'release',
        changelog: typeCaps.isSingleAsset ? '' : changelog.trim(),
        game_versions: typeCaps.supportsGameVersions ? selectedGameVersions : [],
        dependencies: typeCaps.supportsDependencies ? draftDependencies : [],
      });
      resetVersionForm();
      syncFromProject(updated);
      setMessage(
        typeCaps.isSingleAsset
          ? 'File uploaded and verified.'
          : 'Version uploaded and verified.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload file');
    } finally {
      setUploadingVersion(false);
    }
  };

  const startEditingVersion = (ver: ProjectDetail['versions'][number]) => {
    setEditingVersionId(ver.id);
    setEditVerChangelog(ver.changelog);
    setEditVerGameVersions([...ver.game_versions]);
    setEditVerDependencies(
      (ver.dependencies ?? []).map((d) => ({
        project_id: d.project_id,
        dependency_type: d.dependency_type,
      })),
    );
    setFieldErrors({});
  };

  const handleSaveVersionEdit = async (e: FormEvent, versionId: string) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (typeCaps.supportsGameVersions && editVerGameVersions.length === 0) {
      nextErrors.editGameVersions = 'Select at least one compatible Bedrock version.';
    }
    if (typeCaps.supportsDependencies) {
      const seenDeps = new Set<string>();
      editVerDependencies.forEach((d, idx) => {
        if (!d.project_id) {
          nextErrors[`edit_dep_${idx}`] = 'Select a dependency project or remove this row.';
        } else if (seenDeps.has(d.project_id)) {
          nextErrors[`edit_dep_${idx}`] = 'Duplicate dependency project.';
        } else {
          seenDeps.add(d.project_id);
        }
      });
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingVersionEdit(true);
    try {
      const updated = await updateProjectVersion(project.id, versionId, {
        changelog: editVerChangelog.trim(),
        game_versions: typeCaps.supportsGameVersions ? editVerGameVersions : [],
        dependencies: typeCaps.supportsDependencies ? editVerDependencies : [],
      });
      setEditingVersionId(null);
      syncFromProject(updated);
      setMessage('Version updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update version');
    } finally {
      setSavingVersionEdit(false);
    }
  };

  const handleDeleteVersion = async (versionId: string) => {
    setMessage(null);
    setError(null);
    try {
      const updated = await deleteProjectVersion(project.id, versionId);
      syncFromProject(updated);
      setMessage('Version deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete version');
    }
  };

  const handleSubmitReview = async () => {
    setMessage(null);
    setError(null);
    setSubmittingReview(true);
    try {
      const updated = await submitProjectForReview(project.id);
      syncFromProject(updated);
      setMessage('Project submitted for moderation review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit for review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleWithdrawReview = async () => {
    setMessage(null);
    setError(null);
    setSubmittingReview(true);
    try {
      const updated = await withdrawProjectSubmission(project.id);
      syncFromProject(updated);
      setMessage('Submission withdrawn back to draft.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to withdraw submission');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteProject = async (e: FormEvent) => {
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

  const navItems: Array<{
    id: ProjectSettingsSection;
    label: string;
    to: string;
    icon: typeof Settings;
  }> = [
    { id: 'settings', label: 'Settings', to: basePath, icon: Settings },
    ...(!isSkinProject
      ? [
          {
            id: 'description' as const,
            label: 'Description',
            to: `${basePath}/description`,
            icon: FileText,
          },
        ]
      : []),
    {
      id: 'versions',
      label: typeCaps.isSingleAsset ? 'File' : 'Versions',
      to: `${basePath}/versions`,
      icon: Layers,
    },
    ...(!isSkinProject
      ? [
          {
            id: 'gallery' as const,
            label: 'Gallery',
            to: `${basePath}/gallery`,
            icon: ImageIcon,
          },
        ]
      : []),
    { id: 'license', label: 'License', to: `${basePath}/license`, icon: Scale },
    { id: 'links', label: 'Links', to: `${basePath}/links`, icon: Link2 },
  ];

  const versionOptions: SelectOption<string>[] = bedrockVersions.map((v) => ({
    value: v.value,
    label: v.label,
  }));

  const effectiveSection: ProjectSettingsSection =
    isSkinProject && (section === 'description' || section === 'gallery') ? 'settings' : section;

  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="h-fit space-y-3">
        <Link
          to="/creator/projects"
          className="mc-btn w-full justify-start! px-3.5 py-2 text-sm font-bold text-muted hover:text-main"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Back to Projects</span>
        </Link>

        <aside className="mc-panel p-4 space-y-4" aria-label="Project Navigation">
        <div className="border-b-2 border-border pb-3.5 space-y-2.5">
          <div className="flex items-start gap-3">
            {project.icon_url ? (
              <img
                src={project.icon_url}
                alt={project.name}
                className="mc-slot h-12 w-12 shrink-0 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-12 w-12 shrink-0 items-center justify-center font-mono text-base font-black text-accent uppercase">
                {project.name.slice(0, 2)}
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="truncate text-base font-black text-main">{project.name}</div>
              <StatusBadge
                status={
                  project.status === 'published'
                    ? 'ok'
                    : project.status === 'rejected' || project.status === 'taken_down'
                      ? 'down'
                      : 'degraded'
                }
                label={project.status.replace('_', ' ')}
              />
            </div>
          </div>
          <p className="line-clamp-3 text-xs leading-relaxed text-muted">{project.summary}</p>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const active = effectiveSection === item.id;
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
          <div>
            <h1 className="text-2xl font-black text-main">
              {navItems.find((n) => n.id === effectiveSection)?.label ?? 'Project Settings'}
            </h1>
            <p className="mt-1 text-base text-muted">
              {effectiveSection === 'settings' &&
                'Manage project icon, core metadata, and publishing progress.'}
              {effectiveSection === 'description' && 'Write the full Markdown overview for your project page.'}
              {effectiveSection === 'versions' &&
                (project.project_type === 'skins'
                  ? 'Upload your 64×64, 64×32, or 128×128 PNG skin texture.'
                  : project.project_type === 'schematics'
                    ? 'Upload your .mcstructure building or contraption file.'
                    : typeCaps.isWorld
                      ? 'Upload .mcworld releases and compatible Bedrock versions.'
                      : 'Upload verified Bedrock release files and compatibility.')}
              {effectiveSection === 'gallery' && 'Showcase optional screenshots on your project page.'}
              {effectiveSection === 'license' && 'Choose an optional SPDX license or custom license URL.'}
              {effectiveSection === 'links' && 'Add optional source, issue tracker, wiki, Discord, or custom links.'}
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
        {(project.status === 'rejected' || project.status === 'taken_down') &&
          project.rejection_reason && (
            <div
              role="alert"
              className="border-2 border-status-err/45 bg-status-err/10 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-wider text-status-err">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {project.status === 'taken_down'
                    ? 'Taken Down by Moderation'
                    : 'Moderation Feedback • Action Required'}
                </span>
              </div>
              <p className="text-base text-main">{project.rejection_reason}</p>
              <p className="text-sm text-muted">
                {project.status === 'taken_down'
                  ? 'This project is hidden from public view and cannot be resubmitted until reinstated by a moderator.'
                  : 'Update your project details and resubmit for review when ready.'}
              </p>
            </div>
          )}

        {/* SETTINGS TAB */}
        {effectiveSection === 'settings' && (
          <>
            {/* Publishing Progress Checklist */}
            <div className="mc-panel-muted p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-main">Publishing Checklist</h2>
                <div className="flex items-center gap-3 font-mono text-xs font-bold">
                  <span className="text-accent">
                    {requiredCompleted} / {requiredItems.length} REQUIRED
                  </span>
                  <span className="text-muted">•</span>
                  <span className="text-logo-secondary">
                    {optionalCompleted} / {optionalItems.length} OPTIONAL
                  </span>
                </div>
              </div>

              {/* Progress bar for Required steps */}
              <div
                aria-label="Required checklist progress"
                className="h-2.5 w-full overflow-hidden rounded-xs border border-border bg-icon-bg"
              >
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${requiredPct}%` }}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="font-mono text-xs font-extrabold uppercase tracking-wider text-muted">
                    Required to Submit
                  </div>
                  <ul className="space-y-2">
                    {requiredItems.map((item) => (
                      <li key={item.label}>
                        <Link
                          to={item.to}
                          className="flex items-center gap-2.5 text-sm transition hover:text-accent"
                        >
                          {item.done ? (
                            <CheckCircle2 className="h-4 w-4 text-status-ok shrink-0" />
                          ) : (
                            <Circle className="h-4 w-4 text-muted shrink-0" />
                          )}
                          <span className={item.done ? 'text-main font-medium' : 'text-muted'}>
                            {item.label}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase tracking-wider text-logo-secondary">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Optional Insights</span>
                  </div>
                  <ul className="space-y-2">
                    {optionalItems.map((item) => (
                      <li key={item.label}>
                        <Link
                          to={item.to}
                          className="flex items-center gap-2.5 text-sm transition hover:text-accent"
                        >
                          {item.done ? (
                            <CheckCircle2 className="h-4 w-4 text-status-ok shrink-0" />
                          ) : (
                            <Circle className="h-4 w-4 text-muted/70 shrink-0" />
                          )}
                          <span className={item.done ? 'text-main font-medium' : 'text-muted'}>
                            {item.label}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                {project.status === 'under_review' ? (
                  <>
                    <span className="text-sm text-muted">
                      This project is queued for moderation review. Withdraw to draft if you need to
                      remove or replace releases.
                    </span>
                    <button
                      type="button"
                      disabled={submittingReview}
                      onClick={() => void handleWithdrawReview()}
                      className="mc-btn cursor-pointer px-4 py-2 text-sm font-bold text-accent disabled:opacity-60"
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" />
                      <span>{submittingReview ? 'Withdrawing...' : 'Withdraw to Draft'}</span>
                    </button>
                  </>
                ) : project.status === 'published' ? (
                  <span className="text-sm font-medium text-status-ok">
                    This project is published and live.
                  </span>
                ) : project.status === 'taken_down' ? (
                  <span className="text-sm font-medium text-status-err">
                    Taken down by moderation — resubmission is locked until reinstated by staff.
                  </span>
                ) : (
                  <>
                    <span className="text-sm text-muted">
                      {canSubmit
                        ? 'All required items are complete. Ready to submit for moderation.'
                        : `Complete all ${requiredItems.length} required items before submitting for review.`}
                    </span>
                    <button
                      type="button"
                      disabled={!canSubmit || submittingReview}
                      onClick={() => void handleSubmitReview()}
                      className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-4 w-4 shrink-0" />
                      <span>{submittingReview ? 'Submitting...' : 'Submit for Review'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Project Icon (Auto-generated from skin head for Skins, manual upload for other types) */}
            <div className="space-y-2">
              <div className="block font-mono text-base font-bold text-muted">Project Icon</div>
              {isSkinProject ? (
                <div className="mc-panel-muted flex items-center gap-4 p-4">
                  {project.icon_url ? (
                    <img
                      src={project.icon_url}
                      alt={project.name}
                      style={{ imageRendering: 'pixelated' }}
                      className="mc-slot h-20 w-20 shrink-0 object-cover"
                    />
                  ) : (
                    <div className="mc-slot flex h-20 w-20 shrink-0 items-center justify-center font-mono text-2xl font-black text-accent uppercase">
                      {project.name.slice(0, 2)}
                    </div>
                  )}
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-main">
                      Auto-generated from skin head
                    </p>
                    <p className="text-sm text-muted">
                      Skins do not require a manual icon. Uploading your `.png` in the File tab
                      automatically crops the character head (including hat layer) as your icon.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mc-panel-muted flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    {project.icon_url ? (
                      <img
                        src={project.icon_url}
                        alt={project.name}
                        className="mc-slot h-20 w-20 shrink-0 object-cover"
                      />
                    ) : (
                      <div className="mc-slot flex h-20 w-20 shrink-0 items-center justify-center font-mono text-2xl font-black text-accent uppercase">
                        {project.name.slice(0, 2)}
                      </div>
                    )}
                    <p className="text-sm text-muted">
                      PNG, JPEG, or WebP (max 2 MB), converted automatically to 256×256 WebP.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <input
                      ref={iconInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      aria-label="Upload project icon"
                      onChange={(e) => void handleIconSelected(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingIcon}
                      onClick={() => iconInputRef.current?.click()}
                      className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold disabled:opacity-60"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>{uploadingIcon ? 'Uploading...' : 'Upload Icon'}</span>
                    </button>
                    {project.icon_url && (
                      <button
                        type="button"
                        disabled={uploadingIcon}
                        onClick={() => void handleRemoveIcon()}
                        className="mc-btn-danger cursor-pointer px-3.5 py-2 text-sm font-bold disabled:opacity-60"
                      >
                        <Trash2 className="h-4 w-4 shrink-0" />
                        <span>Remove Icon</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Metadata Form (Type & URL locked) */}
            <form
              noValidate
              onSubmit={(e) => void handleSaveMetadata(e)}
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

              <div className={typeCaps.supportsEnvironment ? 'grid gap-4 sm:grid-cols-2' : ''}>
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

                {typeCaps.supportsEnvironment && (
                  <div>
                    <label
                      className="block font-mono text-base font-bold text-muted"
                      htmlFor="edit-proj-env"
                    >
                      Environment
                    </label>
                    <div className="mt-1">
                      <SelectInput
                        id="edit-proj-env"
                        ariaLabel="Environment"
                        value={environment}
                        options={ENVIRONMENT_OPTIONS}
                        onChange={setEnvironment}
                      />
                    </div>
                  </div>
                )}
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
                  htmlFor="edit-proj-categories"
                >
                  Categories
                </label>
                <div className="mt-1">
                  <MultiSelectInput
                    id="edit-proj-categories"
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
                Permanently remove this project and all uploaded versions.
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
                <form
                  noValidate
                  onSubmit={(e) => void handleDeleteProject(e)}
                  className="space-y-4"
                >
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
          </>
        )}

        {/* DESCRIPTION TAB */}
        {effectiveSection === 'description' && (
          <form
            noValidate
            onSubmit={(e) => void handleSaveDescription(e)}
            className="mc-panel-muted space-y-4 p-5"
          >
            <MarkdownEditor
              id="proj-description"
              label="Full Description (Markdown)"
              rows={14}
              value={description}
              onChange={(val) => {
                setDescription(val);
                clearFieldError('description');
              }}
              placeholder="Write installation steps, features, compatibility notes, and credits in Markdown..."
              error={fieldErrors.description}
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingDesc}
                className="mc-btn-accent cursor-pointer px-5 py-2.5 text-base font-bold disabled:opacity-60"
              >
                <Save className="h-4 w-4 shrink-0" />
                <span>{savingDesc ? 'Saving...' : 'Save Description'}</span>
              </button>
            </div>
          </form>
        )}

        {/* GALLERY TAB */}
        {effectiveSection === 'gallery' && (
          <div className="mc-panel-muted space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-main">Gallery Screenshots</h2>
                <p className="text-sm text-muted">
                  Optional showcase images (up to 8, converted to WebP).
                </p>
              </div>
              <span className="mc-slot px-2.5 py-0.5 font-mono text-xs font-bold text-logo-secondary">
                {project.gallery.length} / 8
              </span>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label
                  className="block font-mono text-sm font-bold text-muted"
                  htmlFor="gallery-caption"
                >
                  Caption (Optional)
                </label>
                <input
                  id="gallery-caption"
                  type="text"
                  value={galleryCaption}
                  onChange={(e) => setGalleryCaption(e.target.value)}
                  placeholder="Enter screenshot caption"
                  className="mc-input mt-1 w-full px-3 py-2 text-base"
                />
              </div>
              <div>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label="Upload gallery image"
                  onChange={(e) => void handleGallerySelected(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingGallery || project.gallery.length >= 8}
                  onClick={() => galleryInputRef.current?.click()}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-base font-bold disabled:opacity-60"
                >
                  <Upload className="h-4 w-4 shrink-0" />
                  <span>{uploadingGallery ? 'Uploading...' : 'Add Screenshot'}</span>
                </button>
              </div>
            </div>

            {project.gallery.length === 0 ? (
              <div className="mc-slot p-6 text-center text-sm text-muted">
                No screenshots uploaded yet.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {project.gallery.map((img) => (
                  <div key={img.id} className="mc-slot p-3 space-y-2">
                    <img
                      src={img.image_url}
                      alt={img.caption || project.name}
                      className="h-44 w-full rounded-xs object-cover border border-border"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm text-muted">
                        {img.caption || 'No caption'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove gallery image ${img.caption || img.id}`}
                        onClick={() => void handleDeleteGallery(img.id)}
                        className="mc-btn-danger cursor-pointer px-2.5 py-1 text-xs font-bold shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* LICENSE TAB */}
        {effectiveSection === 'license' && (
          <form
            noValidate
            onSubmit={(e) => void handleSaveLicense(e)}
            className="mc-panel-muted space-y-4 p-5"
          >
            <div>
              <label
                className="block font-mono text-base font-bold text-muted"
                htmlFor="proj-license"
              >
                License
              </label>
              <div className="mt-1">
                <SelectInput
                  id="proj-license"
                  ariaLabel="License"
                  searchable
                  searchPlaceholder="Search SPDX license..."
                  placeholder="Select a license"
                  value={licenseId}
                  hasError={Boolean(fieldErrors.licenseId)}
                  options={LICENSE_OPTIONS}
                  onChange={(val) => {
                    setLicenseId(val);
                    clearFieldError('licenseId');
                    if (val !== 'custom') {
                      setLicenseUrl('');
                      clearFieldError('licenseUrl');
                    }
                  }}
                />
              </div>
              <FieldError message={fieldErrors.licenseId} />
            </div>

            {licenseId === 'custom' && (
              <div>
                <label
                  className="block font-mono text-base font-bold text-muted"
                  htmlFor="proj-license-url"
                >
                  Custom License URL
                </label>
                <input
                  id="proj-license-url"
                  type="url"
                  aria-invalid={Boolean(fieldErrors.licenseUrl)}
                  value={licenseUrl}
                  onChange={(e) => {
                    setLicenseUrl(e.target.value);
                    clearFieldError('licenseUrl');
                  }}
                  placeholder="https://example.com/license"
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.licenseUrl))}`}
                />
                <FieldError message={fieldErrors.licenseUrl} />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {licenseId && (
                <button
                  type="button"
                  onClick={() => {
                    setLicenseId('');
                    setLicenseUrl('');
                    clearFieldError('licenseUrl');
                  }}
                  className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold text-muted"
                >
                  Clear Selection
                </button>
              )}
              <button
                type="submit"
                disabled={savingLicense}
                className="mc-btn-accent ml-auto cursor-pointer px-5 py-2.5 text-base font-bold disabled:opacity-60"
              >
                <Save className="h-4 w-4 shrink-0" />
                <span>{savingLicense ? 'Saving...' : 'Save License'}</span>
              </button>
            </div>
          </form>
        )}

        {/* LINKS TAB */}
        {effectiveSection === 'links' && (
          <form
            noValidate
            onSubmit={(e) => void handleSaveLinks(e)}
            className="mc-panel-muted space-y-5 p-5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  className="block font-mono text-sm font-bold text-muted"
                  htmlFor="proj-source-url"
                >
                  Source Code URL
                </label>
                <input
                  id="proj-source-url"
                  type="url"
                  aria-invalid={Boolean(fieldErrors.sourceUrl)}
                  value={sourceUrl}
                  onChange={(e) => {
                    setSourceUrl(e.target.value);
                    clearFieldError('sourceUrl');
                  }}
                  placeholder="https://github.com/..."
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.sourceUrl))}`}
                />
                <FieldError message={fieldErrors.sourceUrl} />
              </div>

              <div>
                <label
                  className="block font-mono text-sm font-bold text-muted"
                  htmlFor="proj-issues-url"
                >
                  Issue Tracker URL
                </label>
                <input
                  id="proj-issues-url"
                  type="url"
                  aria-invalid={Boolean(fieldErrors.issuesUrl)}
                  value={issuesUrl}
                  onChange={(e) => {
                    setIssuesUrl(e.target.value);
                    clearFieldError('issuesUrl');
                  }}
                  placeholder="https://github.com/.../issues"
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.issuesUrl))}`}
                />
                <FieldError message={fieldErrors.issuesUrl} />
              </div>

              <div>
                <label
                  className="block font-mono text-sm font-bold text-muted"
                  htmlFor="proj-wiki-url"
                >
                  Wiki / Docs URL
                </label>
                <input
                  id="proj-wiki-url"
                  type="url"
                  aria-invalid={Boolean(fieldErrors.wikiUrl)}
                  value={wikiUrl}
                  onChange={(e) => {
                    setWikiUrl(e.target.value);
                    clearFieldError('wikiUrl');
                  }}
                  placeholder="https://..."
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.wikiUrl))}`}
                />
                <FieldError message={fieldErrors.wikiUrl} />
              </div>

              <div>
                <label
                  className="block font-mono text-sm font-bold text-muted"
                  htmlFor="proj-discord-url"
                >
                  Discord Invite URL
                </label>
                <input
                  id="proj-discord-url"
                  type="url"
                  aria-invalid={Boolean(fieldErrors.discordUrl)}
                  value={discordUrl}
                  onChange={(e) => {
                    setDiscordUrl(e.target.value);
                    clearFieldError('discordUrl');
                  }}
                  placeholder="https://discord.gg/..."
                  className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.discordUrl))}`}
                />
                <FieldError message={fieldErrors.discordUrl} />
              </div>
            </div>

            {/* Custom Links */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-main">Custom Links</h2>
                  <p className="text-xs text-muted">Add up to 6 custom external links.</p>
                </div>
                <button
                  type="button"
                  disabled={customLinks.length >= 6}
                  onClick={() => setCustomLinks((prev) => [...prev, { label: '', url: '' }])}
                  className="mc-btn cursor-pointer px-3 py-1.5 text-sm font-bold disabled:opacity-50"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>Add Custom Link</span>
                </button>
              </div>

              {customLinks.length > 0 && (
                <div className="space-y-3">
                  {customLinks.map((item, idx) => (
                    <div
                      key={idx}
                      className="mc-slot grid gap-3 p-3 sm:grid-cols-[180px_1fr_auto] sm:items-start"
                    >
                      <div>
                        <label
                          className="block font-mono text-xs font-bold text-muted"
                          htmlFor={`custom-link-label-${idx}`}
                        >
                          Label
                        </label>
                        <input
                          id={`custom-link-label-${idx}`}
                          type="text"
                          aria-invalid={Boolean(fieldErrors[`customLabel_${idx}`])}
                          value={item.label}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomLinks((prev) =>
                              prev.map((row, rIdx) => (rIdx === idx ? { ...row, label: val } : row)),
                            );
                            clearFieldError(`customLabel_${idx}`);
                          }}
                          placeholder="e.g. Support"
                          className={`mc-input mt-1 w-full px-2.5 py-1.5 text-sm ${fieldInvalidClass(Boolean(fieldErrors[`customLabel_${idx}`]))}`}
                        />
                        <FieldError message={fieldErrors[`customLabel_${idx}`]} />
                      </div>

                      <div>
                        <label
                          className="block font-mono text-xs font-bold text-muted"
                          htmlFor={`custom-link-url-${idx}`}
                        >
                          URL
                        </label>
                        <input
                          id={`custom-link-url-${idx}`}
                          type="url"
                          aria-invalid={Boolean(fieldErrors[`customUrl_${idx}`])}
                          value={item.url}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomLinks((prev) =>
                              prev.map((row, rIdx) => (rIdx === idx ? { ...row, url: val } : row)),
                            );
                            clearFieldError(`customUrl_${idx}`);
                          }}
                          placeholder="https://..."
                          className={`mc-input mt-1 w-full px-2.5 py-1.5 font-mono text-sm ${fieldInvalidClass(Boolean(fieldErrors[`customUrl_${idx}`]))}`}
                        />
                        <FieldError message={fieldErrors[`customUrl_${idx}`]} />
                      </div>

                      <button
                        type="button"
                        aria-label={`Remove custom link ${idx + 1}`}
                        onClick={() =>
                          setCustomLinks((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                        }
                        className="mc-btn-danger sm:mt-5 cursor-pointer px-2.5 py-1.5 text-sm font-bold"
                      >
                        <Trash2 className="h-4 w-4 shrink-0" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingLinks}
                className="mc-btn-accent cursor-pointer px-5 py-2.5 text-base font-bold disabled:opacity-60"
              >
                <Save className="h-4 w-4 shrink-0" />
                <span>{savingLinks ? 'Saving...' : 'Save Links'}</span>
              </button>
            </div>
          </form>
        )}

        {/* VERSIONS / FILE TAB */}
        {effectiveSection === 'versions' && (() => {
          const lookupOptions: SelectOption<string>[] = lookupResults.map((item) => ({
            value: item.id,
            label: item.name,
            description: `${getDiscoverCategory(item.project_type)?.label ?? item.project_type} • ${item.owner_name}`,
            avatarName: item.name,
            avatarUrl: item.icon_url,
          }));
          const reqExt = expectedPackExtension(project.project_type);
          const isSkin = project.project_type === 'skins';

          return (
          <div className="space-y-6">
            <form
              noValidate
              onSubmit={(e) => void handleUploadVersion(e)}
              className="mc-panel-muted space-y-4 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-main">
                  {typeCaps.isSingleAsset
                    ? project.versions.length > 0
                      ? 'Replace Active File'
                      : 'Upload File'
                    : 'Upload New Version'}
                </h2>
                {versionFile && (
                  <button
                    type="button"
                    onClick={resetVersionForm}
                    className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold text-muted"
                  >
                    <X className="h-3.5 w-3.5 shrink-0" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>

              {/* Step 1: Drag & Drop or Select File First */}
              <div>
                <label
                  className="block font-mono text-sm font-bold text-muted"
                  htmlFor="ver-file"
                >
                  {isSkin
                    ? 'Skin Image (.png — 64×64, 64×32, or 128×128 — Max 2 MB)'
                    : project.project_type === 'schematics'
                      ? 'Schematic File (.mcstructure — Max 50 MB)'
                      : typeCaps.isWorld
                        ? 'World File (.mcworld — Max 50 MB)'
                        : `Package File (${reqExt} — Max 50 MB)`}
                </label>
                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingFile(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingFile(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingFile(false);
                    const dropped = e.dataTransfer?.files?.[0] ?? null;
                    void handleVersionFileSelected(dropped);
                  }}
                  className={`mt-1.5 rounded-xs border-2 border-dashed p-5 transition ${
                    fieldErrors.versionFile
                      ? 'border-status-err bg-status-err/5'
                      : isDraggingFile
                        ? 'border-accent bg-accent/10'
                        : 'border-border bg-icon-bg/40 hover:border-accent/60'
                  }`}
                >
                  <input
                    id="ver-file"
                    ref={versionFileInputRef}
                    type="file"
                    accept={isSkin ? 'image/png,.png' : reqExt}
                    aria-invalid={Boolean(fieldErrors.versionFile)}
                    onChange={(e) => void handleVersionFileSelected(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                  <div className="flex flex-col items-center justify-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="mc-slot flex h-11 w-11 shrink-0 items-center justify-center text-accent">
                        {isSkin ? <ImageIcon className="h-5 w-5" /> : <FileArchive className="h-5 w-5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-mono text-sm font-bold text-main">
                          {versionFile
                            ? `${versionFile.name} (${formatBytes(versionFile.size)})`
                            : `Drag & drop your ${reqExt} file here`}
                        </div>
                        <p className="text-xs text-muted">
                          {versionFile
                            ? typeCaps.isSingleAsset
                              ? 'File ready to upload. Uploading will replace the active file.'
                              : 'Package ready. Edit details below or drop another file to replace.'
                            : isSkin
                              ? 'Or click browse to select a standard PNG skin texture'
                              : typeCaps.isSingleAsset
                                ? `Or click browse to select a ${reqExt} file`
                                : typeCaps.isWorld
                                  ? 'Or click browse to select a .mcworld file'
                                  : 'Or click browse to select a file and auto-read manifest.json'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => versionFileInputRef.current?.click()}
                      className="mc-btn-accent shrink-0 cursor-pointer px-4 py-2 text-sm font-bold"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>
                        {versionFile
                          ? 'Change File'
                          : `Select ${reqExt} File`}
                      </span>
                    </button>
                  </div>
                </div>
                <FieldError message={fieldErrors.versionFile} />
              </div>

              {versionFile && (
                <>
                  {packInspection && (
                    <div className="mc-slot space-y-2 p-3.5 text-sm">
                      {packInspection.skinDimensions ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-accent">
                              Detected PNG Skin
                            </span>
                            <span className="font-mono text-xs font-bold text-main">
                              {packInspection.skinDimensions.width} ×{' '}
                              {packInspection.skinDimensions.height} px
                            </span>
                          </div>
                          {packInspection.warning && (
                            <div className="text-xs text-status-err">
                              {packInspection.warning}
                            </div>
                          )}
                        </div>
                      ) : packInspection.manifests.length > 0 ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-accent">
                              Detected manifest.json
                            </span>
                            {typeCaps.supportsEnvironment &&
                              packInspection.suggestedEnvironment &&
                              packInspection.suggestedEnvironment !== project.environment && (
                                <span className="font-mono text-xs text-logo-secondary">
                                  Manifest suggests{' '}
                                  {ENVIRONMENT_OPTIONS.find(
                                    (o) => o.value === packInspection.suggestedEnvironment,
                                  )?.label ?? packInspection.suggestedEnvironment}
                                </span>
                              )}
                          </div>
                          <div className="space-y-1.5">
                            {packInspection.manifests.map((m, idx) => (
                              <div
                                key={`${m.uuid}-${idx}`}
                                className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted"
                              >
                                <span className="font-bold text-main">{m.name}</span>
                                {m.version && <span>v{m.version}</span>}
                                {m.minEngineVersion && <span>• min engine {m.minEngineVersion}</span>}
                                {m.moduleTypes.length > 0 && (
                                  <span>• modules: {m.moduleTypes.join(', ')}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </>
                      ) : packInspection.warning ? (
                        <div className="text-xs text-status-err">{packInspection.warning}</div>
                      ) : (
                        <div className="text-xs text-muted">
                          {typeCaps.isSingleAsset
                            ? 'File verified locally and ready to upload.'
                            : 'Package selected. Fill in version number and compatible Bedrock versions below.'}
                        </div>
                      )}
                    </div>
                  )}

                  {!typeCaps.isSingleAsset && (
                    <div className={typeCaps.supportsChannels ? 'grid gap-4 sm:grid-cols-2' : ''}>
                      <div>
                        <label
                          className="block font-mono text-sm font-bold text-muted"
                          htmlFor="ver-number"
                        >
                          Version Number
                        </label>
                        <input
                          id="ver-number"
                          type="text"
                          aria-invalid={Boolean(fieldErrors.versionNumber)}
                          value={versionNumber}
                          onChange={(e) => {
                            setVersionNumber(e.target.value);
                            clearFieldError('versionNumber');
                          }}
                          placeholder="1.0.0"
                          className={`mc-input mt-1 w-full px-3 py-2 font-mono text-base ${fieldInvalidClass(Boolean(fieldErrors.versionNumber))}`}
                        />
                        <FieldError message={fieldErrors.versionNumber} />
                      </div>

                      {typeCaps.supportsChannels && (
                        <div>
                          <label
                            className="block font-mono text-sm font-bold text-muted"
                            htmlFor="ver-channel"
                          >
                            Release Channel
                          </label>
                          <div className="mt-1">
                            <SelectInput
                              id="ver-channel"
                              ariaLabel="Release Channel"
                              value={versionChannel}
                              options={CHANNEL_OPTIONS}
                              onChange={setVersionChannel}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {typeCaps.supportsGameVersions && (
                    <div>
                      <label
                        className="block font-mono text-sm font-bold text-muted"
                        htmlFor="ver-bedrock"
                      >
                        Bedrock Compatibility
                      </label>
                      <div className="mt-1">
                        <MultiSelectInput
                          id="ver-bedrock"
                          ariaLabel="Bedrock Compatibility"
                          placeholder="Select compatible Bedrock versions"
                          searchPlaceholder="Search Bedrock version (e.g. 26.66, 1.21)..."
                          values={selectedGameVersions}
                          hasError={Boolean(fieldErrors.gameVersions)}
                          options={versionOptions}
                          onChange={(next) => {
                            setSelectedGameVersions(next);
                            clearFieldError('gameVersions');
                          }}
                        />
                      </div>
                      <FieldError message={fieldErrors.gameVersions} />
                    </div>
                  )}

                  {!typeCaps.isSingleAsset && (
                    <>
                      <MarkdownEditor
                        id="ver-changelog"
                        label={typeCaps.isWorld ? 'Update Notes (Optional, Markdown)' : 'Changelog (Markdown)'}
                        rows={5}
                        value={changelog}
                        onChange={setChangelog}
                        placeholder="Describe changes in this release using Markdown..."
                      />

                      {typeCaps.supportsDependencies && (
                        <DependencyListEditor
                          idPrefix="new"
                          dependencies={draftDependencies}
                          onChange={setDraftDependencies}
                          lookupOptions={lookupOptions}
                          lookupCache={lookupCache}
                          onSearch={runProjectLookup}
                          fieldErrors={fieldErrors}
                          clearFieldError={clearFieldError}
                        />
                      )}
                    </>
                  )}

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={uploadingVersion}
                      className="mc-btn-accent cursor-pointer px-5 py-2.5 text-base font-bold disabled:opacity-60"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>
                        {uploadingVersion
                          ? 'Uploading...'
                          : typeCaps.isSingleAsset
                            ? project.versions.length > 0
                              ? 'Replace File'
                              : 'Upload File'
                            : 'Upload Version'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </form>

            {/* Versions / Active File List */}
            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-main">
                {typeCaps.isSingleAsset
                  ? 'Active File'
                  : `Uploaded Versions (${project.versions.length})`}
              </h2>
              {project.versions.length === 0 ? (
                <div className="mc-slot p-6 text-center text-sm text-muted">
                  {typeCaps.isSingleAsset ? 'No file uploaded yet.' : 'No versions uploaded yet.'}
                </div>
              ) : (
                project.versions.map((ver) => {
                  const isEditing = editingVersionId === ver.id;
                  const manifestObj = ver.manifest_json as
                    | { width?: number; height?: number }
                    | null
                    | undefined;
                  const skinDims =
                    isSkin &&
                    manifestObj &&
                    typeof manifestObj.width === 'number' &&
                    typeof manifestObj.height === 'number'
                      ? `${manifestObj.width}×${manifestObj.height}`
                      : null;

                  return (
                    <div key={ver.id} className="mc-panel-muted p-4 space-y-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3.5 min-w-0">
                          {isSkin && (
                            <div className="mc-slot flex h-24 w-20 shrink-0 items-center justify-center p-1">
                              <Skin3DViewer
                                skinUrl={ver.file_url}
                                alt={project.name}
                                width={68}
                                height={84}
                                interactive
                              />
                            </div>
                          )}
                          <div className="min-w-0 space-y-1.5">
                            {typeCaps.isSingleAsset ? (
                              <>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-base font-black text-main break-all">
                                    {ver.file_name}
                                  </span>
                                  <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-accent">
                                    {formatBytes(ver.file_size)}
                                  </span>
                                  {skinDims && (
                                    <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-logo-secondary">
                                      {skinDims} px
                                    </span>
                                  )}
                                </div>
                                {typeCaps.supportsGameVersions && ver.game_versions.length > 0 && (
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
                                )}
                              </>
                            ) : (
                              <>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-lg font-black text-main">
                                    {ver.version_number}
                                  </span>
                                  {typeCaps.supportsChannels && (
                                    <span className="mc-slot px-2 py-0.5 font-mono text-xs font-bold text-accent uppercase">
                                      {ver.channel}
                                    </span>
                                  )}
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
                                {typeCaps.supportsDependencies &&
                                  ver.dependencies &&
                                  ver.dependencies.length > 0 && (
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
                              </>
                            )}
                            <div className="font-mono text-xs text-muted break-all">
                              SHA-256: {ver.sha256}
                            </div>
                            {!isEditing && !typeCaps.isSingleAsset && ver.changelog && (
                              <p className="text-sm text-muted">{ver.changelog}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={ver.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mc-btn px-3 py-2 text-sm font-bold text-accent"
                          >
                            <Download className="h-4 w-4 shrink-0" />
                          </a>
                          {(!typeCaps.isSingleAsset || typeCaps.supportsGameVersions) && (
                            <button
                              type="button"
                              disabled={project.status === 'under_review'}
                              aria-label={
                                typeCaps.isSingleAsset
                                  ? `Edit file ${ver.file_name}`
                                  : `Edit version ${ver.version_number}`
                              }
                              onClick={() =>
                                isEditing ? setEditingVersionId(null) : startEditingVersion(ver)
                              }
                              className="mc-btn cursor-pointer px-3 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Pencil className="h-4 w-4 shrink-0" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={project.status === 'under_review'}
                            aria-label={
                              typeCaps.isSingleAsset
                                ? `Delete file ${ver.file_name}`
                                : `Delete version ${ver.version_number}`
                            }
                            onClick={() => void handleDeleteVersion(ver.id)}
                            className="mc-btn-danger cursor-pointer px-3 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4 shrink-0" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (!typeCaps.isSingleAsset || typeCaps.supportsGameVersions) && (
                        <form
                          noValidate
                          onSubmit={(e) => void handleSaveVersionEdit(e, ver.id)}
                          className="border-t-2 border-border pt-4 space-y-4"
                        >
                          {typeCaps.supportsGameVersions && (
                            <div>
                              <label
                                className="block font-mono text-sm font-bold text-muted"
                                htmlFor={`edit-ver-bedrock-${ver.id}`}
                              >
                                Bedrock Compatibility
                              </label>
                              <div className="mt-1">
                                <MultiSelectInput
                                  id={`edit-ver-bedrock-${ver.id}`}
                                  ariaLabel={`Edit Bedrock Compatibility ${ver.version_number}`}
                                  placeholder="Select compatible Bedrock versions"
                                  values={editVerGameVersions}
                                  hasError={Boolean(fieldErrors.editGameVersions)}
                                  options={versionOptions}
                                  onChange={(next) => {
                                    setEditVerGameVersions(next);
                                    clearFieldError('editGameVersions');
                                  }}
                                />
                              </div>
                              <FieldError message={fieldErrors.editGameVersions} />
                            </div>
                          )}

                          {!typeCaps.isSingleAsset && (
                            <MarkdownEditor
                              id={`edit-ver-changelog-${ver.id}`}
                              label={typeCaps.isWorld ? 'Update Notes (Markdown)' : 'Changelog (Markdown)'}
                              rows={4}
                              value={editVerChangelog}
                              onChange={setEditVerChangelog}
                              placeholder="Describe changes in this release using Markdown..."
                            />
                          )}

                          {typeCaps.supportsDependencies && (
                            <DependencyListEditor
                              idPrefix="edit"
                              dependencies={editVerDependencies}
                              onChange={setEditVerDependencies}
                              lookupOptions={lookupOptions}
                              lookupCache={lookupCache}
                              onSearch={runProjectLookup}
                              fieldErrors={fieldErrors}
                              clearFieldError={clearFieldError}
                            />
                          )}

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingVersionId(null)}
                              className="mc-btn cursor-pointer px-4 py-2 text-sm font-bold text-muted"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingVersionEdit}
                              className="mc-btn-accent cursor-pointer px-4 py-2 text-sm font-bold disabled:opacity-60"
                            >
                              <Save className="h-4 w-4 shrink-0" />
                              <span>{savingVersionEdit ? 'Saving...' : 'Save Version'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
          );
        })()}
      </section>
    </div>
  );
}
