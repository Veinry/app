import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import type { HealthResponse } from './api/client';
import { render as renderSsr } from './entry-server';
import { TauriPlatformBridge } from './platform/tauri-bridge';
import { WebPlatformBridge } from './platform/web-bridge';

const MOCK_HEALTH: HealthResponse = {
  service: 'veinry-core',
  version: '0.1.0',
  status: 'ok',
  timestamp: '2026-12-02T00:00:00Z',
  postgres: { status: 'ok', latency_ms: 2, detail: null },
  redis: { status: 'ok', latency_ms: 1, detail: null },
  storage: {
    configured: false,
    bucket: 'veinry-assets',
    public_cdn_url: 'https://cdn.veinry.com',
    cache_control_policy: 'public, max-age=31536000, immutable',
  },
};

describe('Veinry Hub UI, Brand Assets, Header Dropdown & Real Footer', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('renders clean header, smooth text-base Discover dropdown (/discover/:slug), real footer, and zero bare /discover links', async () => {
    render(
      <App
        bridge={new WebPlatformBridge()}
        healthFetcher={async () => MOCK_HEALTH}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Bedrock add-ons/i })).toBeInTheDocument();
    });

    const header = screen.getByRole('banner');
    expect(header.className).toContain('hidden');
    expect(header.className).toContain('md:block');
    expect(within(header).queryByText('BEDROCK')).not.toBeInTheDocument();
    expect(within(header).queryByText('Launcher & Add-on Registry')).not.toBeInTheDocument();

    const primaryNav = screen.getByRole('navigation', { name: 'Primary Navigation' });
    expect(within(primaryNav).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    const discoverBtn = within(primaryNav).getByRole('button', { name: /Discover/i });
    expect(within(primaryNav).getByRole('link', { name: 'Get App' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Tooling' })).toBeInTheDocument();
    expect(within(primaryNav).queryByRole('link', { name: /Status/i })).not.toBeInTheDocument();

    // Dropdown starts smoothly hidden (mounted with transition + opacity-0)
    const menuClosed = within(primaryNav).getByLabelText('Discover content categories');
    expect(menuClosed).toHaveAttribute('aria-hidden', 'true');
    expect(menuClosed.className).toContain('transition-all');
    expect(menuClosed.className).toContain('opacity-0');

    // Open Discover dropdown: 7 categories with /discover/:slug, text-base, and NO "All Discover"
    fireEvent.click(discoverBtn);
    const menu = screen.getByRole('menu', { name: 'Discover content categories' });
    expect(menu).toHaveAttribute('aria-hidden', 'false');
    expect(menu.className).toContain('opacity-100');
    expect(within(menu).queryByText('All Discover')).not.toBeInTheDocument();
    for (const [label, slug] of [
      ['Addons', 'addons'],
      ['Resource Packs', 'resource-packs'],
      ['Behavior Packs', 'behavior-packs'],
      ['Shaders', 'shaders'],
      ['Worlds', 'worlds'],
      ['Schematics', 'schematics'],
      ['Skins', 'skins'],
    ]) {
      const item = within(menu).getByRole('menuitem', { name: label });
      expect(item).toHaveAttribute('href', `/discover/${slug}`);
      expect(item.className).toContain('text-base');
    }
    expect(within(menu).queryByText('.mcaddon')).not.toBeInTheDocument();

    // Real footer exists without "Bedrock Edition" under brand and without "Web Hub"
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText('Content')).toBeInTheDocument();
    expect(within(footer).queryByText('Bedrock Edition')).not.toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: 'Addons' })).toHaveAttribute(
      'href',
      '/discover/addons',
    );
    expect(within(footer).getByRole('link', { name: 'Schematics' })).toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: 'Skins' })).toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: 'Development Tools' })).toHaveAttribute(
      'href',
      '/tooling',
    );
    expect(within(footer).getByRole('link', { name: 'Content Rules' })).toHaveAttribute(
      'href',
      '/legal/rules',
    );
    expect(within(footer).getByRole('link', { name: 'Terms of Use' })).toHaveAttribute(
      'href',
      '/legal/terms',
    );
    expect(within(footer).getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      '/legal/privacy',
    );
    expect(within(footer).getByRole('link', { name: 'Copyright & DMCA' })).toHaveAttribute(
      'href',
      '/legal/copyright',
    );
    expect(within(footer).queryByRole('link', { name: /System Status/i })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Web Hub');

    // Mobile bottom bar has Home + Discover popup without format badges
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });
    expect(within(mobileNav).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    const mobileDiscoverBtn = within(mobileNav).getByRole('button', { name: /Discover/i });
    fireEvent.click(mobileDiscoverBtn);
    const mobileMenu = screen.getByRole('menu', { name: 'Mobile Discover content categories' });
    expect(within(mobileMenu).getByRole('menuitem', { name: 'Shaders' })).toHaveAttribute(
      'href',
      '/discover/shaders',
    );
    expect(within(mobileMenu).queryByText('.mcstructure')).not.toBeInTheDocument();

    // Ensure no anchor anywhere points directly to bare /discover
    const allLinks = document.querySelectorAll('a[href]');
    allLinks.forEach((a) => {
      expect(a.getAttribute('href')).not.toBe('/discover');
    });

    const logoImgs = screen.getAllByAltText('Veinry logo') as HTMLImageElement[];
    expect(logoImgs.some((img) => img.src.includes('https://cdn.veinry.com/brand/app/'))).toBe(
      true,
    );
  });

  it('returns 404 on bare /discover and /discover/unknown, and renders /discover/addons', async () => {
    window.history.replaceState(null, '', '/discover');
    const first = render(
      <App
        bridge={new WebPlatformBridge()}
        healthFetcher={async () => MOCK_HEALTH}
      />,
    );
    expect(screen.getByText('404 • Not Found')).toBeInTheDocument();
    first.unmount();

    window.history.replaceState(null, '', '/discover/unknown');
    const second = render(
      <App
        bridge={new WebPlatformBridge()}
        healthFetcher={async () => MOCK_HEALTH}
      />,
    );
    expect(screen.getByText('404 • Not Found')).toBeInTheDocument();
    second.unmount();

    window.history.replaceState(null, '', '/');
    render(
      <App
        bridge={new WebPlatformBridge()}
        healthFetcher={async () => MOCK_HEALTH}
        authServices={{
          listCategories: async () => [],
          listBedrockVersions: async () => [],
        }}
        discoverFetcher={async () => ({
          projects: [],
          total: 0,
          page: 1,
          per_page: 20,
          total_pages: 1,
        })}
      />,
    );

    const primaryNav = screen.getByRole('navigation', { name: 'Primary Navigation' });
    fireEvent.click(within(primaryNav).getByRole('button', { name: /Discover/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Addons/i }));
    expect(window.location.pathname).toBe('/discover/addons');
    expect(screen.getByRole('heading', { name: 'Addons' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Discover Filters' })).toBeInTheDocument();

    fireEvent.click(within(primaryNav).getByRole('link', { name: 'Get App' }));
    expect(screen.getByText('Get the Veinry App')).toBeInTheDocument();

    fireEvent.click(within(primaryNav).getByRole('link', { name: 'Tooling' }));
    expect(screen.getByRole('heading', { name: 'Development Tools' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Available Now' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Planned' })).toBeInTheDocument();
    expect(screen.getByText('Veinry CLI (vein)')).toBeInTheDocument();
    expect(screen.getByText('CLI Hub Publishing (vein auth & vein publish)')).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Privacy Policy' }));
    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    const legalNav = screen.getByRole('navigation', { name: 'Legal Navigation' });
    fireEvent.click(within(legalNav).getByRole('link', { name: 'Copyright & DMCA' }));
    expect(screen.getByRole('heading', { name: 'Copyright & DMCA Policy' })).toBeInTheDocument();
  });

  it('returns 404 on removed /status route and exposes desktop profiles on Tauri bridge', async () => {
    window.history.replaceState(null, '', '/status');

    const webRender = render(
      <App
        bridge={new WebPlatformBridge()}
        healthFetcher={async () => MOCK_HEALTH}
      />,
    );
    expect(screen.getByText('404 • Not Found')).toBeInTheDocument();
    webRender.unmount();

    window.history.replaceState(null, '', '/');
    render(
      <App
        bridge={new TauriPlatformBridge('linux')}
        healthFetcher={async () => MOCK_HEALTH}
      />,
    );

    expect(screen.getByRole('complementary', { name: 'Launcher Navigation' })).toBeInTheDocument();
    expect(screen.getAllByText('Instances').length).toBeGreaterThan(0);
  });

  it('returns accurate SSR status codes (200 for / and /discover/addons, 404 for bare /discover)', () => {
    const home = renderSsr('/');
    expect(home.status).toBe(200);
    expect(home.html).toContain('Bedrock add-ons');
    expect(home.head).toContain('https://cdn.veinry.com/brand/social/avatar-512x512.png');
    expect(home.head).toContain('#181C24');

    const validDiscover = renderSsr('/discover/addons');
    expect(validDiscover.status).toBe(200);
    expect(validDiscover.html.replace(/<!-- -->/g, '')).toContain('Discover Filters');

    const bareDiscover = renderSsr('/discover');
    expect(bareDiscover.status).toBe(404);
    expect(bareDiscover.html).toContain('404 • Not Found');
    expect(bareDiscover.head).toContain('<title>404 Not Found - Veinry</title>');
    expect(bareDiscover.head).toContain('noindex, nofollow');

    const methodNotAllowed = renderSsr('/discover/addons', {
      statusOverride: 405,
      method: 'POST',
    });
    expect(methodNotAllowed.status).toBe(405);
    expect(methodNotAllowed.html).toContain('405 • Method Not Allowed');
    expect(methodNotAllowed.head).toContain('<title>405 Method Not Allowed - Veinry</title>');

    const serverErr = renderSsr('/', { statusOverride: 500 });
    expect(serverErr.status).toBe(500);
    expect(serverErr.html).toContain('500 • Server Error');
    expect(serverErr.head).toContain('<title>500 Server Error - Veinry</title>');

    // Verify SEO titles never contain em-dashes and private routes use noindex
    expect(home.head).toContain('<title>Veinry - Minecraft Bedrock Launcher &amp; Add-on Hub</title>');
    expect(home.head).not.toContain('—');
    expect(validDiscover.head).toContain('<title>Addons - Veinry</title>');
    expect(validDiscover.head).not.toContain('—');
    const projectPageSsr = renderSsr('/addons/clean-hud');
    expect(projectPageSsr.head).toContain('<title>Clean Hud - Minecraft Addon</title>');
    expect(projectPageSsr.head).toContain('property="og:site_name" content="Veinry"');
    expect(projectPageSsr.head).toContain('application/ld+json');

    // Single-category Discover is indexable with dedicated canonical & BreadcrumbList JSON-LD
    const singleCatDiscover = renderSsr('/discover/addons?category=ui-hud', {
      seoData: {
        categories: [
          {
            id: 'c1',
            slug: 'ui-hud',
            name: 'UI & HUD',
            project_types: ['addons'],
            created_at: '2026-12-01T00:00:00Z',
          },
        ],
      },
    });
    expect(singleCatDiscover.status).toBe(200);
    expect(singleCatDiscover.head).toContain('<title>UI &amp; HUD - Minecraft Addons</title>');
    expect(singleCatDiscover.head).toContain('index, follow');
    expect(singleCatDiscover.head).toContain(
      '<link rel="canonical" href="https://veinry.com/discover/addons?category=ui-hud" />',
    );
    expect(singleCatDiscover.head).toContain('BreadcrumbList');

    // Multi-filter / search queries use noindex + base canonical to avoid crawl traps
    const multiFilterDiscover = renderSsr('/discover/addons?category=ui-hud,magic&q=clean');
    expect(multiFilterDiscover.status).toBe(200);
    expect(multiFilterDiscover.head).toContain('noindex, follow');
    expect(multiFilterDiscover.head).toContain(
      '<link rel="canonical" href="https://veinry.com/discover/addons" />',
    );

    expect(renderSsr('/settings/profile').head).toContain('noindex, nofollow');
    expect(renderSsr('/moderation').head).toContain('noindex, nofollow');

    for (const path of [
      '/user/nord_builder',
      '/org/frost-studio',
      '/org/frost-studio/settings',
      '/org/frost-studio/settings/members',
      '/org/frost-studio/settings/projects',
      '/org/frost-studio/settings/analytics',
      '/addons/clean-hud',
      '/addons/clean-hud/settings',
      '/addons/clean-hud/settings/description',
      '/addons/clean-hud/settings/versions',
      '/addons/clean-hud/settings/gallery',
      '/addons/clean-hud/settings/license',
      '/addons/clean-hud/settings/links',
      '/settings/profile',
      '/settings/security',
      '/settings/sessions',
      '/settings/tokens',
      '/creator',
      '/creator/projects',
      '/creator/orgs',
      '/creator/analytics',
      '/creator/revenue',
    ]) {
      expect(renderSsr(path).status).toBe(200);
    }

    expect(renderSsr('/org/').status).toBe(404);
    expect(renderSsr('/org/frost-studio/unknown').status).toBe(404);
    expect(renderSsr('/org/frost-studio/settings/unknown').status).toBe(404);
    expect(renderSsr('/dashboard').status).toBe(404);
    expect(renderSsr('/organization/frost-studio').status).toBe(404);
    expect(renderSsr('/addons/clean-hud/settings/media').status).toBe(404);
    expect(renderSsr('/addons/clean-hud/settings/unknown').status).toBe(404);
    expect(renderSsr('/unknown-type/clean-hud').status).toBe(404);
  });
});
