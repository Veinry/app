import { AuthProvider, type AuthServiceOverrides } from './auth/AuthContext';
import type { HealthResponse, OAuthProviderInfo, PublicUserProfile } from './api/client';
import { AppShell } from './components/AppShell';
import { RequireAuth } from './components/RequireAuth';
import { SystemHealthPanel } from './components/SystemHealthPanel';
import { getDiscoverCategory } from './constants/discover';
import { DashboardPage, type DashboardSection } from './pages/DashboardPage';
import { DownloadPage } from './pages/DownloadPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { OAuthCallbackPage } from './pages/OAuthCallbackPage';
import { SettingsPage, type SettingsSection } from './pages/SettingsPage';
import { ToolingPage } from './pages/ToolingPage';
import { UserProfilePage } from './pages/UserProfilePage';
import { PlatformProvider } from './platform/context';
import type { PlatformBridge } from './platform/types';
import { Link, RouterProvider, useRouter } from './router/Router';

export interface AppProps {
  bridge?: PlatformBridge;
  initialPath?: string;
  healthFetcher?: () => Promise<HealthResponse>;
  publicUserFetcher?: (username: string) => Promise<PublicUserProfile>;
  authServices?: AuthServiceOverrides;
  providersLoader?: () => Promise<OAuthProviderInfo[]>;
  onOAuthNavigate?: (authorizeUrl: string) => void;
}

function NotFoundView({ pathname }: { pathname: string }) {
  return (
    <section className="mc-panel p-6">
      <span className="mc-slot px-2.5 py-1 font-mono text-[10px] font-bold text-status-err uppercase">
        404 • Not Found
      </span>
      <h1 className="mt-3 text-lg font-black text-main">Page Not Found</h1>
      <p className="mt-2 text-sm text-muted">
        No Veinry route matches <code className="text-main">{pathname}</code>.
      </p>
      <Link
        to="/"
        className="mc-btn-accent mt-4 px-4 py-2 text-xs font-extrabold uppercase"
      >
        Back to Home
      </Link>
    </section>
  );
}

function resolveSettingsSection(pathname: string): SettingsSection | null {
  if (pathname === '/settings' || pathname === '/settings/' || pathname === '/settings/profile') {
    return 'profile';
  }
  if (pathname === '/settings/security') return 'security';
  if (pathname === '/settings/sessions') return 'sessions';
  if (pathname === '/settings/tokens') return 'tokens';
  return null;
}

function resolveDashboardSection(pathname: string): DashboardSection | null {
  if (pathname === '/dashboard' || pathname === '/dashboard/') return 'overview';
  if (pathname === '/dashboard/projects') return 'projects';
  if (pathname === '/dashboard/organizations') return 'organizations';
  if (pathname === '/dashboard/analytics') return 'analytics';
  if (pathname === '/dashboard/revenue') return 'revenue';
  return null;
}

