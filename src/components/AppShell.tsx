import type { ReactNode } from 'react';
import { usePlatform } from '../platform/context';
import { VeinryLogo } from './VeinryLogo';

export type NavSection = 'diagnostics' | 'catalog' | 'profiles';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  children: ReactNode;
}

export function AppShell({ activeSection, onSelectSection, children }: AppShellProps) {
  const { capabilities } = usePlatform();

  const navItems: Array<{ id: NavSection; label: string; visible: boolean; badge?: string }> = [
    { id: 'diagnostics', label: 'System Slice', visible: true },
    { id: 'catalog', label: 'Add-on Catalog', visible: true, badge: 'Next' },
    {
      id: 'profiles',
      label: 'Bedrock Profiles',
      visible: capabilities.canManageProfiles,
      badge: 'Launcher',
    },
  ];

  const visibleNav = navItems.filter((item) => item.visible);

  return (
    <div className="flex min-h-screen flex-col bg-base text-main md:flex-row">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-sidebar md:flex">
        <div className="flex items-center gap-3 border-b border-border px-4 py-4">
          <VeinryLogo size={34} />
          <div>
            <div className="text-sm font-bold tracking-wide text-main">VEINRY</div>
            <div className="text-[11px] font-medium text-logo-secondary">Frost Cobalt Hub</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary Navigation">
          {visibleNav.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-surface text-main border border-border shadow-xs'
                    : 'text-muted hover:bg-surface/60 hover:text-main border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={`h-2 w-2 rounded-xs ${active ? 'bg-accent' : 'bg-border'}`}
                  />
                  {item.label}
                </span>
                {item.badge && (
                  <span className="rounded bg-icon-bg px-1.5 py-0.5 text-[10px] font-mono text-muted border border-border">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-border p-4 text-xs text-muted">
          <div className="font-semibold text-main">{capabilities.runtimeLabel}</div>
          <div className="mt-1">Bedrock Edition • Open-Source Client</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header className="flex items-center justify-between border-b border-border bg-sidebar/70 px-4 py-3 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-2.5 md:hidden">
            <VeinryLogo size={28} />
            <span className="text-sm font-bold tracking-wide text-main">VEINRY</span>
          </div>
          <div className="hidden text-xs font-medium text-muted md:block">
            Bedrock Launcher & Verified Add-on Registry
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded border border-border bg-icon-bg px-2.5 py-1 font-mono text-[11px] text-logo-secondary">
              {capabilities.platform.toUpperCase()}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>

      {/* Mobile / Android Bottom Navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-sidebar md:hidden"
        aria-label="Mobile Navigation"
      >
        {visibleNav.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`flex-1 py-3 text-center text-xs font-semibold ${
                active ? 'text-accent border-t-2 border-accent' : 'text-muted'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
