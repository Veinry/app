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
  exchangeOAuthCode,
  fetchMyProfile,
  loginWithPassword,
  logoutSession,
  refreshSessionTokens,
  registerWithPassword,
  startOAuthFlow,
  updateMyProfile,
  type AuthTokensResponse,
  type LoginRequest,
  type OAuthProvider,
  type OAuthStartResponse,
  type RegisterRequest,
  type UpdateProfileRequest,
  type UserProfile,
} from '../api/client';
import { usePlatform } from '../platform/context';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  accessToken: string | null;
  login: (payload: LoginRequest) => Promise<UserProfile>;
  register: (payload: RegisterRequest) => Promise<UserProfile>;
  startOAuth: (provider: OAuthProvider, redirectUri?: string) => Promise<OAuthStartResponse>;
  completeOAuth: (
    provider: OAuthProvider,
    code: string,
    state: string,
    redirectUri?: string,
  ) => Promise<UserProfile>;
  logout: (logoutAll?: boolean) => Promise<void>;
  refreshProfile: () => Promise<UserProfile>;
  updateProfile: (payload: UpdateProfileRequest) => Promise<UserProfile>;
  withAutoRefresh: <T>(operation: (token: string) => Promise<T>) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthServiceOverrides {
  login?: (payload: LoginRequest) => Promise<AuthTokensResponse>;
  register?: (payload: RegisterRequest) => Promise<AuthTokensResponse>;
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
  ) => Promise<AuthTokensResponse>;
  fetchMe?: (accessToken: string) => Promise<UserProfile>;
  updateMe?: (accessToken: string, payload: UpdateProfileRequest) => Promise<UserProfile>;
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

  // Restore session seamlessly on page reload using persisted refresh_token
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
    // Only run once on mount to restore initial session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Proactive background JWT refresh 45s before expiration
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

  const login = useCallback(
    async (payload: LoginRequest) => {
      const tokens = await svc.login(payload);
      return applyTokens(tokens);
    },
    [applyTokens, svc],
  );

  const register = useCallback(
    async (payload: RegisterRequest) => {
      const tokens = await svc.register(payload);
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
      const tokens = await svc.exchangeOAuth(provider, code, state, resolvedRedirect);
      return applyTokens(tokens);
    },
    [applyTokens, svc],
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

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      accessToken,
      login,
      register,
      startOAuth,
      completeOAuth,
      logout,
      refreshProfile,
      updateProfile,
      withAutoRefresh,
    }),
    [
      accessToken,
      completeOAuth,
      login,
      logout,
      refreshProfile,
      register,
      startOAuth,
      status,
      updateProfile,
      user,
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
