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
  const dropdownRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileBarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setDiscoverOpen(false);
    setUserMenuOpen(false);
    setMobileDiscoverOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!discoverOpen && !userMenuOpen && !mobileDiscoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (discoverOpen && dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDiscoverOpen(false);
      }
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (mobileDiscoverOpen && mobileBarRef.current && !mobileBarRef.current.contains(target)) {
        setMobileDiscoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDiscoverOpen(false);
        setUserMenuOpen(false);
        setMobileDiscoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [discoverOpen, mobileDiscoverOpen, userMenuOpen]);

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    await logout(false);
    navigate('/login', { replace: true });
  };

  const isActive = (to: string) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`);

  const discoverActive = pathname.startsWith('/discover/');

  return (
    <div className="mc-grid-backdrop flex min-h-screen flex-col text-main">
      {/* Desktop / Tablet Top Navbar (Hidden completely on Mobile) */}
      <header className="sticky top-0 z-30 hidden border-b-2 border-border bg-sidebar/95 backdrop-blur-xs shadow-[0_4px_0_rgba(8,11,16,0.55)] md:block">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-6">
          {/* Left Brand */}
          <Link to="/" className="flex items-center gap-3 justify-self-start">
            <VeinryLogo size={38} />
            <span className="text-lg font-extrabold tracking-wider text-main">VEINRY</span>
          </Link>

          {/* Center Navigation */}
          <nav
            className="flex items-center gap-1.5 justify-self-center"
            aria-label="Primary Navigation"
          >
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
                    ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                    : 'pointer-events-none -translate-y-1.5 scale-95 opacity-0'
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
                  className={`absolute right-0 top-full z-40 mt-2 w-56 rounded-md border border-border bg-sidebar p-1.5 shadow-xl origin-top-right transition-all duration-150 ease-out ${
                    userMenuOpen
                      ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                      : 'pointer-events-none -translate-y-1.5 scale-95 opacity-0'
                  }`}
                >
                  {/* Section 1: Profile & Settings */}
                  <div className="space-y-0.5">
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to={`/user/${user.username}`}
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded px-3 py-1.5 text-base font-medium text-muted transition hover:bg-surface hover:text-main"
                    >
                      <User className="h-4 w-4 shrink-0" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/settings"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded px-3 py-1.5 text-base font-medium text-muted transition hover:bg-surface hover:text-main"
                    >
                      <Settings className="h-4 w-4 shrink-0" />
                      <span>Settings</span>
                    </Link>
                  </div>

                  {/* Section 2: Creator Dashboard */}
                  <div className="mt-1.5 border-t border-border pt-1.5 space-y-0.5">
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/dashboard"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded px-3 py-1.5 text-base font-medium text-muted transition hover:bg-surface hover:text-main"
                    >
                      <LayoutDashboard className="h-4 w-4 shrink-0" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/dashboard/projects"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded px-3 py-1.5 text-base font-medium text-muted transition hover:bg-surface hover:text-main"
                    >
                      <FolderKanban className="h-4 w-4 shrink-0" />
                      <span>Projects</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/dashboard/organizations"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded px-3 py-1.5 text-base font-medium text-muted transition hover:bg-surface hover:text-main"
                    >
                      <Building2 className="h-4 w-4 shrink-0" />
                      <span>Organizations</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/dashboard/analytics"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded px-3 py-1.5 text-base font-medium text-muted transition hover:bg-surface hover:text-main"
                    >
                      <BarChart3 className="h-4 w-4 shrink-0" />
                      <span>Analytics</span>
                    </Link>
                    <Link
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      to="/dashboard/revenue"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded px-3 py-1.5 text-base font-medium text-muted transition hover:bg-surface hover:text-main"
                    >
                      <Wallet className="h-4 w-4 shrink-0" />
                      <span>Revenue</span>
                    </Link>
                  </div>

                  {/* Section 3: Sign Out */}
                  <div className="mt-1.5 border-t border-border pt-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      onClick={() => void handleSignOut()}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded px-3 py-1.5 text-left text-base font-medium text-status-err transition hover:bg-status-err/10"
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
                <span className="text-lg font-black tracking-wider text-main">VEINRY</span>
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
                    Tooling &amp; Docs
                  </Link>
                </li>
                {status === 'authenticated' && user ? (
                  <>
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
                    GitHub Repository ↗
                  </a>
                </li>
              </ul>
            </div>

            {/* Project & Resources Column */}
            <div>
              <h2 className="font-mono text-base font-extrabold tracking-wide text-main uppercase">
                Resources
              </h2>
              <ul className="mt-3 space-y-2 text-base text-muted">
                <li>
                  <Link to="/" className="transition hover:text-accent">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/tooling" className="transition hover:text-accent">
                    Manifest Verification
                  </Link>
                </li>
                <li>
                  <Link to="/status" className="transition hover:text-accent">
                    System Status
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
        className="fixed inset-x-0 bottom-0 z-30 flex items-stretch gap-1 border-t-2 border-border bg-sidebar p-1.5 md:hidden shadow-[0_-4px_0_rgba(8,11,16,0.55)]"
        aria-label="Mobile Navigation"
      >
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
          <div className="grid grid-cols-2 gap-1.5">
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
                  className={`flex items-center gap-2 rounded-xs border-2 px-3 py-2 text-base font-bold transition ${
                    itemActive
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-border bg-icon-bg text-main hover:border-accent'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        <Link
          to="/"
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            isActive('/') && !mobileDiscoverOpen
              ? 'mc-slot text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <Home className="h-4 w-4" />
          <span>Home</span>
        </Link>

        <button
          type="button"
          aria-expanded={mobileDiscoverOpen}
          aria-haspopup="menu"
          onClick={() => setMobileDiscoverOpen((prev) => !prev)}
          className={`flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            discoverActive || mobileDiscoverOpen
              ? 'mc-slot text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <Compass className="h-4 w-4" />
          <span>Discover</span>
        </button>

        <Link
          to="/download"
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            isActive('/download') ? 'mc-slot text-accent' : 'text-muted hover:text-main'
          }`}
        >
          <Download className="h-4 w-4" />
          <span>Get App</span>
        </Link>

        <Link
          to="/tooling"
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            isActive('/tooling') ? 'mc-slot text-accent' : 'text-muted hover:text-main'
          }`}
        >
          <Wrench className="h-4 w-4" />
          <span>Tooling</span>
        </Link>

        <Link
          to={status === 'authenticated' && user ? `/user/${user.username}` : '/login'}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            pathname.startsWith('/user/') ||
            pathname.startsWith('/settings') ||
            pathname.startsWith('/dashboard') ||
            isActive('/login')
              ? 'mc-slot text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <User className="h-4 w-4" />
          <span>{status === 'authenticated' ? 'Profile' : 'Sign In'}</span>
        </Link>
      </nav>
    </div>
  );
}
