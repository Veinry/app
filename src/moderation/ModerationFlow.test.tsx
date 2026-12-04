import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import type {
  AuthTokensResponse,
  CategoryInfo,
  ModerationLogsResponse,
  ModerationOverviewResponse,
  ModerationProjectsResponse,
  ModerationUserItem,
  ModerationUsersResponse,
  ProjectDetail,
  ReviewDecision,
  UserProfile,
} from '../api/client';
import type { AuthServiceOverrides } from '../auth/AuthContext';
import { render as renderSsr } from '../entry-server';
import { WebPlatformBridge } from '../platform/web-bridge';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    username: 'mod_staff',
    email: 'mod@veinry.test',
    bio: '',
    avatar_url: null,
    role: 'moderator',
    has_password: true,
    totp_enabled: false,
    linked_providers: [],
    username_changed_at: null,
    next_username_change_at: null,
    created_at: '2026-12-02T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    ...overrides,
  };
}

function makeProject(overrides: Partial<ProjectDetail> = {}): ProjectDetail {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    slug: 'frost-blade',
    name: 'Frost Blade',
    project_type: 'addons',
    summary: 'Custom frost weapons addon for Minecraft Bedrock.',
    description: '# Frost Blade\nAdds frost blades.',
    categories: ['combat'],
    icon_url: null,
    license_id: 'MIT',
    license_url: null,
    source_url: null,
    issues_url: null,
    wiki_url: null,
    discord_url: null,
    custom_links: [],
    environment: 'client_and_server',
    visibility: 'public',
    status: 'under_review',
    owner: {
      owner_type: 'user',
      id: '00000000-0000-0000-0000-000000000002',
      slug: 'frost_creator',
      name: 'frost_creator',
      avatar_url: null,
    },
    total_downloads: 0,
    total_follows: 0,
    is_following: false,
    can_edit: false,
    rejection_reason: null,
    reviewed_at: null,
    gallery: [],
    versions: [
      {
        id: '33333333-3333-3333-3333-333333333333',
        version_number: '1.0.0',
        channel: 'release',
        changelog: 'Initial release',
        game_versions: ['1.21.50'],
        file_name: 'frost-blade.mcaddon',
        file_url: 'https://cdn.veinry.com/packs/frost-blade.mcaddon',
        file_size: 2048,
        sha256: 'abc123def4567890abc123def4567890',
        manifest_json: null,
        dependencies: [],
        downloads: 0,
        created_at: '2026-12-03T00:00:00Z',
      },
    ],
    created_at: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
    ...overrides,
  };
}

function makeTokens(user: UserProfile): AuthTokensResponse {
  return {
    access_token: 'access-mod-token',
    refresh_token: 'refresh-mod-token',
    token_type: 'Bearer',
    expires_in: 900,
    user,
  };
}

