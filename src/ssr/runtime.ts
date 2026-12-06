import type {
  CategoryInfo,
  ProjectDetail,
  PublicOrganizationProfile,
  PublicUserProfile,
  SitemapResponse,
} from '../api/client';
import { DISCOVER_CATEGORIES, isValidDiscoverType } from '../constants/discover';
import type { ErrorHttpStatus, SsrSeoContext } from '../seo/routeMeta';

export type SsrRenderFn = (
  url: string,
  options?: {
    statusOverride?: ErrorHttpStatus;
    method?: string;
    seoData?: SsrSeoContext;
    baseUrl?: string;
  },
) => { html: string; head: string; status: number };

let cachedCategories: { expiresAt: number; items: CategoryInfo[] } | null = null;

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 1200,
): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      return { status: res.status, data: null };
    }
    const data = (await res.json()) as T;
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

async function getCachedCategories(apiBaseUrl: string): Promise<CategoryInfo[]> {
  const now = Date.now();
  if (cachedCategories && cachedCategories.expiresAt > now) {
    return cachedCategories.items;
  }
  const res = await fetchJsonWithTimeout<{ categories: CategoryInfo[] }>(
    `${apiBaseUrl}/api/v1/categories`,
    1000,
  );
  if (res.data?.categories) {
    cachedCategories = { expiresAt: now + 60_000, items: res.data.categories };
    return res.data.categories;
  }
  return cachedCategories?.items ?? [];
}

export async function resolveSsrSeoData(
  rawUrl: string,
  apiBaseUrl: string,
  appBaseUrl: string,
): Promise<{
  statusOverride?: 404;
  seoData: SsrSeoContext;
}> {
  const parsed = new URL(rawUrl, appBaseUrl);
  const p = parsed.pathname || '/';

  if (p.startsWith('/discover/')) {
    const typeSlug = p.slice('/discover/'.length);
    if (
      !typeSlug.includes('/') &&
      isValidDiscoverType(typeSlug) &&
      parsed.searchParams.has('category')
    ) {
      const categories = await getCachedCategories(apiBaseUrl);
      return { seoData: { categories } };
    }
    return { seoData: {} };
  }

  if (p.startsWith('/user/')) {
    const username = p.slice('/user/'.length);
    if (username && !username.includes('/')) {
      const res = await fetchJsonWithTimeout<PublicUserProfile>(
        `${apiBaseUrl}/api/v1/users/${encodeURIComponent(decodeURIComponent(username))}`,
      );
      if (res.status === 404) return { statusOverride: 404, seoData: {} };
      if (res.data) return { seoData: { userProfile: res.data } };
    }
    return { seoData: {} };
  }

  if (p.startsWith('/org/')) {
    const parts = p.slice('/org/'.length).split('/').filter(Boolean);
    if (parts.length === 1) {
      const res = await fetchJsonWithTimeout<PublicOrganizationProfile>(
        `${apiBaseUrl}/api/v1/organizations/${encodeURIComponent(decodeURIComponent(parts[0]))}`,
      );
      if (res.status === 404) return { statusOverride: 404, seoData: {} };
      if (res.data) return { seoData: { orgProfile: res.data } };
    }
    return { seoData: {} };
  }

  const parts = p.split('/').filter(Boolean);
  if (parts.length === 2 && isValidDiscoverType(parts[0])) {
    const [projRes, categories] = await Promise.all([
      fetchJsonWithTimeout<ProjectDetail>(
        `${apiBaseUrl}/api/v1/projects/by-route/${parts[0]}/${encodeURIComponent(decodeURIComponent(parts[1]))}`,
      ),
      getCachedCategories(apiBaseUrl),
    ]);
    if (projRes.status === 404) return { statusOverride: 404, seoData: {} };
    if (projRes.data) return { seoData: { project: projRes.data, categories } };
    return { seoData: { categories } };
  }

  return { seoData: {} };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildRobotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /settings',
    'Disallow: /creator',
    'Disallow: /moderation',
    'Disallow: /login',
    'Disallow: /auth/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export async function buildSitemapXml(
  origin: string,
  apiBaseUrl: string,
): Promise<string> {
  const res = await fetchJsonWithTimeout<SitemapResponse>(
    `${apiBaseUrl}/api/v1/seo/sitemap`,
    1500,
  );
  const sitemap = res.data;

  const entries: Array<{ loc: string; lastmod?: string; changefreq?: string; priority?: string }> =
    [
      { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${origin}/download`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${origin}/tooling`, changefreq: 'monthly', priority: '0.6' },
      { loc: `${origin}/legal/content-rules`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${origin}/legal/terms`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${origin}/legal/privacy`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${origin}/legal/copyright`, changefreq: 'monthly', priority: '0.5' },
    ];

  for (const cat of DISCOVER_CATEGORIES) {
    entries.push({
      loc: `${origin}/discover/${cat.slug}`,
      changefreq: 'daily',
      priority: '0.9',
    });
  }

  if (sitemap) {
    for (const c of sitemap.categories) {
      const targetTypes =
        c.project_types.length > 0
          ? c.project_types
          : DISCOVER_CATEGORIES.map((dc) => dc.slug);
      for (const pt of targetTypes) {
        entries.push({
          loc: `${origin}/discover/${pt}?category=${encodeURIComponent(c.slug)}`,
          changefreq: 'daily',
          priority: '0.8',
        });
      }
    }

    for (const proj of sitemap.projects) {
      entries.push({
        loc: `${origin}/${proj.project_type}/${encodeURIComponent(proj.slug)}`,
        lastmod: proj.updated_at,
        changefreq: 'weekly',
        priority: '0.8',
      });
    }

    for (const u of sitemap.users) {
      entries.push({
        loc: `${origin}/user/${encodeURIComponent(u.slug)}`,
        lastmod: u.updated_at,
        changefreq: 'weekly',
        priority: '0.5',
      });
    }

    for (const o of sitemap.organizations) {
      entries.push({
        loc: `${origin}/org/${encodeURIComponent(o.slug)}`,
        lastmod: o.updated_at,
        changefreq: 'weekly',
        priority: '0.6',
      });
    }
  }

  const urlsXml = entries
    .map((entry) => {
      const parts = [`<loc>${escapeXml(entry.loc)}</loc>`];
      if (entry.lastmod) parts.push(`<lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
      if (entry.changefreq) parts.push(`<changefreq>${entry.changefreq}</changefreq>`);
      if (entry.priority) parts.push(`<priority>${entry.priority}</priority>`);
      return `  <url>${parts.join('')}</url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}

export function injectSsrHtml(template: string, rendered: { html: string; head: string }): string {
  return template
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace('<!--app-head-->', rendered.head)
    .replace('<!--app-html-->', rendered.html);
}

export function fallbackErrorHtml(status: number, title: string, message: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${status} ${title} - Veinry</title>
    <meta name="robots" content="noindex, nofollow" />
  </head>
  <body style="background:#181C24;color:#ECEFF4;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;margin:0;">
    <main style="max-width:480px;width:100%;background:#222834;border:2px solid #354052;padding:24px;">
      <p style="font-family:monospace;font-size:12px;color:#F87171;margin:0 0 8px;">${status} • ${title}</p>
      <h1 style="font-size:24px;margin:0 0 8px;">${title}</h1>
      <p style="color:#A6B3C5;margin:0 0 16px;">${message}</p>
      <a href="/" style="display:inline-block;background:#5EB2E5;color:#0D151C;font-weight:700;padding:8px 16px;text-decoration:none;">Back to Home</a>
    </main>
  </body>
</html>`;
}
