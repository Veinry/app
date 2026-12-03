import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
    tags: ['hud', 'ui'],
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
    can_edit: true,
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
          title: 'Clean HUD',
          category: 'addons',
          downloads: 500,
          updated_at: '2026-12-03T00:00:00Z',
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
    expect(screen.getByText('500')).toBeInTheDocument();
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
    expect(screen.getByText('published')).toBeInTheDocument();
    expect(screen.getByText('#hud')).toBeInTheDocument();
    expect(screen.getByText('#ui')).toBeInTheDocument();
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
      createProject: vi.fn(async (_t, payload) => {
        const isOrg = payload.owner_type === 'organization';
        const created = makeProject({
          name: payload.name,
          project_type: payload.project_type,
          slug: payload.slug,
          visibility: payload.visibility,
          summary: payload.summary,
          tags: payload.tags ?? [],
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
            tags: created.tags,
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
          tags: payload.tags ?? projectsStore[idx].tags,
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
    expect(screen.getByText('150')).toBeInTheDocument();

    // 4. Go to Creator Hub (/creator) -> /creator/projects -> Create Project -> lands on /addons/clean-hud/settings
    const header = screen.getByRole('banner');
    fireEvent.click(within(header).getByRole('button', { name: /Account menu/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dashboard' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator');
    });

    const dashNav = screen.getByRole('complementary', { name: 'Dashboard Navigation' });
    expect(within(dashNav).getByText('Creator')).toBeInTheDocument();
    fireEvent.click(within(dashNav).getByRole('link', { name: 'Projects' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/creator/projects');
      expect(screen.getByRole('button', { name: 'Create Project' })).toBeInTheDocument();
    });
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
    const tagInput = within(projDialog).getByLabelText('Tags');
    fireEvent.change(tagInput, { target: { value: 'hud' } });
    fireEvent.keyDown(tagInput, { key: 'Enter' });
    fireEvent.submit(createProjForm);

    // 5. Lands on /addons/clean-hud/settings -> NO "All Projects" link, Type & URL locked
    await waitFor(() => {
      expect(window.location.pathname).toBe('/addons/clean-hud/settings');
      expect(screen.getByLabelText('Type')).toBeDisabled();
    });
    expect(screen.queryByText(/All Projects/i)).not.toBeInTheDocument();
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
      expect(screen.getByRole('link', { name: /Frost Collective/i })).toHaveAttribute(
        'href',
        '/org/frost-studio/settings',
      );
    });
    fireEvent.click(screen.getByRole('link', { name: /Frost Collective/i }));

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
});
