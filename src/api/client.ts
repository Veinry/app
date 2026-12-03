import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type HealthResponse = components['schemas']['HealthResponse'];
export type DependencyHealth = components['schemas']['DependencyHealth'];
export type ServiceStatus = components['schemas']['ServiceStatus'];
export type StorageHealth = components['schemas']['StorageHealth'];

export type UserRole = components['schemas']['UserRole'];
export type UserProfile = components['schemas']['UserProfile'];
export type PublicUserProfile = components['schemas']['PublicUserProfile'];
export type PublicProjectSummary = components['schemas']['PublicProjectSummary'];
export type AuthTokensResponse = components['schemas']['AuthTokensResponse'];
export type AuthStepResponse = components['schemas']['AuthStepResponse'];
export type VerifyTwoFactorLoginRequest = components['schemas']['VerifyTwoFactorLoginRequest'];
export type CancelTwoFactorRequest = components['schemas']['CancelTwoFactorRequest'];
export type RegisterRequest = components['schemas']['RegisterRequest'];
export type LoginRequest = components['schemas']['LoginRequest'];
export type OAuthProvider = components['schemas']['OAuthProvider'];
export type OAuthProviderInfo = components['schemas']['OAuthProviderInfo'];
export type OAuthProviderMode = components['schemas']['OAuthProviderMode'];
export type OAuthStartResponse = components['schemas']['OAuthStartResponse'];
export type OAuthExchangeRequest = components['schemas']['OAuthExchangeRequest'];
export type UpdateProfileRequest = components['schemas']['UpdateProfileRequest'];
export type ChangeEmailRequest = components['schemas']['ChangeEmailRequest'];
export type ChangePasswordRequest = components['schemas']['ChangePasswordRequest'];
export type TwoFactorSetupResponse = components['schemas']['TwoFactorSetupResponse'];
export type TwoFactorEnableResponse = components['schemas']['TwoFactorEnableResponse'];
export type DisableTwoFactorRequest = components['schemas']['DisableTwoFactorRequest'];
export type AccountDataExport = components['schemas']['AccountDataExport'];
export type DeleteAccountRequest = components['schemas']['DeleteAccountRequest'];
export type UserSessionInfo = components['schemas']['UserSessionInfo'];
export type ApiTokenInfo = components['schemas']['ApiTokenInfo'];
export type CreateApiTokenRequest = components['schemas']['CreateApiTokenRequest'];
export type CreateApiTokenResponse = components['schemas']['CreateApiTokenResponse'];
export type ApiErrorBody = components['schemas']['ApiErrorBody'];

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

export function getApiBaseUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  return (envUrl && envUrl.trim().length > 0 ? envUrl : 'http://127.0.0.1:8080').replace(/\/+$/, '');
}

export function createVeinryClient(baseUrl = getApiBaseUrl()) {
  return createClient<paths>({ baseUrl });
}

export const apiClient = createVeinryClient();

function toApiError(status: number, error: unknown, fallbackMessage: string): ApiRequestError {
  if (error && typeof error === 'object' && 'message' in error) {
    const body = error as Partial<ApiErrorBody>;
    return new ApiRequestError(
      status,
      body.code ?? 'api_error',
      body.message ?? fallbackMessage,
    );
  }
  return new ApiRequestError(status, 'http_error', `${fallbackMessage} (HTTP ${status})`);
}

export async function fetchSystemHealth(client = apiClient): Promise<HealthResponse> {
  const result = await client.GET('/api/v1/health');
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to fetch core health');
}

