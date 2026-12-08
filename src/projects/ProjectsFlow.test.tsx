import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { zipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  ApiRequestError,
  type AuthTokensResponse,
  type OrganizationManageDetail,
  type ProjectDetail,
  type PublicOrganizationProfile,
  type UserOrganizationSummary,
  type UserProfile,
  type VersionDependencyInput,
} from '../api/client';
import type { AuthServiceOverrides } from '../auth/AuthContext';
import { WebPlatformBridge } from '../platform/web-bridge';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    username: 'nord_builder',
    email: 'nord@veinry.test',
    bio: '',
    avatar_url: null,
    role: 'user',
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

function makeOrg(overrides: Partial<UserOrganizationSummary> = {}): UserOrganizationSummary {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    slug: 'frost-studio',
    name: 'Frost Studio',
    bio: 'Bedrock pack collective',
    avatar_url: null,
    is_owner: true,
    role_title: 'Owner',
    can_manage_projects: true,
    created_at: '2026-12-03T00:00:00Z',
    ...overrides,
  };
}

function makeProject(overrides: Partial<ProjectDetail> = {}): ProjectDetail {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    slug: 'clean-hud',
    name: 'Clean HUD',
    project_type: 'addons',
    summary: 'Clean Bedrock UI overlay and quick action slots.',
    description: '',
    categories: ['ui-hud', 'utility'],
    icon_url: null,
    license_id: '',
    license_url: null,
    source_url: null,
    issues_url: null,
    wiki_url: null,
    discord_url: null,
    custom_links: [],
    environment: 'client_and_server',
    visibility: 'public',
    status: 'draft',
    owner: {
      owner_type: 'user',
      id: '00000000-0000-0000-0000-000000000001',
      slug: 'nord_builder',
      name: 'nord_builder',
      avatar_url: null,
    },
    total_downloads: 0,
    total_follows: 0,
    is_following: false,
    can_edit: true,
    gallery: [],
    versions: [],
    created_at: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-03T00:00:00Z',
    ...overrides,
  };
}

function selectCustomOption(scope: HTMLElement, triggerLabel: string, optionName: RegExp | string) {
  const trigger = within(scope).getByRole('button', { name: triggerLabel });
  fireEvent.click(trigger);
  const listbox = trigger.parentElement!.querySelector('[role="listbox"]') as HTMLElement;
  const opt = within(listbox).getByRole('option', { name: optionName });
  fireEvent.click(opt);
}

