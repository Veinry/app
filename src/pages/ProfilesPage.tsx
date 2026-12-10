import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Compass,
  Download,
  FolderOpen,
  Gamepad2,
  Loader2,
  Package,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BedrockVersionOption } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { SelectInput, type SelectOption } from '../components/CustomInputs';
import {
  MINECRAFT_BLOCKS,
  MinecraftBlockIcon,
  resolveMinecraftBlockId,
  type MinecraftBlockId,
} from '../components/MinecraftBlockIcon';
import { XboxAccountModal } from '../components/XboxAccountModal';
import { useLauncher } from '../launcher/LauncherContext';
import { usePlatform } from '../platform/context';
import type { BedrockRuntimeKind, BedrockVersionCatalog, ProfileDetail } from '../platform/types';
import { Link } from '../router/Router';

const FALLBACK_RELEASE_VERSIONS = [
  '26.65',
  '26.63',
  '26.62',
  '26.60',
  '26.52',
  '26.51',
  '26.50',
  '26.45',
  '1.21.132',
  '1.21.131',
  '1.21.130',
  '1.21.124',
  '1.21.123',
  '1.21.122',
  '1.21.121',
  '1.21.120',
  '1.21.114',
  '1.21.113',
  '1.21.111',
  '1.21.101',
  '1.21.100',
  '1.21.94',
  '1.21.93',
  '1.21.92',
  '1.21.90',
  '1.21.82',
  '1.21.81',
  '1.21.80',
  '1.21.73',
  '1.21.72',
  '1.21.71',
  '1.21.70',
  '1.21.62',
  '1.21.61',
  '1.21.60',
  '1.21.51',
  '1.21.50',
  '1.21.44',
  '1.21.43',
  '1.21.41',
  '1.21.40',
  '1.21.31',
  '1.21.30',
  '1.21.23',
  '1.21.22',
  '1.21.21',
  '1.21.20',
  '1.21.2',
  '1.21.1',
  '1.21.0',
  '1.20.81',
  '1.20.80',
  '1.20.73',
  '1.20.72',
  '1.20.62',
  '1.20.60',
  '1.20.51',
  '1.20.50',
  '1.20.41',
  '1.20.40',
  '1.20.32',
  '1.20.31',
  '1.20.30',
  '1.20.15',
  '1.20.12',
  '1.20.10',
  '1.20.1',
  '1.20.0',
  '1.19.83',
  '1.19.81',
  '1.19.80',
  '1.19.73',
  '1.19.71',
  '1.19.70',
  '1.19.63',
  '1.19.62',
  '1.19.60',
  '1.19.51',
  '1.19.50',
  '1.19.41',
  '1.19.40',
  '1.19.31',
  '1.19.30',
  '1.19.22',
  '1.19.21',
  '1.19.20',
  '1.19.11',
  '1.19.10',
  '1.19.2',
  '1.19.0',
  '1.18.31',
  '1.18.30',
];

const FALLBACK_PREVIEW_VERSIONS = [
  '27.0.20',
  '26.70.26',
  '26.70.24',
  '26.70.23',
  '26.70.22',
  '26.70.21',
  '26.70.20',
  '26.60.30',
  '1.21.120.20',
  '1.21.70.20',
  '1.21.60.25',
  '1.21.50.29',
  '1.21.40.25',
  '1.21.30.25',
  '1.21.20.24',
  '1.21.10.24',
  '1.21.0.26',
  '1.20.80.24',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPreviewVersionString(version: string): boolean {
  const parts = version.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length >= 4 && parts[0] === 1) {
    return Number.isFinite(parts[3]) && parts[3] >= 20;
  }
  if (parts.length >= 3 && Number.isFinite(parts[0]) && parts[0] >= 26) {
    return true;
  }
  return false;
}

function isPreviewInstallation(v: { runtime_kind: BedrockRuntimeKind | string; version: string }): boolean {
  if (v.runtime_kind === 'preview') return true;
  if (v.runtime_kind === 'android') return isPreviewVersionString(v.version);
  return false;
}

function runtimeBadgeLabel(kind: BedrockRuntimeKind | string): string {
  switch (kind) {
    case 'gdk':
      return 'GDK';
    case 'uwp':
      return 'UWP';
    case 'preview':
      return 'PREVIEW';
    case 'linux_winegdk':
      return 'WINEGDK';
    case 'linux_mcpelauncher':
      return 'LINUX';
    case 'android':
      return 'ANDROID';
    default:
      return String(kind || '').trim().toUpperCase();
  }
}

function buildVersionSelectOptions(
  channel: 'release' | 'preview',
  installedVersions: ReadonlyArray<{ version: string; runtime_kind: BedrockRuntimeKind | string }>,
  nativeCatalog: BedrockVersionCatalog | null,
  catalogVersions: ReadonlyArray<BedrockVersionOption>,
): SelectOption[] {
  const seen = new Set<string>();
  const opts: SelectOption[] = [];

  for (const v of installedVersions) {
    const matchesChannel =
      channel === 'preview' ? isPreviewInstallation(v) : !isPreviewInstallation(v);
    if (!matchesChannel || seen.has(v.version)) continue;
    seen.add(v.version);
    opts.push({
      value: v.version,
      label: channel === 'preview' ? `${v.version} Preview` : v.version,
      description: `Installed locally (${runtimeBadgeLabel(v.runtime_kind)})`,
    });
  }

  if (channel === 'preview') {
    const previewPool =
      nativeCatalog && nativeCatalog.preview.length > 0
        ? nativeCatalog.preview
        : FALLBACK_PREVIEW_VERSIONS;
    for (const pv of previewPool) {
      if (seen.has(pv)) continue;
      seen.add(pv);
      opts.push({
        value: pv,
        label: `${pv} Preview`,
        description: 'Preview / Beta build — downloads automatically',
      });
    }
  } else {
    const releasePool =
      nativeCatalog && nativeCatalog.release.length > 0
        ? nativeCatalog.release
        : catalogVersions.length > 0
          ? catalogVersions.map((c) => c.value)
          : FALLBACK_RELEASE_VERSIONS;
    for (const rv of releasePool) {
      if (seen.has(rv)) continue;
      seen.add(rv);
      opts.push({
        value: rv,
        label: rv,
        description: 'Stable release — downloads automatically',
      });
    }
  }

  return opts;
}

