import { AuthProvider, type AuthServiceOverrides } from './auth/AuthContext';
import type { HealthResponse, OAuthProviderInfo } from './api/client';
import { AppShell } from './components/AppShell';
import { RequireAuth } from './components/RequireAuth';
import { SystemHealthPanel } from './components/SystemHealthPanel';
import { getDiscoverCategory } from './constants/discover';
import { DownloadPage } from './pages/DownloadPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { OAuthCallbackPage } from './pages/OAuthCallbackPage';
import { ProfilePage } from './pages/ProfilePage';
import { ToolingPage } from './pages/ToolingPage';
import { PlatformProvider } from './platform/context';
import type { PlatformBridge } from './platform/types';
import { Link, RouterProvider, useRouter } from './router/Router';

export interface AppProps {
  bridge?: PlatformBridge;
  initialPath?: string;
  healthFetcher?: () => Promise<HealthResponse>;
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

function AppRoutes({
  healthFetcher,
  providersLoader,
  onOAuthNavigate,
}: {
  healthFetcher?: () => Promise<HealthResponse>;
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

  if (pathname === '/profile') {
    return (
      <RequireAuth>
        <ProfilePage />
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
