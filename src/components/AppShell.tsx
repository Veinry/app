import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { DISCOVER_CATEGORIES } from '../constants/discover';
import { usePlatform } from '../platform/context';
import { Link, useRouter } from '../router/Router';
import { VeinryLogo } from './VeinryLogo';

export function AppShell({ children }: { children: ReactNode }) {
  const { capabilities } = usePlatform();
  const { status, user } = useAuth();
  const { pathname, search } = useRouter();

  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [mobileDiscoverOpen, setMobileDiscoverOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const mobileBarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setDiscoverOpen(false);
    setMobileDiscoverOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!discoverOpen && !mobileDiscoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (discoverOpen && dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDiscoverOpen(false);
      }
      if (mobileDiscoverOpen && mobileBarRef.current && !mobileBarRef.current.contains(target)) {
        setMobileDiscoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDiscoverOpen(false);
        setMobileDiscoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [discoverOpen, mobileDiscoverOpen]);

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
                <span>Discover</span>
                <svg
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${discoverOpen ? 'rotate-180' : ''}`}
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                    clipRule="evenodd"
                  />
                </svg>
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
                    return (
                      <Link
                        key={item.slug}
                        role="menuitem"
                        tabIndex={discoverOpen ? 0 : -1}
                        to={itemPath}
                        onClick={() => setDiscoverOpen(false)}
                        className={`block rounded-xs border-2 px-3 py-1.5 text-base font-bold transition ${
                          itemActive
                            ? 'border-accent/60 bg-icon-bg text-accent'
                            : 'border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main'
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>

            <Link
              to="/download"
              className={`px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition ${
                isActive('/download')
                  ? 'mc-slot text-accent border-accent/60'
                  : 'rounded-xs border-2 border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
              }`}
            >
              Get App
            </Link>

            <Link
              to="/tooling"
              className={`px-3 py-1.5 text-xs font-bold tracking-wide uppercase transition ${
                isActive('/tooling')
                  ? 'mc-slot text-accent border-accent/60'
                  : 'rounded-xs border-2 border-transparent text-muted hover:border-border hover:bg-surface/60 hover:text-main'
              }`}
            >
              Tooling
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
              <Link
                to="/profile"
                className="mc-btn px-3 py-1.5 font-mono text-xs font-bold text-accent"
              >
                <span className="h-2 w-2 bg-status-ok" />
                @{user.username}
              </Link>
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
                    Tooling & Docs
                  </Link>
                </li>
                <li>
                  <Link
                    to={status === 'authenticated' ? '/profile' : '/login'}
                    className="transition hover:text-accent"
                  >
                    {status === 'authenticated' ? 'Creator Profile' : 'Sign In / Register'}
                  </Link>
                </li>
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
              return (
                <Link
                  key={item.slug}
                  role="menuitem"
                  tabIndex={mobileDiscoverOpen ? 0 : -1}
                  to={itemPath}
                  onClick={() => setMobileDiscoverOpen(false)}
                  className={`block rounded-xs border-2 px-3 py-2 text-base font-bold transition ${
                    itemActive
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-border bg-icon-bg text-main hover:border-accent'
                  }`}
                >
                  {item.label}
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
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 3l9 8h-3v9h-5v-6H11v6H6v-9H3l9-8z" />
          </svg>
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
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2L3 7v10l9 5 9-5V7l-9-5zm0 2.3L18.6 8 12 11.7 5.4 8 12 4.3zM5 9.6l6 3.3v6.5l-6-3.3V9.6zm8 9.8v-6.5l6-3.3v6.5l-6 3.3z" />
          </svg>
          <span>Discover</span>
        </button>

        <Link
          to="/download"
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            isActive('/download') ? 'mc-slot text-accent' : 'text-muted hover:text-main'
          }`}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 3a1 1 0 011 1v9.59l3.3-3.3 1.4 1.42-5.7 5.7-5.7-5.7 1.4-1.42 3.3 3.3V4a1 1 0 011-1zM4 19h16v2H4v-2z" />
          </svg>
          <span>Get App</span>
        </Link>

        <Link
          to="/tooling"
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            isActive('/tooling') ? 'mc-slot text-accent' : 'text-muted hover:text-main'
          }`}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
          </svg>
          <span>Tooling</span>
        </Link>

        <Link
          to={status === 'authenticated' ? '/profile' : '/login'}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
            isActive('/profile') || isActive('/login')
              ? 'mc-slot text-accent'
              : 'text-muted hover:text-main'
          }`}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-4.42 0-8 2.24-8 5v2h16v-2c0-2.76-3.58-5-8-5z" />
          </svg>
          <span>{status === 'authenticated' ? 'Profile' : 'Sign In'}</span>
        </Link>
      </nav>
    </div>
  );
}
