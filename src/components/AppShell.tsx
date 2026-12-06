import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BarChart3,
  Building2,
  ChevronDown,
  Compass,
  Cpu,
  Download,
  FolderKanban,
  Gamepad2,
  Globe,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Palette,
  Puzzle,
  Settings,
  ShieldCheck,
  Shirt,
  Sparkles,
  User,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { DISCOVER_CATEGORIES, type DiscoverCategory } from '../constants/discover';
import { usePlatform } from '../platform/context';
import { Link, useRouter } from '../router/Router';
import { LauncherShell } from './LauncherShell';
import { VeinryLogo } from './VeinryLogo';

const CATEGORY_ICONS: Record<DiscoverCategory['slug'], LucideIcon> = {
  addons: Puzzle,
  'resource-packs': Palette,
  'behavior-packs': Cpu,
  shaders: Sparkles,
  worlds: Globe,
  schematics: Layers,
  skins: Shirt,
};

export function AppShell({ children }: { children: ReactNode }) {
  const { capabilities } = usePlatform();
  const { status, user, logout } = useAuth();
  const { pathname, search, navigate } = useRouter();

  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileDiscoverOpen, setMobileDiscoverOpen] = useState(false);
  const [mobileUserMenuOpen, setMobileUserMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileBarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setDiscoverOpen(false);
    setUserMenuOpen(false);
    setMobileDiscoverOpen(false);
    setMobileUserMenuOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!discoverOpen && !userMenuOpen && !mobileDiscoverOpen && !mobileUserMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (discoverOpen && dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDiscoverOpen(false);
      }
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (
        (mobileDiscoverOpen || mobileUserMenuOpen) &&
        mobileBarRef.current &&
        !mobileBarRef.current.contains(target)
      ) {
        setMobileDiscoverOpen(false);
        setMobileUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDiscoverOpen(false);
        setUserMenuOpen(false);
        setMobileDiscoverOpen(false);
        setMobileUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [discoverOpen, mobileDiscoverOpen, mobileUserMenuOpen, userMenuOpen]);

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    setMobileUserMenuOpen(false);
    await logout(false);
    navigate('/login', { replace: true });
  };

  const isActive = (to: string) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`);

  const discoverActive = pathname.startsWith('/discover/');

  if (capabilities.isNative) {
    return <LauncherShell>{children}</LauncherShell>;
  }

  return (
    <div className="mc-grid-backdrop flex min-h-screen flex-col overflow-x-clip text-main">
      {/* Desktop / Tablet Top Navbar (Hidden completely on Mobile) */}
      <header className="sticky top-0 z-30 hidden border-b-2 border-border bg-sidebar/95 backdrop-blur-xs shadow-[0_4px_0_rgba(8,11,16,0.55)] md:block">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-6">
          {/* Left Brand */}
          <Link to="/" className="flex items-center gap-3 justify-self-start">
            <VeinryLogo size={38} />
            <span className="font-display text-xl font-bold tracking-wider text-main">VEINRY</span>
          </Link>

          {/* Center Navigation */}
          <nav
            className="flex items-center gap-1.5 justify-self-center"
            aria-label="Primary Navigation"
          >
            <Link
              to="/"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition ${
                isActive('/')
                  ? 'mc-slot text-accent border-accent/60'
                  : 'rounded-xs border-2 border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
              }`}
            >
              <Home className="h-4 w-4 shrink-0" />
              <span>Home</span>
            </Link>

            {/* Discover with Smooth Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                aria-expanded={discoverOpen}
                aria-haspopup="menu"
                onClick={() => setDiscoverOpen((prev) => !prev)}
                className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition ${
                  discoverActive
                    ? 'mc-slot text-accent border-accent/60'
                    : 'rounded-xs border-2 border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
                }`}
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span>Discover</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    discoverOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <div
                role="menu"
                aria-label="Discover content categories"
                aria-hidden={!discoverOpen}
                className={`mc-panel absolute left-1/2 top-full z-40 mt-2 w-60 -translate-x-1/2 p-2 origin-top transition-all duration-150 ease-out ${
                  discoverOpen
                    ? 'visible pointer-events-auto translate-y-0 scale-100 opacity-100'
                    : 'invisible pointer-events-none -translate-y-1.5 scale-95 opacity-0'
                }`}
              >
                <div className="space-y-1">
                  {DISCOVER_CATEGORIES.map((item) => {
                    const itemPath = `/discover/${item.slug}`;
                    const itemActive = pathname === itemPath;
                    const Icon = CATEGORY_ICONS[item.slug];
                    return (
                      <Link
                        key={item.slug}
                        role="menuitem"
                        tabIndex={discoverOpen ? 0 : -1}
                        to={itemPath}
                        onClick={() => setDiscoverOpen(false)}
                        className={`flex items-center gap-2.5 rounded-xs border-2 px-3 py-1.5 text-base font-bold transition ${
                          itemActive
                            ? 'border-accent/60 bg-icon-bg text-accent'
                            : 'border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>

            <Link
              to="/download"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition ${
                isActive('/download')
                  ? 'mc-slot text-accent border-accent/60'
                  : 'rounded-xs border-2 border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
              }`}
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>Get App</span>
            </Link>

            <Link
              to="/tooling"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition ${
                isActive('/tooling')
                  ? 'mc-slot text-accent border-accent/60'
                  : 'rounded-xs border-2 border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
              }`}
            >
              <Wrench className="h-4 w-4 shrink-0" />
              <span>Tooling</span>
            </Link>

            {capabilities.canManageProfiles && (
              <Link
                to="/profiles"
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition ${
                  isActive('/profiles')
                    ? 'mc-slot text-accent border-accent/60'
                    : 'rounded-xs border-2 border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
                }`}
              >
                <Gamepad2 className="h-4 w-4 shrink-0" />
                <span>Bedrock Profiles</span>
              </Link>
            )}
          </nav>

          {/* Right Auth / Platform */}
          <div className="flex items-center gap-2.5 justify-self-end">
            {capabilities.isNative && (
              <span className="mc-slot px-2.5 py-1 font-mono text-[11px] font-semibold text-logo-secondary">
                {capabilities.platform.toUpperCase()}
              </span>
            )}

            {status === 'authenticated' && user ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  aria-label={`Account menu for @${user.username}`}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    userMenuOpen
                      ? 'border-accent ring-2 ring-accent/25'
                      : 'border-border hover:border-accent/80'
                  }`}
                >
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-surface text-xs font-bold tracking-wide text-accent select-none">
                      {user.username.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </button>

                <div
                  role="menu"
                  aria-label="Account menu"
                  aria-hidden={!userMenuOpen}
                  className={`mc-panel absolute right-0 top-full z-40 mt-2 w-56 p-2 origin-top-right transition-all duration-150 ease-out ${
                    userMenuOpen
                      ? 'visible pointer-events-auto translate-y-0 scale-100 opacity-100'
                      : 'invisible pointer-events-none -translate-y-1.5 scale-95 opacity-0'
                  }`}
                >
                  {/* Section 1: Profile & Settings */}
                  <div className="space-y-0.5">
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to={`/user/${user.username}`}
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
                    >
                      <User className="h-4 w-4 shrink-0" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/settings"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
                    >
                      <Settings className="h-4 w-4 shrink-0" />
                      <span>Settings</span>
                    </Link>
                  </div>

                  {/* Section 2: Creator */}
                  <div className="mt-1.5 border-t-2 border-border pt-1.5 space-y-0.5">
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/creator"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
                    >
                      <LayoutDashboard className="h-4 w-4 shrink-0" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/creator/projects"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
                    >
                      <FolderKanban className="h-4 w-4 shrink-0" />
                      <span>Projects</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/creator/orgs"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
                    >
                      <Building2 className="h-4 w-4 shrink-0" />
                      <span>Organizations</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/creator/analytics"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
                    >
                      <BarChart3 className="h-4 w-4 shrink-0" />
                      <span>Analytics</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/creator/revenue"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
                    >
                      <Wallet className="h-4 w-4 shrink-0" />
                      <span>Revenue</span>
                    </Link>
                  </div>

                  {/* Section 2B: Moderation (Moderator role only) */}
                  {user.role === 'moderator' && (
                    <div className="mt-1.5 border-t-2 border-border pt-1.5 space-y-0.5">
                      <Link
                        role="menuitem"
                        tabIndex={userMenuOpen ? 0 : -1}
                        to="/moderation"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-accent transition hover:border-accent/40 hover:bg-icon-bg"
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Moderation</span>
                      </Link>
                    </div>
                  )}

                  {/* Section 3: Sign Out */}
                  <div className="mt-1.5 border-t-2 border-border pt-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      onClick={() => void handleSignOut()}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-left text-base font-bold text-status-err transition hover:border-status-err/40 hover:bg-status-err/10"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Link
                to="/login"
                className="mc-btn-accent px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 md:py-8 md:pb-12">
        {children}
      </main>

      {/* Real Multi-Column Website Footer */}
      <footer className="border-t-2 border-border bg-sidebar/95 pb-20 md:pb-0">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {/* Brand Column */}
            <div className="space-y-3">
              <Link to="/" className="inline-flex items-center gap-3">
                <VeinryLogo size={36} />
                <span className="font-display text-xl font-bold tracking-wider text-main">VEINRY</span>
              </Link>
              <p className="text-base leading-relaxed text-muted">
                Cross-platform launcher and verified add-on platform for Minecraft: Bedrock
                Edition. Direct downloads with zero link shorteners.
              </p>
            </div>

            {/* Content Column */}
            <div>
              <h2 className="font-mono text-base font-extrabold tracking-wide text-main uppercase">
                Content
              </h2>
              <ul className="mt-3 space-y-2 text-base text-muted">
                {DISCOVER_CATEGORIES.map((item) => (
                  <li key={item.slug}>
                    <Link
                      to={`/discover/${item.slug}`}
                      className="transition hover:text-accent"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Platform & Developers Column */}
            <div>
              <h2 className="font-mono text-base font-extrabold tracking-wide text-main uppercase">
                Platform
              </h2>
              <ul className="mt-3 space-y-2 text-base text-muted">
                <li>
                  <Link to="/download" className="transition hover:text-accent">
                    Get App
                  </Link>
                </li>
                <li>
                  <Link to="/tooling" className="transition hover:text-accent">
                    Development Tools
                  </Link>
                </li>
                {status === 'authenticated' && user ? (
                  <>
                    <li>
                      <Link to="/creator" className="transition hover:text-accent">
                        Creator Studio
                      </Link>
                    </li>
                    <li>
                      <Link
                        to={`/user/${user.username}`}
                        className="transition hover:text-accent"
                      >
                        My Profile
                      </Link>
                    </li>
                    <li>
                      <Link to="/settings" className="transition hover:text-accent">
                        Settings
                      </Link>
                    </li>
                  </>
                ) : (
                  <li>
                    <Link to="/login" className="transition hover:text-accent">
                      Sign In / Register
                    </Link>
                  </li>
                )}
                <li>
                  <a
                    href="https://github.com/Veinry"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition hover:text-accent"
                  >
                    GitHub ↗
                  </a>
                </li>
              </ul>
            </div>

            {/* Legal & Resources Column */}
            <div>
              <h2 className="font-mono text-base font-extrabold tracking-wide text-main uppercase">
                Resources
              </h2>
              <ul className="mt-3 space-y-2 text-base text-muted">
                <li>
                  <Link to="/legal/content-rules" className="transition hover:text-accent">
                    Content Rules
                  </Link>
                </li>
                <li>
                  <Link to="/legal/terms" className="transition hover:text-accent">
                    Terms of Use
                  </Link>
                </li>
                <li>
                  <Link to="/legal/privacy" className="transition hover:text-accent">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/legal/copyright" className="transition hover:text-accent">
                    Copyright &amp; DMCA
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-2 border-t-2 border-border pt-6 text-base text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} Veinry. Open-source client under GPL-3.0.</p>
            <p>
              Veinry is an independent project. Not an official Minecraft product and not approved
              by or associated with Mojang AB or Microsoft.
            </p>
          </div>
        </div>
      </footer>

      {/* Mobile App Bottom Bar (Replaces Header Completely on Mobile) */}
      <nav
        ref={mobileBarRef}
        className="fixed inset-x-0 bottom-0 z-30 flex items-stretch gap-1 border-t border-border bg-sidebar/95 px-2 py-1.5 backdrop-blur-md shadow-[0_-8px_24px_rgba(8,11,16,0.45)] md:hidden"
        aria-label="Mobile Navigation"
      >
        {/* Mobile Discover Categories Sheet */}
        <div
          role="menu"
          aria-label="Mobile Discover content categories"
          aria-hidden={!mobileDiscoverOpen}
          className={`mc-panel absolute bottom-full left-2 right-2 z-40 mb-2 p-2 origin-bottom transition-all duration-150 ease-out ${
            mobileDiscoverOpen
              ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none translate-y-2 scale-95 opacity-0'
          }`}
        >
          <div className="flex flex-col gap-1">
            {DISCOVER_CATEGORIES.map((item) => {
              const itemPath = `/discover/${item.slug}`;
              const itemActive = pathname === itemPath;
              const Icon = CATEGORY_ICONS[item.slug];
              return (
                <Link
                  key={item.slug}
                  role="menuitem"
                  tabIndex={mobileDiscoverOpen ? 0 : -1}
                  to={itemPath}
                  onClick={() => setMobileDiscoverOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xs border-2 px-3 py-2 text-base font-bold transition ${
                    itemActive
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Mobile Account Menu Sheet (when signed in) */}
        {status === 'authenticated' && user && (
          <div
            role="menu"
            aria-label="Mobile Account menu"
            aria-hidden={!mobileUserMenuOpen}
            className={`mc-panel absolute bottom-full right-2 z-40 mb-2 w-60 p-2 origin-bottom-right transition-all duration-150 ease-out ${
              mobileUserMenuOpen
                ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                : 'pointer-events-none translate-y-2 scale-95 opacity-0'
            }`}
          >
            {/* Section 1: Profile & Settings */}
            <div className="space-y-0.5">
              <Link
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                to={`/user/${user.username}`}
                onClick={() => setMobileUserMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
              >
                <User className="h-4 w-4 shrink-0" />
                <span>Profile</span>
              </Link>
              <Link
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                to="/settings"
                onClick={() => setMobileUserMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
              >
                <Settings className="h-4 w-4 shrink-0" />
                <span>Settings</span>
              </Link>
            </div>

            {/* Section 2: Creator */}
            <div className="mt-1.5 border-t-2 border-border pt-1.5 space-y-0.5">
              <Link
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                to="/creator"
                onClick={() => setMobileUserMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
              >
                <LayoutDashboard className="h-4 w-4 shrink-0" />
                <span>Dashboard</span>
              </Link>
              <Link
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                to="/creator/projects"
                onClick={() => setMobileUserMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
              >
                <FolderKanban className="h-4 w-4 shrink-0" />
                <span>Projects</span>
              </Link>
              <Link
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                to="/creator/orgs"
                onClick={() => setMobileUserMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
              >
                <Building2 className="h-4 w-4 shrink-0" />
                <span>Organizations</span>
              </Link>
              <Link
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                to="/creator/analytics"
                onClick={() => setMobileUserMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
              >
                <BarChart3 className="h-4 w-4 shrink-0" />
                <span>Analytics</span>
              </Link>
              <Link
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                to="/creator/revenue"
                onClick={() => setMobileUserMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-muted transition hover:border-border hover:bg-icon-bg hover:text-main"
              >
                <Wallet className="h-4 w-4 shrink-0" />
                <span>Revenue</span>
              </Link>
            </div>

            {/* Section 2B: Moderation (Moderator role only) */}
            {user.role === 'moderator' && (
              <div className="mt-1.5 border-t-2 border-border pt-1.5 space-y-0.5">
                <Link
                  role="menuitem"
                  tabIndex={mobileUserMenuOpen ? 0 : -1}
                  to="/moderation"
                  onClick={() => setMobileUserMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-base font-bold text-accent transition hover:border-accent/40 hover:bg-icon-bg"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Moderation</span>
                </Link>
              </div>
            )}

            {/* Section 3: Sign Out */}
            <div className="mt-1.5 border-t-2 border-border pt-1.5">
              <button
                type="button"
                role="menuitem"
                tabIndex={mobileUserMenuOpen ? 0 : -1}
                onClick={() => void handleSignOut()}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xs border-2 border-transparent px-3 py-1.5 text-left text-base font-bold text-status-err transition hover:border-status-err/40 hover:bg-status-err/10"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}

        <Link
          to="/"
          className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
            isActive('/') && !mobileDiscoverOpen && !mobileUserMenuOpen
              ? 'bg-surface/80 text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </Link>

        <button
          type="button"
          aria-expanded={mobileDiscoverOpen}
          aria-haspopup="menu"
          onClick={() => {
            setMobileUserMenuOpen(false);
            setMobileDiscoverOpen((prev) => !prev);
          }}
          className={`relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
            discoverActive || mobileDiscoverOpen
              ? 'bg-surface/80 text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <Compass className="h-5 w-5" />
          <span>Discover</span>
        </button>

        <Link
          to="/download"
          className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
            isActive('/download') && !mobileDiscoverOpen && !mobileUserMenuOpen
              ? 'bg-surface/80 text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <Download className="h-5 w-5" />
          <span>Get App</span>
        </Link>

        <Link
          to="/tooling"
          className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
            isActive('/tooling') && !mobileDiscoverOpen && !mobileUserMenuOpen
              ? 'bg-surface/80 text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <Wrench className="h-5 w-5" />
          <span>Tooling</span>
        </Link>

        {status === 'authenticated' && user ? (
          <button
            type="button"
            aria-label={`Mobile account menu for @${user.username}`}
            aria-expanded={mobileUserMenuOpen}
            aria-haspopup="menu"
            onClick={() => {
              setMobileDiscoverOpen(false);
              setMobileUserMenuOpen((prev) => !prev);
            }}
            className={`relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
              mobileUserMenuOpen ||
              pathname.startsWith('/user/') ||
              pathname.startsWith('/settings') ||
              pathname.startsWith('/creator')
                ? 'bg-surface/80 text-accent'
                : 'text-muted hover:text-main'
            }`}
          >
            <span
              className={`flex h-5 w-5 items-center justify-center overflow-hidden rounded-full border ${
                mobileUserMenuOpen ? 'border-accent' : 'border-border'
              }`}
            >
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.username}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-surface text-[9px] font-bold text-accent">
                  {user.username.slice(0, 2).toUpperCase()}
                </span>
              )}
            </span>
            <span>Profile</span>
          </button>
        ) : (
          <Link
            to="/login"
            className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
              isActive('/login') ? 'bg-surface/80 text-accent' : 'text-muted hover:text-main'
            }`}
          >
            <User className="h-5 w-5" />
            <span>Sign In</span>
          </Link>
        )}
      </nav>
    </div>
  );
}
