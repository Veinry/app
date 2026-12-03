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
  cancelTwoFactorChallenge,
  changeMyEmail,
  changeMyPassword,
  createMyToken,
  deleteMyAccount,
  deleteMyAvatar,
  disableMyTwoFactor,
  enableMyTwoFactor,
  exchangeOAuthCode,
  exportMyAccountData,
  fetchMyProfile,
  fetchMySessions,
  fetchMyTokens,
  loginWithPassword,
  logoutSession,
  refreshSessionTokens,
  registerWithPassword,
  revokeMySession,
  revokeMyToken,
  setupMyTwoFactor,
  startOAuthFlow,
  updateMyProfile,
  uploadMyAvatar,
  verifyTwoFactorChallenge,
  type AccountDataExport,
  type ApiTokenInfo,
  type AuthStepResponse,
  type AuthTokensResponse,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type CreateApiTokenRequest,
  type CreateApiTokenResponse,
  type DeleteAccountRequest,
  type DisableTwoFactorRequest,
  type LoginRequest,
  type OAuthProvider,
  type OAuthStartResponse,
  type RegisterRequest,
  type TwoFactorEnableResponse,
  type TwoFactorSetupResponse,
  type UpdateProfileRequest,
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
  startOAuth: (provider: OAuthProvider, redirectUri?: string) => Promise<OAuthStartResponse>;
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
  startOAuth?: (provider: OAuthProvider, redirectUri?: string) => Promise<OAuthStartResponse>;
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
        ((provider: OAuthProvider, redirectUri?: string) => startOAuthFlow(provider, redirectUri)),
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
    async (provider: OAuthProvider, redirectUri?: string) => {
      const resolvedRedirect =
        redirectUri ??
        (typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback/${provider}`
          : undefined);
      return svc.startOAuth(provider, resolvedRedirect);
    },
    [svc],
  );

  const completeOAuth = useCallback(
    async (provider: OAuthProvider, code: string, state: string, redirectUri?: string) => {
      const resolvedRedirect =
        redirectUri ??
        (typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback/${provider}`
          : undefined);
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
      withAutoRefresh,
    }),
    [
      accessToken,
      cancelTwoFactor,
      changeEmail,
      changePassword,
      completeOAuth,
      createToken,
      deleteAccount,
      disableTwoFactor,
      enableTwoFactor,
      exportAccountData,
      listSessions,
      listTokens,
      login,
      logout,
      refreshProfile,
      register,
      removeAvatar,
      revokeSession,
      revokeToken,
      setupTwoFactor,
      startOAuth,
      status,
      updateProfile,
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
