import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiRequestError,
  addMyOrganizationMember,
  cancelTwoFactorChallenge,
  changeMyEmail,
  changeMyPassword,
  createModerationCategory,
  createMyOrganization,
  createMyProject,
  createMyToken,
  deleteModerationCategory,
  deleteMyAccount,
  deleteMyAvatar,
  deleteMyOrganization,
  deleteMyOrganizationAvatar,
  deleteMyProject,
  deleteMyProjectGalleryImage,
  deleteMyProjectIcon,
  deleteMyProjectVersion,
  disableMyTwoFactor,
  enableMyTwoFactor,
  exchangeOAuthCode,
  exportMyAccountData,
  fetchBedrockVersions,
  fetchCategories,
  fetchCreatorAnalytics,
  fetchModerationLogs,
  fetchModerationOverview,
  fetchModerationProjectDetail,
  fetchModerationProjects,
  fetchModerationUsers,
  fetchMyOrganizations,
  fetchMyProfile,
  fetchMyProjects,
  fetchMySessions,
  fetchMyTokens,
  fetchOrganizationAnalytics,
  fetchOrganizationManage,
  fetchProjectById,
  fetchProjectByRoute,
  followMyProject,
  leaveMyOrganization,
  loginWithPassword,
  logoutSession,
  lookupDependencyProjects,
  refreshSessionTokens,
  registerWithPassword,
  removeModerationProjectGalleryImage,
  removeModerationProjectVersion,
  removeMyOrganizationMember,
  reviewModerationProject,
  revokeMySession,
  revokeMyToken,
  setupMyTwoFactor,
  startOAuthFlow,
  submitMyProjectForReview,
  suspendModerationUser,
  transferMyOrganizationOwnership,
  unsuspendModerationUser,
  updateModerationCategory,
  updateModerationProject,
  updateModerationUserRole,
  updateMyOrganization,
  updateMyOrganizationMember,
  updateMyProfile,
  updateMyProject,
  updateMyProjectVersion,
  uploadMyAvatar,
  uploadMyOrganizationAvatar,
  uploadMyProjectGalleryImage,
  uploadMyProjectIcon,
  uploadMyProjectVersion,
  verifyTwoFactorChallenge,
  withdrawMyProjectSubmission,
  unfollowMyProject,
  deleteModerationProject,
  type AccountDataExport,
  type AddOrganizationMemberRequest,
  type AnalyticsOverviewResponse,
  type ApiTokenInfo,
  type AuthStepResponse,
  type AuthTokensResponse,
  type BedrockVersionOption,
  type CategoryInfo,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type CreateApiTokenRequest,
  type CreateApiTokenResponse,
  type CreateCategoryRequest,
  type CreateOrganizationRequest,
  type CreateProjectRequest,
  type DeleteAccountRequest,
  type DisableTwoFactorRequest,
  type LoginRequest,
  type ModerationLogsQueryInput,
  type ModerationLogsResponse,
  type ModerationOverviewResponse,
  type ModerationProjectsQueryInput,
  type ModerationProjectsResponse,
  type ModerationReasonRequest,
  type ModerationUpdateProjectRequest,
  type ModerationUserItem,
  type ModerationUsersQueryInput,
  type ModerationUsersResponse,
  type OAuthProvider,
  type OAuthStartResponse,
  type OrganizationManageDetail,
  type ProjectDetail,
  type ProjectLookupItem,
  type ProjectType,
  type RegisterRequest,
  type ReviewProjectRequest,
  type SuspendUserRequest,
  type TwoFactorEnableResponse,
  type TwoFactorSetupResponse,
  type UpdateCategoryRequest,
  type UpdateOrganizationMemberRequest,
  type UpdateOrganizationRequest,
  type UpdateProfileRequest,
  type UpdateProjectRequest,
  type UpdateProjectVersionRequest,
  type UpdateUserRoleRequest,
  type UploadProjectVersionInput,
  type UserOrganizationSummary,
  type UserProfile,
  type UserSessionInfo,
} from '../api/client';
import { usePlatform } from '../platform/context';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';

export type LoginStepResult =
  | { step: 'authenticated'; user: UserProfile }
  | { step: 'two_factor_required'; challengeToken: string };

export interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  accessToken: string | null;
  login: (payload: LoginRequest) => Promise<LoginStepResult>;
  register: (payload: RegisterRequest) => Promise<UserProfile>;
  verifyTwoFactor: (challengeToken: string, code: string) => Promise<UserProfile>;
  cancelTwoFactor: (challengeToken?: string | null) => Promise<void>;
  startOAuth: (
    provider: OAuthProvider,
    redirectUri?: string,
    clientRedirect?: string,
  ) => Promise<OAuthStartResponse>;
  completeOAuth: (
    provider: OAuthProvider,
    code: string,
    state: string,
    redirectUri?: string,
  ) => Promise<LoginStepResult>;
  logout: (logoutAll?: boolean) => Promise<void>;
  refreshProfile: () => Promise<UserProfile>;
  updateProfile: (payload: UpdateProfileRequest) => Promise<UserProfile>;
  uploadAvatar: (file: File) => Promise<UserProfile>;
  removeAvatar: () => Promise<UserProfile>;
  changeEmail: (payload: ChangeEmailRequest) => Promise<UserProfile>;
  changePassword: (payload: ChangePasswordRequest) => Promise<UserProfile>;
  setupTwoFactor: () => Promise<TwoFactorSetupResponse>;
  enableTwoFactor: (code: string) => Promise<TwoFactorEnableResponse>;
  disableTwoFactor: (payload: DisableTwoFactorRequest) => Promise<UserProfile>;
  exportAccountData: () => Promise<AccountDataExport>;
  deleteAccount: (payload: DeleteAccountRequest) => Promise<void>;
  listSessions: () => Promise<UserSessionInfo[]>;
  revokeSession: (sessionId: string) => Promise<void>;
  listTokens: () => Promise<ApiTokenInfo[]>;
  createToken: (payload: CreateApiTokenRequest) => Promise<CreateApiTokenResponse>;
  revokeToken: (tokenId: string) => Promise<void>;
  listOrganizations: () => Promise<UserOrganizationSummary[]>;
  createOrganization: (payload: CreateOrganizationRequest) => Promise<UserOrganizationSummary>;
  getOrganizationManage: (slug: string) => Promise<OrganizationManageDetail>;
  updateOrganization: (
    slug: string,
    payload: UpdateOrganizationRequest,
  ) => Promise<OrganizationManageDetail>;
  deleteOrganization: (slug: string) => Promise<void>;
  leaveOrganization: (slug: string) => Promise<void>;
  uploadOrganizationAvatar: (slug: string, file: File) => Promise<OrganizationManageDetail>;
  removeOrganizationAvatar: (slug: string) => Promise<OrganizationManageDetail>;
  addOrganizationMember: (
    slug: string,
    payload: AddOrganizationMemberRequest,
  ) => Promise<OrganizationManageDetail>;
  updateOrganizationMember: (
    slug: string,
    userId: string,
    payload: UpdateOrganizationMemberRequest,
  ) => Promise<OrganizationManageDetail>;
  removeOrganizationMember: (
    slug: string,
    userId: string,
  ) => Promise<OrganizationManageDetail>;
  transferOrganizationOwnership: (
    slug: string,
    targetUserId: string,
  ) => Promise<OrganizationManageDetail>;
  listProjects: () => Promise<ProjectDetail[]>;
  createProject: (payload: CreateProjectRequest) => Promise<ProjectDetail>;
  getProjectById: (id: string) => Promise<ProjectDetail>;
  updateProject: (id: string, payload: UpdateProjectRequest) => Promise<ProjectDetail>;
  deleteProject: (id: string) => Promise<void>;
  getProjectByRoute: (projectType: ProjectType, slug: string) => Promise<ProjectDetail>;
  listBedrockVersions: () => Promise<BedrockVersionOption[]>;
  listCategories: (projectType?: ProjectType) => Promise<CategoryInfo[]>;
  lookupProjects: (query: string, excludeId?: string) => Promise<ProjectLookupItem[]>;
  followProject: (id: string) => Promise<ProjectDetail>;
  unfollowProject: (id: string) => Promise<ProjectDetail>;
  uploadProjectIcon: (id: string, file: File) => Promise<ProjectDetail>;
  removeProjectIcon: (id: string) => Promise<ProjectDetail>;
  uploadProjectGalleryImage: (id: string, file: File, caption?: string) => Promise<ProjectDetail>;
  deleteProjectGalleryImage: (id: string, imageId: string) => Promise<ProjectDetail>;
  uploadProjectVersion: (id: string, payload: UploadProjectVersionInput) => Promise<ProjectDetail>;
  updateProjectVersion: (
    id: string,
    versionId: string,
    payload: UpdateProjectVersionRequest,
  ) => Promise<ProjectDetail>;
  deleteProjectVersion: (id: string, versionId: string) => Promise<ProjectDetail>;
  submitProjectForReview: (id: string) => Promise<ProjectDetail>;
  withdrawProjectSubmission: (id: string) => Promise<ProjectDetail>;
  getModerationOverview: () => Promise<ModerationOverviewResponse>;
  listModerationProjects: (
    query?: ModerationProjectsQueryInput,
  ) => Promise<ModerationProjectsResponse>;
  getModerationProjectDetail: (id: string) => Promise<ProjectDetail>;
  reviewModerationProject: (id: string, payload: ReviewProjectRequest) => Promise<ProjectDetail>;
  updateModerationProject: (
    id: string,
    payload: ModerationUpdateProjectRequest,
  ) => Promise<ProjectDetail>;
  deleteModerationProject: (id: string, payload: ModerationReasonRequest) => Promise<void>;
  removeModerationProjectVersion: (
    id: string,
    versionId: string,
    payload: ModerationReasonRequest,
  ) => Promise<ProjectDetail>;
  removeModerationProjectGalleryImage: (
    id: string,
    imageId: string,
    payload: ModerationReasonRequest,
  ) => Promise<ProjectDetail>;
  createModerationCategory: (payload: CreateCategoryRequest) => Promise<CategoryInfo>;
  updateModerationCategory: (slug: string, payload: UpdateCategoryRequest) => Promise<CategoryInfo>;
  deleteModerationCategory: (slug: string) => Promise<void>;
  listModerationUsers: (query?: ModerationUsersQueryInput) => Promise<ModerationUsersResponse>;
  suspendModerationUser: (id: string, payload: SuspendUserRequest) => Promise<ModerationUserItem>;
  unsuspendModerationUser: (id: string) => Promise<ModerationUserItem>;
  updateModerationUserRole: (
    id: string,
    payload: UpdateUserRoleRequest,
  ) => Promise<ModerationUserItem>;
  listModerationLogs: (query?: ModerationLogsQueryInput) => Promise<ModerationLogsResponse>;
  getCreatorAnalytics: (days?: number, projectId?: string) => Promise<AnalyticsOverviewResponse>;
  getOrganizationAnalytics: (slug: string, days?: number) => Promise<AnalyticsOverviewResponse>;
  withAutoRefresh: <T>(operation: (token: string) => Promise<T>) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthServiceOverrides {
  login?: (payload: LoginRequest) => Promise<AuthStepResponse>;
  register?: (payload: RegisterRequest) => Promise<AuthTokensResponse>;
  verifyTwoFactor?: (challengeToken: string, code: string) => Promise<AuthTokensResponse>;
  cancelTwoFactor?: (challengeToken: string) => Promise<void>;
  refresh?: (refreshToken: string) => Promise<AuthTokensResponse>;
  logout?: (opts: {
    refreshToken?: string | null;
    accessToken?: string | null;
    logoutAll?: boolean;
  }) => Promise<void>;
  startOAuth?: (
    provider: OAuthProvider,
    redirectUri?: string,
    clientRedirect?: string,
  ) => Promise<OAuthStartResponse>;
  exchangeOAuth?: (
    provider: OAuthProvider,
    code: string,
    state: string,
    redirectUri?: string,
  ) => Promise<AuthStepResponse>;
  fetchMe?: (accessToken: string) => Promise<UserProfile>;
  updateMe?: (accessToken: string, payload: UpdateProfileRequest) => Promise<UserProfile>;
  uploadAvatar?: (accessToken: string, file: File) => Promise<UserProfile>;
  deleteAvatar?: (accessToken: string) => Promise<UserProfile>;
  changeEmail?: (accessToken: string, payload: ChangeEmailRequest) => Promise<UserProfile>;
  changePassword?: (accessToken: string, payload: ChangePasswordRequest) => Promise<UserProfile>;
  setupTwoFactor?: (accessToken: string) => Promise<TwoFactorSetupResponse>;
  enableTwoFactor?: (accessToken: string, code: string) => Promise<TwoFactorEnableResponse>;
  disableTwoFactor?: (
    accessToken: string,
    payload: DisableTwoFactorRequest,
  ) => Promise<UserProfile>;
  exportAccountData?: (accessToken: string) => Promise<AccountDataExport>;
  deleteAccount?: (accessToken: string, payload: DeleteAccountRequest) => Promise<void>;
  listSessions?: (accessToken: string) => Promise<UserSessionInfo[]>;
  revokeSession?: (accessToken: string, sessionId: string) => Promise<void>;
  listTokens?: (accessToken: string) => Promise<ApiTokenInfo[]>;
  createToken?: (
    accessToken: string,
    payload: CreateApiTokenRequest,
  ) => Promise<CreateApiTokenResponse>;
  revokeToken?: (accessToken: string, tokenId: string) => Promise<void>;
  listOrganizations?: (accessToken: string) => Promise<UserOrganizationSummary[]>;
  createOrganization?: (
    accessToken: string,
    payload: CreateOrganizationRequest,
  ) => Promise<UserOrganizationSummary>;
  getOrganizationManage?: (
    accessToken: string,
    slug: string,
  ) => Promise<OrganizationManageDetail>;
  updateOrganization?: (
    accessToken: string,
    slug: string,
    payload: UpdateOrganizationRequest,
  ) => Promise<OrganizationManageDetail>;
  deleteOrganization?: (accessToken: string, slug: string) => Promise<void>;
  leaveOrganization?: (accessToken: string, slug: string) => Promise<void>;
  uploadOrganizationAvatar?: (
    accessToken: string,
    slug: string,
    file: File,
  ) => Promise<OrganizationManageDetail>;
  removeOrganizationAvatar?: (
    accessToken: string,
    slug: string,
  ) => Promise<OrganizationManageDetail>;
  addOrganizationMember?: (
    accessToken: string,
    slug: string,
    payload: AddOrganizationMemberRequest,
  ) => Promise<OrganizationManageDetail>;
  updateOrganizationMember?: (
    accessToken: string,
    slug: string,
    userId: string,
    payload: UpdateOrganizationMemberRequest,
  ) => Promise<OrganizationManageDetail>;
  removeOrganizationMember?: (
    accessToken: string,
    slug: string,
    userId: string,
  ) => Promise<OrganizationManageDetail>;
  transferOrganizationOwnership?: (
    accessToken: string,
    slug: string,
    targetUserId: string,
  ) => Promise<OrganizationManageDetail>;
  listProjects?: (accessToken: string) => Promise<ProjectDetail[]>;
  createProject?: (accessToken: string, payload: CreateProjectRequest) => Promise<ProjectDetail>;
  getProjectById?: (accessToken: string, id: string) => Promise<ProjectDetail>;
  updateProject?: (
    accessToken: string,
    id: string,
    payload: UpdateProjectRequest,
  ) => Promise<ProjectDetail>;
  deleteProject?: (accessToken: string, id: string) => Promise<void>;
  getProjectByRoute?: (
    projectType: ProjectType,
    slug: string,
    accessToken?: string | null,
  ) => Promise<ProjectDetail>;
  listBedrockVersions?: () => Promise<BedrockVersionOption[]>;
  listCategories?: (projectType?: ProjectType) => Promise<CategoryInfo[]>;
  lookupProjects?: (
    query: string,
    excludeId?: string,
    accessToken?: string | null,
  ) => Promise<ProjectLookupItem[]>;
  followProject?: (accessToken: string, id: string) => Promise<ProjectDetail>;
  unfollowProject?: (accessToken: string, id: string) => Promise<ProjectDetail>;
  uploadProjectIcon?: (accessToken: string, id: string, file: File) => Promise<ProjectDetail>;
  removeProjectIcon?: (accessToken: string, id: string) => Promise<ProjectDetail>;
  uploadProjectGalleryImage?: (
    accessToken: string,
    id: string,
    file: File,
    caption?: string,
  ) => Promise<ProjectDetail>;
  deleteProjectGalleryImage?: (
    accessToken: string,
    id: string,
    imageId: string,
  ) => Promise<ProjectDetail>;
  uploadProjectVersion?: (
    accessToken: string,
    id: string,
    payload: UploadProjectVersionInput,
  ) => Promise<ProjectDetail>;
  updateProjectVersion?: (
    accessToken: string,
    id: string,
    versionId: string,
    payload: UpdateProjectVersionRequest,
  ) => Promise<ProjectDetail>;
  deleteProjectVersion?: (
    accessToken: string,
    id: string,
    versionId: string,
  ) => Promise<ProjectDetail>;
  submitProjectForReview?: (accessToken: string, id: string) => Promise<ProjectDetail>;
  withdrawProjectSubmission?: (accessToken: string, id: string) => Promise<ProjectDetail>;
  getModerationOverview?: (accessToken: string) => Promise<ModerationOverviewResponse>;
  listModerationProjects?: (
    accessToken: string,
    query?: ModerationProjectsQueryInput,
  ) => Promise<ModerationProjectsResponse>;
  getModerationProjectDetail?: (accessToken: string, id: string) => Promise<ProjectDetail>;
  reviewModerationProject?: (
    accessToken: string,
    id: string,
    payload: ReviewProjectRequest,
  ) => Promise<ProjectDetail>;
  updateModerationProject?: (
    accessToken: string,
    id: string,
    payload: ModerationUpdateProjectRequest,
  ) => Promise<ProjectDetail>;
  deleteModerationProject?: (
    accessToken: string,
    id: string,
    payload: ModerationReasonRequest,
  ) => Promise<void>;
  removeModerationProjectVersion?: (
    accessToken: string,
    id: string,
    versionId: string,
    payload: ModerationReasonRequest,
  ) => Promise<ProjectDetail>;
  removeModerationProjectGalleryImage?: (
    accessToken: string,
    id: string,
    imageId: string,
    payload: ModerationReasonRequest,
  ) => Promise<ProjectDetail>;
  createModerationCategory?: (
    accessToken: string,
    payload: CreateCategoryRequest,
  ) => Promise<CategoryInfo>;
  updateModerationCategory?: (
    accessToken: string,
    slug: string,
    payload: UpdateCategoryRequest,
  ) => Promise<CategoryInfo>;
  deleteModerationCategory?: (accessToken: string, slug: string) => Promise<void>;
  listModerationUsers?: (
    accessToken: string,
    query?: ModerationUsersQueryInput,
  ) => Promise<ModerationUsersResponse>;
  suspendModerationUser?: (
    accessToken: string,
    id: string,
    payload: SuspendUserRequest,
  ) => Promise<ModerationUserItem>;
  unsuspendModerationUser?: (accessToken: string, id: string) => Promise<ModerationUserItem>;
  updateModerationUserRole?: (
    accessToken: string,
    id: string,
    payload: UpdateUserRoleRequest,
  ) => Promise<ModerationUserItem>;
  listModerationLogs?: (
    accessToken: string,
    query?: ModerationLogsQueryInput,
  ) => Promise<ModerationLogsResponse>;
  getCreatorAnalytics?: (
    accessToken: string,
    days?: number,
    projectId?: string,
  ) => Promise<AnalyticsOverviewResponse>;
  getOrganizationAnalytics?: (
    accessToken: string,
    slug: string,
    days?: number,
  ) => Promise<AnalyticsOverviewResponse>;
}

