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
    registerBedrockVersion: vi.fn(async (input) => {
      const created: BedrockInstallation = {
        id: `custom-${versions.length + 1}`,
        version: input.version,
        raw_version: input.version,
        label: input.label || `Minecraft Bedrock ${input.version} (Custom)`,
        runtime_kind: input.runtime_kind,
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
    updateProfile: vi.fn(async (id) => profiles.find((p) => p.id === id)!),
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
      return {
        profile: prof,
        packs: entries,
        conflicts: id === 'prof-1' ? buildConflicts() : {
          has_errors: false,
          duplicate_uuids: [],
          missing_manifest_dependencies: [],
          missing_project_dependencies: [],
        },
        target_version: versions[0],
        target_com_mojang: versions[0].com_mojang_dir,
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
    addPackToProfile: vi.fn(async () => {}),
    toggleProfilePack: vi.fn(async (_pid, packId, enabled) => {
      profilePacks = profilePacks.map((pp) => (pp.packId === packId ? { ...pp, enabled } : pp));
    }),
    removePackFromProfile: vi.fn(async () => {}),
    inspectProfileConflicts: vi.fn(async () => buildConflicts()),
    openPathInExplorer: vi.fn(async () => {}),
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

    // Launch existing instance from Instances workspace
    fireEvent.click(screen.getByRole('button', { name: 'Play Bedrock' }));
    await waitFor(() => {
      expect(launcher.launchProfile).toHaveBeenCalledWith('prof-1');
      expect(screen.getByText(/Launched Bedrock 26\.65/i)).toBeInTheDocument();
    });

    // Create a new multi-version instance
    fireEvent.click(screen.getByRole('button', { name: /New Instance/i }));
    const dialog = screen.getByRole('dialog', { name: 'Create Bedrock Profile' });
    fireEvent.change(within(dialog).getByPlaceholderText('Survival Frost'), {
      target: { value: 'Legacy 1.21 Realm' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Profile' }));

    await waitFor(() => {
      expect(launcher.createProfile).toHaveBeenCalled();
      expect(screen.getAllByText('Legacy 1.21 Realm').length).toBeGreaterThan(0);
    });

    // Switch to Versions tab inside Instances and snapshot active GDK build
    fireEvent.click(screen.getByRole('button', { name: /Versions \(1\)/i }));
    expect(screen.getByText('Minecraft Bedrock 26.65 (GDK)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Snapshot Version' }));
    await waitFor(() => {
      expect(launcher.snapshotBedrockVersion).toHaveBeenCalledWith('sys-gdk-26.65');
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

    // Navigate to Settings via left sidebar -> renders clean Settings without "Tauri v2" badge
    const launcherNav = screen.getByRole('navigation', { name: 'Primary Navigation' });
    fireEvent.click(within(launcherNav).getByRole('link', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByText(/Tauri v2/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch / Manage' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage Versions' })).toBeInTheDocument();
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

    fireEvent.click(screen.getAllByRole('button', { name: 'Download' })[0]);
    const modal = await screen.findByRole('dialog');
    const installBtn = await within(modal).findByRole('button', { name: 'Install to Profile' });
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
});
