import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type HealthResponse = components['schemas']['HealthResponse'];
export type DependencyHealth = components['schemas']['DependencyHealth'];
export type ServiceStatus = components['schemas']['ServiceStatus'];
export type StorageHealth = components['schemas']['StorageHealth'];

export type UserRole = components['schemas']['UserRole'];
export type UserProfile = components['schemas']['UserProfile'];
export type AuthTokensResponse = components['schemas']['AuthTokensResponse'];
export type RegisterRequest = components['schemas']['RegisterRequest'];
export type LoginRequest = components['schemas']['LoginRequest'];
export type OAuthProvider = components['schemas']['OAuthProvider'];
export type OAuthProviderInfo = components['schemas']['OAuthProviderInfo'];
export type OAuthProviderMode = components['schemas']['OAuthProviderMode'];
export type OAuthStartResponse = components['schemas']['OAuthStartResponse'];
export type OAuthExchangeRequest = components['schemas']['OAuthExchangeRequest'];
export type UpdateProfileRequest = components['schemas']['UpdateProfileRequest'];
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
): Promise<AuthTokensResponse> {
  const result = await client.POST('/api/v1/auth/login', { body: payload });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Login failed');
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
): Promise<AuthTokensResponse> {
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