export function ProfilesPage({
  bedrockVersionsLoader,
}: {
  bedrockVersionsLoader?: () => Promise<BedrockVersionOption[]>;
}) {
  const { bridge, capabilities } = usePlatform();
  const { listBedrockVersions } = useAuth();
  const {
    status,
    profiles,
    activeProfileId,
    setActiveProfileId,
    versions,
    localPacks,
    xboxAccounts,
    linuxEngineStatus,
    provisioningInstances,
    gameStates,
    createInstance,
    updateInstance,
    launchActiveProfile,
    refreshLauncher,
    setNotice,
  } = useLauncher();
  const launcher = bridge.launcher;

  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    activeProfileId ?? profiles[0]?.id ?? null,
  );
  const [profileDetail, setProfileDetail] = useState<ProfileDetail | null>(null);
  const [catalogVersions, setCatalogVersions] = useState<BedrockVersionOption[]>([]);
  const [nativeCatalog, setNativeCatalog] = useState<BedrockVersionCatalog | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Create Instance modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newChannel, setNewChannel] = useState<'release' | 'preview'>('release');
  const [newBedrockVersion, setNewBedrockVersion] = useState(versions[0]?.version ?? '26.65');
  const [newBlockIcon, setNewBlockIcon] = useState<MinecraftBlockId>('grass');
  const [showCustomFolder, setShowCustomFolder] = useState(false);
  const [customFolderDir, setCustomFolderDir] = useState('');

  // Update / Change Version modal for existing instance
  const [editOpen, setEditOpen] = useState(false);
  const [editProfileId, setEditProfileId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editChannel, setEditChannel] = useState<'release' | 'preview'>('release');
  const [editBedrockVersion, setEditBedrockVersion] = useState('');
  const [editBlockIcon, setEditBlockIcon] = useState<MinecraftBlockId>('grass');
  const [editShowCustomFolder, setEditShowCustomFolder] = useState(false);
  const [editCustomFolderDir, setEditCustomFolderDir] = useState('');

  // Icon picker modal for existing instance
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  // Library picker modal
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [importSkinModel, setImportSkinModel] = useState<'classic' | 'slim'>('classic');
  const [dragOverInstance, setDragOverInstance] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const [xboxModalOpen, setXboxModalOpen] = useState(false);

  // Confirmation modals
  const [deleteInstanceTarget, setDeleteInstanceTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [removePackTarget, setRemovePackTarget] = useState<{
    profileId: string;
    packId: string;
    packName: string;
  } | null>(null);

  const openCreateModal = useCallback(() => {
    const firstRelease = versions.find((v) => !isPreviewInstallation(v)) ?? versions[0];
    setNewName('');
    setNewChannel(firstRelease && isPreviewInstallation(firstRelease) ? 'preview' : 'release');
    setNewBedrockVersion(
      firstRelease?.version ??
        (capabilities.platform === 'android' ? '1.26.66.1' : '26.65'),
    );
    setNewBlockIcon('grass');
    setShowCustomFolder(false);
    setCustomFolderDir('');
    setCreateOpen(true);
  }, [capabilities.platform, versions]);

  const handleChannelChange = (nextChannel: 'release' | 'preview') => {
    setNewChannel(nextChannel);
    const installedForChannel = versions.find((v) =>
      nextChannel === 'preview' ? isPreviewInstallation(v) : !isPreviewInstallation(v),
    );
    if (installedForChannel) {
      setNewBedrockVersion(installedForChannel.version);
      return;
    }
    if (nextChannel === 'preview') {
      const previewPool =
        nativeCatalog && nativeCatalog.preview.length > 0
          ? nativeCatalog.preview
          : FALLBACK_PREVIEW_VERSIONS;
      setNewBedrockVersion(previewPool[0] ?? '26.65.24');
    } else {
      const releasePool =
        nativeCatalog && nativeCatalog.release.length > 0
          ? nativeCatalog.release
          : catalogVersions.length > 0
            ? catalogVersions.map((c) => c.value)
            : FALLBACK_RELEASE_VERSIONS;
      setNewBedrockVersion(releasePool[0] ?? '26.65');
    }
  };

  useEffect(() => {
    if (profiles.length === 0) {
      setSelectedProfileId(null);
      return;
    }
    if (!selectedProfileId || !profiles.some((p) => p.id === selectedProfileId)) {
      setSelectedProfileId(
        activeProfileId && profiles.some((p) => p.id === activeProfileId)
          ? activeProfileId
          : profiles[0].id,
      );
    }
  }, [activeProfileId, profiles, selectedProfileId]);

  useEffect(() => {
    if (!createOpen && !editOpen) return;
    let active = true;
    if (catalogVersions.length === 0) {
      const loader = bedrockVersionsLoader ?? (() => listBedrockVersions());
      loader()
        .then((list) => {
          if (active) setCatalogVersions(list);
        })
        .catch(() => {
          // Offline fallback handled in versionOptions
        });
    }
    if (!nativeCatalog && launcher?.getBedrockVersionCatalog) {
      launcher
        .getBedrockVersionCatalog()
        .then((cat) => {
          if (active) setNativeCatalog(cat);
        })
        .catch(() => {
          // Fallback lists handled in versionOptions
        });
    }
    return () => {
      active = false;
    };
  }, [
    bedrockVersionsLoader,
    catalogVersions.length,
    createOpen,
    editOpen,
    launcher,
    listBedrockVersions,
    nativeCatalog,
  ]);

  const loadSelectedDetail = useCallback(
    async (profileId: string | null) => {
      if (!launcher || !profileId) {
        setProfileDetail(null);
        return;
      }
      try {
        const detail = await launcher.getProfileDetail(profileId);
        setProfileDetail(detail);
      } catch (err) {
        setNotice({
          tone: 'err',
          text: err instanceof Error ? err.message : 'Failed to load instance details.',
        });
      }
    },
    [launcher, setNotice],
  );

  useEffect(() => {
    void loadSelectedDetail(selectedProfileId);
  }, [loadSelectedDetail, selectedProfileId, versions]);

  const matchedLocalVersionForModal = useMemo(() => {
    return (
      versions.find((v) => {
        if (v.version !== newBedrockVersion) return false;
        return newChannel === 'preview' ? isPreviewInstallation(v) : !isPreviewInstallation(v);
      }) ?? null
    );
  }, [newBedrockVersion, newChannel, versions]);

  const matchedLocalVersionForEdit = useMemo(() => {
    return (
      versions.find((v) => {
        if (v.version !== editBedrockVersion) return false;
        return editChannel === 'preview' ? isPreviewInstallation(v) : !isPreviewInstallation(v);
      }) ?? null
    );
  }, [editBedrockVersion, editChannel, versions]);

  const versionOptions = useMemo<SelectOption[]>(
    () => buildVersionSelectOptions(newChannel, versions, nativeCatalog, catalogVersions),
    [catalogVersions, nativeCatalog, newChannel, versions],
  );

  const editVersionOptions = useMemo<SelectOption[]>(() => {
    const base = buildVersionSelectOptions(editChannel, versions, nativeCatalog, catalogVersions);
    if (editBedrockVersion && !base.some((o) => o.value === editBedrockVersion)) {
      return [
        {
          value: editBedrockVersion,
          label: editChannel === 'preview' ? `${editBedrockVersion} Preview` : editBedrockVersion,
          description: 'Current instance target version',
        },
        ...base,
      ];
    }
    return base;
  }, [catalogVersions, editBedrockVersion, editChannel, nativeCatalog, versions]);

  const latestVersionForEditChannel = useMemo(() => {
    if (editChannel === 'preview') {
      const pool =
        nativeCatalog && nativeCatalog.preview.length > 0
          ? nativeCatalog.preview
          : FALLBACK_PREVIEW_VERSIONS;
      return pool[0] ?? null;
    }
    const pool =
      nativeCatalog && nativeCatalog.release.length > 0
        ? nativeCatalog.release
        : catalogVersions.length > 0
          ? catalogVersions.map((c) => c.value)
          : FALLBACK_RELEASE_VERSIONS;
    return pool[0] ?? null;
  }, [catalogVersions, editChannel, nativeCatalog]);

  if (!capabilities.isNative || !launcher) {
    return (
      <section className="mc-panel mx-auto max-w-2xl p-6 space-y-4">
        <h1 className="text-xl font-black text-main">Veinry Desktop Required</h1>
        <p className="text-sm text-muted">
          Isolated Bedrock instances and direct launching run in the Veinry Desktop app.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/download" className="mc-btn-accent px-4 py-2 text-xs font-extrabold uppercase">
            <Download className="h-4 w-4" />
            <span>Get App</span>
          </Link>
          <Link to="/discover/addons" className="mc-btn px-4 py-2 text-xs font-bold">
            <Compass className="h-4 w-4" />
            <span>Discover</span>
          </Link>
        </div>
      </section>
    );
  }

  const handleCreateInstance = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction('create_profile');
    try {
      const created = await createInstance({
        name: newName,
        bedrockVersion: newBedrockVersion,
        channel: newChannel,
        customInstallDir: showCustomFolder ? customFolderDir : undefined,
        iconColor: newBlockIcon,
      });
      setCreateOpen(false);
      setSelectedProfileId(created.id);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to create instance.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const openEditModal = (prof: typeof profiles[number]) => {
    const matchedTarget =
      (profileDetail?.profile.id === prof.id ? profileDetail.target_version : null) ??
      versions.find(
        (v) =>
          (prof.version_id && v.id === prof.version_id) || v.version === prof.bedrock_version,
      ) ??
      null;
    const detectedChannel: 'release' | 'preview' = matchedTarget
      ? isPreviewInstallation(matchedTarget)
        ? 'preview'
        : 'release'
      : isPreviewVersionString(prof.bedrock_version)
        ? 'preview'
        : 'release';

    setEditProfileId(prof.id);
    setEditName(prof.name);
    setEditChannel(detectedChannel);
    setEditBedrockVersion(prof.bedrock_version);
    setEditBlockIcon(resolveMinecraftBlockId(prof.icon_color));
    setEditShowCustomFolder(false);
    setEditCustomFolderDir('');
    setEditOpen(true);
  };

  const handleEditChannelChange = (nextChannel: 'release' | 'preview') => {
    setEditChannel(nextChannel);
    const installedForChannel = versions.find((v) =>
      nextChannel === 'preview' ? isPreviewInstallation(v) : !isPreviewInstallation(v),
    );
    if (installedForChannel) {
      setEditBedrockVersion(installedForChannel.version);
      return;
    }
    if (nextChannel === 'preview') {
      const previewPool =
        nativeCatalog && nativeCatalog.preview.length > 0
          ? nativeCatalog.preview
          : FALLBACK_PREVIEW_VERSIONS;
      setEditBedrockVersion(previewPool[0] ?? '26.65.24');
    } else {
      const releasePool =
        nativeCatalog && nativeCatalog.release.length > 0
          ? nativeCatalog.release
          : catalogVersions.length > 0
            ? catalogVersions.map((c) => c.value)
            : FALLBACK_RELEASE_VERSIONS;
      setEditBedrockVersion(releasePool[0] ?? '26.65');
    }
  };

  const handleUpdateInstance = async (e: FormEvent) => {
    e.preventDefault();
    if (!editProfileId) return;
    setBusyAction('update_profile');
    try {
      await updateInstance(editProfileId, {
        name: editName,
        bedrockVersion: editBedrockVersion,
        channel: editChannel,
        customInstallDir: editShowCustomFolder ? editCustomFolderDir : undefined,
        iconColor: editBlockIcon,
      });
      setEditOpen(false);
      await loadSelectedDetail(editProfileId);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to update instance.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangeInstanceIcon = async (blockId: MinecraftBlockId) => {
    if (!profileDetail) return;
    setBusyAction('update_icon');
    try {
      await launcher.updateProfile(profileDetail.profile.id, { icon_color: blockId });
      await Promise.all([refreshLauncher(), loadSelectedDetail(profileDetail.profile.id)]);
      setIconPickerOpen(false);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to update instance icon.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLaunchInstance = async (profileId: string) => {
    const activeAcc = status?.active_xbox_account ?? xboxAccounts.find((a) => a.is_active) ?? null;
    const hasLinuxStoreAuth = Boolean(linuxEngineStatus?.xodus_authenticated);
    const targetProf = profiles.find((p) => p.id === profileId) ?? null;
    const hasInstalledVersion = Boolean(
      targetProf &&
        versions.some(
          (v) =>
            (targetProf.version_id && v.id === targetProf.version_id) ||
            v.version === targetProf.bedrock_version,
        ),
    );

    if (
      capabilities.platform === 'linux' &&
      !hasLinuxStoreAuth &&
      (!activeAcc || !activeAcc.has_oauth_session)
    ) {
      setNotice({
        tone: 'err',
        text: 'Microsoft sign-in is required to launch on Linux.',
      });
      setXboxModalOpen(true);
      return;
    }

    if (
      capabilities.platform === 'windows' &&
      !hasInstalledVersion &&
      (!activeAcc || !activeAcc.has_oauth_session)
    ) {
      setNotice({
        tone: 'err',
        text: `Microsoft sign-in is required to download Bedrock ${targetProf?.bedrock_version ?? ''}.`,
      });
      setXboxModalOpen(true);
      return;
    }

    setBusyAction(`launch:${profileId}`);
    try {
      await launchActiveProfile(profileId);
      await loadSelectedDetail(profileId);
    } catch {
      // Notice handled in LauncherContext
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePack = async (profileId: string, packId: string, enabled: boolean) => {
    setBusyAction(`toggle:${packId}`);
    try {
      await launcher.toggleProfilePack(profileId, packId, enabled);
      await Promise.all([refreshLauncher(), loadSelectedDetail(profileId)]);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to toggle pack.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemovePack = async (profileId: string, packId: string) => {
    setBusyAction(`rm:${packId}`);
    try {
      await launcher.removePackFromProfile(profileId, packId);
      await Promise.all([refreshLauncher(), loadSelectedDetail(profileId)]);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove pack.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const openImportModal = () => {
    setImportFiles([]);
    setImportSkinModel('classic');
    setImportModalOpen(true);
  };

  const handleImportExternalPacks = async (e: FormEvent) => {
    e.preventDefault();
    if (!launcher || !profileDetail) return;
    const targetId = profileDetail.profile.id;
    const targetName = profileDetail.profile.name;
    if (importFiles.length === 0) return;

    setBusyAction('import_pack');
    try {
      const importedNames: string[] = [];
      for (const file of importFiles) {
        const isPng = file.name.toLowerCase().endsWith('.png');
        if (launcher.importLocalPackBytes) {
          const buf = await file.arrayBuffer();
          const pack = await launcher.importLocalPackBytes(file.name, new Uint8Array(buf), {
            profileId: targetId,
            skinModel: isPng ? importSkinModel : undefined,
          });
          importedNames.push(pack.project_name || pack.file_name);
        } else {
          const pack = await launcher.importLocalPackFile(file.name, undefined, targetId);
          importedNames.push(pack.project_name || pack.file_name);
        }
      }

      setImportModalOpen(false);
      setImportFiles([]);
      await Promise.all([refreshLauncher(), loadSelectedDetail(targetId)]);
      setNotice({
        tone: 'ok',
        text:
          importedNames.length === 1
            ? `Imported "${importedNames[0]}" into "${targetName}".`
            : `Imported ${importedNames.length} packs into "${targetName}".`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to import external pack.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  useEffect(() => {
    if (
      !launcher ||
      !selectedProfileId ||
      typeof window === 'undefined' ||
      !('__TAURI_INTERNALS__' in window)
    ) {
      return;
    }
    let unlisten: (() => void) | null = null;
    let active = true;

    void import('@tauri-apps/api/webview').then(async ({ getCurrentWebview }) => {
      const stop = await getCurrentWebview().onDragDropEvent((event) => {
        if (!active) return;
        if (event.payload.type === 'enter' || event.payload.type === 'over') {
          setDragOverInstance(true);
          return;
        }
        if (event.payload.type === 'leave') {
          setDragOverInstance(false);
          return;
        }
        if (event.payload.type === 'drop') {
          setDragOverInstance(false);
          const paths = event.payload.paths.filter((p) =>
            /\.(mcpack|mcaddon|mcworld|mcstructure|png|zip)$/i.test(p),
          );
          if (paths.length === 0) {
            setNotice({
              tone: 'err',
              text: 'Drop a .mcpack, .mcaddon, .mcworld, .mcstructure, or .png file to import it.',
            });
            return;
          }
          setBusyAction('import_pack');
          void (async () => {
            try {
              const names: string[] = [];
              for (const p of paths) {
                const pack = await launcher.importLocalPackFile(p, undefined, selectedProfileId);
                names.push(pack.project_name || pack.file_name);
              }
              await Promise.all([refreshLauncher(), loadSelectedDetail(selectedProfileId)]);
              setNotice({
                tone: 'ok',
                text:
                  names.length === 1
                    ? `Imported "${names[0]}" into this instance.`
                    : `Imported ${names.length} packs into this instance.`,
              });
            } catch (err) {
              setNotice({
                tone: 'err',
                text: err instanceof Error ? err.message : 'Failed to import dropped pack.',
              });
            } finally {
              setBusyAction(null);
            }
          })();
        }
      });
      if (!active) {
        stop();
      } else {
        unlisten = stop;
      }
    });

    return () => {
      active = false;
      setDragOverInstance(false);
      if (unlisten) unlisten();
    };
  }, [launcher, loadSelectedDetail, refreshLauncher, selectedProfileId, setNotice]);

  const installedPackIds = new Set((profileDetail?.packs ?? []).map((entry) => entry.pack.id));
  const selectedSummary =
    profiles.find((p) => p.id === selectedProfileId) ??
    (profileDetail?.profile && profiles.some((p) => p.id === profileDetail.profile.id)
      ? profileDetail.profile
      : null);
  const detailMatchesSelected = Boolean(
    profileDetail?.profile && selectedSummary && profileDetail.profile.id === selectedSummary.id,
  );

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight text-main">Instances</h1>
        <button
          type="button"
          onClick={openCreateModal}
          className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase tracking-wide"
        >
          <Plus className="h-4 w-4" />
          <span>New Instance</span>
        </button>
      </div>

      {/* Instances Split View */}
      <div className="grid gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* Left Instance List */}
        <aside className="space-y-2">
          {profiles.length === 0 ? (
            <div className="mc-panel p-6 text-center space-y-3">
              <p className="text-sm font-bold text-main">No instances yet</p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
              >
                New Instance
              </button>
            </div>
          ) : (
            profiles.map((prof) => {
              const selected = prof.id === selectedProfileId;
              const provisioningStatus = provisioningInstances[prof.id];
              const gameState = gameStates[prof.id];
              return (
                <div
                  key={prof.id}
                  data-selected={selected ? 'true' : 'false'}
                  className={`flex items-center justify-between gap-2 p-3 transition ${
                    selected
                      ? 'mc-panel-selected'
                      : 'mc-panel-muted opacity-85 hover:opacity-100 hover:border-accent/45'
                  }`}
                >
                  <button
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => {
                      setSelectedProfileId(prof.id);
                      setActiveProfileId(prof.id);
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center ${
                        selected ? 'mc-slot-selected' : 'mc-slot'
                      }`}
                    >
                      <MinecraftBlockIcon block={prof.icon_color} size={30} />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`truncate text-sm font-extrabold ${
                          selected ? 'text-accent' : 'text-main'
                        }`}
                      >
                        {prof.name}
                      </div>
                      <div className="font-mono text-[11px] text-muted">
                        {provisioningStatus
                          ? `v${prof.bedrock_version} • ${
                              provisioningStatus.percent !== null
                                ? `${provisioningStatus.percent}%`
                                : provisioningStatus.stage
                            }`
                          : gameState === 'running'
                            ? `v${prof.bedrock_version} • Running`
                            : gameState === 'launching'
                              ? `v${prof.bedrock_version} • Launching...`
                              : `v${prof.bedrock_version} • ${prof.enabled_pack_count} packs`}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Play ${prof.name}`}
                    disabled={busyAction !== null || Boolean(provisioningStatus) || Boolean(gameState)}
                    onClick={() => void handleLaunchInstance(prof.id)}
                    className={`shrink-0 cursor-pointer p-2 disabled:opacity-50 ${
                      gameState === 'running'
                        ? 'mc-btn border-status-ok/60 text-status-ok'
                        : 'mc-btn-accent'
                    }`}
                  >
                    {gameState === 'launching' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : gameState === 'running' ? (
                      <span className="inline-block h-3.5 w-3.5 rounded-full bg-status-ok animate-pulse" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </aside>

        {/* Right Selected Instance */}
        <section className="space-y-4 min-w-0">
          {selectedSummary ? (
            <>
              <div className="mc-panel p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <button
                      type="button"
                      aria-label="Change instance icon"
                      title="Change instance icon"
                      onClick={() => setIconPickerOpen(true)}
                      className="mc-slot flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center transition hover:border-accent"
                    >
                      <MinecraftBlockIcon block={selectedSummary.icon_color} size={38} />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-black text-main">
                          {selectedSummary.name}
                        </h2>
                        <button
                          type="button"
                          title="Change Minecraft version"
                          disabled={
                            busyAction !== null ||
                            Boolean(provisioningInstances[selectedSummary.id]) ||
                            Boolean(gameStates[selectedSummary.id])
                          }
                          onClick={() => openEditModal(selectedSummary)}
                          className="mc-slot cursor-pointer px-2 py-0.5 font-mono text-[11px] font-bold text-logo-secondary transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          v{selectedSummary.bedrock_version}
                        </button>
                        {(() => {
                          const badge =
                            detailMatchesSelected && profileDetail?.target_version
                              ? runtimeBadgeLabel(profileDetail.target_version.runtime_kind)
                              : '';
                          return badge ? (
                            <span className="mc-slot px-2 py-0.5 font-mono text-[11px] font-bold text-accent">
                              {badge}
                            </span>
                          ) : null;
                        })()}
                        {gameStates[selectedSummary.id] === 'running' && (
                          <span className="mc-slot inline-flex items-center gap-1.5 border-status-ok/60 px-2 py-0.5 font-mono text-[11px] font-bold text-status-ok">
                            <span className="h-2 w-2 rounded-full bg-status-ok animate-pulse" />
                            <span>Running</span>
                          </span>
                        )}
                        {gameStates[selectedSummary.id] === 'launching' && (
                          <span className="mc-slot inline-flex items-center gap-1.5 px-2 py-0.5 font-mono text-[11px] font-bold text-accent">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Launching</span>
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-muted">
                        {selectedSummary.enabled_pack_count} enabled /{' '}
                        {selectedSummary.pack_count} total packs
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      aria-label="Update instance"
                      title="Update instance or change Minecraft version"
                      disabled={
                        busyAction !== null ||
                        Boolean(provisioningInstances[selectedSummary.id]) ||
                        Boolean(gameStates[selectedSummary.id])
                      }
                      onClick={() => openEditModal(selectedSummary)}
                      className="mc-btn cursor-pointer px-3 py-2 text-xs font-bold text-main hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <RefreshCw className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>Update</span>
                    </button>

                    {(selectedSummary.instance_dir ||
                      (detailMatchesSelected && profileDetail?.target_com_mojang) ||
                      status?.active_com_mojang) && (
                      <button
                        type="button"
                        aria-label="Open instance folder"
                        title="Open instance folder"
                        onClick={() => {
                          const targetDir =
                            selectedSummary.instance_dir ||
                            (detailMatchesSelected ? profileDetail?.target_com_mojang : null) ||
                            status?.active_com_mojang;
                          if (targetDir) {
                            void launcher.openPathInExplorer(targetDir).catch((err) => {
                              setNotice({
                                tone: 'err',
                                text:
                                  err instanceof Error
                                    ? err.message
                                    : 'Failed to open instance folder.',
                              });
                            });
                          }
                        }}
                        className="mc-btn cursor-pointer p-2 text-muted hover:text-main"
                      >
                        <FolderOpen className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={
                        busyAction !== null ||
                        Boolean(provisioningInstances[selectedSummary.id]) ||
                        Boolean(gameStates[selectedSummary.id]) ||
                        Boolean(detailMatchesSelected && profileDetail?.conflicts.duplicate_uuids.length)
                      }
                      onClick={() => void handleLaunchInstance(selectedSummary.id)}
                      className={`cursor-pointer px-4 py-2 text-xs font-extrabold uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-60 ${
                        gameStates[selectedSummary.id] === 'running'
                          ? 'mc-btn border-status-ok/60 text-status-ok'
                          : 'mc-btn-accent'
                      }`}
                    >
                      {gameStates[selectedSummary.id] === 'launching' ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Launching...</span>
                        </>
                      ) : gameStates[selectedSummary.id] === 'running' ? (
                        <>
                          <span className="h-2 w-2 rounded-full bg-status-ok animate-pulse" />
                          <span>Running</span>
                        </>
                      ) : provisioningInstances[selectedSummary.id] ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>
                            {provisioningInstances[selectedSummary.id].percent !== null
                              ? `Preparing ${provisioningInstances[selectedSummary.id].percent}%`
                              : 'Preparing...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Play Bedrock</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label="Delete instance"
                      disabled={busyAction !== null}
                      onClick={() =>
                        setDeleteInstanceTarget({
                          id: selectedSummary.id,
                          name: selectedSummary.name,
                        })
                      }
                      className="mc-btn-danger cursor-pointer p-2"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Conflict Alert (Only shown if errors exist) */}
                {detailMatchesSelected &&
                  profileDetail &&
                  profileDetail.conflicts.duplicate_uuids.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xs border-2 border-status-err/50 bg-status-err/10 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center gap-2 font-mono text-xs font-extrabold text-status-err uppercase">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>UUID Conflict Detected</span>
                    </div>
                    <ul className="space-y-1 text-xs font-mono text-main">
                      {profileDetail.conflicts.duplicate_uuids.map((c) => (
                        <li key={c.uuid}>
                          {c.pack_names.join(' vs ')} ({c.uuid})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {detailMatchesSelected &&
                  profileDetail &&
                  (profileDetail.conflicts.missing_manifest_dependencies.length > 0 ||
                    profileDetail.conflicts.missing_project_dependencies.length > 0) && (
                  <div className="rounded-xs border-2 border-status-exp/50 bg-status-exp/10 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 font-mono text-xs font-extrabold text-status-exp uppercase">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Missing Dependencies</span>
                    </div>
                    <ul className="space-y-1 text-xs text-muted">
                      {profileDetail.conflicts.missing_manifest_dependencies.map((d, idx) => (
                        <li key={`${d.pack_id}-${d.required_uuid}-${idx}`}>
                          <strong className="text-main">{d.pack_name}</strong> requires{' '}
                          <code>{d.required_uuid}</code>
                        </li>
                      ))}
                      {profileDetail.conflicts.missing_project_dependencies.map((d) => (
                        <li key={`${d.pack_id}-${d.project_id}`}>
                          <strong className="text-main">{d.pack_name}</strong> requires{' '}
                          <Link
                            to={`/${d.project_type}/${d.slug}`}
                            className="font-bold text-accent underline"
                          >
                            {d.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Installed Content List */}
              {detailMatchesSelected && profileDetail && (
              <div
                className={`mc-panel transition ${
                  dragOverInstance ? 'border-accent ring-2 ring-accent/40' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border px-5 py-3.5">
                  <h3 className="text-sm font-extrabold uppercase tracking-wide text-main">
                    Installed Content ({profileDetail.packs.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={openImportModal}
                      className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold text-main"
                    >
                      <Upload className="h-3.5 w-3.5 text-accent" />
                      <span>Import Pack</span>
                    </button>
                    {localPacks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setLibraryModalOpen(true)}
                        className="mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add from Library</span>
                      </button>
                    )}
                    <Link
                      to="/discover/addons"
                      className="mc-btn px-3 py-1.5 text-xs font-bold text-accent"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      <span>Discover</span>
                    </Link>
                  </div>
                </div>

                {profileDetail.packs.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <Package className="mx-auto h-7 w-7 text-muted" />
                    <p className="text-sm font-bold text-main">No content installed</p>
                    <p className="text-xs text-muted">
                      Browse Discover and click <strong className="text-accent">Install</strong>, or click{' '}
                      <strong className="text-main">Import Pack</strong> / drag &amp; drop a{' '}
                      <code>.mcpack</code>, <code>.mcaddon</code>, <code>.mcworld</code>, or{' '}
                      <code>.png</code> file here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {profileDetail.packs.map((entry) => {
                      const p = entry.pack;
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-5 py-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {p.icon_url ? (
                              <img
                                src={p.icon_url}
                                alt={p.project_name || p.file_name}
                                className="mc-slot h-9 w-9 shrink-0 object-cover"
                              />
                            ) : (
                              <div className="mc-slot flex h-9 w-9 shrink-0 items-center justify-center font-mono text-xs font-black text-accent uppercase">
                                {(p.project_name || p.file_name).slice(0, 2)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-extrabold text-main">
                                  {p.project_name || p.file_name}
                                </span>
                                <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                                  {p.project_type}
                                </span>
                                {p.version_number && (
                                  <span className="font-mono text-xs text-muted">
                                    v{p.version_number}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={entry.enabled}
                              aria-label={`Toggle ${p.project_name || p.file_name}`}
                              title={entry.enabled ? 'Enabled' : 'Disabled'}
                              disabled={busyAction !== null}
                              onClick={() =>
                                void handleTogglePack(
                                  profileDetail.profile.id,
                                  p.id,
                                  !entry.enabled,
                                )
                              }
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-xs border-2 transition disabled:opacity-50 ${
                                entry.enabled
                                  ? 'border-status-ok/70 bg-status-ok/25'
                                  : 'border-border bg-icon-bg'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 rounded-xs transition-transform ${
                                  entry.enabled
                                    ? 'translate-x-5 bg-status-ok'
                                    : 'translate-x-0.5 bg-muted'
                                }`}
                              />
                            </button>

                            <button
                              type="button"
                              aria-label={`Remove ${p.project_name || p.file_name}`}
                              disabled={busyAction !== null}
                              onClick={() =>
                                setRemovePackTarget({
                                  profileId: profileDetail.profile.id,
                                  packId: p.id,
                                  packName: p.project_name || p.file_name,
                                })
                              }
                              className="mc-btn-danger cursor-pointer p-1.5"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              )}
            </>
          ) : (
            <div className="mc-panel p-8 text-center text-sm text-muted">
              Select an instance to manage its packs.
            </div>
          )}
        </section>
      </div>

      {/* CHANGE INSTANCE ICON MODAL */}
      {iconPickerOpen && profileDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setIconPickerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose Instance Icon"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <h2 className="text-lg font-black text-main">Choose Block Icon</h2>
              <button
                type="button"
                aria-label="Close icon picker"
                onClick={() => setIconPickerOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
              {MINECRAFT_BLOCKS.map((b) => {
                const selected = resolveMinecraftBlockId(profileDetail.profile.icon_color) === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={b.label}
                    aria-pressed={selected}
                    title={b.label}
                    disabled={busyAction !== null}
                    onClick={() => void handleChangeInstanceIcon(b.id)}
                    className={`relative flex h-11 w-11 cursor-pointer items-center justify-center transition ${
                      selected
                        ? 'mc-slot-selected scale-105'
                        : 'mc-slot hover:border-accent/60'
                    }`}
                  >
                    <MinecraftBlockIcon block={b.id} size={30} />
                    {selected && (
                      <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-canvas bg-accent text-accent-text">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ADD FROM LIBRARY MODAL */}
      {libraryModalOpen && profileDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setLibraryModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add from Library"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-accent" />
                <h2 className="text-lg font-black text-main">Add from Library</h2>
              </div>
              <button
                type="button"
                aria-label="Close library picker"
                onClick={() => setLibraryModalOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-80 divide-y divide-border overflow-y-auto rounded-xs border-2 border-border">
              {localPacks.map((pack) => {
                const alreadyAdded = installedPackIds.has(pack.id);
                return (
                  <div
                    key={pack.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-main">
                        {pack.project_name || pack.file_name}
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-muted">
                        <span className="uppercase text-accent">{pack.project_type}</span>
                        <span>•</span>
                        <span>{formatBytes(pack.file_size)}</span>
                      </div>
                    </div>

                    {alreadyAdded ? (
                      <span className="mc-slot inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] font-bold text-status-ok">
                        <Check className="h-3.5 w-3.5" />
                        <span>Added</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => {
                          setBusyAction(`add:${pack.id}`);
                          void launcher
                            .addPackToProfile(profileDetail.profile.id, pack.id)
                            .then(async () => {
                              await Promise.all([
                                refreshLauncher(),
                                loadSelectedDetail(profileDetail.profile.id),
                              ]);
                              setNotice({
                                tone: 'ok',
                                text: `Added ${pack.project_name || pack.file_name} to "${profileDetail.profile.name}".`,
                              });
                            })
                            .finally(() => setBusyAction(null));
                        }}
                        className="mc-btn-accent cursor-pointer px-3 py-1.5 text-xs font-extrabold shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* IMPORT EXTERNAL PACK MODAL */}
      {importModalOpen && profileDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setImportModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Import External Pack"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <div className="flex items-center gap-2">
                <Upload className="h-5 w-5 text-accent" />
                <h2 className="text-lg font-black text-main">Import Pack</h2>
              </div>
              <button
                type="button"
                aria-label="Close import modal"
                onClick={() => setImportModalOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleImportExternalPacks(e)} className="space-y-4">
              <p className="text-xs text-muted">
                Import packs from outside Veinry directly into{' '}
                <strong className="text-main">{profileDetail.profile.name}</strong>. Veinry will cache, detect UUID conflicts, and sync them to <code>com.mojang</code>.
              </p>

              <div className="space-y-2">
                <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                  Choose File(s)
                </label>
                <input
                  ref={importFileInputRef}
                  type="file"
                  multiple
                  aria-label="Select pack files"
                  accept=".mcpack,.mcaddon,.mcworld,.mcstructure,.png,.zip"
                  onChange={(e) => {
                    const list = e.target.files ? Array.from(e.target.files) : [];
                    setImportFiles(list);
                  }}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => importFileInputRef.current?.click()}
                    className="mc-btn cursor-pointer px-3.5 py-2 text-xs font-bold text-accent"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Browse File(s)</span>
                  </button>
                  {importFiles.length > 0 && (
                    <span className="font-mono text-xs text-main">
                      {importFiles.length === 1
                        ? importFiles[0].name
                        : `${importFiles.length} files selected`}
                    </span>
                  )}
                </div>
                <p className="font-mono text-[10px] text-muted">
                  Supports .mcpack, .mcaddon, .mcworld, .mcstructure, .png (skin), .zip
                </p>
              </div>

              {importFiles.some((f) => f.name.toLowerCase().endsWith('.png')) && (
                <div className="space-y-1.5">
                  <span className="block font-mono text-[11px] font-bold text-muted uppercase">
                    PNG Skin Model
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setImportSkinModel('classic')}
                      className={`cursor-pointer rounded-xs border-2 px-3 py-2 text-xs font-bold transition ${
                        importSkinModel === 'classic'
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-border bg-icon-bg text-muted hover:text-main'
                      }`}
                    >
                      Classic (Steve)
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportSkinModel('slim')}
                      className={`cursor-pointer rounded-xs border-2 px-3 py-2 text-xs font-bold transition ${
                        importSkinModel === 'slim'
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-border bg-icon-bg text-muted hover:text-main'
                      }`}
                    >
                      Slim (Alex)
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'import_pack' || importFiles.length === 0}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase disabled:opacity-50"
                >
                  {busyAction === 'import_pack' ? 'Importing...' : 'Import & Sync'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE INSTANCE MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create Bedrock Instance"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <div className="flex items-center gap-2">
                <Gamepad2 className="h-5 w-5 text-accent" />
                <h2 className="text-lg font-black text-main">New Instance</h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateInstance(e)} className="space-y-3.5">
              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                  Instance Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Survival Frost"
                  className="mc-input mt-1 w-full px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-mono text-[11px] font-bold text-muted uppercase">
                    Game Version
                  </label>
                  <div
                    role="group"
                    aria-label="Release channel"
                    className="mc-slot inline-flex gap-1 p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={newChannel === 'release'}
                      onClick={() => handleChannelChange('release')}
                      className={`cursor-pointer rounded-xs border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                        newChannel === 'release'
                          ? 'border-accent bg-accent/20 text-accent'
                          : 'border-transparent text-muted hover:text-main'
                      }`}
                    >
                      Release
                    </button>
                    <button
                      type="button"
                      aria-pressed={newChannel === 'preview'}
                      onClick={() => handleChannelChange('preview')}
                      className={`cursor-pointer rounded-xs border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                        newChannel === 'preview'
                          ? 'border-accent bg-accent/20 text-accent'
                          : 'border-transparent text-muted hover:text-main'
                      }`}
                    >
                      Preview
                    </button>
                  </div>
                </div>

                <SelectInput
                  ariaLabel="Target Bedrock version"
                  searchable
                  searchPlaceholder="Search Bedrock version..."
                  value={newBedrockVersion}
                  options={versionOptions}
                  onChange={(val) => setNewBedrockVersion(val)}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted">
                  <div>
                    {showCustomFolder && customFolderDir.trim() ? (
                      <span className="text-accent">
                        Uses custom folder ({newChannel === 'preview' ? 'Preview' : 'Release'})
                      </span>
                    ) : matchedLocalVersionForModal ? (
                      <span className="text-status-ok">
                        Ready locally — {matchedLocalVersionForModal.label}
                      </span>
                    ) : (
                      <span className="text-logo-secondary">
                        Will download Minecraft {newChannel === 'preview' ? 'Preview ' : ''}
                        {newBedrockVersion} automatically
                      </span>
                    )}
                  </div>
                  {capabilities.platform === 'android' && launcher.pickAndImportAndroidApk && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => {
                        setBusyAction('import_android_apk');
                        void launcher
                          .pickAndImportAndroidApk?.()
                          .then(async (imported) => {
                            if (!imported) return;
                            await refreshLauncher();
                            setNewBedrockVersion(imported.version);
                            setNotice({
                              tone: 'ok',
                              text: `Imported Android Minecraft ${imported.version}.`,
                            });
                          })
                          .catch((err) => {
                            setNotice({
                              tone: 'err',
                              text:
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to import Android APK/APKS.',
                            });
                          })
                          .finally(() => setBusyAction(null));
                      }}
                      className="cursor-pointer font-mono text-[11px] font-bold text-accent underline hover:text-main"
                    >
                      {busyAction === 'import_android_apk' ? 'Importing...' : 'Or import .apk / .apks'}
                    </button>
                  )}
                </div>
              </div>

              {capabilities.platform !== 'android' && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowCustomFolder((v) => !v)}
                    className="cursor-pointer font-mono text-[11px] font-bold text-muted underline hover:text-accent"
                  >
                    {showCustomFolder ? 'Hide custom game folder' : 'Advanced: Use custom game folder'}
                  </button>
                  {showCustomFolder && (
                    <div className="mt-2">
                      <input
                        type="text"
                        value={customFolderDir}
                        onChange={(e) => setCustomFolderDir(e.target.value)}
                        placeholder="C:\BedrockVersions\1.21.120\Content"
                        className="mc-input w-full px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-muted uppercase">
                    Block Icon
                  </span>
                  <span className="font-mono text-[11px] font-bold text-accent">
                    {MINECRAFT_BLOCKS.find((b) => b.id === newBlockIcon)?.label}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-8 gap-2">
                  {MINECRAFT_BLOCKS.map((b) => {
                    const selected = newBlockIcon === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        aria-label={b.label}
                        aria-pressed={selected}
                        title={b.label}
                        onClick={() => setNewBlockIcon(b.id)}
                        className={`relative flex h-10 w-10 cursor-pointer items-center justify-center transition ${
                          selected
                            ? 'mc-slot-selected scale-105'
                            : 'mc-slot hover:border-accent/60'
                        }`}
                      >
                        <MinecraftBlockIcon block={b.id} size={26} />
                        {selected && (
                          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-canvas bg-accent text-accent-text">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPDATE INSTANCE / CHANGE VERSION MODAL */}
      {editOpen && editProfileId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setEditOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Update Bedrock Instance"
            onClick={(e) => e.stopPropagation()}
            className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-border pb-3">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5 text-accent" />
                <h2 className="text-lg font-black text-main">Update Instance</h2>
              </div>
              <button
                type="button"
                aria-label="Close update modal"
                onClick={() => setEditOpen(false)}
                className="cursor-pointer p-1 text-muted hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUpdateInstance(e)} className="space-y-3.5">
              <div>
                <label className="block font-mono text-[11px] font-bold text-muted uppercase">
                  Instance Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Survival Frost"
                  className="mc-input mt-1 w-full px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-mono text-[11px] font-bold text-muted uppercase">
                    Game Version
                  </label>
                  <div
                    role="group"
                    aria-label="Update release channel"
                    className="mc-slot inline-flex gap-1 p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={editChannel === 'release'}
                      onClick={() => handleEditChannelChange('release')}
                      className={`cursor-pointer rounded-xs border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                        editChannel === 'release'
                          ? 'border-accent bg-accent/20 text-accent'
                          : 'border-transparent text-muted hover:text-main'
                      }`}
                    >
                      Release
                    </button>
                    <button
                      type="button"
                      aria-pressed={editChannel === 'preview'}
                      onClick={() => handleEditChannelChange('preview')}
                      className={`cursor-pointer rounded-xs border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                        editChannel === 'preview'
                          ? 'border-accent bg-accent/20 text-accent'
                          : 'border-transparent text-muted hover:text-main'
                      }`}
                    >
                      Preview
                    </button>
                  </div>
                </div>

                <SelectInput
                  ariaLabel="New Bedrock version"
                  searchable
                  searchPlaceholder="Search Bedrock version..."
                  value={editBedrockVersion}
                  options={editVersionOptions}
                  onChange={(val) => setEditBedrockVersion(val)}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted">
                  <div>
                    {editShowCustomFolder && editCustomFolderDir.trim() ? (
                      <span className="text-accent">
                        Uses custom folder ({editChannel === 'preview' ? 'Preview' : 'Release'})
                      </span>
                    ) : matchedLocalVersionForEdit ? (
                      <span className="text-status-ok">
                        Ready locally — {matchedLocalVersionForEdit.label}
                      </span>
                    ) : (
                      <span className="text-logo-secondary">
                        Will download Minecraft {editChannel === 'preview' ? 'Preview ' : ''}
                        {editBedrockVersion} automatically
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {latestVersionForEditChannel &&
                      latestVersionForEditChannel !== editBedrockVersion && (
                        <button
                          type="button"
                          onClick={() => setEditBedrockVersion(latestVersionForEditChannel)}
                          className="cursor-pointer font-mono text-[11px] font-bold text-accent underline hover:text-main"
                        >
                          Use latest ({latestVersionForEditChannel})
                        </button>
                      )}
                    {capabilities.platform === 'android' && launcher.pickAndImportAndroidApk && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => {
                          setBusyAction('import_android_apk');
                          void launcher
                            .pickAndImportAndroidApk?.()
                            .then(async (imported) => {
                              if (!imported) return;
                              await refreshLauncher();
                              setEditBedrockVersion(imported.version);
                              setNotice({
                                tone: 'ok',
                                text: `Imported Android Minecraft ${imported.version}.`,
                              });
                            })
                            .catch((err) => {
                              setNotice({
                                tone: 'err',
                                text:
                                  err instanceof Error
                                    ? err.message
                                    : 'Failed to import Android APK/APKS.',
                              });
                            })
                            .finally(() => setBusyAction(null));
                        }}
                        className="cursor-pointer font-mono text-[11px] font-bold text-accent underline hover:text-main"
                      >
                        {busyAction === 'import_android_apk' ? 'Importing...' : 'Or import .apk / .apks'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {capabilities.platform !== 'android' && (
                <div>
                  <button
                    type="button"
                    onClick={() => setEditShowCustomFolder((v) => !v)}
                    className="cursor-pointer font-mono text-[11px] font-bold text-muted underline hover:text-accent"
                  >
                    {editShowCustomFolder ? 'Hide custom game folder' : 'Advanced: Use custom game folder'}
                  </button>
                  {editShowCustomFolder && (
                    <div className="mt-2">
                      <input
                        type="text"
                        value={editCustomFolderDir}
                        onChange={(e) => setEditCustomFolderDir(e.target.value)}
                        placeholder="C:\BedrockVersions\1.21.120\Content"
                        className="mc-input w-full px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-muted uppercase">
                    Block Icon
                  </span>
                  <span className="font-mono text-[11px] font-bold text-accent">
                    {MINECRAFT_BLOCKS.find((b) => b.id === editBlockIcon)?.label}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-8 gap-2">
                  {MINECRAFT_BLOCKS.map((b) => {
                    const selected = editBlockIcon === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        aria-label={b.label}
                        aria-pressed={selected}
                        title={b.label}
                        onClick={() => setEditBlockIcon(b.id)}
                        className={`relative flex h-10 w-10 cursor-pointer items-center justify-center transition ${
                          selected
                            ? 'mc-slot-selected scale-105'
                            : 'mc-slot hover:border-accent/60'
                        }`}
                      >
                        <MinecraftBlockIcon block={b.id} size={26} />
                        {selected && (
                          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-canvas bg-accent text-accent-text">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
                >
                  {busyAction === 'update_profile'
                    ? 'Updating...'
                    : matchedLocalVersionForEdit || (editShowCustomFolder && editCustomFolderDir.trim())
                      ? 'Save Changes'
                      : 'Update & Download'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <XboxAccountModal open={xboxModalOpen} onClose={() => setXboxModalOpen(false)} />

      <ConfirmModal
        open={Boolean(deleteInstanceTarget)}
        title="Delete Instance"
        message={
          deleteInstanceTarget
            ? `Are you sure you want to delete "${deleteInstanceTarget.name}"? This removes the instance configuration and its isolated directory.`
            : ''
        }
        confirmLabel="Delete Instance"
        busy={busyAction === 'delete_instance'}
        onCancel={() => setDeleteInstanceTarget(null)}
        onConfirm={() => {
          if (!deleteInstanceTarget) return;
          const targetId = deleteInstanceTarget.id;
          const targetName = deleteInstanceTarget.name;
          setBusyAction('delete_instance');
          void launcher
            .deleteProfile(targetId)
            .then(async () => {
              setDeleteInstanceTarget(null);
              if (profileDetail?.profile.id === targetId) {
                setProfileDetail(null);
              }
              await refreshLauncher();
              setNotice({ tone: 'ok', text: `Deleted instance "${targetName}".` });
            })
            .catch((err) => {
              setNotice({
                tone: 'err',
                text: err instanceof Error ? err.message : 'Failed to delete instance.',
              });
            })
            .finally(() => setBusyAction(null));
        }}
      />

      <ConfirmModal
        open={Boolean(removePackTarget)}
        title="Remove Pack"
        message={
          removePackTarget
            ? `Remove "${removePackTarget.packName}" from this instance? The downloaded file will remain cached in your local library.`
            : ''
        }
        confirmLabel="Remove"
        busy={busyAction !== null && busyAction.startsWith('rm:')}
        onCancel={() => setRemovePackTarget(null)}
        onConfirm={() => {
          if (!removePackTarget) return;
          const { profileId, packId } = removePackTarget;
          void handleRemovePack(profileId, packId).finally(() => {
            setRemovePackTarget(null);
          });
        }}
      />
    </div>
  );
}