describe('Unified Opsi A Routes: /org/:slug, /org/:slug/settings/*, /:type/:slug/settings, & /creator/*', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('renders clean public /org/:slug (no settings sidebar or weights) and public /:type/:slug', async () => {
    const pubOrg: PublicOrganizationProfile = {
      id: '11111111-1111-1111-1111-111111111111',
      slug: 'frost-studio',
      name: 'Frost Studio',
      bio: 'Bedrock pack collective',
      avatar_url: null,
      total_projects: 1,
      total_downloads: 500,
      members: [
        {
          user_id: '00000000-0000-0000-0000-000000000001',
          username: 'nord_builder',
          avatar_url: null,
          is_owner: true,
          role_title: 'Lead Architect',
          joined_at: '2026-12-03T00:00:00Z',
        },
      ],
      projects: [
        {
          id: '22222222-2222-2222-2222-222222222222',
          slug: 'clean-hud',
          name: 'Clean HUD',
          project_type: 'addons',
          summary: 'Clean Bedrock UI overlay and quick action slots.',
          categories: ['ui-hud', 'utility'],
          icon_url: null,
          skin_url: null,
          environment: 'client_and_server',
          owner_type: 'organization',
          owner_slug: 'frost-studio',
          owner_name: 'Frost Studio',
          owner_avatar_url: null,
          total_downloads: 500,
          total_follows: 42,
          updated_at: '2026-12-03T00:00:00Z',
          created_at: '2026-12-01T00:00:00Z',
        },
      ],
      created_at: '2026-12-03T00:00:00Z',
    };

    window.history.replaceState(null, '', '/org/frost-studio');
    const orgRender = render(
      <App
        bridge={new WebPlatformBridge()}
        publicOrgFetcher={async () => pubOrg}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Frost Studio' })).toBeInTheDocument();
    });
    expect(screen.getAllByText('500').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Clean Bedrock UI overlay and quick action slots.')).toBeInTheDocument();
    expect(screen.getByText('by Frost Studio')).toBeInTheDocument();
    expect(screen.getByText('Bedrock pack collective')).toBeInTheDocument();
    expect(screen.queryByText('/frost-studio')).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'Organization Navigation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Manage Organization/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /@nord_builder/i })).toHaveAttribute(
      'href',
      '/user/nord_builder',
    );
    expect(screen.getByRole('link', { name: /Clean HUD/i })).toHaveAttribute(
      'href',
      '/addons/clean-hud',
    );
    orgRender.unmount();

    // Public project route
    window.history.replaceState(null, '', '/addons/clean-hud');
    render(
      <App
        bridge={new WebPlatformBridge()}
        projectRouteFetcher={async () => makeProject({ status: 'published', can_edit: false })}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Clean HUD' })).toBeInTheDocument();
    });
    expect(screen.queryByText('published')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'ui-hud' })[0]).toHaveAttribute(
      'href',
      '/discover/addons?category=ui-hud',
    );
    expect(screen.getAllByRole('link', { name: 'utility' })[0]).toHaveAttribute(
      'href',
      '/discover/addons?category=utility',
    );
    expect(screen.queryByRole('link', { name: /Manage Project/i })).not.toBeInTheDocument();
  });

  it('creates org in /creator/orgs -> /org/:slug/settings/*, creates project in /creator/projects -> /:type/:slug/settings, transfers & leaves', async () => {
    window.localStorage.setItem('veinry.refresh_token', 'rt-1');
    window.history.replaceState(null, '', '/creator/orgs');

    const orgsStore: UserOrganizationSummary[] = [];
    const orgDetailsStore = new Map<string, OrganizationManageDetail>();
    const projectsStore: ProjectDetail[] = [];
    const memberUserId = '99999999-9999-9999-9999-999999999999';

    const recalcTotalWeight = (detail: OrganizationManageDetail) => {
      detail.total_monetization_weight = detail.members.reduce(
        (sum, m) => sum + m.monetization_weight,
        0,
      );
    };

    const services: AuthServiceOverrides = {
      refresh: vi.fn(async (): Promise<AuthTokensResponse> => ({
        access_token: 'at-1',
        refresh_token: 'rt-2',
        token_type: 'Bearer',
        expires_in: 900,
        user: makeUser(),
      })),
      listOrganizations: vi.fn(async () => [...orgsStore]),
      getOrganizationAnalytics: vi.fn(async (_t, _slug, days = 30) => ({
        days,
        total_views: 0,
        total_downloads: 0,
        total_follows: 0,
        period_views: 0,
        period_unique_views: 0,
        period_downloads: 0,
        period_unique_downloads: 0,
        platform_breakdown: { web: 0, windows: 0, linux: 0, android: 0 },
        daily_series: [],
        top_projects: [],
        top_bedrock_versions: [],
      })),
      getCreatorAnalytics: vi.fn(async (_t, days = 30) => ({
        days,
        total_views: 0,
        total_downloads: 0,
        total_follows: 0,
        period_views: 0,
        period_unique_views: 0,
        period_downloads: 0,
        period_unique_downloads: 0,
        platform_breakdown: { web: 0, windows: 0, linux: 0, android: 0 },
        daily_series: [],
        top_projects: [],
        top_bedrock_versions: [],
      })),
      createOrganization: vi.fn(async (_t, payload) => {
        const created = makeOrg({
          name: payload.name,
          slug: payload.slug,
          bio: payload.bio ?? '',
        });
        orgsStore.push(created);
        orgDetailsStore.set(created.slug, {
          id: created.id,
          slug: created.slug,
          name: created.name,
          bio: created.bio,
          avatar_url: created.avatar_url,
          my_is_owner: true,
          my_can_manage_projects: true,
          total_projects: 0,
          total_downloads: 0,
          total_monetization_weight: 100,
          members: [
            {
              user_id: makeUser().id,
              username: makeUser().username,
              avatar_url: null,
              is_owner: true,
              role_title: 'Owner',
              can_manage_projects: true,
              monetization_weight: 100,
              joined_at: '2026-12-03T00:00:00Z',
            },
          ],
          projects: [],
          name_changed_at: null,
          next_name_change_at: null,
          created_at: created.created_at,
        });
        return created;
      }),
      getOrganizationManage: vi.fn(async (_t, slug) => {
        const detail = orgDetailsStore.get(slug);
        if (!detail) throw new ApiRequestError(404, 'not_found', 'Org not found');
        return structuredClone(detail);
      }),
      updateOrganization: vi.fn(async (_t, slug, payload) => {
        const detail = orgDetailsStore.get(slug)!;
        if (payload.name && payload.name !== detail.name) {
          detail.name = payload.name;
          detail.name_changed_at = new Date().toISOString();
          detail.next_name_change_at = new Date(Date.now() + 90 * 86_400_000).toISOString();
          const summary = orgsStore.find((o) => o.slug === slug);
          if (summary) summary.name = payload.name;
        }
        if (payload.bio !== undefined) {
          detail.bio = payload.bio;
        }
        return structuredClone(detail);
      }),
      uploadOrganizationAvatar: vi.fn(async (_t, slug) => {
        const detail = orgDetailsStore.get(slug)!;
        detail.avatar_url = 'https://cdn.veinry.com/avatars/org-1/abc.webp';
        return structuredClone(detail);
      }),
      addOrganizationMember: vi.fn(async (_t, slug, payload) => {
        const detail = orgDetailsStore.get(slug)!;
        detail.members.push({
          user_id: memberUserId,
          username: payload.username,
          avatar_url: null,
          is_owner: false,
          role_title: payload.role_title ?? 'Member',
          can_manage_projects: payload.can_manage_projects ?? false,
          monetization_weight: payload.monetization_weight ?? 0,
          joined_at: '2026-12-03T00:00:00Z',
        });
        recalcTotalWeight(detail);
        return structuredClone(detail);
      }),
      updateOrganizationMember: vi.fn(async (_t, slug, userId, payload) => {
        const detail = orgDetailsStore.get(slug)!;
        const member = detail.members.find((m) => m.user_id === userId)!;
        if (payload.role_title !== undefined) member.role_title = payload.role_title;
        if (payload.can_manage_projects !== undefined && !member.is_owner) {
          member.can_manage_projects = payload.can_manage_projects;
        }
        if (payload.monetization_weight !== undefined) {
          member.monetization_weight = payload.monetization_weight;
        }
        recalcTotalWeight(detail);
        return structuredClone(detail);
      }),
      transferOrganizationOwnership: vi.fn(async (_t, slug, targetUserId) => {
        const detail = orgDetailsStore.get(slug)!;
        for (const m of detail.members) {
          if (m.user_id === makeUser().id) {
            m.is_owner = false;
            m.can_manage_projects = true;
            if (m.role_title === 'Owner') m.role_title = 'Member';
          }
          if (m.user_id === targetUserId) {
            m.is_owner = true;
            m.can_manage_projects = true;
          }
        }
        detail.my_is_owner = false;
        const summary = orgsStore.find((o) => o.slug === slug);
        if (summary) summary.is_owner = false;
        return structuredClone(detail);
      }),
      leaveOrganization: vi.fn(async (_t, slug) => {
        const idx = orgsStore.findIndex((o) => o.slug === slug);
        if (idx >= 0) orgsStore.splice(idx, 1);
      }),
      listProjects: vi.fn(async () => [...projectsStore]),
      listBedrockVersions: vi.fn(async () => [{ value: '26.66', label: '26.66' }]),
      listCategories: vi.fn(async () => [
        {
          id: 'cat-1',
          slug: 'ui-hud',
          name: 'UI & HUD',
          project_types: ['addons'],
          created_at: '2026-12-03T00:00:00Z',
        },
      ]),
      createProject: vi.fn(async (_t, payload) => {
        const isOrg = payload.owner_type === 'organization';
        const created = makeProject({
          name: payload.name,
          project_type: payload.project_type,
          slug: payload.slug,
          visibility: payload.visibility,
          summary: payload.summary,
          categories: payload.categories ?? [],
          owner: isOrg
            ? {
                owner_type: 'organization',
                id: orgsStore[0].id,
                slug: orgsStore[0].slug,
                name: orgsStore[0].name,
                avatar_url: orgDetailsStore.get(orgsStore[0].slug)?.avatar_url ?? null,
              }
            : makeProject().owner,
        });
        projectsStore.push(created);
        if (isOrg) {
          const detail = orgDetailsStore.get(orgsStore[0].slug)!;
          detail.total_projects += 1;
          detail.projects.push({
            id: created.id,
            slug: created.slug,
            name: created.name,
            project_type: created.project_type,
            summary: created.summary,
            categories: created.categories,
            visibility: created.visibility,
            status: created.status,
            total_downloads: created.total_downloads,
            can_edit: true,
            updated_at: created.updated_at,
          });
        }
        return created;
      }),
      getProjectByRoute: vi.fn(async (_t, slug) => {
        const found = projectsStore.find((p) => p.slug === slug);
        if (!found) throw new Error('Not found');
        return found;
      }),
      updateProject: vi.fn(async (_t, id, payload) => {
        const idx = projectsStore.findIndex((p) => p.id === id);
        const updated: ProjectDetail = {
          ...projectsStore[idx],
          name: payload.name ?? projectsStore[idx].name,
          summary: payload.summary ?? projectsStore[idx].summary,
          visibility: payload.visibility ?? projectsStore[idx].visibility,
          categories: payload.categories ?? projectsStore[idx].categories,
        };
        projectsStore[idx] = updated;
        return updated;
      }),
      deleteProject: vi.fn(async (_t, id) => {
        const idx = projectsStore.findIndex((p) => p.id === id);
        if (idx >= 0) projectsStore.splice(idx, 1);
      }),
    };

    render(<App bridge={new WebPlatformBridge()} authServices={services} />);

    // 1. Create Organization in /creator/orgs -> redirects to /org/frost-studio/settings
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Create Organization' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }));
    const orgDialog = await screen.findByRole('dialog');
    fireEvent.change(within(orgDialog).getByLabelText('Organization Name'), {
      target: { value: 'Frost Studio' },
    });
    expect(within(orgDialog).getByLabelText('URL')).toHaveValue('frost-studio');
    expect(within(orgDialog).getByText('veinry.com/org/')).toBeInTheDocument();
    fireEvent.change(within(orgDialog).getByLabelText('Bio'), {
      target: { value: 'Bedrock pack collective' },
    });
    fireEvent.submit(within(orgDialog).getByLabelText('Organization Name').closest('form')!);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/org/frost-studio/settings');
      expect(screen.getByRole('heading', { name: 'Profile Settings' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/All Organizations/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Organizations' })).toHaveAttribute(
      'href',
      '/creator/orgs',
    );
    expect(screen.queryByText('/frost-studio')).not.toBeInTheDocument();
    expect(screen.queryByText('Total Projects')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View Public Profile/i })).toHaveAttribute(
      'href',
      '/org/frost-studio',
    );

    // 1b. Upload org avatar and rename organization (triggers 90-day cooldown)
    const avatarInput = screen.getByLabelText('Upload organization avatar') as HTMLInputElement;
    fireEvent.change(avatarInput, {
      target: {
        files: [new File([new Uint8Array([137, 80, 78, 71])], 'org.png', { type: 'image/png' })],
      },
    });
    await waitFor(() => {
      expect(screen.getByText('Organization avatar updated.')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Organization Name'), {
      target: { value: 'Frost Collective' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }));
    await waitFor(() => {
      expect(screen.getByText('Organization saved.')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Organization Name')).toBeDisabled();

    // 2. Switch to Organization Members tab -> /org/frost-studio/settings/members
    const orgNav = screen.getByRole('complementary', { name: 'Organization Navigation' });
    fireEvent.click(within(orgNav).getByRole('link', { name: 'Members' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/org/frost-studio/settings/members');
      expect(screen.getByLabelText('Username')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Username'), {
      target: { value: 'cobalt_helper' },
    });
    fireEvent.change(screen.getByLabelText('Display Role'), {
      target: { value: 'Texture Artist' },
    });
    fireEvent.change(screen.getByLabelText('Monetization Weight'), {
      target: { value: '25' },
    });
    fireEvent.click(screen.getByLabelText('Allow creating and managing organization projects'));
    fireEvent.submit(screen.getByLabelText('Username').closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Member added to organization.')).toBeInTheDocument();
      expect(screen.getByText('@cobalt_helper')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Weight:/i)).not.toBeInTheDocument();

    const helperTrigger = screen.getByRole('button', { name: /@cobalt_helper/i });
    fireEvent.click(helperTrigger);
    expect(helperTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Weight:/i)).toBeInTheDocument();

    const roleInput = screen.getByLabelText('Display Role', {
      selector: `#member-role-${memberUserId}`,
    });
    fireEvent.change(roleInput, { target: { value: 'Lead Shader Dev' } });
    const weightInput = screen.getByLabelText(/Monetization Weight/i, {
      selector: `#member-weight-${memberUserId}`,
    });
    fireEvent.change(weightInput, { target: { value: '50' } });
    fireEvent.submit(roleInput.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Member settings updated.')).toBeInTheDocument();
      expect(screen.getByText('Lead Shader Dev')).toBeInTheDocument();
    });

    // 3. Check Analytics tab -> /org/frost-studio/settings/analytics
    fireEvent.click(within(orgNav).getByRole('link', { name: 'Analytics' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/org/frost-studio/settings/analytics');
      expect(screen.getByText('Monetization Split Weights')).toBeInTheDocument();
    });
    expect(screen.getByText(/Total Weight:\s*150/i)).toBeInTheDocument();

    // 4. Go to Creator Hub (/creator) -> /creator/projects -> Create Project -> lands on /addons/clean-hud/settings
    const header = screen.getByRole('banner');
    fireEvent.click(within(header).getByRole('button', { name: /Account menu/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dashboard' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator');
      expect(screen.getByRole('heading', { name: 'Creator Dashboard' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/^Overview$/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to Dashboard' })).not.toBeInTheDocument();

    const dashNav = screen.getByRole('complementary', { name: 'Dashboard Navigation' });
    expect(within(dashNav).getByText('Creator')).toBeInTheDocument();
    fireEvent.click(within(dashNav).getByRole('link', { name: 'Projects' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator/projects');
      expect(screen.getByRole('button', { name: 'Create Project' })).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute(
      'href',
      '/creator',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create Project' }));

    const projDialog = await screen.findByRole('dialog');
    const createProjForm = within(projDialog).getByLabelText('Name').closest('form')!;
    expect(createProjForm).toHaveAttribute('novalidate');
    fireEvent.submit(createProjForm);
    expect(within(projDialog).getByText('Project name is required.')).toBeInTheDocument();
    expect(within(projDialog).getByText('Project URL is required.')).toBeInTheDocument();
    expect(within(projDialog).getByText('Summary is required.')).toBeInTheDocument();

    selectCustomOption(projDialog, 'Owner', 'Frost Collective');
    selectCustomOption(projDialog, 'Visibility', /Unlisted/i);

    fireEvent.change(within(projDialog).getByLabelText('Name'), {
      target: { value: 'Clean HUD' },
    });
    expect(within(projDialog).getByLabelText('URL')).toHaveValue('clean-hud');
    fireEvent.change(within(projDialog).getByLabelText('Summary'), {
      target: { value: 'Clean Bedrock UI overlay and quick action slots.' },
    });
    selectCustomOption(projDialog, 'Categories', 'UI & HUD');
    fireEvent.mouseDown(document.body);
    fireEvent.submit(createProjForm);

    // 5. Lands on /addons/clean-hud/settings -> NO "All Projects" link, Type & URL locked
    await waitFor(() => {
      expect(window.location.pathname).toBe('/addons/clean-hud/settings');
      expect(screen.getByLabelText('Type')).toBeDisabled();
    });
    expect(screen.queryByText(/All Projects/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Projects' })).toHaveAttribute(
      'href',
      '/creator/projects',
    );
    expect(screen.getByLabelText('URL')).toBeDisabled();
    expect(screen.getByLabelText('URL')).toHaveValue('clean-hud');
    expect(screen.getByRole('link', { name: /View Public Page/i })).toHaveAttribute(
      'href',
      '/addons/clean-hud',
    );

    // Update & Delete Project
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Clean HUD Redux' },
    });
    fireEvent.submit(screen.getByLabelText('Name').closest('form')!);
    await waitFor(() => {
      expect(screen.getByText('Project settings saved.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Project' }));
    const confirmInput = screen.getByPlaceholderText('Clean HUD Redux');
    fireEvent.change(confirmInput, { target: { value: 'Clean HUD Redux' } });
    fireEvent.submit(confirmInput.closest('form')!);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator/projects');
    });

    // 6. Go back to /creator/orgs -> open /org/frost-studio/settings -> Transfer & Leave
    const creatorNavAfterDelete = screen.getByRole('complementary', {
      name: 'Dashboard Navigation',
    });
    fireEvent.click(within(creatorNavAfterDelete).getByRole('link', { name: 'Organizations' }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Frost Collective' })).toHaveAttribute(
        'href',
        '/org/frost-studio/settings',
      );
    });
    fireEvent.click(screen.getByRole('link', { name: 'Frost Collective' }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/org/frost-studio/settings');
      expect(screen.getByRole('button', { name: 'Delete Organization' })).toBeInTheDocument();
    });

    selectCustomOption(document.body, 'New organization owner', /cobalt_helper/i);
    fireEvent.click(screen.getByRole('button', { name: 'Transfer Ownership' }));
    await waitFor(() => {
      expect(screen.getByText('Organization ownership transferred.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Leave Organization' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Leave Organization' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Leave Organization' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator/orgs');
      expect(screen.getByText('No organizations yet')).toBeInTheDocument();
    });

    // 7. Check live Analytics & Revenue Beta placeholder
    const creatorNavFinal = screen.getByRole('complementary', { name: 'Dashboard Navigation' });
    fireEvent.click(within(creatorNavFinal).getByRole('link', { name: 'Analytics' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator/analytics');
      expect(screen.getByText('30d Views')).toBeInTheDocument();
    });
    expect(screen.queryByText(/^Metrics$/i)).not.toBeInTheDocument();

    fireEvent.click(within(creatorNavFinal).getByRole('link', { name: 'Revenue' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator/revenue');
      expect(screen.getByText(/Revenue sharing activates when Veinry graduates from Beta to Stable/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/^Monetization$/i)).not.toBeInTheDocument();
  });

  it('deletes an organization with name confirmation (owner only) and shows conflict error if projects exist', async () => {
    window.localStorage.setItem('veinry.refresh_token', 'rt-1');
    window.history.replaceState(null, '', '/org/frost-studio/settings');

    let hasProject = true;
    const services: AuthServiceOverrides = {
      refresh: vi.fn(async (): Promise<AuthTokensResponse> => ({
        access_token: 'at-1',
        refresh_token: 'rt-2',
        token_type: 'Bearer',
        expires_in: 900,
        user: makeUser(),
      })),
      listOrganizations: vi.fn(async () => []),
      getOrganizationManage: vi.fn(async () => ({
        id: '11111111-1111-1111-1111-111111111111',
        slug: 'frost-studio',
        name: 'Frost Studio',
        bio: 'Bedrock pack collective',
        avatar_url: null,
        my_is_owner: true,
        my_can_manage_projects: true,
        total_projects: 1,
        total_downloads: 0,
        total_monetization_weight: 100,
        members: [
          {
            user_id: makeUser().id,
            username: makeUser().username,
            avatar_url: null,
            is_owner: true,
            role_title: 'Owner',
            can_manage_projects: true,
            monetization_weight: 100,
            joined_at: '2026-12-03T00:00:00Z',
          },
        ],
        projects: [],
        name_changed_at: null,
        next_name_change_at: null,
        created_at: '2026-12-03T00:00:00Z',
      })),
      deleteOrganization: vi.fn(async () => {
        if (hasProject) {
          throw new ApiRequestError(
            409,
            'conflict',
            'Cannot delete organization while it still owns projects. Delete its projects first.',
          );
        }
      }),
    };

    render(<App bridge={new WebPlatformBridge()} authServices={services} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Delete Organization' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Organization' }));

    const confirmInput = screen.getByPlaceholderText('Frost Studio');
    fireEvent.change(confirmInput, { target: { value: 'Frost Studio' } });
    fireEvent.submit(confirmInput.closest('form')!);

    await waitFor(() => {
      expect(
        screen.getByText(
          'Cannot delete organization while it still owns projects. Delete its projects first.',
        ),
      ).toBeInTheDocument();
    });

    hasProject = false;
    fireEvent.submit(confirmInput.closest('form')!);
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator/orgs');
    });
  });

  it('completes Slice 3B publishing checklist (Description, Icon, Gallery, License/Links, Version) and submits/withdraws review', async () => {
    window.localStorage.setItem('veinry.refresh_token', 'rt-1');
    window.history.replaceState(null, '', '/addons/clean-hud/settings');

    let currentProject = makeProject();

    const services: AuthServiceOverrides = {
      refresh: vi.fn(async (): Promise<AuthTokensResponse> => ({
        access_token: 'at-1',
        refresh_token: 'rt-2',
        token_type: 'Bearer',
        expires_in: 900,
        user: makeUser(),
      })),
      listBedrockVersions: vi.fn(async () => [
        { value: '26.66', label: '26.66' },
        { value: '1.21.132', label: '1.21.132' },
      ]),
      listCategories: vi.fn(async () => [
        {
          id: 'cat-1',
          slug: 'ui-hud',
          name: 'UI & HUD',
          project_types: ['addons'],
          created_at: '2026-12-03T00:00:00Z',
        },
      ]),
      followProject: vi.fn(async () => {
        currentProject.is_following = true;
        currentProject.total_follows += 1;
        return structuredClone(currentProject);
      }),
      unfollowProject: vi.fn(async () => {
        currentProject.is_following = false;
        currentProject.total_follows = Math.max(0, currentProject.total_follows - 1);
        return structuredClone(currentProject);
      }),
      lookupProjects: vi.fn(async (query) => {
        const items = [
          {
            id: '66666666-6666-6666-6666-666666666666',
            slug: 'scoreboard-ui',
            name: 'Scoreboard UI',
            project_type: 'resource-packs' as const,
            icon_url: null,
            owner_name: 'nord_builder',
            status: 'draft' as const,
            visibility: 'public' as const,
          },
        ];
        return query
          ? items.filter((i) => i.name.toLowerCase().includes(query.toLowerCase()))
          : items;
      }),
      getProjectByRoute: vi.fn(async () => structuredClone(currentProject)),
      updateProject: vi.fn(async (_t, _id, payload) => {
        if (payload.environment !== undefined) currentProject.environment = payload.environment;
        if (payload.description !== undefined) currentProject.description = payload.description;
        if (payload.license_id !== undefined) currentProject.license_id = payload.license_id;
        if (payload.license_url !== undefined) {
          currentProject.license_url = payload.license_url || null;
        }
        if (payload.source_url !== undefined) {
          currentProject.source_url = payload.source_url || null;
        }
        if (payload.custom_links !== undefined) {
          currentProject.custom_links = payload.custom_links;
        }
        return structuredClone(currentProject);
      }),
      uploadProjectIcon: vi.fn(async () => {
        currentProject.icon_url = 'https://cdn.veinry.com/avatars/proj-1/icon.webp';
        return structuredClone(currentProject);
      }),
      uploadProjectGalleryImage: vi.fn(async (_t, _id, _file, caption) => {
        currentProject.gallery.push({
          id: '44444444-4444-4444-4444-444444444444',
          image_url: 'https://cdn.veinry.com/gallery/proj-1/shot.webp',
          caption: caption ?? '',
          sort_order: 0,
          created_at: '2026-12-03T00:00:00Z',
        });
        return structuredClone(currentProject);
      }),
      uploadProjectVersion: vi.fn(async (_t, _id, payload) => {
        currentProject.versions.push({
          id: '55555555-5555-5555-5555-555555555555',
          version_number: payload.version_number,
          channel: payload.channel,
          changelog: payload.changelog,
          game_versions: payload.game_versions,
          file_name: payload.file.name,
          file_url: 'https://cdn.veinry.com/packs/clean-hud/abc123.mcaddon',
          file_size: payload.file.size,
          sha256: 'a'.repeat(64),
          manifest_json: { manifests: [] },
          dependencies: (payload.dependencies ?? []).map((d: VersionDependencyInput) => ({
            id: '77777777-7777-7777-7777-777777777777',
            project_id: d.project_id,
            slug: 'scoreboard-ui',
            name: 'Scoreboard UI',
            project_type: 'resource-packs' as const,
            icon_url: null,
            dependency_type: d.dependency_type,
          })),
          downloads: 0,
          created_at: '2026-12-03T00:00:00Z',
        });
        return structuredClone(currentProject);
      }),
      updateProjectVersion: vi.fn(async (_t, _id, versionId, payload) => {
        const ver = currentProject.versions.find((v) => v.id === versionId)!;
        if (payload.changelog !== undefined) ver.changelog = payload.changelog;
        if (payload.game_versions !== undefined) ver.game_versions = payload.game_versions;
        if (payload.dependencies !== undefined) {
          ver.dependencies = payload.dependencies.map((d: VersionDependencyInput) => ({
            id: '77777777-7777-7777-7777-777777777777',
            project_id: d.project_id,
            slug: 'scoreboard-ui',
            name: 'Scoreboard UI',
            project_type: 'resource-packs' as const,
            icon_url: null,
            dependency_type: d.dependency_type,
          }));
        }
        return structuredClone(currentProject);
      }),
      submitProjectForReview: vi.fn(async () => {
        currentProject.status = 'under_review';
        return structuredClone(currentProject);
      }),
      withdrawProjectSubmission: vi.fn(async () => {
        currentProject.status = 'draft';
        return structuredClone(currentProject);
      }),
    };

    render(<App bridge={new WebPlatformBridge()} authServices={services} />);

    // Sidebar shows project summary, 1 / 4 REQUIRED, 0 / 3 OPTIONAL, and Icon upload inside Settings
    await waitFor(() => {
      expect(screen.getByText('1 / 4 REQUIRED')).toBeInTheDocument();
      expect(screen.getByText('0 / 3 OPTIONAL')).toBeInTheDocument();
    });
    const projNav = screen.getByRole('complementary', { name: 'Project Navigation' });
    expect(
      within(projNav).getByText('Clean Bedrock UI overlay and quick action slots.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit for Review' })).toBeDisabled();

    // 0. Upload Project Icon directly inside Settings tab
    fireEvent.change(screen.getByLabelText('Upload project icon'), {
      target: {
        files: [new File([new Uint8Array([137, 80, 78, 71])], 'icon.png', { type: 'image/png' })],
      },
    });
    await waitFor(() => {
      expect(screen.getByText('Project icon uploaded as WebP.')).toBeInTheDocument();
      expect(screen.getByText('2 / 4 REQUIRED')).toBeInTheDocument();
    });

    // 1. Description tab -> toolbar + write markdown + preview + save
    fireEvent.click(within(projNav).getByRole('link', { name: 'Description' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Full Description (Markdown)')).toBeInTheDocument();
    });
    const descToolbar = screen.getByRole('toolbar', {
      name: 'Full Description (Markdown) formatting toolbar',
    });
    fireEvent.click(within(descToolbar).getByRole('button', { name: 'Bold' }));
    expect(screen.getByLabelText('Full Description (Markdown)')).toHaveValue('**bold text**');
    fireEvent.change(screen.getByLabelText('Full Description (Markdown)'), {
      target: {
        value: '# Clean HUD\n\nCrisp Bedrock overlay with **Frost Cobalt** styling.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByText('Frost Cobalt')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save Description' }));
    await waitFor(() => {
      expect(screen.getByText('Description saved.')).toBeInTheDocument();
    });

    // 2. Versions tab -> progressive file-first form (hidden until valid file selected)
    fireEvent.click(within(projNav).getByRole('link', { name: 'Versions' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Select .mcaddon File' })).toBeInTheDocument();
    });
    expect(screen.queryByLabelText('Version Number')).not.toBeInTheDocument();

    // Reject invalid extension immediately before revealing the form
    const fileInput = document.getElementById('ver-file') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: {
        files: [new File([new Uint8Array([1, 2, 3])], 'invalid.zip', { type: 'application/zip' })],
      },
    });
    expect(screen.getByText('Addons require a .mcaddon file.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Version Number')).not.toBeInTheDocument();

    const manifestBytes = new TextEncoder().encode(
      JSON.stringify({
        format_version: 2,
        header: {
          name: 'Clean HUD Pack',
          uuid: '11111111-1111-4111-8111-111111111111',
          version: [2, 1, 0],
          min_engine_version: [1, 21, 132],
        },
        modules: [{ type: 'resources', uuid: '22222222-2222-4222-8222-222222222222', version: [2, 1, 0] }],
      }),
    );
    const addonZip = zipSync({ 'rp/manifest.json': manifestBytes });
    const addonBytes = new Uint8Array(addonZip.byteLength);
    addonBytes.set(addonZip);
    const addonFile = new File([addonBytes], 'clean-hud-2.1.0.mcaddon', {
      type: 'application/octet-stream',
    });
    Object.defineProperty(addonFile, 'arrayBuffer', {
      value: async () => addonBytes.buffer,
    });

    // Drag-and-drop valid .mcaddon file onto the dropzone
    fireEvent.drop(fileInput.parentElement!, {
      dataTransfer: { files: [addonFile] },
    });

    // Manifest preview + form revealed + auto-populated version (2.1.0) & Bedrock version (1.21.132)
    await waitFor(() => {
      expect(screen.getByText('Detected manifest.json')).toBeInTheDocument();
      expect(screen.getByText('Clean HUD Pack')).toBeInTheDocument();
      expect(screen.getByLabelText('Version Number')).toHaveValue('2.1.0');
    });

    // User can still edit pre-filled Version Number & add more Bedrock versions
    fireEvent.change(screen.getByLabelText('Version Number'), {
      target: { value: '1.0.0' },
    });
    const bedrockTrigger = screen.getByRole('button', { name: 'Bedrock Compatibility' });
    fireEvent.click(bedrockTrigger);
    const bedrockListbox = bedrockTrigger.parentElement!.querySelector(
      '[role="listbox"]',
    ) as HTMLElement;
    fireEvent.click(within(bedrockListbox).getByRole('option', { name: '26.66' }));
    fireEvent.mouseDown(document.body);

    // Changelog Markdown Editor (Write + Preview)
    fireEvent.change(screen.getByLabelText('Changelog (Markdown)'), {
      target: { value: '### Changes\n\nInitial **release**.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByText('release')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Write' }));

    // Add optional Dependency (Scoreboard UI)
    fireEvent.click(screen.getByRole('button', { name: 'Add Dependency' }));
    selectCustomOption(document.body, 'Dependency project 1', /Scoreboard UI/i);

    fireEvent.click(screen.getByRole('button', { name: 'Upload Version' }));
    await waitFor(() => {
      expect(screen.getByText('Version uploaded and verified.')).toBeInTheDocument();
      expect(screen.getByText(`SHA-256: ${'a'.repeat(64)}`)).toBeInTheDocument();
      expect(screen.getByText('Scoreboard UI')).toBeInTheDocument();
      expect(screen.getByText('optional')).toBeInTheDocument();
    });

    // Manage Projects Versions tab renders changelog as Markdown and collapses extra Bedrock versions into a 1-line tooltip
    expect(screen.getByRole('heading', { level: 3, name: 'Changes' })).toBeInTheDocument();
    expect(screen.getAllByText('release').some((el) => el.tagName === 'STRONG')).toBe(true);
    const settingsGvTrigger = screen.getByRole('button', {
      name: /2 compatible Bedrock versions:/i,
    });
    expect(settingsGvTrigger).toHaveTextContent('+1');
    fireEvent.click(settingsGvTrigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('26.66');
    fireEvent.click(settingsGvTrigger);

    // Edit uploaded version dependency -> required
    fireEvent.click(screen.getByRole('button', { name: 'Edit version 1.0.0' }));
    selectCustomOption(document.body, 'Dependency type 1', /Required/i);
    fireEvent.click(screen.getByRole('button', { name: 'Save Version' }));
    await waitFor(() => {
      expect(screen.getByText('Version updated.')).toBeInTheDocument();
      expect(screen.getByText('required')).toBeInTheDocument();
    });

    // 3. Settings -> 4 / 4 REQUIRED already lets creator submit even with 0 / 3 OPTIONAL!
    fireEvent.click(within(projNav).getByRole('link', { name: 'Settings' }));
    await waitFor(() => {
      expect(screen.getByText('4 / 4 REQUIRED')).toBeInTheDocument();
      expect(screen.getByText('0 / 3 OPTIONAL')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Submit for Review' })).not.toBeDisabled();

    // 4. Optional tabs: Gallery, License (conditional Custom License URL), & Links (+ Custom Link)
    fireEvent.click(within(projNav).getByRole('link', { name: 'Gallery' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Upload gallery image')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Caption (Optional)'), {
      target: { value: 'HUD Overlay' },
    });
    fireEvent.change(screen.getByLabelText('Upload gallery image'), {
      target: {
        files: [new File([new Uint8Array([137, 80, 78, 71])], 'shot.png', { type: 'image/png' })],
      },
    });
    await waitFor(() => {
      expect(screen.getByText('Gallery image uploaded.')).toBeInTheDocument();
      expect(screen.getByText('HUD Overlay')).toBeInTheDocument();
    });

    fireEvent.click(within(projNav).getByRole('link', { name: 'License' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'License' })).toBeInTheDocument();
    });
    expect(screen.queryByText('License (Optional)')).not.toBeInTheDocument();
    // Custom License URL is hidden until Custom License URL is selected
    expect(screen.queryByLabelText('Custom License URL')).not.toBeInTheDocument();
    selectCustomOption(document.body, 'License', /Custom License URL/i);
    expect(screen.getByLabelText('Custom License URL')).toBeInTheDocument();
    selectCustomOption(document.body, 'License', /MIT License/i);
    expect(screen.queryByLabelText('Custom License URL')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save License' }));
    await waitFor(() => {
      expect(screen.getByText('License saved.')).toBeInTheDocument();
    });

    fireEvent.click(within(projNav).getByRole('link', { name: 'Links' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Source Code URL')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Source Code URL'), {
      target: { value: 'https://github.com/veinry/clean-hud' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Custom Link' }));
    fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'Showcase' } });
    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'https://youtube.com/@veinry' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Links' }));
    await waitFor(() => {
      expect(screen.getByText('External links saved.')).toBeInTheDocument();
    });

    // 5. Back to Settings -> update Environment to Client or Server, check 4 / 4 REQUIRED & 3 / 3 OPTIONAL -> Submit & Withdraw
    fireEvent.click(within(projNav).getByRole('link', { name: 'Settings' }));
    await waitFor(() => {
      expect(screen.getByText('4 / 4 REQUIRED')).toBeInTheDocument();
      expect(screen.getByText('3 / 3 OPTIONAL')).toBeInTheDocument();
    });
    selectCustomOption(document.body, 'Environment', /Client or Server/i);
    fireEvent.click(screen.getByRole('button', { name: 'Save Project' }));
    await waitFor(() => {
      expect(screen.getByText('Project settings saved.')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for Review' }));
    await waitFor(() => {
      expect(screen.getByText('Project submitted for moderation review.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Withdraw to Draft' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw to Draft' }));
    await waitFor(() => {
      expect(screen.getByText('Submission withdrawn back to draft.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Submit for Review' })).toBeInTheDocument();
    });

    // 6. Visit public page /addons/clean-hud -> check Download modal, Description, Changelog, Versions, Gallery lightbox, Source & Custom Link
    fireEvent.click(screen.getByRole('link', { name: /View Public Page/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/addons/clean-hud');
      expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
    });

    // Open Download Modal -> shows Bedrock version selection, matched version, and Dependencies
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    const downloadDialog = screen.getByRole('dialog', { name: 'Download Clean HUD' });
    expect(within(downloadDialog).getByRole('button', { name: 'Bedrock version' })).toBeInTheDocument();
    expect(within(downloadDialog).getByText('1.0.0')).toBeInTheDocument();
    expect(within(downloadDialog).getByText('Dependencies')).toBeInTheDocument();
    expect(within(downloadDialog).getByRole('link', { name: /Scoreboard UI/i })).toHaveAttribute(
      'href',
      '/resource-packs/scoreboard-ui',
    );
    expect(within(downloadDialog).getByRole('link', { name: 'Download 1.0.0' })).toBeInTheDocument();
    fireEvent.click(within(downloadDialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Download Clean HUD' })).not.toBeInTheDocument();
    });

    expect(screen.getByText('Client or Server')).toBeInTheDocument();
    expect(screen.queryByText('Dependencies (1.0.0)')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Source' })).toHaveAttribute(
      'href',
      'https://github.com/veinry/clean-hud',
    );
    expect(screen.getByRole('link', { name: 'Showcase' })).toHaveAttribute(
      'href',
      'https://youtube.com/@veinry',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Changelog' }));
    expect(screen.getByText(/\[1\.21\.132\] Clean HUD 1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByText('Changes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Versions (1)' }));
    const versionsTable = screen.getByRole('table');
    expect(within(versionsTable).getByText('1.0.0')).toBeInTheDocument();
    expect(within(versionsTable).getByRole('button', { name: 'Copy SHA-256 for 1.0.0' })).toBeInTheDocument();
    const tableGvTrigger = within(versionsTable).getByRole('button', {
      name: /2 compatible Bedrock versions:/i,
    });
    expect(tableGvTrigger).toHaveTextContent('+1');
    fireEvent.click(tableGvTrigger);
    const gvTooltipId = tableGvTrigger.getAttribute('aria-describedby');
    expect(gvTooltipId).toBeTruthy();
    expect(document.getElementById(gvTooltipId!)).toHaveTextContent('26.66');
    fireEvent.click(tableGvTrigger);
    const depsTrigger = within(versionsTable).getByRole('button', {
      name: '1 dependency for 1.0.0',
    });
    fireEvent.click(depsTrigger);
    expect(within(versionsTable).getByRole('link', { name: /Scoreboard UI/i })).toHaveAttribute(
      'href',
      '/resource-packs/scoreboard-ui',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Gallery (1)' }));
    expect(screen.getByText('HUD Overlay')).toBeInTheDocument();

    // Open Gallery Lightbox Preview -> zoom in & close
    fireEvent.click(screen.getByRole('button', { name: 'Preview HUD Overlay' }));
    const previewDialog = screen.getByRole('dialog', { name: 'Image preview' });
    expect(within(previewDialog).getByText('100%')).toBeInTheDocument();
    fireEvent.click(within(previewDialog).getByRole('button', { name: 'Zoom in' }));
    expect(within(previewDialog).getByText('125%')).toBeInTheDocument();
    fireEvent.wheel(previewDialog, { deltaY: -100 });
    expect(within(previewDialog).getByText('140%')).toBeInTheDocument();
    fireEvent.click(within(previewDialog).getByRole('button', { name: 'Close image preview' }));

    // Follow / Unfollow project
    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Following' })).toBeInTheDocument();
      expect(screen.getByText('1 followers')).toBeInTheDocument();
    });
  });

  it('renders Modrinth-style /discover/addons with sidebar filters, search, sort, list/grid toggle, and pagination', async () => {
    window.history.replaceState(null, '', '/discover/addons');

    const allItems = [
      {
        id: 'a1',
        slug: 'cobalt-hud',
        name: 'Cobalt HUD',
        project_type: 'addons' as const,
        summary: 'Minimal Bedrock HUD overlay.',
        categories: ['ui-hud'],
        icon_url: null,
        environment: 'client_only' as const,
        owner_type: 'user' as const,
        owner_slug: 'nord_builder',
        owner_name: 'nord_builder',
        owner_avatar_url: null,
        total_downloads: 1200,
        total_follows: 45,
        updated_at: '2026-12-03T00:00:00Z',
        created_at: '2026-12-01T00:00:00Z',
      },
      {
        id: 'a2',
        slug: 'mega-tech',
        name: 'Mega Tech',
        project_type: 'addons' as const,
        summary: 'Industrial automation machines.',
        categories: ['technology'],
        icon_url: null,
        environment: 'client_and_server' as const,
        owner_type: 'organization' as const,
        owner_slug: 'frost-studio',
        owner_name: 'Frost Studio',
        owner_avatar_url: null,
        total_downloads: 5400,
        total_follows: 210,
        updated_at: '2026-12-02T00:00:00Z',
        created_at: '2026-11-28T00:00:00Z',
      },
    ];

    const discoverFetcher = vi.fn(async (_pt, q) => {
      let filtered = [...allItems];
      if (q.q) {
        filtered = filtered.filter((p) =>
          p.name.toLowerCase().includes(q.q!.toLowerCase()),
        );
      }
      if (q.environments && q.environments.length > 0) {
        filtered = filtered.filter((p) => q.environments!.includes(p.environment));
      }
      if (q.categories && q.categories.length > 0) {
        filtered = filtered.filter((p) =>
          q.categories!.every((c: string) => p.categories.includes(c)),
        );
      }
      if (q.sort === 'downloads') {
        filtered.sort((a, b) => b.total_downloads - a.total_downloads);
      }
      const page = q.page ?? 1;
      return {
        projects: page === 1 ? filtered : [],
        total: filtered.length,
        page,
        per_page: 20,
        total_pages: 2,
      };
    });

    const services: AuthServiceOverrides = {
      listBedrockVersions: vi.fn(async () => [
        { value: '26.66', label: '26.66' },
        { value: '1.21.132', label: '1.21.132' },
      ]),
      listCategories: vi.fn(async () => [
        {
          id: 'cat-1',
          slug: 'ui-hud',
          name: 'UI & HUD',
          project_types: ['addons'],
          created_at: '2026-12-03T00:00:00Z',
        },
        {
          id: 'cat-2',
          slug: 'technology',
          name: 'Technology',
          project_types: ['addons'],
          created_at: '2026-12-03T00:00:00Z',
        },
      ]),
    };

    render(
      <App
        bridge={new WebPlatformBridge()}
        authServices={services}
        discoverFetcher={discoverFetcher}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Cobalt HUD')).toBeInTheDocument();
      expect(screen.getByText('Mega Tech')).toBeInTheDocument();
    });

    // Verify card metadata (owner, downloads, follows, environment, last updated)
    expect(screen.getByText('by nord_builder')).toBeInTheDocument();
    expect(screen.getByText('by Frost Studio')).toBeInTheDocument();
    expect(screen.getByText('1.2K')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText('5.4K')).toBeInTheDocument();
    expect(screen.getByText('210')).toBeInTheDocument();

    // Filter by sidebar Category checkbox + Environment checkbox
    const sidebar = screen.getByRole('complementary', { name: 'Discover Filters' });
    fireEvent.click(within(sidebar).getByLabelText('UI & HUD'));
    await waitFor(() => {
      expect(screen.getByText('Cobalt HUD')).toBeInTheDocument();
      expect(screen.queryByText('Mega Tech')).not.toBeInTheDocument();
    });

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Clear' }));
    await waitFor(() => {
      expect(screen.getByText('Mega Tech')).toBeInTheDocument();
    });

    // Toggle Grid view & Sort by Downloads
    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    selectCustomOption(document.body, 'Sort by', 'Downloads');
    await waitFor(() => {
      expect(discoverFetcher).toHaveBeenLastCalledWith(
        'addons',
        expect.objectContaining({ sort: 'downloads' }),
      );
    });

    // Search + Pagination controls
    fireEvent.change(screen.getByLabelText('Search Addons'), {
      target: { value: 'Cobalt' },
    });
    fireEvent.submit(screen.getByLabelText('Search Addons').closest('form')!);
    await waitFor(() => {
      expect(screen.getByText('Cobalt HUD')).toBeInTheDocument();
      expect(screen.queryByText('Mega Tech')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument();
  });

  it('adapts Discover filters, Settings File upload, and public direct download for Skins (.png) and Worlds', async () => {
    // 1. /discover/skins hides Bedrock Version & Environment filter cards, keeps Category
    window.history.replaceState(null, '', '/discover/skins');
    const discoverServices: AuthServiceOverrides = {
      listBedrockVersions: vi.fn(async () => [{ value: '26.66', label: '26.66' }]),
      listCategories: vi.fn(async () => [
        {
          id: 'cat-skin',
          slug: 'character',
          name: 'Character & Skins',
          project_types: ['skins'],
          created_at: '2026-12-03T00:00:00Z',
        },
      ]),
    };

    const discoverRender = render(
      <App
        bridge={new WebPlatformBridge()}
        authServices={discoverServices}
        discoverFetcher={async (pt) => ({
          projects:
            pt === 'skins'
              ? [
                  {
                    id: 'skin-1',
                    slug: 'frost-knight',
                    name: 'Frost Knight',
                    project_type: 'skins',
                    summary: 'Frost-themed 64x64 knight character skin.',
                    categories: ['character'],
                    icon_url: 'https://cdn.veinry.com/projects/frost-knight/head.webp',
                    skin_url: 'https://cdn.veinry.com/projects/frost-knight/knight-64.png',
                    environment: 'client_only',
                    owner_type: 'user',
                    owner_slug: 'nord_builder',
                    owner_name: 'nord_builder',
                    owner_avatar_url: null,
                    total_downloads: 120,
                    total_follows: 15,
                    updated_at: '2026-12-03T00:00:00Z',
                    created_at: '2026-12-01T00:00:00Z',
                  },
                ]
              : [],
          total: pt === 'skins' ? 1 : 0,
          page: 1,
          per_page: 20,
          total_pages: 1,
        })}
      />,
    );

    const skinSidebar = await screen.findByRole('complementary', { name: 'Discover Filters' });
    await waitFor(() => {
      expect(within(skinSidebar).getByText('Category')).toBeInTheDocument();
      expect(screen.getByLabelText('Frost Knight 3D skin preview')).toBeInTheDocument();
    });
    expect(screen.queryByRole('group', { name: 'View mode' })).not.toBeInTheDocument();
    expect(within(skinSidebar).queryByText('Bedrock Version')).not.toBeInTheDocument();
    expect(within(skinSidebar).queryByText('Environment')).not.toBeInTheDocument();

    // Switch to /discover/worlds -> shows Bedrock Version & Category, hides Environment
    const typeNav = screen.getByRole('navigation', { name: 'Bedrock content types' });
    fireEvent.click(within(typeNav).getByRole('link', { name: 'Worlds' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/discover/worlds');
      expect(within(skinSidebar).getByText('Bedrock Version')).toBeInTheDocument();
    });
    expect(within(skinSidebar).queryByText('Environment')).not.toBeInTheDocument();

    // Switch to /discover/schematics -> shows Bedrock Version & Category, hides Environment
    fireEvent.click(within(typeNav).getByRole('link', { name: 'Schematics' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/discover/schematics');
      expect(within(skinSidebar).getByText('Bedrock Version')).toBeInTheDocument();
    });
    expect(within(skinSidebar).queryByText('Environment')).not.toBeInTheDocument();
    discoverRender.unmount();

    // 2. Skins Settings -> hides Environment, uses "File" tab (.png single-file upload), direct Download on public page
    window.localStorage.setItem('veinry.refresh_token', 'rt-1');
    window.history.replaceState(null, '', '/skins/frost-knight/settings');

    let skinProject = makeProject({
      id: 'skin-1',
      slug: 'frost-knight',
      name: 'Frost Knight',
      project_type: 'skins',
      summary: 'Frost-themed 64x64 knight character skin.',
      categories: ['character'],
      environment: 'client_only',
      description: '',
      icon_url: null,
    });

    const skinServices: AuthServiceOverrides = {
      refresh: vi.fn(async (): Promise<AuthTokensResponse> => ({
        access_token: 'at-1',
        refresh_token: 'rt-2',
        token_type: 'Bearer',
        expires_in: 900,
        user: makeUser(),
      })),
      listCategories: vi.fn(async () => [
        {
          id: 'cat-skin',
          slug: 'character',
          name: 'Character & Skins',
          project_types: ['skins'],
          created_at: '2026-12-03T00:00:00Z',
        },
      ]),
      getProjectByRoute: vi.fn(async () => structuredClone(skinProject)),
      uploadProjectVersion: vi.fn(async (_t, _id, payload) => {
        skinProject = {
          ...skinProject,
          versions: [
            {
              id: 'skin-file-1',
              version_number: payload.version_number,
              channel: payload.channel,
              changelog: payload.changelog,
              game_versions: payload.game_versions,
              dependencies: [],
              file_name: payload.file.name,
              file_url: 'https://cdn.veinry.com/projects/frost-knight/knight-64.png',
              file_size: payload.file.size,
              sha256: 'c'.repeat(64),
              manifest_json: { format: 'png_skin', width: 64, height: 64 },
              downloads: 0,
              created_at: '2026-12-03T00:00:00Z',
            },
          ],
        };
        return structuredClone(skinProject);
      }),
    };

    render(<App bridge={new WebPlatformBridge()} authServices={skinServices} />);

    await waitFor(() => {
      expect(screen.getByLabelText('Name')).toHaveValue('Frost Knight');
    });
    expect(screen.queryByLabelText('Environment')).not.toBeInTheDocument();
    expect(screen.getByText('1 / 2 REQUIRED')).toBeInTheDocument();
    expect(screen.getByText('Auto-generated from skin head')).toBeInTheDocument();
    expect(screen.getByText('Upload Skin File (.png)')).toBeInTheDocument();

    const projNav = screen.getByRole('complementary', { name: 'Project Navigation' });
    expect(within(projNav).queryByRole('link', { name: 'Description' })).not.toBeInTheDocument();
    expect(within(projNav).queryByRole('link', { name: 'Versions' })).not.toBeInTheDocument();
    expect(within(projNav).queryByRole('link', { name: 'Gallery' })).not.toBeInTheDocument();
    fireEvent.click(within(projNav).getByRole('link', { name: 'File' }));
    await waitFor(() => {
      expect(screen.getByText(/Skin Image \(\.png/)).toBeInTheDocument();
    });

    // Build minimal valid 24-byte PNG header with 64x64 dimensions in IHDR
    const pngBytes = new Uint8Array(24);
    pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const view = new DataView(pngBytes.buffer);
    view.setUint32(16, 64, false);
    view.setUint32(20, 64, false);
    const skinFile = new File([pngBytes], 'knight-64.png', { type: 'image/png' });

    const fileInput = document.getElementById('ver-file') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [skinFile] } });

    await waitFor(() => {
      expect(screen.getByText('Detected PNG Skin')).toBeInTheDocument();
      expect(screen.getByText('64 × 64 px')).toBeInTheDocument();
    });
    expect(screen.queryByLabelText('Version Number')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Release Channel')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Bedrock Compatibility')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Upload File' }));
    await waitFor(() => {
      expect(screen.getByText('File uploaded and verified.')).toBeInTheDocument();
      expect(screen.getByText('knight-64.png')).toBeInTheDocument();
    });

    // Public /skins/frost-knight -> direct download link, main 3D Skin Preview stage, no Description/Versions/Changelog tabs
    fireEvent.click(screen.getByRole('link', { name: /View Public Page/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/skins/frost-knight');
      expect(screen.getByText('3D Skin Preview')).toBeInTheDocument();
      expect(screen.getByLabelText('Frost Knight 3D skin preview')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Classic' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Slim' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Outer Layer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Front' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
    const skinDownloadLink = screen.getByRole('link', { name: 'Download' });
    expect(skinDownloadLink).toHaveAttribute(
      'href',
      'https://cdn.veinry.com/projects/frost-knight/knight-64.png',
    );
    expect(skinDownloadLink).not.toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('button', { name: 'Description' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Changelog' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Versions/i })).not.toBeInTheDocument();
    expect(screen.getByText('Compatibility')).toBeInTheDocument();
  });

  it('opens Download modal (without Release channel) for Worlds projects', async () => {
    window.history.replaceState(null, '', '/worlds/frost-valley');
    render(
      <App
        bridge={new WebPlatformBridge()}
        projectRouteFetcher={async () =>
          makeProject({
            slug: 'frost-valley',
            name: 'Frost Valley',
            project_type: 'worlds',
            status: 'published',
            can_edit: false,
            versions: [
              {
                id: 'wv-1',
                version_number: '1.0.0',
                channel: 'release',
                changelog: 'Initial world release',
                game_versions: ['1.21.50'],
                file_name: 'frost-valley-1.0.0.mcworld',
                file_url: 'https://cdn.veinry.com/packs/frost-valley/1234/frost-valley-1.0.0.mcworld',
                file_size: 4096,
                sha256: 'deadbeef12345678',
                manifest_json: null,
                dependencies: [],
                downloads: 12,
                created_at: '2026-12-03T00:00:00Z',
              },
            ],
          })
        }
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Frost Valley' })).toBeInTheDocument();
    });

    const downloadBtn = screen.getByRole('button', { name: 'Download' });
    fireEvent.click(downloadBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Download Frost Valley' });
    expect(within(dialog).getByRole('button', { name: 'Bedrock version' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Release channel' })).not.toBeInTheDocument();
    const versionDownload = within(dialog).getByRole('link', { name: 'Download 1.0.0' });
    expect(versionDownload).toHaveAttribute('download', 'frost-valley-1.0.0.mcworld');
    expect(versionDownload).not.toHaveAttribute('target', '_blank');
  });

  it('renders live Creator Analytics (/creator/analytics) with KPIs, daily chart, platform breakdown, and time range switcher', async () => {
    const user = makeUser();
    const bridge = new WebPlatformBridge();
    bridge.setRefreshToken('refresh-ana');

    const getCreatorAnalytics = vi.fn(async (_token: string, days = 30) => ({
      days,
      total_views: 420,
      total_downloads: 185,
      total_follows: 32,
      period_views: days === 7 ? 95 : 310,
      period_unique_views: days === 7 ? 70 : 215,
      period_downloads: days === 7 ? 48 : 140,
      period_unique_downloads: days === 7 ? 38 : 105,
      platform_breakdown: { web: 90, windows: 30, linux: 12, android: 8 },
      daily_series: Array.from({ length: days }).map((_, idx) => ({
        date: `2026-12-${String(idx + 1).padStart(2, '0')}`,
        views: 10 + idx,
        unique_views: 8 + idx,
        downloads: 4 + idx,
        unique_downloads: 3 + idx,
      })),
      top_projects: [
        {
          id: 'p-1',
          slug: 'clean-hud',
          name: 'Clean HUD',
          project_type: 'addons' as const,
          icon_url: null,
          period_views: 310,
          period_unique_views: 215,
          period_downloads: 140,
          period_unique_downloads: 105,
          total_downloads: 185,
          total_follows: 32,
        },
      ],
      top_bedrock_versions: [{ version: '1.21.50', downloads: 140, project_count: 1 }],
    }));

    window.history.replaceState(null, '', '/creator/analytics');
    render(
      <App
        bridge={bridge}
        authServices={{
          refresh: async () => ({
            access_token: 'ana-token',
            refresh_token: 'refresh-ana-next',
            token_type: 'Bearer',
            expires_in: 900,
            user,
          }),
          listProjects: async () => [makeProject({ status: 'published' })],
          getCreatorAnalytics,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('30d Views')).toBeInTheDocument();
      expect(screen.getByText('310')).toBeInTheDocument();
      expect(screen.getByText('140')).toBeInTheDocument();
      expect(screen.getAllByText('1.21.50').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('link', { name: 'Clean HUD' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '7d' }));
    await waitFor(() => {
      expect(getCreatorAnalytics).toHaveBeenCalledWith('ana-token', 7, undefined);
      expect(screen.getByText('7d Views')).toBeInTheDocument();
      expect(screen.getByText('95')).toBeInTheDocument();
    });
  });
});