function AppRoutes({
  healthFetcher,
  publicUserFetcher,
  providersLoader,
  onOAuthNavigate,
}: {
  healthFetcher?: () => Promise<HealthResponse>;
  publicUserFetcher?: (username: string) => Promise<PublicUserProfile>;
  providersLoader?: () => Promise<OAuthProviderInfo[]>;
  onOAuthNavigate?: (authorizeUrl: string) => void;
}) {
  const { pathname, searchParams, fullPath } = useRouter();

  if (pathname.startsWith('/auth/callback/')) {
    const providerSlug = pathname.slice('/auth/callback/'.length).split('/')[0] ?? '';
    return <OAuthCallbackPage providerSlug={providerSlug} />;
  }

  if (pathname === '/login') {
    return (
      <LoginPage
        providersLoader={providersLoader}
        onOAuthNavigate={onOAuthNavigate}
      />
    );
  }

  if (pathname === '/user/' || pathname === '/user') {
    return <NotFoundView pathname={fullPath} />;
  }

  if (pathname.startsWith('/user/')) {
    const rawUsername = pathname.slice('/user/'.length);
    if (!rawUsername || rawUsername.includes('/')) {
      return <NotFoundView pathname={fullPath} />;
    }
    return (
      <UserProfilePage
        username={decodeURIComponent(rawUsername)}
        publicUserFetcher={publicUserFetcher}
      />
    );
  }

  if (pathname === '/settings' || pathname.startsWith('/settings/')) {
    const section = resolveSettingsSection(pathname);
    if (!section) {
      return <NotFoundView pathname={fullPath} />;
    }
    return (
      <RequireAuth>
        <SettingsPage section={section} />
      </RequireAuth>
    );
  }

  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    const section = resolveDashboardSection(pathname);
    if (!section) {
      return <NotFoundView pathname={fullPath} />;
    }
    return (
      <RequireAuth>
        <DashboardPage section={section} />
      </RequireAuth>
    );
  }

  if (pathname === '/download') {
    return <DownloadPage />;
  }

  if (pathname === '/tooling') {
    return <ToolingPage />;
  }

  if (pathname === '/status') {
    return <SystemHealthPanel fetcher={healthFetcher} />;
  }

  if (pathname.startsWith('/discover/')) {
    const slug = pathname.slice('/discover/'.length);
    const category = slug.includes('/') ? undefined : getDiscoverCategory(slug);
    if (!category) {
      return <NotFoundView pathname={fullPath} />;
    }

    const searchQuery = searchParams.get('q');
    return (
      <section className="mc-panel p-6">
        <div className="flex items-center gap-2">
          <span className="mc-slot px-2.5 py-1 font-mono text-[10px] font-bold text-accent uppercase">
            {category.label}
          </span>
          <span className="mc-slot px-2 py-1 font-mono text-[10px] text-logo-secondary">
            {category.ext}
          </span>
        </div>
        <h1 className="mt-3 text-xl font-black text-main">Discover {category.label} (Slice #3)</h1>
        <p className="mt-2 text-sm text-muted">
          {searchQuery ? (
            <>
              Query <code className="text-main">&quot;{searchQuery}&quot;</code> in{' '}
              <code className="text-main">{category.label}</code> will run against{' '}
            </>
          ) : (
            <>Full-text PostgreSQL search (</>
          )}
          <code className="text-main">tsvector + pg_trgm</code>
          {searchQuery ? '' : ')'} and verified <code className="text-main">.mcaddon / .mcpack</code>{' '}
          downloads from <code className="text-logo-secondary">cdn.veinry.com</code> will land in
          the next vertical slice.
        </p>
      </section>
    );
  }

  if (pathname === '/profiles') {
    return (
      <section className="mc-panel p-6">
        <span className="mc-slot px-2.5 py-1 font-mono text-[10px] font-bold text-logo-secondary uppercase">
          Desktop Launcher
        </span>
        <h1 className="mt-3 text-xl font-black text-main">Bedrock Profiles</h1>
        <p className="mt-2 text-sm text-muted">
          Isolated profile management and Microsoft/Xbox game launching powered by Tauri v2 Rust
          runtime.
        </p>
      </section>
    );
  }

  if (pathname !== '/') {
    return <NotFoundView pathname={fullPath} />;
  }

  return <HomePage healthFetcher={healthFetcher} />;
}

export function App({
  bridge,
  initialPath,
  healthFetcher,
  publicUserFetcher,
  authServices,
  providersLoader,
  onOAuthNavigate,
}: AppProps) {
  return (
    <PlatformProvider bridge={bridge}>
      <RouterProvider initialPath={initialPath}>
        <AuthProvider services={authServices}>
          <AppShell>
            <AppRoutes
              healthFetcher={healthFetcher}
              publicUserFetcher={publicUserFetcher}
              providersLoader={providersLoader}
              onOAuthNavigate={onOAuthNavigate}
            />
          </AppShell>
        </AuthProvider>
      </RouterProvider>
    </PlatformProvider>
  );
}

export default App;
