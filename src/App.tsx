import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { AuthProvider, type AuthServiceOverrides } from './auth/AuthContext';
import { LauncherProvider } from './launcher/LauncherContext';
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
import { ErrorPage } from './components/ErrorPage';
import { RequireAuth } from './components/RequireAuth';
import { RequireModerator } from './components/RequireModerator';
import { SystemHealthPanel } from './components/SystemHealthPanel';
import { getDiscoverCategory, isValidDiscoverType } from './constants/discover';
import { DashboardPage, type DashboardSection } from './pages/DashboardPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { DownloadPage } from './pages/DownloadPage';
import { HomePage } from './pages/HomePage';
import { LauncherHomePage } from './pages/LauncherHomePage';
import { LauncherSettingsPage } from './pages/LauncherSettingsPage';
import { LoginPage } from './pages/LoginPage';
import { ModerationPage, type ModerationSection } from './pages/ModerationPage';
import { OAuthCallbackPage } from './pages/OAuthCallbackPage';
import {
  OrganizationPublicPage,
  OrganizationSettingsPage,
  type OrganizationSettingsSection,
} from './pages/OrganizationProfilePage';
import { ProfilesPage } from './pages/ProfilesPage';
import { ProjectPage } from './pages/ProjectPage';
import { ProjectSettingsPage, type ProjectSettingsSection } from './pages/ProjectSettingsPage';
import { SettingsPage, type SettingsSection } from './pages/SettingsPage';
import { ToolingPage } from './pages/ToolingPage';
import { UserProfilePage } from './pages/UserProfilePage';
import { PlatformProvider, usePlatform } from './platform/context';
import type { PlatformBridge } from './platform/types';
import { Link, RouterProvider, useRouter } from './router/Router';
import { resolveRouteSeo, type ErrorHttpStatus } from './seo/routeMeta';

export interface AppProps {
  bridge?: PlatformBridge;
  initialPath?: string;
  errorStatus?: ErrorHttpStatus;
  errorMethod?: string;
  healthFetcher?: () => Promise<HealthResponse>;
  publicUserFetcher?: (username: string) => Promise<PublicUserProfile>;
  publicOrgFetcher?: (slug: string) => Promise<PublicOrganizationProfile>;
  projectRouteFetcher?: (projectType: ProjectType, slug: string) => Promise<ProjectDetail>;
  discoverFetcher?: (projectType: ProjectType, query: DiscoverQueryInput) => Promise<DiscoverResponse>;
  authServices?: AuthServiceOverrides;
  providersLoader?: () => Promise<OAuthProviderInfo[]>;
  onOAuthNavigate?: (authorizeUrl: string) => void;
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled gracefully by ErrorPage
  }

  render() {
    if (this.state.hasError) {
      return <ErrorPage status={500} />;
    }
    return this.props.children;
  }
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

function WebOnlyNotice({
  title,
  description,
  webPath,
}: {
  title: string;
  description: string;
  webPath: string;
}) {
  const { bridge } = usePlatform();
  return (
    <section className="mc-panel mx-auto max-w-2xl p-6 space-y-4">
      <span className="mc-slot inline-block px-2.5 py-0.5 font-mono text-[11px] font-bold text-logo-secondary uppercase">
        Veinry Web Platform
      </span>
      <h1 className="text-xl font-black text-main">{title}</h1>
      <p className="text-sm text-muted">{description}</p>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => void bridge.openExternalUrl(`https://veinry.com${webPath}`)}
          className="mc-btn-accent cursor-pointer px-4 py-2 text-xs font-extrabold uppercase"
        >
          Open on Veinry Web ↗
        </button>
        <Link to="/" className="mc-btn px-4 py-2 text-xs font-bold">
          Back to Launcher Home
        </Link>
      </div>
    </section>
  );
}

