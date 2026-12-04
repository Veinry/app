import { AuthProvider, type AuthServiceOverrides } from './auth/AuthContext';
import type {
  DiscoverQueryInput,
  DiscoverResponse,
  HealthResponse,
  OAuthProviderInfo,
  ProjectDetail,
  ProjectType,
  PublicOrganizationProfile,
  PublicUserProfile,
} from './api/client';
import { AppShell } from './components/AppShell';
import { RequireAuth } from './components/RequireAuth';
import { RequireModerator } from './components/RequireModerator';
import { SystemHealthPanel } from './components/SystemHealthPanel';
import { getDiscoverCategory, isValidDiscoverType } from './constants/discover';
import { DashboardPage, type DashboardSection } from './pages/DashboardPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { DownloadPage } from './pages/DownloadPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { ModerationPage, type ModerationSection } from './pages/ModerationPage';
import { OAuthCallbackPage } from './pages/OAuthCallbackPage';
import {
  OrganizationPublicPage,
  OrganizationSettingsPage,
  type OrganizationSettingsSection,
} from './pages/OrganizationProfilePage';
import { ProjectPage } from './pages/ProjectPage';
import { ProjectSettingsPage, type ProjectSettingsSection } from './pages/ProjectSettingsPage';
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
  publicOrgFetcher?: (slug: string) => Promise<PublicOrganizationProfile>;
  projectRouteFetcher?: (projectType: ProjectType, slug: string) => Promise<ProjectDetail>;
  discoverFetcher?: (projectType: ProjectType, query: DiscoverQueryInput) => Promise<DiscoverResponse>;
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

function resolveCreatorRoute(pathname: string): DashboardSection | null {
  if (pathname === '/creator' || pathname === '/creator/') return 'overview';
  if (pathname === '/creator/projects') return 'projects';
  if (pathname === '/creator/orgs') return 'organizations';
  if (pathname === '/creator/analytics') return 'analytics';
  if (pathname === '/creator/revenue') return 'revenue';
  return null;
}

function resolveModerationRoute(pathname: string): ModerationSection | null {
  if (pathname === '/moderation' || pathname === '/moderation/') return 'overview';
  if (pathname === '/moderation/projects') return 'projects';
  if (pathname === '/moderation/categories') return 'categories';
  if (pathname === '/moderation/users') return 'users';
  if (pathname === '/moderation/logs') return 'logs';
  return null;
}

function resolveOrgRoute(
  pathname: string,
):
  | { kind: 'public'; slug: string }
  | { kind: 'settings'; slug: string; section: OrganizationSettingsSection }
  | null {
  if (!pathname.startsWith('/org/')) return null;
  const rest = pathname.slice('/org/'.length);
  if (!rest) return null;
  const parts = rest.split('/').filter(Boolean);
  if (parts.length === 1) {
    return { kind: 'public', slug: decodeURIComponent(parts[0]) };
  }
  if (parts.length === 2 && parts[1] === 'settings') {
    return { kind: 'settings', slug: decodeURIComponent(parts[0]), section: 'profile' };
  }
  if (parts.length === 3 && parts[1] === 'settings') {
    const sub = parts[2];
    if (sub === 'profile' || sub === 'members' || sub === 'projects' || sub === 'analytics') {
      return { kind: 'settings', slug: decodeURIComponent(parts[0]), section: sub };
    }
  }
  return null;
}

function AppRoutes({
  healthFetcher,
  publicUserFetcher,
  publicOrgFetcher,
  projectRouteFetcher,
  discoverFetcher,
  providersLoader,
  onOAuthNavigate,
}: {
  healthFetcher?: () => Promise<HealthResponse>;
  publicUserFetcher?: (username: string) => Promise<PublicUserProfile>;
  publicOrgFetcher?: (slug: string) => Promise<PublicOrganizationProfile>;
  projectRouteFetcher?: (projectType: ProjectType, slug: string) => Promise<ProjectDetail>;
  discoverFetcher?: (projectType: ProjectType, query: DiscoverQueryInput) => Promise<DiscoverResponse>;
  providersLoader?: () => Promise<OAuthProviderInfo[]>;
  onOAuthNavigate?: (authorizeUrl: string) => void;
}) {
  const { pathname, fullPath } = useRouter();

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

  if (pathname === '/org' || pathname.startsWith('/org/')) {
    const resolvedOrg = resolveOrgRoute(pathname);
    if (!resolvedOrg) {
      return <NotFoundView pathname={fullPath} />;
    }
    if (resolvedOrg.kind === 'public') {
      return (
        <OrganizationPublicPage
          slug={resolvedOrg.slug}
          publicOrgFetcher={publicOrgFetcher}
        />
      );
    }
    return (
      <RequireAuth>
        <OrganizationSettingsPage slug={resolvedOrg.slug} section={resolvedOrg.section} />
      </RequireAuth>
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

  if (pathname === '/creator' || pathname.startsWith('/creator/')) {
    const section = resolveCreatorRoute(pathname);
    if (!section) {
      return <NotFoundView pathname={fullPath} />;
    }
    return (
      <RequireAuth>
        <DashboardPage section={section} />
      </RequireAuth>
    );
  }

  if (pathname === '/moderation' || pathname.startsWith('/moderation/')) {
    const section = resolveModerationRoute(pathname);
    if (!section) {
      return <NotFoundView pathname={fullPath} />;
    }
    return (
      <RequireModerator>
        <ModerationPage section={section} />
      </RequireModerator>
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

    return <DiscoverPage projectType={category.slug} discoverFetcher={discoverFetcher} />;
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

  // Project page & settings routes: /{type}/{slug} and /{type}/{slug}/settings/*
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 2 && isValidDiscoverType(parts[0])) {
    return (
      <ProjectPage
        projectType={parts[0]}
        slug={decodeURIComponent(parts[1])}
        projectRouteFetcher={projectRouteFetcher}
      />
    );
  }
  if (parts.length >= 3 && parts.length <= 4 && isValidDiscoverType(parts[0]) && parts[2] === 'settings') {
    const sub = parts[3];
    let projectSection: ProjectSettingsSection | null = null;
    if (parts.length === 3) {
      projectSection = 'settings';
    } else if (
      sub === 'description' ||
      sub === 'versions' ||
      sub === 'gallery' ||
      sub === 'license' ||
      sub === 'links'
    ) {
      projectSection = sub;
    }
    if (projectSection) {
      return (
        <RequireAuth>
          <ProjectSettingsPage
            projectType={parts[0]}
            slug={decodeURIComponent(parts[1])}
            section={projectSection}
          />
        </RequireAuth>
      );
    }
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
  publicOrgFetcher,
  projectRouteFetcher,
  discoverFetcher,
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
              publicOrgFetcher={publicOrgFetcher}
              projectRouteFetcher={projectRouteFetcher}
              discoverFetcher={discoverFetcher}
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
