import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ApiRequestError, type AuthTokensResponse, type UserProfile } from '../api/client';
import type { AuthServiceOverrides } from './AuthContext';
import { WebPlatformBridge } from '../platform/web-bridge';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    username: 'github_crafter',
    email: 'github.crafter@veinry.local',
    display_name: 'GitHub Crafter',
    bio: '',
    avatar_url: null,
    role: 'user',
    linked_providers: ['github'],
    created_at: '2026-12-02T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    ...overrides,
  };
}

describe('Auth Flow, Route Protection, Auto-Refresh, and Profile Editing', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('redirects unauthenticated /profile access to /login?next=%2Fprofile', async () => {
    window.history.replaceState(null, '', '/profile');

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
    expect(window.location.search).toBe('?next=%2Fprofile');
  });

  it('completes OAuth callback login, survives reload via refresh token, and retries 401 on profile save', async () => {
    const initialUser = makeUser();
    let storedBio = '';
    let storedDisplayName = 'GitHub Crafter';
    let attempt = 0;

    const services: AuthServiceOverrides = {
      startOAuth: vi.fn(async (provider) => ({
        provider,
        authorize_url: 'http://localhost:3000/auth/callback/github?code=dev-mock-github&state=st-123',
        state: 'st-123',
        mode: 'dev_mock' as const,
      })),
      exchangeOAuth: vi.fn(async (): Promise<AuthTokensResponse> => ({
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        token_type: 'Bearer',
        expires_in: 900,
        user: initialUser,
      })),
      refresh: vi.fn(async (rt: string): Promise<AuthTokensResponse> => {
        if (rt === 'refresh-1') {
          return {
            access_token: 'access-2',
            refresh_token: 'refresh-2',
            token_type: 'Bearer',
            expires_in: 900,
            user: makeUser({ display_name: storedDisplayName, bio: storedBio }),
          };
        }
        return {
          access_token: 'access-3',
          refresh_token: 'refresh-3',
          token_type: 'Bearer',
          expires_in: 900,
          user: makeUser({ display_name: storedDisplayName, bio: storedBio }),
        };
      }),
      updateMe: vi.fn(async (token, payload) => {
        attempt += 1;
        if (attempt === 1 && token === 'access-2') {
          // Simulate expired access token forcing auto-refresh retry
          throw new ApiRequestError(401, 'unauthorized', 'expired access token');
        }
        storedDisplayName = payload.display_name ?? storedDisplayName;
        storedBio = payload.bio ?? storedBio;
        return makeUser({ display_name: storedDisplayName, bio: storedBio });
      }),
      logout: vi.fn(async () => {}),
    };

    // Step 1: OAuth callback flow
    window.history.replaceState(null, '', '/auth/callback/github?code=dev-mock-github&state=st-123');
    const firstRender = render(
      <App
        bridge={new WebPlatformBridge()}
        authServices={services}
        providersLoader={async () => [{ provider: 'github', mode: 'dev_mock' }]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Edit Profile')).toBeInTheDocument();
    });
    expect(window.location.pathname).toBe('/profile');
    expect(window.localStorage.getItem('veinry.refresh_token')).toBe('refresh-1');

    // Step 2: Simulate full browser reload on /profile -> auto-refresh restores session
    firstRender.unmount();
    window.history.replaceState(null, '', '/profile');

    render(
      <App
        bridge={new WebPlatformBridge()}
        authServices={services}
        providersLoader={async () => [{ provider: 'github', mode: 'dev_mock' }]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('GitHub Crafter')).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('veinry.refresh_token')).toBe('refresh-2');

    // Step 3: Edit & Save Profile triggers 401 -> transparent refresh -> retry succeeds!
    fireEvent.change(screen.getByLabelText('Display Name'), {
      target: { value: 'Nord Architect' },
    });
    fireEvent.change(screen.getByLabelText('Bio'), {
      target: { value: 'Creator of Frost Shaders' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }));

    await waitFor(() => {
      expect(screen.getByText('Profile saved to PostgreSQL.')).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('veinry.refresh_token')).toBe('refresh-3');
    expect(screen.getByRole('heading', { name: 'Nord Architect' })).toBeInTheDocument();

    // Step 4: Logout clears persisted token & redirects to /login
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(screen.getByText('Sign in to Veinry')).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('veinry.refresh_token')).toBeNull();
  });
});
