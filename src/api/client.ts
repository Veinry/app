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
export type CaptchaConfigResponse = components['schemas']['CaptchaConfigResponse'];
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

export type UserOrganizationSummary = components['schemas']['UserOrganizationSummary'];
export type OrganizationMemberInfo = components['schemas']['OrganizationMemberInfo'];
export type PublicOrganizationProfile = components['schemas']['PublicOrganizationProfile'];
export type OrganizationManageMemberInfo = components['schemas']['OrganizationManageMemberInfo'];
export type OrganizationManageProjectItem = components['schemas']['OrganizationManageProjectItem'];
export type OrganizationManageDetail = components['schemas']['OrganizationManageDetail'];
export type CreateOrganizationRequest = components['schemas']['CreateOrganizationRequest'];
export type UpdateOrganizationRequest = components['schemas']['UpdateOrganizationRequest'];
export type AddOrganizationMemberRequest = components['schemas']['AddOrganizationMemberRequest'];
export type UpdateOrganizationMemberRequest =
  components['schemas']['UpdateOrganizationMemberRequest'];
export type TransferOrganizationOwnershipRequest =
  components['schemas']['TransferOrganizationOwnershipRequest'];

export type ProjectType = components['schemas']['ProjectType'];
export type ProjectEnvironment = components['schemas']['ProjectEnvironment'];
export type ProjectVisibility = components['schemas']['ProjectVisibility'];
export type ProjectStatus = components['schemas']['ProjectStatus'];
export type ProjectOwnerType = components['schemas']['ProjectOwnerType'];
export type VersionChannel = components['schemas']['VersionChannel'];
export type DependencyType = components['schemas']['DependencyType'];
export type VersionDependencyInput = components['schemas']['VersionDependencyInput'];
export type VersionDependencyInfo = components['schemas']['VersionDependencyInfo'];
export type ProjectLookupItem = components['schemas']['ProjectLookupItem'];
export type ProjectLookupResponse = components['schemas']['ProjectLookupResponse'];
export type ProjectOwnerInfo = components['schemas']['ProjectOwnerInfo'];
export type ProjectCustomLink = components['schemas']['ProjectCustomLink'];
export type ProjectGalleryItem = components['schemas']['ProjectGalleryItem'];
export type ProjectVersionItem = components['schemas']['ProjectVersionItem'];
export type ProjectDetail = components['schemas']['ProjectDetail'];
export type CreateProjectRequest = components['schemas']['CreateProjectRequest'];
export type UpdateProjectRequest = components['schemas']['UpdateProjectRequest'];
export type UpdateProjectVersionRequest = components['schemas']['UpdateProjectVersionRequest'];
export type CategoryInfo = components['schemas']['CategoryInfo'];
export type DiscoverSort = components['schemas']['DiscoverSort'];
export type DiscoverProjectItem = components['schemas']['DiscoverProjectItem'];
export type DiscoverResponse = components['schemas']['DiscoverResponse'];
export type SitemapResponse = components['schemas']['SitemapResponse'];
export type BedrockVersionOption = components['schemas']['BedrockVersionOption'];
export type BedrockVersionsResponse = components['schemas']['BedrockVersionsResponse'];
export type ReviewDecision = components['schemas']['ReviewDecision'];
export type ReviewProjectRequest = components['schemas']['ReviewProjectRequest'];
export type ModerationUpdateProjectRequest = components['schemas']['ModerationUpdateProjectRequest'];
export type ModerationReasonRequest = components['schemas']['ModerationReasonRequest'];
export type CreateCategoryRequest = components['schemas']['CreateCategoryRequest'];
export type UpdateCategoryRequest = components['schemas']['UpdateCategoryRequest'];
export type SuspendUserRequest = components['schemas']['SuspendUserRequest'];
export type UpdateUserRoleRequest = components['schemas']['UpdateUserRoleRequest'];
export type ModerationProjectItem = components['schemas']['ModerationProjectItem'];
export type ModerationProjectsResponse = components['schemas']['ModerationProjectsResponse'];
export type ModerationUserItem = components['schemas']['ModerationUserItem'];
export type ModerationUsersResponse = components['schemas']['ModerationUsersResponse'];
export type ModerationLogItem = components['schemas']['ModerationLogItem'];
export type ModerationLogsResponse = components['schemas']['ModerationLogsResponse'];
export type ModerationOverviewResponse = components['schemas']['ModerationOverviewResponse'];
export type ModerationProjectDetailResponse = components['schemas']['ModerationProjectDetailResponse'];
export type AnalyticsPlatform = components['schemas']['AnalyticsPlatform'];
export type AnalyticsPlatformBreakdown = components['schemas']['AnalyticsPlatformBreakdown'];
export type AnalyticsDailyPoint = components['schemas']['AnalyticsDailyPoint'];
export type AnalyticsProjectSummary = components['schemas']['AnalyticsProjectSummary'];
export type AnalyticsBedrockVersionStat = components['schemas']['AnalyticsBedrockVersionStat'];
export type AnalyticsOverviewResponse = components['schemas']['AnalyticsOverviewResponse'];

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