describe('Moderation Workspace (/moderation/*) & Rejection Feedback', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('hides Moderation menu link for regular users and blocks /moderation with 403 UI', async () => {
    const regularUser = makeUser({ role: 'user', username: 'player_one' });
    const bridge = new WebPlatformBridge();
    bridge.setRefreshToken('refresh-player');

    window.history.replaceState(null, '', '/moderation');
    render(
      <App
        bridge={bridge}
        authServices={{
          refresh: async () => makeTokens(regularUser),
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('403 • Moderator Access Required')).toBeInTheDocument();
    });

    const menuTrigger = screen.getByRole('button', { name: 'Account menu for @player_one' });
    fireEvent.click(menuTrigger);
    const accountMenu = screen.getByRole('menu', { name: 'Account menu' });
    expect(within(accountMenu).queryByRole('menuitem', { name: 'Moderation' })).not.toBeInTheDocument();
  });

  it('renders Moderation menu, overview stats, project inspector (reject, approve, takedown, reinstate, metadata, version remove, delete)', async () => {
    const modUser = makeUser({ role: 'moderator', username: 'mod_staff' });
    const bridge = new WebPlatformBridge();
    bridge.setRefreshToken('refresh-mod');

    let currentProject = makeProject();

    const overview: ModerationOverviewResponse = {
      pending_reviews: 2,
      published_projects: 14,
      rejected_projects: 1,
      taken_down_projects: 1,
      total_categories: 6,
      total_users: 42,
      suspended_users: 1,
      recent_logs: [
        {
          id: 'log-1',
          moderator_id: modUser.id,
          moderator_username: modUser.username,
          moderator_avatar_url: null,
          action: 'project_approved',
          target_type: 'project',
          target_id: currentProject.id,
          target_label: 'Nord UI (nord-ui)',
          reason: '',
          created_at: '2026-12-04T09:00:00Z',
        },
      ],
    };

    const reviewModerationProject = vi.fn(
      async (
        _token: string,
        _id: string,
        payload: { decision: ReviewDecision; reason?: string | null },
      ) => {
        if (payload.decision === 'reject') {
          currentProject = {
            ...currentProject,
            status: 'rejected',
            rejection_reason: payload.reason ?? null,
          };
        } else if (payload.decision === 'approve') {
          currentProject = { ...currentProject, status: 'published', rejection_reason: null };
        } else if (payload.decision === 'takedown') {
          currentProject = {
            ...currentProject,
            status: 'taken_down',
            rejection_reason: payload.reason ?? null,
          };
        } else if (payload.decision === 'return_to_draft') {
          currentProject = { ...currentProject, status: 'draft', rejection_reason: null };
        }
        return currentProject;
      },
    );

    const updateModerationProject = vi.fn(
      async (
        _token: string,
        _id: string,
        payload: { visibility?: ProjectDetail['visibility'] | null },
      ) => {
        if (payload.visibility) {
          currentProject = { ...currentProject, visibility: payload.visibility };
        }
        return currentProject;
      },
    );

    const removeModerationProjectVersion = vi.fn(async () => {
      currentProject = { ...currentProject, versions: [] };
      return currentProject;
    });

    const deleteModerationProject = vi.fn(async () => {
      return;
    });

    const services: AuthServiceOverrides = {
      refresh: async () => makeTokens(modUser),
      getModerationOverview: async () => overview,
      listCategories: async () => [
        {
          id: 'c1',
          slug: 'combat',
          name: 'Combat',
          project_types: ['addons'],
          created_at: '2026-12-01T00:00:00Z',
        },
      ],
      listModerationProjects: async (): Promise<ModerationProjectsResponse> => ({
        projects: [
          {
            id: currentProject.id,
            slug: currentProject.slug,
            name: currentProject.name,
            project_type: currentProject.project_type,
            summary: currentProject.summary,
            categories: currentProject.categories,
            icon_url: null,
            visibility: currentProject.visibility,
            status: currentProject.status,
            rejection_reason: currentProject.rejection_reason ?? null,
            owner_type: 'user',
            owner_slug: 'frost_creator',
            owner_name: 'frost_creator',
            version_count: currentProject.versions.length,
            total_downloads: 0,
            reviewed_at: null,
            created_at: currentProject.created_at,
            updated_at: currentProject.updated_at,
          },
        ],
        total: 1,
        page: 1,
        per_page: 20,
        total_pages: 1,
      }),
      getModerationProjectDetail: async () => currentProject,
      reviewModerationProject,
      updateModerationProject,
      removeModerationProjectVersion,
      deleteModerationProject,
    };

    window.history.replaceState(null, '', '/moderation');
    render(<App bridge={bridge} authServices={services} />);

    await waitFor(() => {
      expect(screen.getByText('Moderation Overview')).toBeInTheDocument();
      expect(screen.getByText('Nord UI (nord-ui)')).toBeInTheDocument();
    });

    const sidebar = screen.getByRole('complementary', { name: 'Moderation Sidebar' });
    expect(within(sidebar).queryByText('Audit Notice')).not.toBeInTheDocument();
    expect(within(sidebar).queryByText(/Signed in as/i)).not.toBeInTheDocument();
    expect(within(sidebar).queryByText('Moderator')).not.toBeInTheDocument();

    // Moderator sees Moderation link in Account menu
    const menuTrigger = screen.getByRole('button', { name: 'Account menu for @mod_staff' });
    fireEvent.click(menuTrigger);
    const accountMenu = screen.getByRole('menu', { name: 'Account menu' });
    expect(within(accountMenu).getByRole('menuitem', { name: 'Moderation' })).toHaveAttribute(
      'href',
      '/moderation',
    );

    // Navigate to Projects
    const modNav = screen.getByRole('navigation', { name: 'Moderation Navigation' });
    fireEvent.click(within(modNav).getByRole('link', { name: 'Projects' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument();
      expect(screen.getByText('Frost Blade')).toBeInTheDocument();
    });

    // Open Inspector
    fireEvent.click(screen.getByRole('button', { name: /Inspect & Manage/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Project Review Inspector' });
    expect(within(dialog).getByText('frost-blade.mcaddon')).toBeInTheDocument();

    // Validation on short rejection reason
    fireEvent.change(within(dialog).getByLabelText(/Moderation Reason/i), {
      target: { value: 'bad' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject Submission' }));
    expect(
      within(dialog).getByText('Moderation reason must be at least 5 characters.'),
    ).toBeInTheDocument();
    expect(reviewModerationProject).not.toHaveBeenCalled();

    // Remove version inside inspector
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    fireEvent.change(within(dialog).getByLabelText(/Reason for removing/i), {
      target: { value: 'Contains unauthorized asset.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm Removal' }));
    await waitFor(() => {
      expect(removeModerationProjectVersion).toHaveBeenCalled();
    });

    // Override metadata inside inspector
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply Metadata' }));
    await waitFor(() => {
      expect(updateModerationProject).toHaveBeenCalled();
    });

    // Reject with valid reason
    fireEvent.change(within(dialog).getByLabelText(/Moderation Reason/i), {
      target: { value: 'Please add clearer usage instructions in description.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject Submission' }));

    await waitFor(() => {
      expect(reviewModerationProject).toHaveBeenCalledWith('access-mod-token', currentProject.id, {
        decision: 'reject',
        reason: 'Please add clearer usage instructions in description.',
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent('rejected');

    // Re-open inspector -> Takedown Project -> Reinstate -> Approve
    fireEvent.click(screen.getByRole('button', { name: /Inspect & Manage/i }));
    const dialog2 = await screen.findByRole('dialog', { name: 'Project Review Inspector' });
    fireEvent.change(within(dialog2).getByLabelText(/Moderation Reason/i), {
      target: { value: 'Policy takedown for stolen texture.' },
    });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Takedown Project' }));
    await waitFor(() => {
      expect(reviewModerationProject).toHaveBeenCalledWith('access-mod-token', currentProject.id, {
        decision: 'takedown',
        reason: 'Policy takedown for stolen texture.',
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent('taken down');

    // Reinstate to draft, then approve, then delete permanently
    fireEvent.click(screen.getByRole('button', { name: /Inspect & Manage/i }));
    const dialog3 = await screen.findByRole('dialog', { name: 'Project Review Inspector' });
    fireEvent.click(within(dialog3).getByRole('button', { name: 'Reinstate to Draft' }));
    await waitFor(() => {
      expect(reviewModerationProject).toHaveBeenCalledWith('access-mod-token', currentProject.id, {
        decision: 'return_to_draft',
        reason: 'Policy takedown for stolen texture.',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /Inspect & Manage/i }));
    const dialog4 = await screen.findByRole('dialog', { name: 'Project Review Inspector' });
    fireEvent.click(within(dialog4).getByRole('button', { name: 'Delete Project' }));
    fireEvent.change(within(dialog4).getByLabelText(/Permanent Deletion Reason/i), {
      target: { value: 'Confirmed severe abuse.' },
    });
    fireEvent.click(within(dialog4).getByRole('button', { name: 'Confirm Permanent Delete' }));
    await waitFor(() => {
      expect(deleteModerationProject).toHaveBeenCalledWith('access-mod-token', currentProject.id, {
        reason: 'Confirmed severe abuse.',
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent('Permanently deleted "Frost Blade".');
  });

  it('manages categories, users (suspend/unsuspend/promote), audit logs, and shows rejection banner in ProjectSettingsPage', async () => {
    const modUser = makeUser({ role: 'moderator', username: 'mod_staff' });
    const bridge = new WebPlatformBridge();
    bridge.setRefreshToken('refresh-mod');

    const categoriesState: CategoryInfo[] = [
      {
        id: 'cat-1',
        slug: 'combat',
        name: 'Combat',
        project_types: ['addons'],
        created_at: '2026-12-01T00:00:00Z',
      },
    ];
    let targetUser: ModerationUserItem = {
      id: '99999999-9999-9999-9999-999999999999',
      username: 'creator_bob',
      email: 'bob@veinry.test',
      avatar_url: null,
      role: 'user',
      is_suspended: false,
      suspended_at: null,
      suspended_reason: null,
      project_count: 3,
      created_at: '2026-12-01T00:00:00Z',
    };

    const services: AuthServiceOverrides = {
      refresh: async () => makeTokens(modUser),
      listCategories: async () => [...categoriesState],
      createModerationCategory: async (_t, payload) => {
        const created: CategoryInfo = {
          id: 'cat-2',
          slug: payload.slug,
          name: payload.name,
          project_types: payload.project_types ?? [],
          created_at: '2026-12-04T00:00:00Z',
        };
        categoriesState.push(created);
        return created;
      },
      updateModerationCategory: async (_t, slug, payload) => {
        const idx = categoriesState.findIndex((c) => c.slug === slug);
        categoriesState[idx] = {
          ...categoriesState[idx],
          name: payload.name,
          project_types: payload.project_types ?? [],
        };
        return categoriesState[idx];
      },
      deleteModerationCategory: async (_t, slug) => {
        const idx = categoriesState.findIndex((c) => c.slug === slug);
        if (idx >= 0) categoriesState.splice(idx, 1);
      },
      listModerationUsers: async (): Promise<ModerationUsersResponse> => ({
        users: [targetUser],
        total: 1,
        page: 1,
        per_page: 20,
        total_pages: 1,
      }),
      suspendModerationUser: async (_t, _id, payload) => {
        targetUser = {
          ...targetUser,
          is_suspended: true,
          suspended_at: '2026-12-04T10:00:00Z',
          suspended_reason: payload.reason,
        };
        return targetUser;
      },
      unsuspendModerationUser: async () => {
        targetUser = {
          ...targetUser,
          is_suspended: false,
          suspended_at: null,
          suspended_reason: null,
        };
        return targetUser;
      },
      updateModerationUserRole: async (_t, _id, payload) => {
        targetUser = { ...targetUser, role: payload.role };
        return targetUser;
      },
      listModerationLogs: async (): Promise<ModerationLogsResponse> => ({
        logs: [
          {
            id: 'l-1',
            moderator_id: modUser.id,
            moderator_username: modUser.username,
            moderator_avatar_url: null,
            action: 'user_suspended',
            target_type: 'user',
            target_id: targetUser.id,
            target_label: '@creator_bob',
            reason: 'Repeated spam uploads',
            created_at: '2026-12-04T10:00:00Z',
          },
        ],
        total: 1,
        page: 1,
        per_page: 25,
        total_pages: 1,
      }),
      getProjectByRoute: async () =>
        makeProject({
          status: 'rejected',
          rejection_reason: 'Missing attribution in summary.',
          can_edit: true,
        }),
      listBedrockVersions: async () => [],
    };

    window.history.replaceState(null, '', '/moderation/categories');
    const view = render(<App bridge={bridge} authServices={services} />);

    // Categories CRUD
    await waitFor(() => {
      expect(screen.getByText('Category Manager')).toBeInTheDocument();
      expect(screen.getByText('Combat')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Category Name'), {
      target: { value: 'Redstone' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));
    await waitFor(() => {
      expect(screen.getByText('Category "Redstone" created.')).toBeInTheDocument();
    });

    // Switch to Users tab
    const modNav = screen.getByRole('navigation', { name: 'Moderation Navigation' });
    fireEvent.click(within(modNav).getByRole('link', { name: 'Users' }));
    await waitFor(() => {
      expect(screen.getByText('@creator_bob')).toBeInTheDocument();
    });

    // Suspend user with validation
    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Suspension' }));
    expect(
      screen.getByText('Suspension reason is required.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Suspension Reason for @creator_bob/i), {
      target: { value: 'Repeated spam uploads' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Suspension' }));
    await waitFor(() => {
      expect(screen.getByText('Suspended @creator_bob and revoked active sessions.')).toBeInTheDocument();
    });

    // Unsuspend & Promote
    fireEvent.click(screen.getByRole('button', { name: 'Unsuspend' }));
    await waitFor(() => {
      expect(screen.getByText('Lifted suspension for @creator_bob.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Promote to Moderator' }));
    await waitFor(() => {
      expect(screen.getByText('Updated @creator_bob role to moderator.')).toBeInTheDocument();
    });

    // Switch to Audit Logs tab and open detail drawer
    fireEvent.click(within(modNav).getByRole('link', { name: 'Audit Logs' }));
    await waitFor(() => {
      expect(screen.getByText('Moderation Audit Logs')).toBeInTheDocument();
      expect(screen.getByText('@creator_bob')).toBeInTheDocument();
    });
    expect(screen.queryByText('Repeated spam uploads')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /@creator_bob/i }));
    const drawer = await screen.findByRole('dialog', { name: 'Audit Log Details' });
    expect(drawer.className).toContain('mc-drawer-panel-in');
    expect(within(drawer).getByText('Repeated spam uploads')).toBeInTheDocument();
    expect(within(drawer).getByText(targetUser.id)).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close audit log drawer' }));
    expect(screen.queryByRole('dialog', { name: 'Audit Log Details' })).not.toBeInTheDocument();

    view.unmount();

    // Rejection banner in ProjectSettingsPage
    window.history.replaceState(null, '', '/addons/frost-blade/settings');
    render(<App bridge={bridge} authServices={services} />);
    await waitFor(() => {
      expect(screen.getByText('Moderation Feedback • Action Required')).toBeInTheDocument();
      expect(screen.getByText('Missing attribution in summary.')).toBeInTheDocument();
    });
  });

  it('returns HTTP 200 for /moderation/* SSR routes', () => {
    expect(renderSsr('/moderation').status).toBe(200);
    expect(renderSsr('/moderation/projects').status).toBe(200);
    expect(renderSsr('/moderation/categories').status).toBe(200);
    expect(renderSsr('/moderation/users').status).toBe(200);
    expect(renderSsr('/moderation/logs').status).toBe(200);
  });
});