function AppRoutes({
  errorStatus,
  errorMethod,
  healthFetcher,
  publicUserFetcher,
  publicOrgFetcher,
  projectRouteFetcher,
  discoverFetcher,
  providersLoader,
  onOAuthNavigate,
}: {
  errorStatus?: ErrorHttpStatus;
  errorMethod?: string;
  healthFetcher?: () => Promise<HealthResponse>;
  publicUserFetcher?: (username: string) => Promise<PublicUserProfile>;
  publicOrgFetcher?: (slug: string) => Promise<PublicOrganizationProfile>;
  projectRouteFetcher?: (projectType: ProjectType, slug: string) => Promise<ProjectDetail>;
  discoverFetcher?: (projectType: ProjectType, query: DiscoverQueryInput) => Promise<DiscoverResponse>;
  providersLoader?: () => Promise<OAuthProviderInfo[]>;
  onOAuthNavigate?: (authorizeUrl: string) => void;
}) {
  const { capabilities } = usePlatform();
  const { pathname, searchParams, fullPath } = useRouter();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const seo = resolveRouteSeo(fullPath, errorStatus);
    document.title = seo.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute('content', seo.description);
    }
  }, [errorStatus, fullPath]);

  if (errorStatus) {
    return <ErrorPage status={errorStatus} pathname={fullPath} method={errorMethod} />;
  }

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
    return <ErrorPage status={404} pathname={fullPath} />;
  }

  if (pathname.startsWith('/user/')) {
    const rawUsername = pathname.slice('/user/'.length);
    if (!rawUsername || rawUsername.includes('/')) {
      return <ErrorPage status={404} pathname={fullPath} />;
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
      return <ErrorPage status={404} pathname={fullPath} />;
    }
    if (resolvedOrg.kind === 'public') {
      return (
        <OrganizationPublicPage
          slug={resolvedOrg.slug}
          publicOrgFetcher={publicOrgFetcher}
        />
      );
    }
    if (capabilities.isNative) {
      return (
        <WebOnlyNotice
          title="Organization Studio"
          description="Organization settings, member roles, and revenue weights are managed on Veinry Web."
          webPath={fullPath}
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
    if (capabilities.isNative) {
      return <LauncherSettingsPage />;
    }
    const section = resolveSettingsSection(pathname);
    if (!section) {
      return <ErrorPage status={404} pathname={fullPath} />;
    }
    return (
      <RequireAuth>
        <SettingsPage section={section} />
      </RequireAuth>
    );
  }

  if (pathname === '/creator' || pathname.startsWith('/creator/')) {
    if (capabilities.isNative) {
      return (
        <WebOnlyNotice
          title="Creator Studio"
          description="Publishing projects, analytics, and creator dashboards are hosted on Veinry Web."
          webPath={fullPath}
        />
      );
    }
    const section = resolveCreatorRoute(pathname);
    if (!section) {
      return <ErrorPage status={404} pathname={fullPath} />;
    }
    return (
      <RequireAuth>
        <DashboardPage section={section} />
      </RequireAuth>
    );
  }

  if (pathname === '/moderation' || pathname.startsWith('/moderation/')) {
    if (capabilities.isNative) {
      return (
        <WebOnlyNotice
          title="Moderation Workspace"
          description="Moderation queues and audit logs are available on Veinry Web."
          webPath={fullPath}
        />
      );
    }
    const section = resolveModerationRoute(pathname);
    if (!section) {
      return <ErrorPage status={404} pathname={fullPath} />;
    }
    return (
      <RequireModerator>
        <ModerationPage section={section} />
      </RequireModerator>
    );
  }

  if (pathname === '/download') {
    if (capabilities.isNative) {
      return (
        <WebOnlyNotice
          title="Veinry Desktop"
          description="You are already running the native Veinry Desktop Launcher."
          webPath="/download"
        />
      );
    }
    return <DownloadPage />;
  }

  if (pathname === '/tooling') {
    if (capabilities.isNative) {
      return (
        <WebOnlyNotice
          title="Web Pack Tools"
          description="Local manifest UUID inspection and SHA-256 verification are built directly into your Profiles & Library tabs."
          webPath="/tooling"
        />
      );
    }
    return <ToolingPage />;
  }

  if (pathname === '/status') {
    return <SystemHealthPanel fetcher={healthFetcher} />;
  }

  if (pathname.startsWith('/discover/')) {
    const slug = pathname.slice('/discover/'.length);
    const category = slug.includes('/') ? undefined : getDiscoverCategory(slug);
    if (!category) {
      return <ErrorPage status={404} pathname={fullPath} />;
    }

    return <DiscoverPage projectType={category.slug} discoverFetcher={discoverFetcher} />;
  }

  if (pathname === '/instances' || pathname === '/profiles') {
    const requestedTab = searchParams.get('tab');
    const initialTab =
      requestedTab === 'versions' || requestedTab === 'library' ? requestedTab : 'profiles';
    return <ProfilesPage initialTab={initialTab} />;
  }

  if (pathname === '/versions') {
    return <ProfilesPage initialTab="versions" />;
  }

  if (pathname === '/library') {
    return <ProfilesPage initialTab="library" />;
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
    return <ErrorPage status={404} pathname={fullPath} />;
  }

  if (capabilities.isNative) {
    return <LauncherHomePage skipInitialFetch={Boolean(healthFetcher)} />;
  }

  return <HomePage skipInitialFetch={Boolean(healthFetcher)} />;
}

export function App({
  bridge,
  initialPath,
  errorStatus,
  errorMethod,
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
          <LauncherProvider>
            <AppShell>
              <AppErrorBoundary>
                <AppRoutes
                  errorStatus={errorStatus}
                  errorMethod={errorMethod}
                  healthFetcher={healthFetcher}
                  publicUserFetcher={publicUserFetcher}
                  publicOrgFetcher={publicOrgFetcher}
                  projectRouteFetcher={projectRouteFetcher}
                  discoverFetcher={discoverFetcher}
                  providersLoader={providersLoader}
                  onOAuthNavigate={onOAuthNavigate}
                />
              </AppErrorBoundary>
            </AppShell>
          </LauncherProvider>
        </AuthProvider>
      </RouterProvider>
    </PlatformProvider>
  );
}

export default App;