export function getWebPublicUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_APP_PUBLIC_URL as string | undefined)
      : undefined;
  return (envUrl && envUrl.trim().length > 0 ? envUrl : 'https://veinry.com').replace(/\/+$/, '');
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

export async function fetchCaptchaConfig(client = apiClient): Promise<CaptchaConfigResponse> {
  const result = await client.GET('/api/v1/auth/captcha');
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to fetch captcha configuration');
}

let cachedTurnstileSiteKey: string | null | undefined;

export async function resolveTurnstileSiteKey(): Promise<string | null> {
  const envKey =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)
      : undefined;
  if (envKey && envKey.trim().length > 0) {
    return envKey.trim();
  }
  if (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') {
    return null;
  }
  if (cachedTurnstileSiteKey !== undefined) {
    return cachedTurnstileSiteKey;
  }
  try {
    const cfg = await fetchCaptchaConfig();
    const resolved = cfg.enabled && cfg.site_key ? cfg.site_key.trim() : null;
    cachedTurnstileSiteKey = resolved || null;
    return cachedTurnstileSiteKey;
  } catch {
    return null;
  }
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
  clientRedirect?: string,
  client = apiClient,
): Promise<OAuthStartResponse> {
  const query: { redirect_uri?: string; client_redirect?: string } = {};
  if (redirectUri) query.redirect_uri = redirectUri;
  if (clientRedirect) query.client_redirect = clientRedirect;
  const result = await client.GET('/api/v1/auth/oauth/{provider}/start', {
    params: {
      path: { provider },
      query,
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, `Failed to start ${provider} OAuth`);
}

export async function fetchOAuthHandoff(
  state: string,
  client = apiClient,
): Promise<string | null> {
  const result = await client.GET('/api/v1/auth/oauth/handoff', {
    params: { query: { state } },
  });
  return result.data?.client_redirect ?? null;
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

export async function fetchMyOrganizations(
  accessToken: string,
  client = apiClient,
): Promise<UserOrganizationSummary[]> {
  const result = await client.GET('/api/v1/users/me/organizations', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data.organizations;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load organizations');
}

export async function createMyOrganization(
  accessToken: string,
  payload: CreateOrganizationRequest,
  client = apiClient,
): Promise<UserOrganizationSummary> {
  const result = await client.POST('/api/v1/organizations', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to create organization');
}

export async function fetchPublicOrganization(
  slug: string,
  client = apiClient,
): Promise<PublicOrganizationProfile> {
  const result = await client.GET('/api/v1/organizations/{slug}', {
    params: { path: { slug } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, `Organization '${slug}' not found`);
}

export async function fetchOrganizationManage(
  accessToken: string,
  slug: string,
  client = apiClient,
): Promise<OrganizationManageDetail> {
  const result = await client.GET('/api/v1/organizations/{slug}/manage', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, `Failed to load organization '${slug}'`);
}

export async function updateMyOrganization(
  accessToken: string,
  slug: string,
  payload: UpdateOrganizationRequest,
  client = apiClient,
): Promise<OrganizationManageDetail> {
  const result = await client.PATCH('/api/v1/organizations/{slug}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update organization');
}

export async function uploadMyOrganizationAvatar(
  accessToken: string,
  slug: string,
  file: File,
  baseUrl = getApiBaseUrl(),
): Promise<OrganizationManageDetail> {
  const form = new FormData();
  form.append('avatar', file);

  const response = await fetch(`${baseUrl}/api/v1/organizations/${encodeURIComponent(slug)}/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });

  if (response.ok) {
    return (await response.json()) as OrganizationManageDetail;
  }

  let errorBody: unknown = null;
  try {
    errorBody = await response.json();
  } catch {
    errorBody = null;
  }
  throw toApiError(response.status, errorBody, 'Failed to upload organization avatar');
}

export async function deleteMyOrganizationAvatar(
  accessToken: string,
  slug: string,
  client = apiClient,
): Promise<OrganizationManageDetail> {
  const result = await client.DELETE('/api/v1/organizations/{slug}/avatar', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to remove organization avatar');
}

export async function addMyOrganizationMember(
  accessToken: string,
  slug: string,
  payload: AddOrganizationMemberRequest,
  client = apiClient,
): Promise<OrganizationManageDetail> {
  const result = await client.POST('/api/v1/organizations/{slug}/members', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to add member');
}

export async function deleteMyOrganization(
  accessToken: string,
  slug: string,
  client = apiClient,
): Promise<void> {
  const result = await client.DELETE('/api/v1/organizations/{slug}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
  });
  if (result.response.ok) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to delete organization');
}

export async function leaveMyOrganization(
  accessToken: string,
  slug: string,
  client = apiClient,
): Promise<void> {
  const result = await client.POST('/api/v1/organizations/{slug}/leave', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
  });
  if (result.response.ok) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to leave organization');
}

export async function updateMyOrganizationMember(
  accessToken: string,
  slug: string,
  userId: string,
  payload: UpdateOrganizationMemberRequest,
  client = apiClient,
): Promise<OrganizationManageDetail> {
  const result = await client.PATCH('/api/v1/organizations/{slug}/members/{user_id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug, user_id: userId } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update member');
}

export async function removeMyOrganizationMember(
  accessToken: string,
  slug: string,
  userId: string,
  client = apiClient,
): Promise<OrganizationManageDetail> {
  const result = await client.DELETE('/api/v1/organizations/{slug}/members/{user_id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug, user_id: userId } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to remove member');
}

export async function transferMyOrganizationOwnership(
  accessToken: string,
  slug: string,
  targetUserId: string,
  client = apiClient,
): Promise<OrganizationManageDetail> {
  const result = await client.POST('/api/v1/organizations/{slug}/transfer-ownership', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
    body: { target_user_id: targetUserId },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to transfer ownership');
}

export async function fetchMyProjects(
  accessToken: string,
  client = apiClient,
): Promise<ProjectDetail[]> {
  const result = await client.GET('/api/v1/users/me/projects', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data.projects;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load projects');
}

export async function createMyProject(
  accessToken: string,
  payload: CreateProjectRequest,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.POST('/api/v1/projects', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to create project');
}

export async function fetchProjectById(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.GET('/api/v1/projects/by-id/{id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Project not found');
}

export async function updateMyProject(
  accessToken: string,
  id: string,
  payload: UpdateProjectRequest,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.PATCH('/api/v1/projects/by-id/{id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update project');
}

export async function deleteMyProject(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<void> {
  const result = await client.DELETE('/api/v1/projects/by-id/{id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.response.ok) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to delete project');
}

export async function fetchProjectByRoute(
  projectType: ProjectType,
  slug: string,
  accessToken?: string | null,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.GET('/api/v1/projects/by-route/{project_type}/{slug}', {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    params: { path: { project_type: projectType, slug } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Project not found');
}

export async function fetchBedrockVersions(
  client = apiClient,
): Promise<BedrockVersionsResponse> {
  const result = await client.GET('/api/v1/projects/bedrock-versions');
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load Bedrock versions');
}

export async function uploadMyProjectIcon(
  accessToken: string,
  id: string,
  file: File,
  baseUrl = getApiBaseUrl(),
): Promise<ProjectDetail> {
  const form = new FormData();
  form.append('icon', file);

  const response = await fetch(`${baseUrl}/api/v1/projects/by-id/${encodeURIComponent(id)}/icon`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });

  if (response.ok) {
    return (await response.json()) as ProjectDetail;
  }

  let errorBody: unknown = null;
  try {
    errorBody = await response.json();
  } catch {
    errorBody = null;
  }
  throw toApiError(response.status, errorBody, 'Failed to upload project icon');
}

export async function deleteMyProjectIcon(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.DELETE('/api/v1/projects/by-id/{id}/icon', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to remove project icon');
}

export async function uploadMyProjectGalleryImage(
  accessToken: string,
  id: string,
  file: File,
  caption = '',
  baseUrl = getApiBaseUrl(),
): Promise<ProjectDetail> {
  const form = new FormData();
  form.append('image', file);
  form.append('caption', caption);

  const response = await fetch(
    `${baseUrl}/api/v1/projects/by-id/${encodeURIComponent(id)}/gallery`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    },
  );

  if (response.ok) {
    return (await response.json()) as ProjectDetail;
  }

  let errorBody: unknown = null;
  try {
    errorBody = await response.json();
  } catch {
    errorBody = null;
  }
  throw toApiError(response.status, errorBody, 'Failed to upload gallery image');
}

export async function deleteMyProjectGalleryImage(
  accessToken: string,
  id: string,
  imageId: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.DELETE('/api/v1/projects/by-id/{id}/gallery/{image_id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id, image_id: imageId } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to delete gallery image');
}

export interface UploadProjectVersionInput {
  file: File;
  version_number: string;
  channel: VersionChannel;
  changelog: string;
  game_versions: string[];
  dependencies?: VersionDependencyInput[];
}

export async function lookupDependencyProjects(
  query: string,
  excludeId?: string,
  accessToken?: string | null,
  client = apiClient,
): Promise<ProjectLookupItem[]> {
  const result = await client.GET('/api/v1/projects/lookup', {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    params: {
      query: {
        q: query || undefined,
        exclude_id: excludeId || undefined,
      },
    },
  });
  if (result.data) {
    return result.data.projects;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to search projects');
}

export async function uploadMyProjectVersion(
  accessToken: string,
  id: string,
  payload: UploadProjectVersionInput,
  baseUrl = getApiBaseUrl(),
): Promise<ProjectDetail> {
  const form = new FormData();
  form.append('file', payload.file);
  form.append('version_number', payload.version_number);
  form.append('channel', payload.channel);
  form.append('changelog', payload.changelog);
  form.append('game_versions', JSON.stringify(payload.game_versions));
  if (payload.dependencies && payload.dependencies.length > 0) {
    form.append('dependencies', JSON.stringify(payload.dependencies));
  }

  const response = await fetch(
    `${baseUrl}/api/v1/projects/by-id/${encodeURIComponent(id)}/versions`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    },
  );

  if (response.ok) {
    return (await response.json()) as ProjectDetail;
  }

  let errorBody: unknown = null;
  try {
    errorBody = await response.json();
  } catch {
    errorBody = null;
  }
  throw toApiError(response.status, errorBody, 'Failed to upload project version');
}

export async function updateMyProjectVersion(
  accessToken: string,
  id: string,
  versionId: string,
  payload: UpdateProjectVersionRequest,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.PATCH('/api/v1/projects/by-id/{id}/versions/{version_id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id, version_id: versionId } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update version');
}

export async function deleteMyProjectVersion(
  accessToken: string,
  id: string,
  versionId: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.DELETE('/api/v1/projects/by-id/{id}/versions/{version_id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id, version_id: versionId } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to delete version');
}

export async function submitMyProjectForReview(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.POST('/api/v1/projects/by-id/{id}/submit', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to submit project for review');
}

export async function withdrawMyProjectSubmission(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.POST('/api/v1/projects/by-id/{id}/withdraw', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to withdraw submission');
}

export async function fetchCategories(
  projectType?: ProjectType,
  client = apiClient,
): Promise<CategoryInfo[]> {
  const result = await client.GET('/api/v1/categories', {
    params: {
      query: projectType ? { project_type: projectType } : undefined,
    },
  });
  if (result.data) {
    return result.data.categories;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load categories');
}

export interface DiscoverQueryInput {
  q?: string;
  environments?: ProjectEnvironment[];
  categories?: string[];
  versions?: string[];
  sort?: DiscoverSort;
  page?: number;
  perPage?: number;
}

export async function fetchDiscoverProjects(
  projectType: ProjectType,
  query: DiscoverQueryInput = {},
  client = apiClient,
): Promise<DiscoverResponse> {
  const result = await client.GET('/api/v1/discover/{project_type}', {
    params: {
      path: { project_type: projectType },
      query: {
        q: query.q || undefined,
        environment:
          query.environments && query.environments.length > 0
            ? query.environments.join(',')
            : undefined,
        category:
          query.categories && query.categories.length > 0
            ? query.categories.join(',')
            : undefined,
        version:
          query.versions && query.versions.length > 0 ? query.versions.join(',') : undefined,
        sort: query.sort || undefined,
        page: query.page ?? 1,
        per_page: query.perPage ?? 20,
      },
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load discover projects');
}

export async function followMyProject(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.POST('/api/v1/projects/by-id/{id}/follow', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to follow project');
}

export async function unfollowMyProject(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.DELETE('/api/v1/projects/by-id/{id}/follow', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to unfollow project');
}

export async function fetchModerationOverview(
  accessToken: string,
  client = apiClient,
): Promise<ModerationOverviewResponse> {
  const result = await client.GET('/api/v1/moderation/overview', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load moderation overview');
}

export interface ModerationProjectsQueryInput {
  status?: string;
  projectType?: ProjectType;
  q?: string;
  page?: number;
  perPage?: number;
}

export async function fetchModerationProjects(
  accessToken: string,
  query: ModerationProjectsQueryInput = {},
  client = apiClient,
): Promise<ModerationProjectsResponse> {
  const result = await client.GET('/api/v1/moderation/projects', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: {
      query: {
        status: query.status || undefined,
        project_type: query.projectType || undefined,
        q: query.q || undefined,
        page: query.page ?? 1,
        per_page: query.perPage ?? 20,
      },
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load moderation projects');
}

export async function fetchModerationProjectDetail(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.GET('/api/v1/moderation/projects/{id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data.project;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load project for review');
}

export async function reviewModerationProject(
  accessToken: string,
  id: string,
  payload: ReviewProjectRequest,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.POST('/api/v1/moderation/projects/{id}/review', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
    body: payload,
  });
  if (result.data) {
    return result.data.project;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to submit moderation review');
}

export async function updateModerationProject(
  accessToken: string,
  id: string,
  payload: ModerationUpdateProjectRequest,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.PATCH('/api/v1/moderation/projects/{id}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
    body: payload,
  });
  if (result.data) {
    return result.data.project;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update project metadata');
}

export async function deleteModerationProject(
  accessToken: string,
  id: string,
  payload: ModerationReasonRequest,
  client = apiClient,
): Promise<void> {
  const result = await client.POST('/api/v1/moderation/projects/{id}/delete', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
    body: payload,
  });
  if (!result.error) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to delete project');
}

export async function removeModerationProjectVersion(
  accessToken: string,
  id: string,
  versionId: string,
  payload: ModerationReasonRequest,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.POST('/api/v1/moderation/projects/{id}/versions/{version_id}/remove', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id, version_id: versionId } },
    body: payload,
  });
  if (result.data) {
    return result.data.project;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to remove project version');
}

export async function removeModerationProjectGalleryImage(
  accessToken: string,
  id: string,
  imageId: string,
  payload: ModerationReasonRequest,
  client = apiClient,
): Promise<ProjectDetail> {
  const result = await client.POST('/api/v1/moderation/projects/{id}/gallery/{image_id}/remove', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id, image_id: imageId } },
    body: payload,
  });
  if (result.data) {
    return result.data.project;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to remove gallery image');
}

export async function createModerationCategory(
  accessToken: string,
  payload: CreateCategoryRequest,
  client = apiClient,
): Promise<CategoryInfo> {
  const result = await client.POST('/api/v1/moderation/categories', {
    headers: { Authorization: `Bearer ${accessToken}` },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to create category');
}

export async function updateModerationCategory(
  accessToken: string,
  slug: string,
  payload: UpdateCategoryRequest,
  client = apiClient,
): Promise<CategoryInfo> {
  const result = await client.PATCH('/api/v1/moderation/categories/{slug}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update category');
}

export async function deleteModerationCategory(
  accessToken: string,
  slug: string,
  client = apiClient,
): Promise<void> {
  const result = await client.DELETE('/api/v1/moderation/categories/{slug}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { slug } },
  });
  if (!result.error) {
    return;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to delete category');
}

export interface ModerationUsersQueryInput {
  q?: string;
  filter?: string;
  page?: number;
  perPage?: number;
}

export async function fetchModerationUsers(
  accessToken: string,
  query: ModerationUsersQueryInput = {},
  client = apiClient,
): Promise<ModerationUsersResponse> {
  const result = await client.GET('/api/v1/moderation/users', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: {
      query: {
        q: query.q || undefined,
        filter: query.filter || undefined,
        page: query.page ?? 1,
        per_page: query.perPage ?? 20,
      },
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load moderation users');
}

export async function suspendModerationUser(
  accessToken: string,
  id: string,
  payload: SuspendUserRequest,
  client = apiClient,
): Promise<ModerationUserItem> {
  const result = await client.POST('/api/v1/moderation/users/{id}/suspend', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to suspend user');
}

export async function unsuspendModerationUser(
  accessToken: string,
  id: string,
  client = apiClient,
): Promise<ModerationUserItem> {
  const result = await client.POST('/api/v1/moderation/users/{id}/unsuspend', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to unsuspend user');
}

export async function updateModerationUserRole(
  accessToken: string,
  id: string,
  payload: UpdateUserRoleRequest,
  client = apiClient,
): Promise<ModerationUserItem> {
  const result = await client.PATCH('/api/v1/moderation/users/{id}/role', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: { path: { id } },
    body: payload,
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to update user role');
}

export interface ModerationLogsQueryInput {
  action?: string;
  targetType?: string;
  page?: number;
  perPage?: number;
}

export async function fetchModerationLogs(
  accessToken: string,
  query: ModerationLogsQueryInput = {},
  client = apiClient,
): Promise<ModerationLogsResponse> {
  const result = await client.GET('/api/v1/moderation/logs', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: {
      query: {
        action: query.action || undefined,
        target_type: query.targetType || undefined,
        page: query.page ?? 1,
        per_page: query.perPage ?? 25,
      },
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load moderation logs');
}

export function normalizeAnalyticsPlatform(platform?: string): AnalyticsPlatform {
  if (platform === 'windows' || platform === 'linux' || platform === 'android') {
    return platform;
  }
  return 'web';
}

export function trackProjectView(projectId: string, platform?: string): void {
  if (typeof fetch !== 'function') return;
  const url = `${getApiBaseUrl()}/api/v1/analytics/projects/${encodeURIComponent(projectId)}/view`;
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform: normalizeAnalyticsPlatform(platform) }),
    keepalive: true,
  }).catch(() => {
    // Non-blocking analytics beacon
  });
}

export function trackProjectDownload(
  projectId: string,
  versionId?: string | null,
  platform?: string,
): void {
  if (typeof fetch !== 'function') return;
  const url = `${getApiBaseUrl()}/api/v1/analytics/projects/${encodeURIComponent(projectId)}/download`;
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      version_id: versionId ?? null,
      platform: normalizeAnalyticsPlatform(platform),
    }),
    keepalive: true,
  }).catch(() => {
    // Non-blocking analytics beacon
  });
}

export async function fetchCreatorAnalytics(
  accessToken: string,
  days = 30,
  projectId?: string,
  client = apiClient,
): Promise<AnalyticsOverviewResponse> {
  const result = await client.GET('/api/v1/analytics/creator', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: {
      query: {
        days,
        project_id: projectId || undefined,
      },
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load creator analytics');
}

export async function fetchOrganizationAnalytics(
  accessToken: string,
  slug: string,
  days = 30,
  client = apiClient,
): Promise<AnalyticsOverviewResponse> {
  const result = await client.GET('/api/v1/analytics/organizations/{slug}', {
    headers: { Authorization: `Bearer ${accessToken}` },
    params: {
      path: { slug },
      query: { days },
    },
  });
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  throw toApiError(status, result.error, 'Failed to load organization analytics');
}