export async function fetchOAuthProviders(client = apiClient): Promise<OAuthProviderInfo[]> {
  const result = await client.GET('/api/v1/auth/providers');
  if (result.data) {
    return result.data.providers;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to fetch OAuth providers');
}

export async function registerWithPassword(
  payload: RegisterRequest,
  client = apiClient,
): Promise<AuthTokensResponse> {
  const result = await client.POST('/api/v1/auth/register', { body: payload });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Registration failed');
}

export async function loginWithPassword(
  payload: LoginRequest,
  client = apiClient,
): Promise<AuthStepResponse> {
  const result = await client.POST('/api/v1/auth/login', { body: payload });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Login failed');
}

export async function verifyTwoFactorChallenge(
  payload: VerifyTwoFactorLoginRequest,
  client = apiClient,
): Promise<AuthTokensResponse> {
  const result = await client.POST('/api/v1/auth/2fa/verify', { body: payload });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Two-factor verification failed');
}

export async function cancelTwoFactorChallenge(
  challengeToken: string,
  client = apiClient,
): Promise<void> {
  await client.POST('/api/v1/auth/2fa/cancel', {
    body: { challenge_token: challengeToken },
  });
}

export async function refreshSessionTokens(
  refreshToken: string,
  client = apiClient,
): Promise<AuthTokensResponse> {
  const result = await client.POST('/api/v1/auth/refresh', {
    body: { refresh_token: refreshToken },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Session refresh failed');
}

export async function logoutSession(
  opts: { refreshToken?: string | null; accessToken?: string | null; logoutAll?: boolean },
  client = apiClient,
): Promise<void> {
  await client.POST('/api/v1/auth/logout', {
    headers: opts.accessToken ? { Authorization: `Bearer ${opts.accessToken}` } : undefined,
    body: {
      refresh_token: opts.refreshToken ?? null,
      logout_all: opts.logoutAll ?? false,
    },
  });
}

export async function startOAuthFlow(
  provider: OAuthProvider,
  redirectUri?: string,
  client = apiClient,
): Promise<OAuthStartResponse> {
  const result = await client.GET('/api/v1/auth/oauth/{provider}/start', {
    params: {
      path: { provider },
      query: redirectUri ? { redirect_uri: redirectUri } : {},
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, `Failed to start ${provider} OAuth`);
}

export async function exchangeOAuthCode(
  provider: OAuthProvider,
  payload: OAuthExchangeRequest,
  client = apiClient,
): Promise<AuthStepResponse> {
  const result = await client.POST('/api/v1/auth/oauth/{provider}/exchange', {
    params: { path: { provider } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, `Failed to complete ${provider} OAuth`);
}

export async function fetchPublicUserProfile(
  username: string,
  client = apiClient,
): Promise<PublicUserProfile> {
  const result = await client.GET('/api/v1/users/{username}', {
    params: { path: { username } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, `User '@${username}' not found`);
}

export async function fetchMyProfile(
  accessToken: string,
  client = apiClient,
): Promise<UserProfile> {
  const result = await client.GET('/api/v1/users/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to fetch user profile');
}

export async function updateMyProfile(
  accessToken: string,
  payload: UpdateProfileRequest,
  client = apiClient,
): Promise<UserProfile> {
  const result = await client.PATCH('/api/v1/users/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update user profile');
}

export async function uploadMyAvatar(
  accessToken: string,
  file: File,
  baseUrl = getApiBaseUrl(),
): Promise<UserProfile> {
  const form = new FormData();
  form.append('avatar', file);

  const response = await fetch(`${baseUrl}/api/v1/users/me/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });

  if (response.ok) {
    return (await response.json()) as UserProfile;
  }

  let errorBody: unknown = null;
  try {
    errorBody = await response.json();
  } catch {
    errorBody = null;
  }
  throw toApiError(response.status, errorBody, 'Failed to upload avatar');
}

export async function deleteMyAvatar(
  accessToken: string,
  client = apiClient,
): Promise<UserProfile> {
  const result = await client.DELETE('/api/v1/users/me/avatar', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to remove avatar');
}

export async function changeMyEmail(
  accessToken: string,
  payload: ChangeEmailRequest,
  client = apiClient,
): Promise<UserProfile> {
  const result = await client.POST('/api/v1/users/me/email', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update email');
}

export async function changeMyPassword(
  accessToken: string,
  payload: ChangePasswordRequest,
  client = apiClient,
): Promise<UserProfile> {
  const result = await client.POST('/api/v1/users/me/password', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update password');
}

export async function setupMyTwoFactor(
  accessToken: string,
  client = apiClient,
): Promise<TwoFactorSetupResponse> {
  const result = await client.POST('/api/v1/users/me/2fa/setup', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to initialize 2FA setup');
}

export async function enableMyTwoFactor(
  accessToken: string,
  code: string,
  client = apiClient,
): Promise<TwoFactorEnableResponse> {
  const result = await client.POST('/api/v1/users/me/2fa/enable', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: { code },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to enable 2FA');
}

export async function disableMyTwoFactor(
  accessToken: string,
  payload: DisableTwoFactorRequest,
  client = apiClient,
): Promise<UserProfile> {
  const result = await client.POST('/api/v1/users/me/2fa/disable', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to disable 2FA');
}

export async function exportMyAccountData(
  accessToken: string,
  client = apiClient,
): Promise<AccountDataExport> {
  const result = await client.GET('/api/v1/users/me/export', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to export account data');
}

export async function deleteMyAccount(
  accessToken: string,
  payload: DeleteAccountRequest,
  client = apiClient,
): Promise<void> {
  const result = await client.POST('/api/v1/users/me/delete', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.response.ok) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to delete account');
}

export async function fetchMySessions(
  accessToken: string,
  client = apiClient,
): Promise<UserSessionInfo[]> {
  const result = await client.GET('/api/v1/users/me/sessions', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data.sessions;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load active sessions');
}

export async function revokeMySession(
  accessToken: string,
  sessionId: string,
  client = apiClient,
): Promise<void> {
  const result = await client.DELETE('/api/v1/users/me/sessions/{session_id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { session_id: sessionId } },
  });
  if (result.response.ok) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to revoke session');
}

export async function fetchMyTokens(
  accessToken: string,
  client = apiClient,
): Promise<ApiTokenInfo[]> {
  const result = await client.GET('/api/v1/users/me/tokens', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data.tokens;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load developer tokens');
}

export async function createMyToken(
  accessToken: string,
  payload: CreateApiTokenRequest,
  client = apiClient,
): Promise<CreateApiTokenResponse> {
  const result = await client.POST('/api/v1/users/me/tokens', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to create developer token');
}

export async function revokeMyToken(
  accessToken: string,
  tokenId: string,
  client = apiClient,
): Promise<void> {
  const result = await client.DELETE('/api/v1/users/me/tokens/{token_id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { token_id: tokenId } },
  });
  if (result.response.ok) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to revoke developer token');
}
