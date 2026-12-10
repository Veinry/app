import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import type { ProjectDetail } from '../api/client';
import { TauriPlatformBridge } from '../platform/tauri-bridge';
import type {
  BedrockInstallation,
  LauncherBridge,
  LocalPack,
  ProfileConflictReport,
  ProfileDetail,
  ProfileSummary,
  XboxAccount,
} from '../platform/types';

function createMockLauncherBridge(): LauncherBridge {
  const versions: BedrockInstallation[] = [
    {
      id: 'sys-gdk-26.65',
      version: '26.65',
      raw_version: '1.26.6501.0',
      label: 'Minecraft Bedrock 26.65 (GDK)',
      runtime_kind: 'gdk',
      install_dir: 'C:\\XboxGames\\Minecraft for Windows\\Content',
      executable_path: 'C:\\XboxGames\\Minecraft for Windows\\Content\\gamelaunchhelper.exe',
      com_mojang_dir: 'C:\\Users\\Test\\AppData\\Roaming\\Minecraft Bedrock\\Users\\Shared\\games\\com.mojang',
      is_system_detected: true,
      is_active: true,
      source: 'system_gdk',
      created_at: '2026-12-05T00:00:00Z',
    },
  ];

  const accounts: XboxAccount[] = [
    {
      xuid: '2533274790000001',
      gamertag: 'CobaltHero',
      user_hash: 'uhs-xyz',
      gamerpic_url: null,
      is_local_detected: false,
      has_oauth_session: true,
      owns_minecraft: true,
      is_active: true,
      xsts_expires_at: '2026-12-06T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
    },
  ];

  const profiles: ProfileSummary[] = [
    {
      id: 'prof-1',
      name: 'Default Bedrock',
      slug: 'default-bedrock',
      bedrock_version: '26.65',
      version_id: 'sys-gdk-26.65',
      instance_dir: 'C:\\Users\\Test\\AppData\\Local\\Veinry\\instances\\default-bedrock_0001',
      description: 'Isolated launcher profile',
      icon_color: '#5EB2E5',
      pack_count: 1,
      enabled_pack_count: 1,
      is_synced: true,
      last_played_at: '2026-12-05T01:00:00Z',
      play_count: 3,
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T01:00:00Z',
    },
  ];

  const packs: LocalPack[] = [
    {
      id: 'pack-1',
      sha256: 'deadbeef1234567890abcdef',
      file_name: 'frost-hud-1.0.0.mcpack',
      file_path: 'C:\\Veinry\\packs\\deadbeef\\frost-hud-1.0.0.mcpack',
      file_size: 4096,
      project_id: 'p-hud',
      project_slug: 'frost-hud',
      project_name: 'Frost HUD',
      project_type: 'resource-packs',
      version_id: 'v-1',
      version_number: '1.0.0',
      icon_url: null,
      manifests: [
        {
          name: 'Frost HUD',
          uuid: '11111111-1111-1111-1111-111111111111',
          version: '1.0.0',
          min_engine_version: '1.21.0',
          module_types: ['resources'],
          dependencies: [],
        },
      ],
      dependencies: [],
      created_at: '2026-12-05T00:00:00Z',
    },
  ];

  let profilePacks: Array<{ packId: string; enabled: boolean }> = [{ packId: 'pack-1', enabled: true }];
  let xboxClientId: string | null = 'test-azure-client-id';

  const buildConflicts = (): ProfileConflictReport => {
    const enabled = profilePacks
      .filter((pp) => pp.enabled)
      .map((pp) => packs.find((p) => p.id === pp.packId)!)
      .filter(Boolean);

    const seen = new Map<string, LocalPack[]>();
    for (const p of enabled) {
      for (const m of p.manifests) {
        const key = m.uuid.toLowerCase();
        seen.set(key, [...(seen.get(key) ?? []), p]);
      }
    }
    const duplicate_uuids = Array.from(seen.entries())
      .filter(([, list]) => list.length > 1)
      .map(([uuid, list]) => ({
        uuid,
        pack_ids: list.map((x) => x.id),
        pack_names: list.map((x) => x.project_name || x.file_name),
      }));
    return {
      has_errors: duplicate_uuids.length > 0,
      duplicate_uuids,
      missing_manifest_dependencies: [],
      missing_project_dependencies: [],
    };
  };

  return {
    getLauncherStatus: vi.fn(async () => ({
      data_dir: 'C:\\Users\\Test\\AppData\\Local\\Veinry',
      active_profile_id: profiles[0].id,
      active_com_mojang: versions[0].com_mojang_dir,
      detected_versions: versions,
      active_xbox_account: accounts.find((a) => a.is_active) ?? null,
      xbox_client_id_configured: Boolean(xboxClientId),
    })),
    scanBedrockVersions: vi.fn(async () => versions),
    getBedrockVersionCatalog: vi.fn(async () => ({
      release: ['26.65', '1.21.132', '1.21.120'],
      preview: ['26.65.24', '1.21.132.22', '1.21.120.20'],
      source: 'mc-w10-versiondb',
    })),
    registerBedrockVersion: vi.fn(async (input) => {
      const created: BedrockInstallation = {
        id: `custom-${versions.length + 1}`,
        version: input.version,
        raw_version: input.version,
        label: input.label || `Minecraft Bedrock ${input.version} (Custom)`,
        runtime_kind: input.runtime_kind ?? (input.is_preview ? 'preview' : 'gdk'),
        install_dir: input.install_dir,
        executable_path: input.executable_path ?? null,
        com_mojang_dir: input.com_mojang_dir ?? null,
        is_system_detected: false,
        is_active: false,
        source: 'custom',
        created_at: '2026-12-05T00:00:00Z',
      };
      versions.push(created);
      return created;
    }),
    snapshotBedrockVersion: vi.fn(async (sourceId) => {
      const src = versions.find((v) => v.id === sourceId)!;
      const snap: BedrockInstallation = {
        ...src,
        id: `snap-${src.version}`,
        label: `Minecraft Bedrock ${src.version} (Cached Snapshot)`,
        is_system_detected: false,
        source: 'snapshot',
      };
      versions.push(snap);
      return snap;
    }),
    downloadBedrockVersion: vi.fn(async (input) => {
      const dl: BedrockInstallation = {
        id: `dl-${input.version}`,
        version: input.version,
        raw_version: input.version,
        label: `Minecraft Bedrock ${input.version} (Downloaded)`,
        runtime_kind: 'uwp',
        install_dir: `C:\\Users\\Test\\AppData\\Local\\Veinry\\versions\\dl-${input.version}`,
        executable_path: null,
        com_mojang_dir: versions[0].com_mojang_dir,
        is_system_detected: false,
        is_active: false,
        source: 'downloaded',
        created_at: '2026-12-05T00:00:00Z',
      };
      versions.push(dl);
      return dl;
    }),
    removeBedrockVersion: vi.fn(async () => {}),
    listXboxAccounts: vi.fn(async () => accounts),
    setActiveXboxAccount: vi.fn(async (xuid) => {
      accounts.forEach((a) => {
        a.is_active = a.xuid === xuid;
      });
      return accounts.find((a) => a.xuid === xuid)!;
    }),
    removeXboxAccount: vi.fn(async () => {}),
    getXboxClientId: vi.fn(async () => xboxClientId),
    setXboxClientId: vi.fn(async (id) => {
      xboxClientId = id;
    }),
    startXboxDeviceCode: vi.fn(async () => ({
      device_code: 'dc-123',
      user_code: 'FROST-99',
      verification_uri: 'https://microsoft.com/link',
      expires_in: 900,
      interval: 5,
      message: 'Enter code FROST-99',
    })),
    pollXboxDeviceCode: vi.fn(async () => {
      const acc: XboxAccount = {
        xuid: '2533274790000001',
        gamertag: 'CobaltHero',
        user_hash: 'uhs-xyz',
        gamerpic_url: null,
        is_local_detected: false,
        has_oauth_session: true,
        owns_minecraft: true,
        is_active: true,
        xsts_expires_at: '2026-12-06T00:00:00Z',
        updated_at: '2026-12-05T00:00:00Z',
      };
      accounts.forEach((a) => {
        a.is_active = false;
      });
      accounts.unshift(acc);
      return { status: 'authorized', account: acc, detail: null };
    }),
    refreshXboxAccount: vi.fn(async (xuid) => accounts.find((a) => a.xuid === xuid)!),
    listProfiles: vi.fn(async () => profiles),
    createProfile: vi.fn(async (input) => {
      const created: ProfileSummary = {
        id: `prof-${profiles.length + 1}`,
        name: input.name,
        slug: input.name.toLowerCase().replace(/\s+/g, '-'),
        bedrock_version: input.bedrock_version,
        version_id: input.version_id ?? null,
        instance_dir: `C:\\Users\\Test\\AppData\\Local\\Veinry\\instances\\prof-${profiles.length + 1}`,
        description: input.description ?? '',
        icon_color: input.icon_color ?? '#5EB2E5',
        pack_count: 0,
        enabled_pack_count: 0,
        is_synced: false,
        last_played_at: null,
        play_count: 0,
        created_at: '2026-12-05T00:00:00Z',
        updated_at: '2026-12-05T00:00:00Z',
      };
      profiles.push(created);
      return created;
    }),
    updateProfile: vi.fn(async (id, input) => {
      const target = profiles.find((p) => p.id === id)!;
      if (input.name !== undefined) target.name = input.name;
      if (input.bedrock_version !== undefined) target.bedrock_version = input.bedrock_version;
      if ('version_id' in input) target.version_id = input.version_id ?? null;
      if (input.description !== undefined) target.description = input.description;
      if (input.icon_color !== undefined) target.icon_color = input.icon_color;
      return { ...target };
    }),
    deleteProfile: vi.fn(async (id) => {
      const idx = profiles.findIndex((p) => p.id === id);
      if (idx >= 0) profiles.splice(idx, 1);
    }),
    getProfileDetail: vi.fn(async (id): Promise<ProfileDetail> => {
      const prof = profiles.find((p) => p.id === id)!;
      const entries =
        id === 'prof-1'
          ? profilePacks.map((pp, idx) => ({
              pack: packs.find((p) => p.id === pp.packId)!,
              enabled: pp.enabled,
              sort_order: idx,
              added_at: '2026-12-05T00:00:00Z',
            }))
          : [];
      const resolvedVersion =
        versions.find(
          (v) => (prof.version_id && v.id === prof.version_id) || v.version === prof.bedrock_version,
        ) ?? null;
      return {
        profile: { ...prof },
        packs: entries,
        conflicts: id === 'prof-1' ? buildConflicts() : {
          has_errors: false,
          duplicate_uuids: [],
          missing_manifest_dependencies: [],
          missing_project_dependencies: [],
        },
        target_version: resolvedVersion,
        target_com_mojang: resolvedVersion?.com_mojang_dir ?? versions[0].com_mojang_dir,
      };
    }),
    syncProfile: vi.fn(async (id) => ({
      profile_id: id,
      com_mojang_dir: versions[0].com_mojang_dir!,
      linked_count: profilePacks.filter((p) => p.enabled).length,
      removed_previous_count: 0,
      conflicts: buildConflicts(),
    })),
    launchProfile: vi.fn(async (id) => ({
      profile_id: id,
      version_used: '26.65',
      runtime_kind: 'gdk' as const,
      launched_command: 'gamelaunchhelper.exe',
      pid: 4242,
      synced_packs: 1,
    })),
    listLocalPacks: vi.fn(async () => packs),
    downloadAndInstallPack: vi.fn(async (input) => {
      const newPack: LocalPack = {
        id: `pack-${packs.length + 1}`,
        sha256: input.expected_sha256 || 'cafebabe9876543210',
        file_name: input.file_name,
        file_path: `C:\\Veinry\\packs\\${input.file_name}`,
        file_size: 2048,
        project_id: input.project_id ?? null,
        project_slug: input.project_slug ?? null,
        project_name: input.project_name ?? input.file_name,
        project_type: input.project_type,
        version_id: input.version_id ?? null,
        version_number: input.version_number ?? null,
        icon_url: input.icon_url ?? null,
        manifests: [
          {
            name: input.project_name || 'Installed Pack',
            uuid: '22222222-2222-2222-2222-222222222222',
            version: input.version_number || '1.0.0',
            min_engine_version: '1.21.0',
            module_types: ['data'],
            dependencies: [],
          },
        ],
        dependencies: [],
        created_at: '2026-12-05T00:00:00Z',
      };
      packs.push(newPack);
      if (input.profile_id === 'prof-1') {
        profilePacks.push({ packId: newPack.id, enabled: true });
      }
      return newPack;
    }),
    importLocalPackFile: vi.fn(async () => packs[0]),
    importLocalPackBytes: vi.fn(async (fileName: string) => ({
      ...packs[0],
      id: 'pack-imported',
      file_name: fileName,
      project_name: fileName,
      project_type: fileName.endsWith('.png') ? 'skins' : 'resource-packs',
    })),
    addPackToProfile: vi.fn(async () => {}),
    toggleProfilePack: vi.fn(async (_pid, packId, enabled) => {
      profilePacks = profilePacks.map((pp) => (pp.packId === packId ? { ...pp, enabled } : pp));
    }),
    removePackFromProfile: vi.fn(async () => {}),
    inspectProfileConflicts: vi.fn(async () => buildConflicts()),
    openPathInExplorer: vi.fn(async () => {}),
    getDiscordRpcStatus: vi.fn(async () => ({
      enabled: true,
      client_id: '1578695959490072716',
      connected: true,
      activity_state: 'idle',
      detail: 'Browsing Veinry — Idling in Launcher',
    })),
    setDiscordRpcSettings: vi.fn(async (enabled, clientId) => ({
      enabled,
      client_id: clientId ?? '1578695959490072716',
      connected: enabled,
      activity_state: enabled ? 'idle' : 'disabled',
      detail: enabled ? 'Browsing Veinry — Idling in Launcher' : null,
    })),
    reconnectDiscordRpc: vi.fn(async () => ({
      enabled: true,
      client_id: '1578695959490072716',
      connected: true,
      activity_state: 'idle',
      detail: 'Browsing Veinry — Idling in Launcher',
    })),
    getLauncherPreferences: vi.fn(async () => ({
      on_game_launch: 'keep' as const,
      startup_page: '/' as const,
    })),
    setLauncherPreferences: vi.fn(async (on_game_launch, startup_page) => ({
      on_game_launch,
      startup_page,
    })),
    getStorageStats: vi.fn(async () => ({
      data_dir: 'C:\\Users\\Test\\AppData\\Local\\Veinry',
      default_data_dir: 'C:\\Users\\Test\\AppData\\Local\\Veinry',
      custom_data_dir: null,
      versions_bytes: 1_500_000_000,
      packs_bytes: 12_000_000,
      instances_bytes: 4_000_000,
      temp_downloads_bytes: 0,
      unused_packs_count: 1,
      unused_packs_bytes: 4096,
    })),
    clearUnusedCache: vi.fn(async () => ({
      freed_bytes: 4096,
      removed_packs_count: 1,
    })),
    removeLocalPack: vi.fn(async () => {}),
    setCustomDataDir: vi.fn(async (dir) => dir),
    getAppInfo: vi.fn(async () => ({
      version: '0.1.0',
      platform: 'windows',
      db_path: 'C:\\Users\\Test\\AppData\\Local\\Veinry\\veinry-launcher.db',
    })),
    getLinuxEngineStatus: vi.fn(async () => ({
      supported: true,
      ready: false,
      engine_dir: '/home/test/.local/share/Veinry/linux-engine',
      winegdk_installed: false,
      winegdk_rev: 'wow64-archs-native29',
      xodus_installed: false,
      xodus_rev: '64d39eb87a56-p15',
      xodus_authenticated: false,
      gdk_deps_installed: false,
      prefix_dir: '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx',
      com_mojang_dir:
        '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx/drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang',
      missing_components: ['winegdk', 'xodus', 'gdk_deps', 'wine_prefix'],
    })),
    setupLinuxEngine: vi.fn(async () => ({
      supported: true,
      ready: true,
      engine_dir: '/home/test/.local/share/Veinry/linux-engine',
      winegdk_installed: true,
      winegdk_rev: 'wow64-archs-native29',
      xodus_installed: true,
      xodus_rev: '64d39eb87a56-p15',
      xodus_authenticated: false,
      gdk_deps_installed: true,
      prefix_dir: '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx',
      com_mojang_dir:
        '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx/drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang',
      missing_components: [],
    })),
    startXodusLogin: vi.fn(async () => ({
      supported: true,
      ready: true,
      engine_dir: '/home/test/.local/share/Veinry/linux-engine',
      winegdk_installed: true,
      winegdk_rev: 'wow64-archs-native29',
      xodus_installed: true,
      xodus_rev: '64d39eb87a56-p15',
      xodus_authenticated: true,
      gdk_deps_installed: true,
      prefix_dir: '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx',
      com_mojang_dir:
        '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx/drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang',
      missing_components: [],
    })),
  };
}