export function AuthProvider({
  services,
  children,
}: {
  services?: AuthServiceOverrides;
  children: ReactNode;
}) {
  const { bridge } = usePlatform();

  const [status, setStatus] = useState<AuthStatus>('initializing');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);

  const accessTokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string> | null>(null);

  const svc = useMemo(
    () => ({
      login: services?.login ?? ((p: LoginRequest) => loginWithPassword(p)),
      register: services?.register ?? ((p: RegisterRequest) => registerWithPassword(p)),
      verifyTwoFactor:
        services?.verifyTwoFactor ??
        ((challengeToken: string, code: string) =>
          verifyTwoFactorChallenge({ challenge_token: challengeToken, code })),
      cancelTwoFactor:
        services?.cancelTwoFactor ??
        ((challengeToken: string) => cancelTwoFactorChallenge(challengeToken)),
      refresh: services?.refresh ?? ((rt: string) => refreshSessionTokens(rt)),
      logout:
        services?.logout ??
        ((opts: { refreshToken?: string | null; accessToken?: string | null; logoutAll?: boolean }) =>
          logoutSession(opts)),
      startOAuth:
        services?.startOAuth ??
        ((provider: OAuthProvider, redirectUri?: string, clientRedirect?: string) =>
          startOAuthFlow(provider, redirectUri, clientRedirect)),
      exchangeOAuth:
        services?.exchangeOAuth ??
        ((provider: OAuthProvider, code: string, state: string, redirectUri?: string) =>
          exchangeOAuthCode(provider, { code, state, redirect_uri: redirectUri })),
      fetchMe: services?.fetchMe ?? ((token: string) => fetchMyProfile(token)),
      updateMe:
        services?.updateMe ??
        ((token: string, payload: UpdateProfileRequest) => updateMyProfile(token, payload)),
      uploadAvatar:
        services?.uploadAvatar ??
        ((token: string, file: File) => uploadMyAvatar(token, file)),
      deleteAvatar:
        services?.deleteAvatar ?? ((token: string) => deleteMyAvatar(token)),
      changeEmail:
        services?.changeEmail ??
        ((token: string, payload: ChangeEmailRequest) => changeMyEmail(token, payload)),
      changePassword:
        services?.changePassword ??
        ((token: string, payload: ChangePasswordRequest) => changeMyPassword(token, payload)),
      setupTwoFactor:
        services?.setupTwoFactor ?? ((token: string) => setupMyTwoFactor(token)),
      enableTwoFactor:
        services?.enableTwoFactor ??
        ((token: string, code: string) => enableMyTwoFactor(token, code)),
      disableTwoFactor:
        services?.disableTwoFactor ??
        ((token: string, payload: DisableTwoFactorRequest) => disableMyTwoFactor(token, payload)),
      exportAccountData:
        services?.exportAccountData ?? ((token: string) => exportMyAccountData(token)),
      deleteAccount:
        services?.deleteAccount ??
        ((token: string, payload: DeleteAccountRequest) => deleteMyAccount(token, payload)),
      listSessions: services?.listSessions ?? ((token: string) => fetchMySessions(token)),
      revokeSession:
        services?.revokeSession ??
        ((token: string, sessionId: string) => revokeMySession(token, sessionId)),
      listTokens: services?.listTokens ?? ((token: string) => fetchMyTokens(token)),
      createToken:
        services?.createToken ??
        ((token: string, payload: CreateApiTokenRequest) => createMyToken(token, payload)),
      revokeToken:
        services?.revokeToken ??
        ((token: string, tokenId: string) => revokeMyToken(token, tokenId)),
      listOrganizations:
        services?.listOrganizations ?? ((token: string) => fetchMyOrganizations(token)),
      createOrganization:
        services?.createOrganization ??
        ((token: string, payload: CreateOrganizationRequest) =>
          createMyOrganization(token, payload)),
      getOrganizationManage:
        services?.getOrganizationManage ??
        ((token: string, slug: string) => fetchOrganizationManage(token, slug)),
      updateOrganization:
        services?.updateOrganization ??
        ((token: string, slug: string, payload: UpdateOrganizationRequest) =>
          updateMyOrganization(token, slug, payload)),
      deleteOrganization:
        services?.deleteOrganization ??
        ((token: string, slug: string) => deleteMyOrganization(token, slug)),
      leaveOrganization:
        services?.leaveOrganization ??
        ((token: string, slug: string) => leaveMyOrganization(token, slug)),
      uploadOrganizationAvatar:
        services?.uploadOrganizationAvatar ??
        ((token: string, slug: string, file: File) =>
          uploadMyOrganizationAvatar(token, slug, file)),
      removeOrganizationAvatar:
        services?.removeOrganizationAvatar ??
        ((token: string, slug: string) => deleteMyOrganizationAvatar(token, slug)),
      addOrganizationMember:
        services?.addOrganizationMember ??
        ((token: string, slug: string, payload: AddOrganizationMemberRequest) =>
          addMyOrganizationMember(token, slug, payload)),
      updateOrganizationMember:
        services?.updateOrganizationMember ??
        ((
          token: string,
          slug: string,
          userId: string,
          payload: UpdateOrganizationMemberRequest,
        ) => updateMyOrganizationMember(token, slug, userId, payload)),
      removeOrganizationMember:
        services?.removeOrganizationMember ??
        ((token: string, slug: string, userId: string) =>
          removeMyOrganizationMember(token, slug, userId)),
      transferOrganizationOwnership:
        services?.transferOrganizationOwnership ??
        ((token: string, slug: string, targetUserId: string) =>
          transferMyOrganizationOwnership(token, slug, targetUserId)),
      listProjects: services?.listProjects ?? ((token: string) => fetchMyProjects(token)),
      createProject:
        services?.createProject ??
        ((token: string, payload: CreateProjectRequest) => createMyProject(token, payload)),
      getProjectById:
        services?.getProjectById ??
        ((token: string, id: string) => fetchProjectById(token, id)),
      updateProject:
        services?.updateProject ??
        ((token: string, id: string, payload: UpdateProjectRequest) =>
          updateMyProject(token, id, payload)),
      deleteProject:
        services?.deleteProject ??
        ((token: string, id: string) => deleteMyProject(token, id)),
      getProjectByRoute:
        services?.getProjectByRoute ??
        ((projectType: ProjectType, slug: string, token?: string | null) =>
          fetchProjectByRoute(projectType, slug, token)),
      listBedrockVersions:
        services?.listBedrockVersions ??
        (async () => {
          const res = await fetchBedrockVersions();
          return res.versions;
        }),
      listCategories:
        services?.listCategories ??
        ((projectType?: ProjectType) => fetchCategories(projectType)),
      lookupProjects:
        services?.lookupProjects ??
        ((query: string, excludeId?: string, token?: string | null) =>
          lookupDependencyProjects(query, excludeId, token)),
      followProject:
        services?.followProject ??
        ((token: string, id: string) => followMyProject(token, id)),
      unfollowProject:
        services?.unfollowProject ??
        ((token: string, id: string) => unfollowMyProject(token, id)),
      uploadProjectIcon:
        services?.uploadProjectIcon ??
        ((token: string, id: string, file: File) => uploadMyProjectIcon(token, id, file)),
      removeProjectIcon:
        services?.removeProjectIcon ??
        ((token: string, id: string) => deleteMyProjectIcon(token, id)),
      uploadProjectGalleryImage:
        services?.uploadProjectGalleryImage ??
        ((token: string, id: string, file: File, caption?: string) =>
          uploadMyProjectGalleryImage(token, id, file, caption)),
      deleteProjectGalleryImage:
        services?.deleteProjectGalleryImage ??
        ((token: string, id: string, imageId: string) =>
          deleteMyProjectGalleryImage(token, id, imageId)),
      uploadProjectVersion:
        services?.uploadProjectVersion ??
        ((token: string, id: string, payload: UploadProjectVersionInput) =>
          uploadMyProjectVersion(token, id, payload)),
      updateProjectVersion:
        services?.updateProjectVersion ??
        ((token: string, id: string, versionId: string, payload: UpdateProjectVersionRequest) =>
          updateMyProjectVersion(token, id, versionId, payload)),
      deleteProjectVersion:
        services?.deleteProjectVersion ??
        ((token: string, id: string, versionId: string) =>
          deleteMyProjectVersion(token, id, versionId)),
      submitProjectForReview:
        services?.submitProjectForReview ??
        ((token: string, id: string) => submitMyProjectForReview(token, id)),
      withdrawProjectSubmission:
        services?.withdrawProjectSubmission ??
        ((token: string, id: string) => withdrawMyProjectSubmission(token, id)),
      getModerationOverview:
        services?.getModerationOverview ?? ((token: string) => fetchModerationOverview(token)),
      listModerationProjects:
        services?.listModerationProjects ??
        ((token: string, query?: ModerationProjectsQueryInput) =>
          fetchModerationProjects(token, query)),
      getModerationProjectDetail:
        services?.getModerationProjectDetail ??
        ((token: string, id: string) => fetchModerationProjectDetail(token, id)),
      reviewModerationProject:
        services?.reviewModerationProject ??
        ((token: string, id: string, payload: ReviewProjectRequest) =>
          reviewModerationProject(token, id, payload)),
      updateModerationProject:
        services?.updateModerationProject ??
        ((token: string, id: string, payload: ModerationUpdateProjectRequest) =>
          updateModerationProject(token, id, payload)),
      deleteModerationProject:
        services?.deleteModerationProject ??
        ((token: string, id: string, payload: ModerationReasonRequest) =>
          deleteModerationProject(token, id, payload)),
      removeModerationProjectVersion:
        services?.removeModerationProjectVersion ??
        ((token: string, id: string, versionId: string, payload: ModerationReasonRequest) =>
          removeModerationProjectVersion(token, id, versionId, payload)),
      removeModerationProjectGalleryImage:
        services?.removeModerationProjectGalleryImage ??
        ((token: string, id: string, imageId: string, payload: ModerationReasonRequest) =>
          removeModerationProjectGalleryImage(token, id, imageId, payload)),
      createModerationCategory:
        services?.createModerationCategory ??
        ((token: string, payload: CreateCategoryRequest) =>
          createModerationCategory(token, payload)),
      updateModerationCategory:
        services?.updateModerationCategory ??
        ((token: string, slug: string, payload: UpdateCategoryRequest) =>
          updateModerationCategory(token, slug, payload)),
      deleteModerationCategory:
        services?.deleteModerationCategory ??
        ((token: string, slug: string) => deleteModerationCategory(token, slug)),
      listModerationUsers:
        services?.listModerationUsers ??
        ((token: string, query?: ModerationUsersQueryInput) =>
          fetchModerationUsers(token, query)),
      suspendModerationUser:
        services?.suspendModerationUser ??
        ((token: string, id: string, payload: SuspendUserRequest) =>
          suspendModerationUser(token, id, payload)),
      unsuspendModerationUser:
        services?.unsuspendModerationUser ??
        ((token: string, id: string) => unsuspendModerationUser(token, id)),
      updateModerationUserRole:
        services?.updateModerationUserRole ??
        ((token: string, id: string, payload: UpdateUserRoleRequest) =>
          updateModerationUserRole(token, id, payload)),
      listModerationLogs:
        services?.listModerationLogs ??
        ((token: string, query?: ModerationLogsQueryInput) => fetchModerationLogs(token, query)),
      getCreatorAnalytics:
        services?.getCreatorAnalytics ??
        ((token: string, days?: number, projectId?: string) =>
          fetchCreatorAnalytics(token, days, projectId)),
      getOrganizationAnalytics:
        services?.getOrganizationAnalytics ??
        ((token: string, slug: string, days?: number) =>
          fetchOrganizationAnalytics(token, slug, days)),
    }),
    [services],
  );

  const clearSession = useCallback(() => {
    bridge.setRefreshToken(null);
    accessTokenRef.current = null;
    setAccessToken(null);
    setExpiresAtMs(null);
    setUser(null);
    setStatus('unauthenticated');
  }, [bridge]);

  const applyTokens = useCallback(
    (tokens: AuthTokensResponse): UserProfile => {
      bridge.setRefreshToken(tokens.refresh_token);
      accessTokenRef.current = tokens.access_token;
      setAccessToken(tokens.access_token);
      setExpiresAtMs(Date.now() + Math.max(tokens.expires_in, 60) * 1000);
      setUser(tokens.user);
      setStatus('authenticated');
      return tokens.user;
    },
    [bridge],
  );

  const performRefresh = useCallback(async (): Promise<string> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const job = (async () => {
      const rt = bridge.getRefreshToken();
      if (!rt) {
        clearSession();
        throw new ApiRequestError(401, 'no_refresh_token', 'Session expired. Please sign in.');
      }
      try {
        const tokens = await svc.refresh(rt);
        applyTokens(tokens);
        return tokens.access_token;
      } catch (err) {
        clearSession();
        throw err;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = job;
    return job;
  }, [applyTokens, bridge, clearSession, svc]);

  useEffect(() => {
    let cancelled = false;
    const rt = bridge.getRefreshToken();
    if (!rt) {
      setStatus('unauthenticated');
      return;
    }

    performRefresh().catch(() => {
      if (!cancelled) {
        setStatus('unauthenticated');
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!expiresAtMs || status !== 'authenticated') return;
    const delayMs = Math.max(expiresAtMs - Date.now() - 45_000, 5_000);
    const timer = window.setTimeout(() => {
      void performRefresh().catch(() => {
        // Session cleanup handled inside performRefresh
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [expiresAtMs, performRefresh, status]);

  const withAutoRefresh = useCallback(
    async <T,>(operation: (token: string) => Promise<T>): Promise<T> => {
      let token = accessTokenRef.current;
      if (!token) {
        token = await performRefresh();
      }
      try {
        return await operation(token);
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 401) {
          const freshToken = await performRefresh();
          return operation(freshToken);
        }
        throw err;
      }
    },
    [performRefresh],
  );

  const resolveAuthStep = useCallback(
    (step: AuthStepResponse): LoginStepResult => {
      if (step.step === 'two_factor_required') {
        return { step: 'two_factor_required', challengeToken: step.challenge_token };
      }
      const authedUser = applyTokens(step);
      return { step: 'authenticated', user: authedUser };
    },
    [applyTokens],
  );

  const login = useCallback(
    async (payload: LoginRequest) => {
      const res = await svc.login(payload);
      return resolveAuthStep(res);
    },
    [resolveAuthStep, svc],
  );

  const register = useCallback(
    async (payload: RegisterRequest) => {
      const tokens = await svc.register(payload);
      return applyTokens(tokens);
    },
    [applyTokens, svc],
  );

  const verifyTwoFactor = useCallback(
    async (challengeToken: string, code: string) => {
      const tokens = await svc.verifyTwoFactor(challengeToken, code);
      return applyTokens(tokens);
    },
    [applyTokens, svc],
  );

  const startOAuth = useCallback(
    async (provider: OAuthProvider, redirectUri?: string, clientRedirect?: string) => {
      const resolvedRedirect =
        redirectUri === ''
          ? undefined
          : (redirectUri ??
            (typeof window !== 'undefined'
              ? `${window.location.origin}/auth/callback/${provider}`
              : undefined));
      return svc.startOAuth(provider, resolvedRedirect, clientRedirect);
    },
    [svc],
  );

  const completeOAuth = useCallback(
    async (provider: OAuthProvider, code: string, state: string, redirectUri?: string) => {
      const resolvedRedirect =
        redirectUri === ''
          ? undefined
          : (redirectUri ??
            (typeof window !== 'undefined'
              ? `${window.location.origin}/auth/callback/${provider}`
              : undefined));
      const res = await svc.exchangeOAuth(provider, code, state, resolvedRedirect);
      return resolveAuthStep(res);
    },
    [resolveAuthStep, svc],
  );

  const logout = useCallback(
    async (logoutAll = false) => {
      const rt = bridge.getRefreshToken();
      const at = accessTokenRef.current;
      try {
        await svc.logout({ refreshToken: rt, accessToken: at, logoutAll });
      } finally {
        clearSession();
      }
    },
    [bridge, clearSession, svc],
  );

  const cancelTwoFactor = useCallback(
    async (challengeToken?: string | null) => {
      try {
        if (challengeToken) {
          await svc.cancelTwoFactor(challengeToken);
        }
      } finally {
        await logout(false);
      }
    },
    [logout, svc],
  );

  const refreshProfile = useCallback(async () => {
    const profile = await withAutoRefresh((token) => svc.fetchMe(token));
    setUser(profile);
    return profile;
  }, [svc, withAutoRefresh]);

  const updateProfile = useCallback(
    async (payload: UpdateProfileRequest) => {
      const updated = await withAutoRefresh((token) => svc.updateMe(token, payload));
      setUser(updated);
      return updated;
    },
    [svc, withAutoRefresh],
  );

  const uploadAvatar = useCallback(
    async (file: File) => {
      const updated = await withAutoRefresh((token) => svc.uploadAvatar(token, file));
      setUser(updated);
      return updated;
    },
    [svc, withAutoRefresh],
  );

  const removeAvatar = useCallback(async () => {
    const updated = await withAutoRefresh((token) => svc.deleteAvatar(token));
    setUser(updated);
    return updated;
  }, [svc, withAutoRefresh]);

  const changeEmail = useCallback(
    async (payload: ChangeEmailRequest) => {
      const updated = await withAutoRefresh((token) => svc.changeEmail(token, payload));
      setUser(updated);
      return updated;
    },
    [svc, withAutoRefresh],
  );

  const changePassword = useCallback(
    async (payload: ChangePasswordRequest) => {
      const updated = await withAutoRefresh((token) => svc.changePassword(token, payload));
      setUser(updated);
      return updated;
    },
    [svc, withAutoRefresh],
  );

  const setupTwoFactor = useCallback(
    () => withAutoRefresh((token) => svc.setupTwoFactor(token)),
    [svc, withAutoRefresh],
  );

  const enableTwoFactor = useCallback(
    async (code: string) => {
      const res = await withAutoRefresh((token) => svc.enableTwoFactor(token, code));
      setUser(res.user);
      return res;
    },
    [svc, withAutoRefresh],
  );

  const disableTwoFactor = useCallback(
    async (payload: DisableTwoFactorRequest) => {
      const updated = await withAutoRefresh((token) => svc.disableTwoFactor(token, payload));
      setUser(updated);
      return updated;
    },
    [svc, withAutoRefresh],
  );

  const exportAccountData = useCallback(
    () => withAutoRefresh((token) => svc.exportAccountData(token)),
    [svc, withAutoRefresh],
  );

  const deleteAccount = useCallback(
    async (payload: DeleteAccountRequest) => {
      await withAutoRefresh((token) => svc.deleteAccount(token, payload));
      clearSession();
    },
    [clearSession, svc, withAutoRefresh],
  );

  const listSessions = useCallback(
    () => withAutoRefresh((token) => svc.listSessions(token)),
    [svc, withAutoRefresh],
  );

  const revokeSession = useCallback(
    (sessionId: string) => withAutoRefresh((token) => svc.revokeSession(token, sessionId)),
    [svc, withAutoRefresh],
  );

  const listTokens = useCallback(
    () => withAutoRefresh((token) => svc.listTokens(token)),
    [svc, withAutoRefresh],
  );

  const createToken = useCallback(
    (payload: CreateApiTokenRequest) =>
      withAutoRefresh((token) => svc.createToken(token, payload)),
    [svc, withAutoRefresh],
  );

  const revokeToken = useCallback(
    (tokenId: string) => withAutoRefresh((token) => svc.revokeToken(token, tokenId)),
    [svc, withAutoRefresh],
  );

  const listOrganizations = useCallback(
    () => withAutoRefresh((token) => svc.listOrganizations(token)),
    [svc, withAutoRefresh],
  );

  const createOrganization = useCallback(
    (payload: CreateOrganizationRequest) =>
      withAutoRefresh((token) => svc.createOrganization(token, payload)),
    [svc, withAutoRefresh],
  );

  const getOrganizationManage = useCallback(
    (slug: string) => withAutoRefresh((token) => svc.getOrganizationManage(token, slug)),
    [svc, withAutoRefresh],
  );

  const updateOrganization = useCallback(
    (slug: string, payload: UpdateOrganizationRequest) =>
      withAutoRefresh((token) => svc.updateOrganization(token, slug, payload)),
    [svc, withAutoRefresh],
  );

  const deleteOrganization = useCallback(
    (slug: string) => withAutoRefresh((token) => svc.deleteOrganization(token, slug)),
    [svc, withAutoRefresh],
  );

  const leaveOrganization = useCallback(
    (slug: string) => withAutoRefresh((token) => svc.leaveOrganization(token, slug)),
    [svc, withAutoRefresh],
  );

  const uploadOrganizationAvatar = useCallback(
    (slug: string, file: File) =>
      withAutoRefresh((token) => svc.uploadOrganizationAvatar(token, slug, file)),
    [svc, withAutoRefresh],
  );

  const removeOrganizationAvatar = useCallback(
    (slug: string) => withAutoRefresh((token) => svc.removeOrganizationAvatar(token, slug)),
    [svc, withAutoRefresh],
  );

  const addOrganizationMember = useCallback(
    (slug: string, payload: AddOrganizationMemberRequest) =>
      withAutoRefresh((token) => svc.addOrganizationMember(token, slug, payload)),
    [svc, withAutoRefresh],
  );

  const updateOrganizationMember = useCallback(
    (slug: string, userId: string, payload: UpdateOrganizationMemberRequest) =>
      withAutoRefresh((token) => svc.updateOrganizationMember(token, slug, userId, payload)),
    [svc, withAutoRefresh],
  );

  const removeOrganizationMember = useCallback(
    (slug: string, userId: string) =>
      withAutoRefresh((token) => svc.removeOrganizationMember(token, slug, userId)),
    [svc, withAutoRefresh],
  );

  const transferOrganizationOwnership = useCallback(
    (slug: string, targetUserId: string) =>
      withAutoRefresh((token) => svc.transferOrganizationOwnership(token, slug, targetUserId)),
    [svc, withAutoRefresh],
  );

  const listProjects = useCallback(
    () => withAutoRefresh((token) => svc.listProjects(token)),
    [svc, withAutoRefresh],
  );

  const createProject = useCallback(
    (payload: CreateProjectRequest) =>
      withAutoRefresh((token) => svc.createProject(token, payload)),
    [svc, withAutoRefresh],
  );

  const getProjectById = useCallback(
    (id: string) => withAutoRefresh((token) => svc.getProjectById(token, id)),
    [svc, withAutoRefresh],
  );

  const updateProject = useCallback(
    (id: string, payload: UpdateProjectRequest) =>
      withAutoRefresh((token) => svc.updateProject(token, id, payload)),
    [svc, withAutoRefresh],
  );

  const deleteProject = useCallback(
    (id: string) => withAutoRefresh((token) => svc.deleteProject(token, id)),
    [svc, withAutoRefresh],
  );

  const getProjectByRoute = useCallback(
    async (projectType: ProjectType, slug: string) => {
      if (accessTokenRef.current) {
        return withAutoRefresh((token) => svc.getProjectByRoute(projectType, slug, token));
      }
      if (bridge.getRefreshToken()) {
        try {
          return await withAutoRefresh((token) => svc.getProjectByRoute(projectType, slug, token));
        } catch {
          return svc.getProjectByRoute(projectType, slug, null);
        }
      }
      return svc.getProjectByRoute(projectType, slug, null);
    },
    [bridge, svc, withAutoRefresh],
  );

  const listBedrockVersions = useCallback(() => svc.listBedrockVersions(), [svc]);

  const listCategories = useCallback(
    (projectType?: ProjectType) => svc.listCategories(projectType),
    [svc],
  );

  const followProject = useCallback(
    (id: string) => withAutoRefresh((token) => svc.followProject(token, id)),
    [svc, withAutoRefresh],
  );

  const unfollowProject = useCallback(
    (id: string) => withAutoRefresh((token) => svc.unfollowProject(token, id)),
    [svc, withAutoRefresh],
  );

  const lookupProjects = useCallback(
    async (query: string, excludeId?: string) => {
      if (accessTokenRef.current || bridge.getRefreshToken()) {
        try {
          return await withAutoRefresh((token) => svc.lookupProjects(query, excludeId, token));
        } catch {
          return svc.lookupProjects(query, excludeId, null);
        }
      }
      return svc.lookupProjects(query, excludeId, null);
    },
    [bridge, svc, withAutoRefresh],
  );

  const uploadProjectIcon = useCallback(
    (id: string, file: File) =>
      withAutoRefresh((token) => svc.uploadProjectIcon(token, id, file)),
    [svc, withAutoRefresh],
  );

  const removeProjectIcon = useCallback(
    (id: string) => withAutoRefresh((token) => svc.removeProjectIcon(token, id)),
    [svc, withAutoRefresh],
  );

  const uploadProjectGalleryImage = useCallback(
    (id: string, file: File, caption?: string) =>
      withAutoRefresh((token) => svc.uploadProjectGalleryImage(token, id, file, caption)),
    [svc, withAutoRefresh],
  );

  const deleteProjectGalleryImage = useCallback(
    (id: string, imageId: string) =>
      withAutoRefresh((token) => svc.deleteProjectGalleryImage(token, id, imageId)),
    [svc, withAutoRefresh],
  );

  const uploadProjectVersion = useCallback(
    (id: string, payload: UploadProjectVersionInput) =>
      withAutoRefresh((token) => svc.uploadProjectVersion(token, id, payload)),
    [svc, withAutoRefresh],
  );

  const updateProjectVersion = useCallback(
    (id: string, versionId: string, payload: UpdateProjectVersionRequest) =>
      withAutoRefresh((token) => svc.updateProjectVersion(token, id, versionId, payload)),
    [svc, withAutoRefresh],
  );

  const deleteProjectVersion = useCallback(
    (id: string, versionId: string) =>
      withAutoRefresh((token) => svc.deleteProjectVersion(token, id, versionId)),
    [svc, withAutoRefresh],
  );

  const submitProjectForReview = useCallback(
    (id: string) => withAutoRefresh((token) => svc.submitProjectForReview(token, id)),
    [svc, withAutoRefresh],
  );

  const withdrawProjectSubmission = useCallback(
    (id: string) => withAutoRefresh((token) => svc.withdrawProjectSubmission(token, id)),
    [svc, withAutoRefresh],
  );

  const getModerationOverview = useCallback(
    () => withAutoRefresh((token) => svc.getModerationOverview(token)),
    [svc, withAutoRefresh],
  );

  const listModerationProjects = useCallback(
    (query?: ModerationProjectsQueryInput) =>
      withAutoRefresh((token) => svc.listModerationProjects(token, query)),
    [svc, withAutoRefresh],
  );

  const getModerationProjectDetail = useCallback(
    (id: string) => withAutoRefresh((token) => svc.getModerationProjectDetail(token, id)),
    [svc, withAutoRefresh],
  );

  const reviewModerationProjectMethod = useCallback(
    (id: string, payload: ReviewProjectRequest) =>
      withAutoRefresh((token) => svc.reviewModerationProject(token, id, payload)),
    [svc, withAutoRefresh],
  );

  const updateModerationProjectMethod = useCallback(
    (id: string, payload: ModerationUpdateProjectRequest) =>
      withAutoRefresh((token) => svc.updateModerationProject(token, id, payload)),
    [svc, withAutoRefresh],
  );

  const deleteModerationProjectMethod = useCallback(
    (id: string, payload: ModerationReasonRequest) =>
      withAutoRefresh((token) => svc.deleteModerationProject(token, id, payload)),
    [svc, withAutoRefresh],
  );

  const removeModerationProjectVersionMethod = useCallback(
    (id: string, versionId: string, payload: ModerationReasonRequest) =>
      withAutoRefresh((token) => svc.removeModerationProjectVersion(token, id, versionId, payload)),
    [svc, withAutoRefresh],
  );

  const removeModerationProjectGalleryImageMethod = useCallback(
    (id: string, imageId: string, payload: ModerationReasonRequest) =>
      withAutoRefresh((token) =>
        svc.removeModerationProjectGalleryImage(token, id, imageId, payload),
      ),
    [svc, withAutoRefresh],
  );

  const createModerationCategoryMethod = useCallback(
    (payload: CreateCategoryRequest) =>
      withAutoRefresh((token) => svc.createModerationCategory(token, payload)),
    [svc, withAutoRefresh],
  );

  const updateModerationCategoryMethod = useCallback(
    (slug: string, payload: UpdateCategoryRequest) =>
      withAutoRefresh((token) => svc.updateModerationCategory(token, slug, payload)),
    [svc, withAutoRefresh],
  );

  const deleteModerationCategoryMethod = useCallback(
    (slug: string) => withAutoRefresh((token) => svc.deleteModerationCategory(token, slug)),
    [svc, withAutoRefresh],
  );

  const listModerationUsers = useCallback(
    (query?: ModerationUsersQueryInput) =>
      withAutoRefresh((token) => svc.listModerationUsers(token, query)),
    [svc, withAutoRefresh],
  );

  const suspendModerationUserMethod = useCallback(
    (id: string, payload: SuspendUserRequest) =>
      withAutoRefresh((token) => svc.suspendModerationUser(token, id, payload)),
    [svc, withAutoRefresh],
  );

  const unsuspendModerationUserMethod = useCallback(
    (id: string) => withAutoRefresh((token) => svc.unsuspendModerationUser(token, id)),
    [svc, withAutoRefresh],
  );

  const updateModerationUserRoleMethod = useCallback(
    (id: string, payload: UpdateUserRoleRequest) =>
      withAutoRefresh((token) => svc.updateModerationUserRole(token, id, payload)),
    [svc, withAutoRefresh],
  );

  const listModerationLogs = useCallback(
    (query?: ModerationLogsQueryInput) =>
      withAutoRefresh((token) => svc.listModerationLogs(token, query)),
    [svc, withAutoRefresh],
  );

  const getCreatorAnalytics = useCallback(
    (days?: number, projectId?: string) =>
      withAutoRefresh((token) => svc.getCreatorAnalytics(token, days, projectId)),
    [svc, withAutoRefresh],
  );

  const getOrganizationAnalytics = useCallback(
    (slug: string, days?: number) =>
      withAutoRefresh((token) => svc.getOrganizationAnalytics(token, slug, days)),
    [svc, withAutoRefresh],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      accessToken,
      login,
      register,
      verifyTwoFactor,
      cancelTwoFactor,
      startOAuth,
      completeOAuth,
      logout,
      refreshProfile,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      changeEmail,
      changePassword,
      setupTwoFactor,
      enableTwoFactor,
      disableTwoFactor,
      exportAccountData,
      deleteAccount,
      listSessions,
      revokeSession,
      listTokens,
      createToken,
      revokeToken,
      listOrganizations,
      createOrganization,
      getOrganizationManage,
      updateOrganization,
      deleteOrganization,
      leaveOrganization,
      uploadOrganizationAvatar,
      removeOrganizationAvatar,
      addOrganizationMember,
      updateOrganizationMember,
      removeOrganizationMember,
      transferOrganizationOwnership,
      listProjects,
      createProject,
      getProjectById,
      updateProject,
      deleteProject,
      getProjectByRoute,
      listBedrockVersions,
      listCategories,
      lookupProjects,
      followProject,
      unfollowProject,
      uploadProjectIcon,
      removeProjectIcon,
      uploadProjectGalleryImage,
      deleteProjectGalleryImage,
      uploadProjectVersion,
      updateProjectVersion,
      deleteProjectVersion,
      submitProjectForReview,
      withdrawProjectSubmission,
      getModerationOverview,
      listModerationProjects,
      getModerationProjectDetail,
      reviewModerationProject: reviewModerationProjectMethod,
      updateModerationProject: updateModerationProjectMethod,
      deleteModerationProject: deleteModerationProjectMethod,
      removeModerationProjectVersion: removeModerationProjectVersionMethod,
      removeModerationProjectGalleryImage: removeModerationProjectGalleryImageMethod,
      createModerationCategory: createModerationCategoryMethod,
      updateModerationCategory: updateModerationCategoryMethod,
      deleteModerationCategory: deleteModerationCategoryMethod,
      listModerationUsers,
      suspendModerationUser: suspendModerationUserMethod,
      unsuspendModerationUser: unsuspendModerationUserMethod,
      updateModerationUserRole: updateModerationUserRoleMethod,
      listModerationLogs,
      getCreatorAnalytics,
      getOrganizationAnalytics,
      withAutoRefresh,
    }),
    [
      accessToken,
      cancelTwoFactor,
      changeEmail,
      changePassword,
      completeOAuth,
      createModerationCategoryMethod,
      createOrganization,
      createProject,
      createToken,
      deleteAccount,
      deleteModerationCategoryMethod,
      deleteModerationProjectMethod,
      deleteProject,
      disableTwoFactor,
      enableTwoFactor,
      exportAccountData,
      getCreatorAnalytics,
      getModerationOverview,
      getModerationProjectDetail,
      getOrganizationAnalytics,
      getProjectById,
      getProjectByRoute,
      listBedrockVersions,
      listCategories,
      listModerationLogs,
      listModerationProjects,
      listModerationUsers,
      lookupProjects,
      followProject,
      unfollowProject,
      uploadProjectIcon,
      removeProjectIcon,
      uploadProjectGalleryImage,
      deleteProjectGalleryImage,
      uploadProjectVersion,
      updateProjectVersion,
      deleteProjectVersion,
      submitProjectForReview,
      withdrawProjectSubmission,
      listOrganizations,
      getOrganizationManage,
      deleteOrganization,
      leaveOrganization,
      uploadOrganizationAvatar,
      removeOrganizationAvatar,
      addOrganizationMember,
      updateOrganizationMember,
      removeOrganizationMember,
      transferOrganizationOwnership,
      listProjects,
      listSessions,
      listTokens,
      login,
      logout,
      refreshProfile,
      register,
      removeAvatar,
      removeModerationProjectGalleryImageMethod,
      removeModerationProjectVersionMethod,
      reviewModerationProjectMethod,
      revokeSession,
      revokeToken,
      setupTwoFactor,
      startOAuth,
      status,
      suspendModerationUserMethod,
      unsuspendModerationUserMethod,
      updateModerationCategoryMethod,
      updateModerationProjectMethod,
      updateModerationUserRoleMethod,
      updateOrganization,
      updateProfile,
      updateProject,
      uploadAvatar,
      user,
      verifyTwoFactor,
      withAutoRefresh,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
