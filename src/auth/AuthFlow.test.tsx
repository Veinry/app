import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  ApiRequestError,
  type AuthStepResponse,
  type AuthTokensResponse,
  type PublicUserProfile,
  type UserProfile,
} from '../api/client';
import type { AuthServiceOverrides } from './AuthContext';
import { WebPlatformBridge } from '../platform/web-bridge';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    username: 'github_crafter',
    email: 'github.crafter@veinry.local',
    bio: 'Building Bedrock shaders',
    avatar_url: null,
    role: 'user',
    has_password: true,
    totp_enabled: false,
    linked_providers: ['github'],
    username_changed_at: null,
    next_username_change_at: null,
    created_at: '2026-12-02T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    ...overrides,
  };
}

function makePublicUser(overrides: Partial<PublicUserProfile> = {}): PublicUserProfile {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    username: 'github_crafter',
    bio: 'Building Bedrock shaders',
    avatar_url: 'https://cdn.veinry.com/avatars/u1/abc.webp',
    role: 'user',
    total_projects: 4,
    total_downloads: 12500,
    joined_at: '2026-12-02T00:00:00Z',
    projects: [],
    ...overrides,
  };
}

describe('Public User Profile (/user/:username), Settings Sidebar, Security (Email/2FA/Export/Delete), & Auth', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('redirects unauthenticated /settings/security to /login?next=%2Fsettings%2Fsecurity', async () => {
    window.history.replaceState(null, '', '/settings/security');

    render(
      <App
        bridge={new WebPlatformBridge()}
        providersLoader={async () => [{ provider: 'github', mode: 'dev_mock' }]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Sign in to Veinry')).toBeInTheDocument();
    });
    expect(window.location.pathname).toBe('/login');
    expect(window.location.search).toBe('?next=%2Fsettings%2Fsecurity');

    expect(screen.queryByText('Veinry Account')).not.toBeInTheDocument();
    expect(screen.queryByText(/Separate from your Minecraft/i)).not.toBeInTheDocument();

    const main = screen.getByRole('main');
    expect(main.querySelector('img[alt="Veinry logo"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.queryByLabelText(/Display Name/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Username').className).toContain('text-base');
    expect(screen.getByLabelText('Password').className).toContain('text-base');

    // Custom inline validation instead of native HTML alerts
    const regForm = screen.getByLabelText('Username').closest('form')!;
    expect(regForm).toHaveAttribute('novalidate');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid-email' } });
    fireEvent.submit(regForm);
    expect(screen.getByText('Username is required.')).toBeInTheDocument();
    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'veinry_admin' } });
    fireEvent.submit(regForm);
    expect(screen.getByText('This username is reserved and cannot be used.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'system' } });
    fireEvent.submit(regForm);
    expect(screen.getByText('This username is reserved and cannot be used.')).toBeInTheDocument();
  });

  it('supports backup code toggle and cancelling 2FA back to Sign In without looping', async () => {
    window.history.replaceState(null, '', '/login');
    const cancelSpy = vi.fn(async () => {});

    const services: AuthServiceOverrides = {
      login: vi.fn(async (): Promise<AuthStepResponse> => ({
        step: 'two_factor_required',
        challenge_token: 'chal-xyz',
      })),
      cancelTwoFactor: cancelSpy,
      logout: vi.fn(async () => {}),
      verifyTwoFactor: vi.fn(async (token, code): Promise<AuthTokensResponse> => {
        expect(token).toBe('chal-xyz');
        expect(code).toBe('ABCD-1234');
        return {
          access_token: 'at-2fa',
          refresh_token: 'rt-2fa',
          token_type: 'Bearer',
          expires_in: 900,
          user: makeUser({ totp_enabled: true }),
        };
      }),
    };

    render(
      <App
        bridge={new WebPlatformBridge()}
        authServices={services}
        publicUserFetcher={async (u) => makePublicUser({ username: u })}
        providersLoader={async () => [{ provider: 'github', mode: 'dev_mock' }]}
      />,
    );

    fireEvent.change(screen.getByLabelText('Username or Email'), {
      target: { value: 'github_crafter' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    fireEvent.submit(screen.getByLabelText('Password').closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Two-Factor Verification')).toBeInTheDocument();
    });

    // Clicking Back to Sign In cancels challenge, logs out, and stays on login form
    fireEvent.click(screen.getByRole('button', { name: 'Back to Sign In' }));
    await waitFor(() => {
      expect(screen.getByText('Sign in to Veinry')).toBeInTheDocument();
    });
    expect(cancelSpy).toHaveBeenCalledWith('chal-xyz');
    expect(screen.queryByText('Two-Factor Verification')).not.toBeInTheDocument();

    // Sign in again and switch to "Lost your authenticator? Use a backup code"
    fireEvent.change(screen.getByLabelText('Username or Email'), {
      target: { value: 'github_crafter' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    fireEvent.submit(screen.getByLabelText('Password').closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Two-Factor Verification')).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Lost your authenticator\? Use a backup code/i }),
    );
    expect(screen.getByText('Backup Recovery Code')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Backup Code'), {
      target: { value: 'ABCD-1234' },
    });
    fireEvent.submit(screen.getByLabelText('Backup Code').closest('form')!);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/user/github_crafter');
    });
  });

  it('renders /user/:username with Discover-style projects and omits moderator badge on public profile', async () => {
    window.history.replaceState(null, '', '/user/github_crafter');

    render(
      <App
        bridge={new WebPlatformBridge()}
        publicUserFetcher={async () =>
          makePublicUser({
            role: 'moderator',
            projects: [
              {
                id: 'proj-1',
                slug: 'frost-shaders',
                name: 'Frost Shaders',
                project_type: 'shaders',
                summary: 'Vibrant Bedrock deferred lighting pack.',
                categories: ['atmosphere', 'lighting', 'realistic'],
                icon_url: null,
                skin_url: null,
                environment: 'client_only',
                owner_type: 'user',
                owner_slug: 'github_crafter',
                owner_name: 'github_crafter',
                owner_avatar_url: null,
                total_downloads: 12500,
                total_follows: 340,
                updated_at: '2026-12-02T00:00:00Z',
                created_at: '2026-12-01T00:00:00Z',
              },
            ],
          })
        }
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '@github_crafter' })).toBeInTheDocument();
    });

    expect(screen.queryByText('MODERATOR')).not.toBeInTheDocument();
    expect(screen.getByText('Building Bedrock shaders')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('12,500')).toBeInTheDocument();
    expect(screen.getByText('Projects')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Frost Shaders/i })).toHaveAttribute(
      'href',
      '/shaders/frost-shaders',
    );
    expect(screen.getByText('Vibrant Bedrock deferred lighting pack.')).toBeInTheDocument();
    expect(screen.getByText('by github_crafter')).toBeInTheDocument();
    expect(screen.getByText('12.5K')).toBeInTheDocument();
    expect(screen.getByText('340')).toBeInTheDocument();
    const avatarImg = screen.getByAltText('github_crafter') as HTMLImageElement;
    expect(avatarImg.src).toBe('https://cdn.veinry.com/avatars/u1/abc.webp');
  });

  it('completes OAuth -> settings Profile, Security (Email, Password, 2FA, Export), Sessions, Tokens, and Account Menu / Delete', async () => {
    const initialUser = makeUser();
    let storedUsername = 'github_crafter';
    let storedEmail = 'github.crafter@veinry.local';
    let storedBio = 'Building Bedrock shaders';
    let storedAvatar: string | null = null;
    let totpEnabled = false;
    let nextUsernameChangeAt: string | null = null;
    let attempt = 0;

    const snapshotUser = () =>
      makeUser({
        username: storedUsername,
        email: storedEmail,
        bio: storedBio,
        avatar_url: storedAvatar,
        totp_enabled: totpEnabled,
        next_username_change_at: nextUsernameChangeAt,
      });

    const services: AuthServiceOverrides = {
      startOAuth: vi.fn(async (provider) => ({
        provider,
        authorize_url: 'http://localhost:3000/auth/callback/github?code=dev-mock-github&state=st-123',
        state: 'st-123',
        mode: 'dev_mock' as const,
      })),
      exchangeOAuth: vi.fn(async (): Promise<AuthStepResponse> => ({
        step: 'authenticated',
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        token_type: 'Bearer',
        expires_in: 900,
        user: initialUser,
      })),
      refresh: vi.fn(async (rt: string): Promise<AuthTokensResponse> => ({
        access_token: rt === 'refresh-1' ? 'access-2' : 'access-3',
        refresh_token: rt === 'refresh-1' ? 'refresh-2' : 'refresh-3',
        token_type: 'Bearer',
        expires_in: 900,
        user: snapshotUser(),
      })),
      updateMe: vi.fn(async (token, payload) => {
        attempt += 1;
        if (attempt === 1 && token === 'access-2') {
          throw new ApiRequestError(401, 'unauthorized', 'expired access token');
        }
        if (payload.username && payload.username !== storedUsername) {
          storedUsername = payload.username;
          nextUsernameChangeAt = new Date(Date.now() + 90 * 86_400_000).toISOString();
        }
        storedBio = payload.bio ?? storedBio;
        return snapshotUser();
      }),
      uploadAvatar: vi.fn(async () => {
        storedAvatar = 'https://cdn.veinry.com/avatars/u1/abc123.webp';
        return snapshotUser();
      }),
      deleteAvatar: vi.fn(async () => {
        storedAvatar = null;
        return snapshotUser();
      }),
      changeEmail: vi.fn(async (_t, payload) => {
        storedEmail = payload.email;
        return snapshotUser();
      }),
      changePassword: vi.fn(async () => snapshotUser()),
      setupTwoFactor: vi.fn(async () => ({
        secret: 'JBSWY3DPEHPK3PXP',
        otpauth_uri: 'otpauth://totp/Veinry:nord_architect?secret=JBSWY3DPEHPK3PXP',
        qr_svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      })),
      enableTwoFactor: vi.fn(async () => {
        totpEnabled = true;
        return {
          user: snapshotUser(),
          recovery_codes: ['ABCD-1234', 'EFGH-5678'],
        };
      }),
      disableTwoFactor: vi.fn(async () => {
        totpEnabled = false;
        return snapshotUser();
      }),
      exportAccountData: vi.fn(async () => ({
        exported_at: '2026-12-03T00:00:00Z',
        account: snapshotUser(),
        oauth_identities: [],
        active_sessions: [],
        developer_tokens: [],
        projects: [],
      })),
      deleteAccount: vi.fn(async () => {}),
      listSessions: vi.fn(async () => [
        {
          session_id: '11111111-1111-1111-1111-111111111111',
          user_agent: 'Mozilla/5.0 VeinryBrowser',
          created_at: '2026-12-03T00:00:00Z',
          is_current: true,
        },
        {
          session_id: '22222222-2222-2222-2222-222222222222',
          user_agent: 'Mobile Safari',
          created_at: '2026-12-02T12:00:00Z',
          is_current: false,
        },
      ]),
      revokeSession: vi.fn(async () => {}),
      listTokens: vi.fn(async () => []),
      createToken: vi.fn(async (_t, req) => ({
        token: {
          id: '33333333-3333-3333-3333-333333333333',
          name: req.name,
          token_prefix: 'vr_testtoken',
          last_used_at: null,
          expires_at: null,
          created_at: '2026-12-03T00:00:00Z',
        },
        plain_text_token: 'vr_testtoken_secret_12345',
      })),
      revokeToken: vi.fn(async () => {}),
      logout: vi.fn(async () => {}),
    };

    // Step 1: OAuth callback lands on /user/github_crafter
    window.history.replaceState(null, '', '/auth/callback/github?code=dev-mock-github&state=st-123');
    const firstRender = render(
      <App
        bridge={new WebPlatformBridge()}
        authServices={services}
        publicUserFetcher={async (uname) => makePublicUser({ username: uname })}
        providersLoader={async () => [{ provider: 'github', mode: 'dev_mock' }]}
      />,
    );

    await waitFor(() => {
      expect(window.location.pathname).toBe('/user/github_crafter');
    });
    expect(window.localStorage.getItem('veinry.refresh_token')).toBe('refresh-1');

    // Step 2: Simulate reload on /settings/profile
    firstRender.unmount();
    window.history.replaceState(null, '', '/settings/profile');

    render(
      <App
        bridge={new WebPlatformBridge()}
        authServices={services}
        providersLoader={async () => [{ provider: 'github', mode: 'dev_mock' }]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('github_crafter')).toBeInTheDocument();
    });

    const settingsNav = screen.getByRole('complementary', { name: 'Settings Navigation' });
    const header = screen.getByRole('banner');

    // Upload avatar & rename username (triggers 401 -> refresh -> 90-day cooldown)
    const fileInput = screen.getByLabelText('Upload avatar image') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File([new Uint8Array([137, 80, 78, 71])], 'avatar.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(screen.getByText('Avatar updated and converted to WebP.')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Username'), {
      target: { value: 'nord_architect' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }));
    await waitFor(() => {
      expect(screen.getByText('Profile saved.')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Username')).toBeDisabled();

    // Step 3: Security tab (Collapsible Email & Password, 2FA Modal, Data Export, Delete Account)
    fireEvent.click(within(settingsNav).getByRole('link', { name: 'Security' }));

    // Current email label must not be shown, and Email + Password start collapsed
    expect(screen.queryByText(/Current email:/i)).not.toBeInTheDocument();
    const toggleEmailBtn = screen.getByRole('button', { name: 'Change Email' });
    const togglePwBtn = screen.getByRole('button', { name: 'Change Password' });
    expect(toggleEmailBtn).toHaveAttribute('aria-expanded', 'false');
    expect(togglePwBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByLabelText('New Email Address')).toBeDisabled();
    expect(screen.getByLabelText('New Password')).toBeDisabled();

    // 3a. Expand Change Email & submit
    fireEvent.click(toggleEmailBtn);
    expect(toggleEmailBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('New Email Address')).not.toBeDisabled();
    fireEvent.change(screen.getByLabelText('New Email Address'), {
      target: { value: 'nord.new@veinry.dev' },
    });
    const emailForm = screen.getByLabelText('New Email Address').closest('form')!;
    fireEvent.change(within(emailForm).getByLabelText('Current Password'), {
      target: { value: 'old-pass-123' },
    });
    fireEvent.click(within(emailForm).getByRole('button', { name: 'Update Email' }));
    await waitFor(() => {
      expect(screen.getByText('Email address updated.')).toBeInTheDocument();
    });

    // 3b. Expand Change Password & submit
    fireEvent.click(togglePwBtn);
    expect(togglePwBtn).toHaveAttribute('aria-expanded', 'true');
    const pwForm = screen.getByLabelText('New Password').closest('form')!;
    fireEvent.change(within(pwForm).getByLabelText('Current Password'), {
      target: { value: 'old-pass-123' },
    });
    fireEvent.change(within(pwForm).getByLabelText('New Password'), {
      target: { value: 'new-pass-456' },
    });
    fireEvent.change(within(pwForm).getByLabelText('Confirm New Password'), {
      target: { value: 'new-pass-456' },
    });
    fireEvent.click(within(pwForm).getByRole('button', { name: 'Update Password' }));
    await waitFor(() => {
      expect(screen.getByText('Password updated successfully.')).toBeInTheDocument();
    });

    // 3c. Enable Two-Factor Authentication inside animated flex-col modal
    fireEvent.click(screen.getByRole('button', { name: 'Enable Two-Factor Auth' }));
    const twoFactorDialog = await screen.findByRole('dialog');
    expect(twoFactorDialog.className).toContain('mc-modal-panel-in');
    expect(within(twoFactorDialog).getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    fireEvent.change(within(twoFactorDialog).getByLabelText('6-Digit Verification Code'), {
      target: { value: '123456' },
    });
    fireEvent.click(within(twoFactorDialog).getByRole('button', { name: 'Verify & Enable' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Recovery codes')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Recovery codes')).toHaveValue('ABCD-1234\nEFGH-5678');
    expect(screen.getByRole('button', { name: 'Copy Codes' })).toBeInTheDocument();
    expect(screen.queryByText('Regenerate Recovery Codes')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('2FA code to disable 2FA')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Current Password', { selector: '#sec-disable-2fa-pw' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Enabled')).toBeInTheDocument();

    // 3d. Data Export
    fireEvent.click(screen.getByRole('button', { name: 'Export Data' }));
    await waitFor(() => {
      expect(screen.getByText('Account data exported.')).toBeInTheDocument();
    });

    // Step 4: Sessions & Developer Tokens tabs
    fireEvent.click(within(settingsNav).getByRole('link', { name: 'Sessions' }));
    await waitFor(() => {
      expect(screen.getByText('Mozilla/5.0 VeinryBrowser')).toBeInTheDocument();
    });

    fireEvent.click(within(settingsNav).getByRole('link', { name: 'Tokens' }));
    await waitFor(() => {
      expect(screen.getByText('Developer Tokens')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Token Name'), { target: { value: 'CLI Uploader' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Token' }));
    await waitFor(() => {
      expect(screen.getByText('vr_testtoken_secret_12345')).toBeInTheDocument();
    });

    // Verify Mobile Bottom Bar shows user avatar and opens Mobile Account menu
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });
    const mobileAvatarBtn = within(mobileNav).getByRole('button', {
      name: 'Mobile account menu for @nord_architect',
    });
    expect(within(mobileAvatarBtn).getByAltText('nord_architect')).toBeInTheDocument();
    fireEvent.click(mobileAvatarBtn);
    const mobileAccMenu = within(mobileNav).getByRole('menu', { name: 'Mobile Account menu' });
    expect(within(mobileAccMenu).getByRole('menuitem', { name: 'Profile' })).toHaveAttribute(
      'href',
      '/user/nord_architect',
    );
    expect(within(mobileAccMenu).getByRole('menuitem', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(within(mobileAccMenu).getByRole('menuitem', { name: 'Revenue' })).toHaveAttribute(
      'href',
      '/creator/revenue',
    );
    expect(within(mobileAccMenu).getByRole('menuitem', { name: 'Sign Out' })).toBeInTheDocument();

    // Step 5: Delete Account flow in Security tab
    fireEvent.click(within(settingsNav).getByRole('link', { name: 'Security' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }));
    const deleteInput = screen.getByPlaceholderText('nord_architect');
    const deleteForm = deleteInput.closest('form')!;
    fireEvent.change(deleteInput, { target: { value: 'nord_architect' } });
    fireEvent.change(within(deleteForm).getByLabelText('Current Password'), {
      target: { value: 'new-pass-456' },
    });
    fireEvent.change(within(deleteForm).getByLabelText('Two-Factor Code'), {
      target: { value: 'ABCD-1234' },
    });
    fireEvent.click(within(deleteForm).getByRole('button', { name: 'Confirm Delete Account' }));

    await waitFor(() => {
      expect(screen.getByText('Sign in to Veinry')).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('veinry.refresh_token')).toBeNull();
    expect(within(header).queryByRole('button', { name: /Account menu/i })).not.toBeInTheDocument();
  });

  it('renders Google, GitHub, and Discord OAuth providers without hardcoded SANDBOX fallback', async () => {
    window.history.replaceState(null, '', '/login');

    const firstRender = render(
      <App
        bridge={new WebPlatformBridge()}
        initialPath="/login"
        providersLoader={async () => {
          throw new Error('core offline');
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Continue with GitHub/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Continue with Discord/i })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Continue with Microsoft/i })).not.toBeInTheDocument();
    expect(screen.queryByText('SANDBOX')).not.toBeInTheDocument();

    firstRender.unmount();

    render(
      <App
        bridge={new WebPlatformBridge()}
        initialPath="/login"
        providersLoader={async () => [
          { provider: 'google', mode: 'live' },
          { provider: 'github', mode: 'live' },
          { provider: 'discord', mode: 'live' },
        ]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeEnabled();
    });
    expect(screen.getByRole('button', { name: /Continue with GitHub/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Continue with Discord/i })).toBeEnabled();
    expect(screen.queryByText('SANDBOX')).not.toBeInTheDocument();
  });
});