describe('Veinry Desktop Launcher (Profiles, Multi-Version, Xbox Auth, Install-to-Profile)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/instances');
  });

  it('renders clean sidebar (Playing as, Home, Discover, Instances, Settings without Play/Versions/Library), launches GDK runtime, and completes Xbox Device Code sign-in', async () => {
    const launcher = createMockLauncherBridge();
    const bridge = new TauriPlatformBridge('windows', launcher);

    render(
      <App
        bridge={bridge}
        authServices={{
          listBedrockVersions: async () => [
            { value: '26.65', label: '26.65' },
            { value: '1.21.120', label: '1.21.120' },
          ],
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Instances' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Play Bedrock' })).toBeInTheDocument();
    });

    // No top header bar (no Back/Forward), no web footer
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Forward' })).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();

    // Left Launcher Sidebar: fixed md:h-screen, clean VEINRY brand (no "windows Launcher" sublabel),
    // 4 unified nav items, and bottom "Playing as" + "Sign In" buttons
    const launcherSidebar = screen.getByRole('complementary', { name: 'Launcher Navigation' });
    expect(launcherSidebar.className).toContain('md:h-screen');
    expect(within(launcherSidebar).queryByText(/Launcher$/i)).not.toBeInTheDocument();
    expect(within(launcherSidebar).getByText('Playing as')).toBeInTheDocument();
    expect(within(launcherSidebar).getByText('CobaltHero')).toBeInTheDocument();
    expect(
      within(launcherSidebar).getByRole('button', { name: 'Playing as Minecraft account' }),
    ).toBeInTheDocument();
    expect(within(launcherSidebar).queryByRole('button', { name: /Play Bedrock/i })).not.toBeInTheDocument();
    expect(within(launcherSidebar).getByRole('link', { name: 'Sign In Veinry' })).toHaveAttribute(
      'href',
      '/login',
    );

    const launcherNav = within(launcherSidebar).getByRole('navigation', { name: 'Primary Navigation' });
    expect(within(launcherNav).getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(within(launcherNav).getByRole('link', { name: 'Discover' })).toBeInTheDocument();
    expect(within(launcherNav).getByRole('link', { name: 'Instances' })).toHaveAttribute(
      'href',
      '/instances',
    );
    expect(within(launcherNav).getByRole('link', { name: 'Settings' })).toBeInTheDocument();
    expect(within(launcherNav).queryByRole('link', { name: 'Versions' })).not.toBeInTheDocument();
    expect(within(launcherNav).queryByRole('link', { name: 'Library' })).not.toBeInTheDocument();
    expect(within(launcherNav).queryByRole('link', { name: 'Get App' })).not.toBeInTheDocument();
    expect(within(launcherNav).queryByRole('link', { name: 'Tooling' })).not.toBeInTheDocument();

    // Instances workspace has NO Versions/Library tabs anymore (unified flow)
    expect(screen.queryByRole('button', { name: /Versions \(/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Library \(/i })).not.toBeInTheDocument();

    // Open Add from Library modal cleanly
    fireEvent.click(await screen.findByRole('button', { name: 'Add from Library' }));
    const libDialog = screen.getByRole('dialog', { name: 'Add from Library' });
    expect(within(libDialog).getByText('Frost HUD')).toBeInTheDocument();
    fireEvent.click(within(libDialog).getByRole('button', { name: 'Close library picker' }));

    // Toggle pack enabled/disabled via switch element
    const packToggle = screen.getByRole('switch', { name: 'Toggle Frost HUD' });
    expect(packToggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(packToggle);
    await waitFor(() => {
      expect(launcher.toggleProfilePack).toHaveBeenCalledWith('prof-1', 'pack-1', false);
    });

    // Launch existing instance from Instances workspace
    fireEvent.click(screen.getByRole('button', { name: 'Play Bedrock' }));
    await waitFor(() => {
      expect(launcher.launchProfile).toHaveBeenCalledWith('prof-1');
      expect(screen.getByText(/Launched Bedrock 26\.65/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Update instance' })).toBeDisabled();

    // Create a new multi-version instance: toggling Preview switches to genuine Preview builds (e.g. 26.65.24, 1.21.120.20)
    fireEvent.click(screen.getByRole('button', { name: /New Instance/i }));
    const dialog = screen.getByRole('dialog', { name: 'Create Bedrock Instance' });
    await waitFor(() => {
      expect(launcher.getBedrockVersionCatalog).toHaveBeenCalled();
    });
    fireEvent.change(within(dialog).getByPlaceholderText('Survival Frost'), {
      target: { value: 'Legacy 1.21 Realm' },
    });

    const releaseBtn = within(dialog).getByRole('button', { name: 'Release' });
    const previewBtn = within(dialog).getByRole('button', { name: 'Preview' });
    expect(releaseBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(previewBtn);
    expect(previewBtn).toHaveAttribute('aria-pressed', 'true');
    expect(releaseBtn).toHaveAttribute('aria-pressed', 'false');

    const verSelectBtn = within(dialog).getByRole('button', { name: 'Target Bedrock version' });
    expect(verSelectBtn).toHaveTextContent('26.65.24 Preview');
    fireEvent.click(verSelectBtn);
    const verListbox = within(dialog).getByRole('listbox', { name: 'Target Bedrock version' });
    const opt121 = await within(verListbox).findByRole('option', { name: /1\.21\.120\.20 Preview/ });
    fireEvent.click(opt121);
    expect(verSelectBtn).toHaveTextContent('1.21.120.20 Preview');
    expect(
      within(dialog).getByText(/Will download Minecraft Preview 1\.21\.120\.20 automatically/i),
    ).toBeInTheDocument();

    const grassBtn = within(dialog).getByRole('button', { name: 'Grass Block' });
    const amethystBtn = within(dialog).getByRole('button', { name: 'Amethyst Block' });
    expect(grassBtn).toHaveAttribute('aria-pressed', 'true');
    expect(amethystBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(amethystBtn);
    expect(amethystBtn).toHaveAttribute('aria-pressed', 'true');
    expect(grassBtn).toHaveAttribute('aria-pressed', 'false');
    expect(amethystBtn.className).toContain('mc-slot-selected');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(launcher.createProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Legacy 1.21 Realm',
          bedrock_version: '1.21.120.20',
          version_id: null,
          icon_color: 'amethyst',
        }),
      );
      expect(launcher.downloadBedrockVersion).toHaveBeenCalledWith({
        version: '1.21.120.20',
        channel: 'preview',
      });
      expect(launcher.updateProfile).toHaveBeenCalledWith('prof-2', { version_id: 'dl-1.21.120.20' });
      expect(screen.getAllByText('Legacy 1.21 Realm').length).toBeGreaterThan(0);
      expect(
        screen.getByText(/Instance "Legacy 1\.21 Realm" \(1\.21\.120\.20\) is ready to play\./i),
      ).toBeInTheDocument();
    });

    // Selected instance in the left list has distinct visual selection state vs unselected instances
    const legacyBtn = screen.getByRole('button', { name: /^Legacy 1\.21 Realm/i });
    const defaultBtn = screen.getByRole('button', { name: /^Default Bedrock/i });
    expect(legacyBtn).toHaveAttribute('aria-current', 'true');
    expect(defaultBtn).not.toHaveAttribute('aria-current');
    expect(legacyBtn.closest('[data-selected]')?.className).toContain('mc-panel-selected');
    expect(defaultBtn.closest('[data-selected]')?.className).toContain('mc-panel-muted');

    // Deleting an instance opens confirmation modal first before deleting
    fireEvent.click(screen.getByRole('button', { name: 'Delete instance' }));
    const delDialog = screen.getByRole('dialog', { name: 'Delete Instance' });
    expect(launcher.deleteProfile).not.toHaveBeenCalled();
    fireEvent.click(within(delDialog).getByRole('button', { name: 'Delete Instance' }));
    await waitFor(() => {
      expect(launcher.deleteProfile).toHaveBeenCalledWith('prof-2');
      expect(screen.getByText(/Deleted instance "Legacy 1\.21 Realm"\./i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Import Pack' })).toBeInTheDocument();
    });

    // Import external pack (including PNG skin with Slim model) directly from the Instances view
    fireEvent.click(screen.getByRole('button', { name: 'Import Pack' }));
    const importDialog = screen.getByRole('dialog', { name: 'Import External Pack' });
    const fileInput = within(importDialog).getByLabelText('Select pack files') as HTMLInputElement;
    const skinFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'external-alex.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [skinFile] } });
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Slim (Alex)' }));
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Import & Sync' }));
    await waitFor(() => {
      expect(launcher.importLocalPackBytes).toHaveBeenCalledWith(
        'external-alex.png',
        expect.any(Uint8Array),
        expect.objectContaining({ profileId: 'prof-1', skinModel: 'slim' }),
      );
    });

    // Click "Playing as" card in sidebar to open simplified Microsoft / Xbox account modal and trigger Device Code flow
    fireEvent.click(
      within(launcherSidebar).getByRole('button', { name: 'Playing as Minecraft account' }),
    );
    const xboxDialog = screen.getByRole('dialog', { name: 'Minecraft and Xbox Live Account' });
    fireEvent.click(within(xboxDialog).getByRole('button', { name: 'Sign in with Microsoft' }));

    await waitFor(() => {
      expect(launcher.startXboxDeviceCode).toHaveBeenCalled();
      expect(within(xboxDialog).getByText('FROST-99')).toBeInTheDocument();
    });
  });

  it('updates an existing instance to a different Minecraft version (download when missing, reuse when local)', async () => {
    const launcher = createMockLauncherBridge();
    const bridge = new TauriPlatformBridge('windows', launcher);

    render(
      <App
        bridge={bridge}
        authServices={{
          listBedrockVersions: async () => [
            { value: '26.65', label: '26.65' },
            { value: '1.21.132', label: '1.21.132' },
          ],
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Update instance' })).toBeInTheDocument();
    });

    // Update "Default Bedrock" (currently 26.65) to non-installed version 1.21.132
    fireEvent.click(screen.getByRole('button', { name: 'Update instance' }));
    const updateDialog = screen.getByRole('dialog', { name: 'Update Bedrock Instance' });
    const updateVerBtn = within(updateDialog).getByRole('button', { name: 'New Bedrock version' });
    fireEvent.click(updateVerBtn);
    const updateListbox = within(updateDialog).getByRole('listbox', { name: 'New Bedrock version' });
    fireEvent.click(await within(updateListbox).findByRole('option', { name: /^1\.21\.132/ }));
    expect(
      within(updateDialog).getByText(/Will download Minecraft 1\.21\.132 automatically/i),
    ).toBeInTheDocument();
    fireEvent.click(within(updateDialog).getByRole('button', { name: 'Update & Download' }));

    await waitFor(() => {
      expect(launcher.updateProfile).toHaveBeenCalledWith(
        'prof-1',
        expect.objectContaining({
          name: 'Default Bedrock',
          bedrock_version: '1.21.132',
          version_id: null,
        }),
      );
      expect(launcher.downloadBedrockVersion).toHaveBeenCalledWith({
        version: '1.21.132',
        channel: 'release',
      });
      expect(launcher.updateProfile).toHaveBeenCalledWith('prof-1', {
        version_id: 'dl-1.21.132',
      });
      expect(
        screen.getByText(/Updated "Default Bedrock" to Bedrock 1\.21\.132\./i),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'v1.21.132' })).toBeInTheDocument();

    // Switch back to locally installed version (26.65) without triggering a download
    const dlCallsBeforeSwitch = vi.mocked(launcher.downloadBedrockVersion).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Update instance' }));
    const switchDialog = screen.getByRole('dialog', { name: 'Update Bedrock Instance' });
    fireEvent.click(within(switchDialog).getByRole('button', { name: 'New Bedrock version' }));
    const switchListbox = within(switchDialog).getByRole('listbox', { name: 'New Bedrock version' });
    fireEvent.click(await within(switchListbox).findByRole('option', { name: /^26\.65/ }));
    expect(within(switchDialog).getByText(/Ready locally/i)).toBeInTheDocument();
    fireEvent.click(within(switchDialog).getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(launcher.updateProfile).toHaveBeenCalledWith(
        'prof-1',
        expect.objectContaining({
          bedrock_version: '26.65',
          version_id: 'sys-gdk-26.65',
        }),
      );
      expect(screen.getByRole('button', { name: 'v26.65' })).toBeInTheDocument();
    });
    expect(vi.mocked(launcher.downloadBedrockVersion).mock.calls.length).toBe(dlCallsBeforeSwitch);
  });

  it('renders Jump back in (capped to 3 recent instances, not all) and Popular Content on /', async () => {
    const launcher = createMockLauncherBridge();
    // Seed 5 instances total to verify Home only shows top 3 Jump back in items
    await launcher.createProfile({ name: 'Instance Two', bedrock_version: '26.65' });
    await launcher.createProfile({ name: 'Instance Three', bedrock_version: '1.21.132' });
    await launcher.createProfile({ name: 'Instance Four', bedrock_version: '1.21.120' });
    await launcher.createProfile({ name: 'Instance Five', bedrock_version: '1.20.80' });

    const bridge = new TauriPlatformBridge('windows', launcher);
    window.history.replaceState(null, '', '/');

    render(
      <App
        bridge={bridge}
        healthFetcher={async () => ({
          service: 'veinry-core',
          version: '0.1.0',
          status: 'ok',
          timestamp: '2026-12-05T00:00:00Z',
          postgres: { status: 'ok', latency_ms: 1, detail: null },
          redis: { status: 'ok', latency_ms: 1, detail: null },
          storage: {
            configured: false,
            bucket: 'veinry-assets',
            public_cdn_url: 'https://cdn.veinry.com',
            cache_control_policy: 'public, max-age=31536000, immutable',
          },
        })}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Jump back in' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Welcome back/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Find and share')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Popular Content' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All instances \(5\)/i })).toHaveAttribute(
      'href',
      '/instances',
    );
    expect(screen.getByRole('button', { name: 'Play Default Bedrock' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play Instance Five' })).not.toBeInTheDocument();

    // Navigate to Settings via left sidebar -> renders clean Settings with Cached Versions & Snapshot action (without "Tauri v2" badge)
    const launcherNav = screen.getByRole('navigation', { name: 'Primary Navigation' });
    fireEvent.click(within(launcherNav).getByRole('link', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByText(/Tauri v2/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch / Manage' })).toBeInTheDocument();
    expect(screen.getByText('Minecraft Bedrock 26.65 (GDK)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Snapshot Version' }));
    await waitFor(() => {
      expect(launcher.snapshotBedrockVersion).toHaveBeenCalledWith('sys-gdk-26.65');
    });

    // Discord Activity zero-config toggle in Settings
    expect(screen.getByRole('heading', { name: 'Discord Activity' })).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    const discordToggle = screen.getByRole('switch', { name: 'Enable Discord Activity' });
    expect(discordToggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(discordToggle);
    await waitFor(() => {
      expect(launcher.setDiscordRpcSettings).toHaveBeenCalledWith(false, '1578695959490072716');
      expect(screen.getByText('Disabled')).toBeInTheDocument();
    });

    // Launcher Behavior, Storage & Cache, and About & Diagnostics (no Local Pack Library list in Settings)
    expect(screen.getByRole('heading', { name: 'Launcher Behavior' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Storage & Cache/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Local Pack Library/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /About & Diagnostics/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Action on Game Launch' }));
    const launchListbox = screen.getByRole('listbox', { name: 'Action on Game Launch' });
    fireEvent.click(within(launchListbox).getByRole('option', { name: 'Minimize to taskbar' }));
    await waitFor(() => {
      expect(launcher.setLauncherPreferences).toHaveBeenCalledWith('minimize', '/');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear Unused Cache' }));
    const clearDialog = screen.getByRole('dialog', { name: 'Clear Unused Cache' });
    fireEvent.click(within(clearDialog).getByRole('button', { name: 'Clear Cache' }));
    await waitFor(() => {
      expect(launcher.clearUnusedCache).toHaveBeenCalled();
    });
  });

  it('installs a project version directly into a desktop profile with SHA-256 verification from ProjectPage', async () => {
    const launcher = createMockLauncherBridge();
    const bridge = new TauriPlatformBridge('windows', launcher);
    window.history.replaceState(null, '', '/addons/frost-core');

    const mockProject: ProjectDetail = {
      id: 'proj-core',
      project_type: 'addons',
      slug: 'frost-core',
      name: 'Frost Core',
      summary: 'Core Bedrock behavior pack',
      description: 'Verified add-on',
      icon_url: null,
      status: 'published',
      visibility: 'public',
      environment: 'client_and_server',
      license_id: 'MIT',
      license_url: null,
      issues_url: null,
      source_url: null,
      wiki_url: null,
      discord_url: null,
      custom_links: [],
      categories: ['gameplay'],
      total_downloads: 100,
      total_follows: 12,
      is_following: false,
      can_edit: false,
      owner: {
        owner_type: 'user',
        id: 'u1',
        slug: 'nord_builder',
        name: 'nord_builder',
        avatar_url: null,
      },
      gallery: [],
      versions: [
        {
          id: 'ver-core-1',
          version_number: '2.0.0',
          channel: 'release',
          changelog: 'Initial release',
          game_versions: ['26.65'],
          file_name: 'frost-core-2.0.0.mcaddon',
          file_url: 'https://cdn.veinry.com/packs/frost-core-2.0.0.mcaddon',
          file_size: 2048,
          sha256: 'cafebabe9876543210',
          downloads: 100,
          manifest_json: null,
          dependencies: [],
          created_at: '2026-12-05T00:00:00Z',
        },
      ],
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
    };

    render(
      <App
        bridge={bridge}
        projectRouteFetcher={async () => mockProject}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Frost Core' })).toBeInTheDocument();
    });

    // No browser Download button/link exists in Launcher mode; replaced with Install
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Download' })).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Install' })[0]);
    const modal = await screen.findByRole('dialog');
    expect(within(modal).queryByRole('link', { name: /Download/i })).not.toBeInTheDocument();
    const installBtn = await within(modal).findByRole('button', { name: 'Install to Instance' });
    fireEvent.click(installBtn);

    await waitFor(() => {
      expect(launcher.downloadAndInstallPack).toHaveBeenCalledWith(
        expect.objectContaining({
          profile_id: 'prof-1',
          file_name: 'frost-core-2.0.0.mcaddon',
          expected_sha256: 'cafebabe9876543210',
        }),
      );
      expect(
        within(modal).getByText(/Verified SHA-256 & installed 2\.0\.0 into "Default Bedrock"/i),
      ).toBeInTheDocument();
    });
  });

  it('installs PNG skins via Veinry skin-pack packaging with Classic/Slim geometry selection', async () => {
    const launcher = createMockLauncherBridge();
    const bridge = new TauriPlatformBridge('windows', launcher);
    window.history.replaceState(null, '', '/skins/frost-knight');

    const mockSkin: ProjectDetail = {
      id: 'proj-skin',
      project_type: 'skins',
      slug: 'frost-knight',
      name: 'Frost Knight',
      summary: 'Nordic Bedrock skin',
      description: '',
      icon_url: null,
      status: 'published',
      visibility: 'public',
      environment: 'client_only',
      license_id: 'CC-BY-4.0',
      license_url: null,
      issues_url: null,
      source_url: null,
      wiki_url: null,
      discord_url: null,
      custom_links: [],
      categories: ['fantasy'],
      total_downloads: 50,
      total_follows: 5,
      is_following: false,
      can_edit: false,
      owner: {
        owner_type: 'user',
        id: 'u1',
        slug: 'nord_builder',
        name: 'nord_builder',
        avatar_url: null,
      },
      gallery: [],
      versions: [
        {
          id: 'ver-skin-1',
          version_number: '1.0.0',
          channel: 'release',
          changelog: '',
          game_versions: [],
          file_name: 'frost-knight.png',
          file_url: 'https://cdn.veinry.com/packs/frost-knight.png',
          file_size: 1024,
          sha256: 'abcd1234',
          downloads: 50,
          manifest_json: { width: 64, height: 64 },
          dependencies: [],
          created_at: '2026-12-05T00:00:00Z',
        },
      ],
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
    };

    render(<App bridge={bridge} projectRouteFetcher={async () => mockSkin} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Frost Knight' })).toBeInTheDocument();
    });

    expect(screen.queryByRole('link', { name: 'Download' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Slim' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Install' })[0]);

    const modal = await screen.findByRole('dialog');
    const installBtn = await within(modal).findByRole('button', { name: 'Install to Instance' });
    fireEvent.click(installBtn);

    await waitFor(() => {
      expect(launcher.downloadAndInstallPack).toHaveBeenCalledWith(
        expect.objectContaining({
          profile_id: 'prof-1',
          file_name: 'frost-knight.png',
          project_type: 'skins',
          skin_model: 'slim',
        }),
      );
      expect(
        within(modal).getByText(/packaged Frost Knight \(slim\) as a Bedrock skin pack/i),
      ).toBeInTheDocument();
    });
  });

  it('renders Linux WineGDK Engine setup and Xodus Store sign-in on Linux Settings and supports linux_winegdk launch', async () => {
    const launcher = createMockLauncherBridge();
    const baseStatus = await launcher.getLauncherStatus();
    const linuxVersion: BedrockInstallation = {
      id: 'dl-linux-release-26.65',
      version: '26.65',
      raw_version: '1.26.6501.0',
      label: 'Minecraft Bedrock 26.65 (WineGDK)',
      runtime_kind: 'linux_winegdk',
      install_dir: '/home/test/.local/share/Veinry/versions/linux-gdk-release-26.65',
      executable_path:
        '/home/test/.local/share/Veinry/versions/linux-gdk-release-26.65/Minecraft.Windows.exe',
      com_mojang_dir:
        '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx/drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang',
      is_system_detected: false,
      is_active: true,
      source: 'downloaded',
      created_at: '2026-12-05T00:00:00Z',
    };
    vi.mocked(launcher.getLauncherStatus).mockResolvedValue({
      ...baseStatus,
      detected_versions: [linuxVersion],
      active_xbox_account: null,
    });
    vi.mocked(launcher.listXboxAccounts).mockResolvedValue([]);
    vi.mocked(launcher.getProfileDetail).mockResolvedValue({
      profile: (await launcher.listProfiles())[0],
      packs: [],
      conflicts: {
        has_errors: false,
        duplicate_uuids: [],
        missing_manifest_dependencies: [],
        missing_project_dependencies: [],
      },
      target_version: linuxVersion,
      target_com_mojang: linuxVersion.com_mojang_dir,
    });

    let engineReady = false;
    let xodusAuthed = false;
    const linuxAccounts: XboxAccount[] = [];
    vi.mocked(launcher.listXboxAccounts).mockImplementation(async () => linuxAccounts);
    vi.mocked(launcher.getLinuxEngineStatus!).mockImplementation(async () => ({
      supported: true,
      ready: engineReady,
      engine_dir: '/home/test/.local/share/Veinry/linux-engine',
      winegdk_installed: engineReady,
      winegdk_rev: 'wow64-archs-native29',
      xodus_installed: engineReady,
      xodus_rev: '64d39eb87a56-p15',
      xodus_authenticated: xodusAuthed,
      gdk_deps_installed: engineReady,
      prefix_dir: '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx',
      com_mojang_dir:
        '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx/drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang',
      missing_components: engineReady ? [] : ['winegdk', 'xodus', 'gdk_deps', 'wine_prefix'],
    }));
    vi.mocked(launcher.setupLinuxEngine!).mockImplementation(async () => {
      engineReady = true;
      return launcher.getLinuxEngineStatus!();
    });
    vi.mocked(launcher.startXodusLogin!).mockImplementation(async () => {
      xodusAuthed = true;
      const linuxXbox: XboxAccount = {
        xuid: '2533274790000099',
        gamertag: 'LinuxMiner',
        user_hash: 'uhs-linux',
        gamerpic_url: null,
        is_local_detected: false,
        has_oauth_session: true,
        owns_minecraft: true,
        is_active: true,
        xsts_expires_at: '2026-12-06T00:00:00Z',
        updated_at: '2026-12-05T00:00:00Z',
      };
      linuxAccounts.splice(0, linuxAccounts.length, linuxXbox);
      vi.mocked(launcher.getLauncherStatus).mockResolvedValue({
        ...baseStatus,
        detected_versions: [linuxVersion],
        active_xbox_account: linuxXbox,
      });
      return launcher.getLinuxEngineStatus!();
    });

    const bridge = new TauriPlatformBridge('linux', launcher);
    window.history.replaceState(null, '', '/settings');

    render(<App bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Linux WineGDK Engine' })).toBeInTheDocument();
      expect(screen.getByText('Setup Required')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Install Linux Engine' }));
    await waitFor(() => {
      expect(launcher.setupLinuxEngine).toHaveBeenCalled();
      expect(screen.getByText('Engine Ready')).toBeInTheDocument();
    });

    // Single Microsoft sign-in button on Linux runs Xodus + resolves Gamertag in one flow
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Microsoft' }));
    const accountDialog = screen.getByRole('dialog', { name: 'Minecraft and Xbox Live Account' });
    expect(within(accountDialog).queryByText(/Xbox Live Profile \(Optional\)/i)).not.toBeInTheDocument();
    fireEvent.click(within(accountDialog).getByRole('button', { name: 'Sign in with Microsoft' }));
    await waitFor(() => {
      expect(launcher.startXodusLogin).toHaveBeenCalled();
      expect(screen.getAllByText('LinuxMiner').length).toBeGreaterThan(0);
    });

    const launcherNav = screen.getByRole('navigation', { name: 'Primary Navigation' });
    fireEvent.click(within(launcherNav).getByRole('link', { name: 'Instances' }));
    await waitFor(() => {
      expect(screen.getByText('WINEGDK')).toBeInTheDocument();
    });
  });

  it('auto-downloads missing Bedrock version when clicking Play on Default Bedrock instance', async () => {
    const launcher = createMockLauncherBridge();
    const baseStatus = await launcher.getLauncherStatus();
    const defaultProfile = (await launcher.listProfiles())[0];
    vi.mocked(launcher.getLauncherStatus).mockResolvedValue({
      ...baseStatus,
      detected_versions: [],
    });
    vi.mocked(launcher.listProfiles).mockResolvedValue([
      { ...defaultProfile, version_id: null },
    ]);
    vi.mocked(launcher.getLinuxEngineStatus!).mockResolvedValue({
      supported: true,
      ready: true,
      engine_dir: '/home/test/.local/share/Veinry/linux-engine',
      winegdk_installed: true,
      winegdk_rev: 'wow64-archs-native29',
      xodus_installed: true,
      xodus_rev: '64d39eb87a56-p15',
      xodus_authenticated: true,
      gdk_deps_installed: true,
      prefix_dir: '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx',
      com_mojang_dir:
        '/home/test/.local/share/Veinry/linux-engine/compatdata/pfx/drive_c/users/steamuser/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang',
      missing_components: [],
    });

    const bridge = new TauriPlatformBridge('linux', launcher);
    window.history.replaceState(null, '', '/instances');

    render(<App bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Play Bedrock' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Play Bedrock' }));

    await waitFor(() => {
      expect(launcher.downloadBedrockVersion).toHaveBeenCalledWith({
        version: '26.65',
        channel: 'release',
      });
      expect(launcher.updateProfile).toHaveBeenCalledWith('prof-1', { version_id: 'dl-26.65' });
      expect(launcher.launchProfile).toHaveBeenCalledWith('prof-1');
    });
  });
});
