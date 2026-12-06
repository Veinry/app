import type {
  CategoryInfo,
  ProjectDetail,
  PublicOrganizationProfile,
  PublicUserProfile,
} from '../api/client';
import {
  getDiscoverCategory,
  isValidDiscoverType,
  type DiscoverCategory,
} from '../constants/discover';

export type ErrorHttpStatus = 404 | 405 | 500;

export interface SsrSeoContext {
  project?: ProjectDetail | null;
  userProfile?: PublicUserProfile | null;
  orgProfile?: PublicOrganizationProfile | null;
  categories?: CategoryInfo[];
}

export interface RouteSeoMeta {
  title: string;
  description: string;
  status: number;
  robots: 'index, follow' | 'noindex, nofollow' | 'noindex, follow';
  canonicalPath: string | null;
  ogImage?: string | null;
  keywords?: string[];
  jsonLd?: Record<string, unknown> | null;
}

const DEFAULT_DESCRIPTION =
  'Cross-platform Minecraft: Bedrock Edition launcher and verified add-on hub with direct downloads.';
const DEFAULT_OG_IMAGE = 'https://cdn.veinry.com/brand/social/avatar-512x512.png';

const PROJECT_TYPE_SEO_LABEL: Record<DiscoverCategory['slug'], string> = {
  addons: 'Minecraft Addon',
  'resource-packs': 'Minecraft Resource Pack',
  'behavior-packs': 'Minecraft Behavior Pack',
  shaders: 'Minecraft Shader',
  worlds: 'Minecraft World',
  schematics: 'Minecraft Schematic',
  skins: 'Minecraft Skin',
};

export function formatProjectSeoTitle(name: string, projectType: DiscoverCategory['slug']): string {
  return `${name} - ${PROJECT_TYPE_SEO_LABEL[projectType]}`;
}

function formatSlugLabel(slug: string): string {
  return decodeURIComponent(slug)
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function resolveCategoryDisplayName(slug: string, categories?: CategoryInfo[]): string {
  const match = categories?.find((c) => c.slug.toLowerCase() === slug.toLowerCase());
  return match?.name ?? formatSlugLabel(slug);
}

export function resolveRouteSeo(
  rawUrl: string,
  statusOverride?: ErrorHttpStatus,
  context: SsrSeoContext = {},
  baseUrl = 'https://veinry.com',
): RouteSeoMeta {
  const parsed = new URL(rawUrl, baseUrl);
  const p = parsed.pathname || '/';

  if (statusOverride === 405) {
    return {
      title: '405 Method Not Allowed - Veinry',
      description: 'The requested HTTP method is not supported for this page.',
      status: 405,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (statusOverride === 500) {
    return {
      title: '500 Server Error - Veinry',
      description: 'An unexpected server error occurred while rendering this page.',
      status: 500,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (statusOverride === 404) {
    return {
      title: '404 Not Found - Veinry',
      description: 'The requested Veinry page could not be found.',
      status: 404,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (p === '/') {
    return {
      title: 'Veinry - Minecraft Bedrock Launcher & Add-on Hub',
      description: DEFAULT_DESCRIPTION,
      status: 200,
      robots: 'index, follow',
      canonicalPath: '/',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Veinry',
        url: baseUrl,
        description: DEFAULT_DESCRIPTION,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${baseUrl}/discover/addons?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    };
  }

  if (p === '/download') {
    return {
      title: 'Get App - Veinry',
      description:
        'Download Veinry for Windows, Linux, and Android to manage Bedrock profiles and install packs directly.',
      status: 200,
      robots: 'index, follow',
      canonicalPath: '/download',
    };
  }

  if (p === '/tooling') {
    return {
      title: 'Development Tools - Veinry',
      description:
        'Overview of upcoming Minecraft: Bedrock Edition creator and developer tools on Veinry.',
      status: 200,
      robots: 'index, follow',
      canonicalPath: '/tooling',
    };
  }

  if (p === '/legal' || p === '/legal/' || p === '/legal/rules' || p === '/legal/content-rules') {
    return {
      title: 'Content Rules - Veinry',
      description: 'Submission standards, allowed Bedrock packs, and moderation rules on Veinry.',
      status: 200,
      robots: 'index, follow',
      canonicalPath: '/legal/rules',
    };
  }

  if (p === '/legal/terms' || p === '/legal/terms-of-use') {
    return {
      title: 'Terms of Use - Veinry',
      description: 'Terms governing use of Veinry Web and the Veinry Launcher.',
      status: 200,
      robots: 'index, follow',
      canonicalPath: '/legal/terms',
    };
  }

  if (p === '/legal/privacy' || p === '/legal/privacy-policy') {
    return {
      title: 'Privacy Policy - Veinry',
      description: 'How Veinry handles account, session, and local launcher data.',
      status: 200,
      robots: 'index, follow',
      canonicalPath: '/legal/privacy',
    };
  }

  if (p === '/legal/copyright' || p === '/legal/dmca') {
    return {
      title: 'Copyright & DMCA Policy - Veinry',
      description: 'Copyright, licensing, trademark notices, and DMCA reporting on Veinry.',
      status: 200,
      robots: 'index, follow',
      canonicalPath: '/legal/copyright',
    };
  }

  if (p === '/instances' || p === '/profiles' || p === '/versions' || p === '/library') {
    const title =
      p === '/versions'
        ? 'Bedrock Versions - Veinry'
        : p === '/library'
          ? 'Local Pack Library - Veinry'
          : 'Instances - Veinry';
    return {
      title,
      description: 'Manage isolated local Minecraft: Bedrock Edition instances.',
      status: 200,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (p === '/login' || p.startsWith('/auth/callback/')) {
    return {
      title: 'Sign In - Veinry',
      description: 'Sign in to your Veinry account to publish projects and manage organizations.',
      status: 200,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (
    p === '/settings' ||
    p === '/settings/' ||
    p === '/settings/profile' ||
    p === '/settings/security' ||
    p === '/settings/sessions' ||
    p === '/settings/tokens'
  ) {
    return {
      title: 'Account Settings - Veinry',
      description: 'Manage your Veinry profile, security, active sessions, and API tokens.',
      status: 200,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (
    p === '/creator' ||
    p === '/creator/' ||
    p === '/creator/projects' ||
    p === '/creator/orgs' ||
    p === '/creator/analytics' ||
    p === '/creator/revenue'
  ) {
    return {
      title: 'Creator Dashboard - Veinry',
      description: 'Manage your Veinry projects and organizations.',
      status: 200,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (
    p === '/moderation' ||
    p === '/moderation/' ||
    p === '/moderation/projects' ||
    p === '/moderation/categories' ||
    p === '/moderation/users' ||
    p === '/moderation/logs'
  ) {
    return {
      title: 'Moderation - Veinry',
      description: 'Veinry moderation workspace.',
      status: 200,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (p.startsWith('/user/')) {
    const username = p.slice('/user/'.length);
    if (username.length > 0 && !username.includes('/')) {
      const profile = context.userProfile;
      const decoded = profile?.username ?? decodeURIComponent(username);
      const description =
        profile?.bio?.trim() ||
        `Browse Minecraft Bedrock projects published by @${decoded} on Veinry.`;
      const canonicalPath = `/user/${encodeURIComponent(decoded)}`;
      return {
        title: `@${decoded} - Veinry`,
        description,
        status: 200,
        robots: 'index, follow',
        canonicalPath,
        ogImage: profile?.avatar_url ?? DEFAULT_OG_IMAGE,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          mainEntity: {
            '@type': 'Person',
            name: `@${decoded}`,
            url: `${baseUrl}${canonicalPath}`,
            ...(profile?.avatar_url ? { image: profile.avatar_url } : {}),
            ...(profile?.bio?.trim() ? { description: profile.bio.trim() } : {}),
          },
        },
      };
    }
    return {
      title: '404 Not Found - Veinry',
      description: 'The requested Veinry page could not be found.',
      status: 404,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (p.startsWith('/org/')) {
    const rest = p.slice('/org/'.length);
    const parts = rest.split('/').filter(Boolean);
    if (parts.length === 1 && rest.length > 0) {
      const org = context.orgProfile;
      const slug = org?.slug ?? decodeURIComponent(parts[0]);
      const name = org?.name ?? formatSlugLabel(slug);
      const description =
        org?.bio?.trim() ||
        `Explore Minecraft Bedrock creations and members from ${name} on Veinry.`;
      const canonicalPath = `/org/${encodeURIComponent(slug)}`;
      return {
        title: `${name} - Veinry`,
        description,
        status: 200,
        robots: 'index, follow',
        canonicalPath,
        ogImage: org?.avatar_url ?? DEFAULT_OG_IMAGE,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name,
          url: `${baseUrl}${canonicalPath}`,
          ...(org?.avatar_url ? { logo: org.avatar_url } : {}),
          ...(org?.bio?.trim() ? { description: org.bio.trim() } : {}),
        },
      };
    }
    if (
      (parts.length === 2 && parts[1] === 'settings') ||
      (parts.length === 3 &&
        parts[1] === 'settings' &&
        (parts[2] === 'profile' ||
          parts[2] === 'members' ||
          parts[2] === 'projects' ||
          parts[2] === 'analytics'))
    ) {
      return {
        title: 'Organization Settings - Veinry',
        description: 'Manage Veinry organization profile, members, and projects.',
        status: 200,
        robots: 'noindex, nofollow',
        canonicalPath: null,
      };
    }
    return {
      title: '404 Not Found - Veinry',
      description: 'The requested Veinry page could not be found.',
      status: 404,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (p.startsWith('/discover/')) {
    const slug = p.slice('/discover/'.length);
    const cat = !slug.includes('/') ? getDiscoverCategory(slug) : undefined;
    if (cat) {
      const categorySlugs = (parsed.searchParams.get('category') ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const q = (parsed.searchParams.get('q') ?? '').trim();
      const env = (parsed.searchParams.get('environment') ?? '').trim();
      const ver = (parsed.searchParams.get('version') ?? '').trim();
      const pageParam = parsed.searchParams.get('page');
      const isPageOne = !pageParam || pageParam === '1';

      if (categorySlugs.length === 1 && !q && !env && !ver && isPageOne) {
        const catSlug = categorySlugs[0];
        const catName = resolveCategoryDisplayName(catSlug, context.categories);
        const canonicalPath = `/discover/${cat.slug}?category=${encodeURIComponent(catSlug)}`;
        return {
          title: `${catName} - Minecraft ${cat.label}`,
          description: `Browse ${catName} ${cat.label.toLowerCase()} for Minecraft: Bedrock Edition. Direct downloads and manifest checks on Veinry.`,
          status: 200,
          robots: 'index, follow',
          canonicalPath,
          keywords: [catName, `Minecraft ${cat.label}`, 'Minecraft Bedrock', 'Veinry'],
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
                  {
                    '@type': 'ListItem',
                    position: 2,
                    name: cat.label,
                    item: `${baseUrl}/discover/${cat.slug}`,
                  },
                  {
                    '@type': 'ListItem',
                    position: 3,
                    name: catName,
                    item: `${baseUrl}${canonicalPath}`,
                  },
                ],
              },
              {
                '@type': 'CollectionPage',
                name: `${catName} - Minecraft ${cat.label}`,
                url: `${baseUrl}${canonicalPath}`,
              },
            ],
          },
        };
      }

      const hasFacetedQuery =
        categorySlugs.length > 0 || Boolean(q) || Boolean(env) || Boolean(ver) || !isPageOne;

      return {
        title: `${cat.label} - Veinry`,
        description: cat.desc,
        status: 200,
        robots: hasFacetedQuery ? 'noindex, follow' : 'index, follow',
        canonicalPath: `/discover/${cat.slug}`,
        keywords: [`Minecraft ${cat.label}`, 'Minecraft Bedrock', cat.ext, 'Veinry'],
        jsonLd: hasFacetedQuery
          ? null
          : {
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'BreadcrumbList',
                  itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
                    {
                      '@type': 'ListItem',
                      position: 2,
                      name: cat.label,
                      item: `${baseUrl}/discover/${cat.slug}`,
                    },
                  ],
                },
                {
                  '@type': 'CollectionPage',
                  name: `Minecraft Bedrock ${cat.label}`,
                  description: cat.desc,
                  url: `${baseUrl}/discover/${cat.slug}`,
                },
              ],
            },
      };
    }
    return {
      title: '404 Not Found - Veinry',
      description: 'The requested Veinry page could not be found.',
      status: 404,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  const parts = p.split('/').filter(Boolean);
  if (parts.length === 2 && isValidDiscoverType(parts[0])) {
    const project = context.project;
    const projectType = parts[0];
    const typeLabel = PROJECT_TYPE_SEO_LABEL[projectType];
    const discoverCat = getDiscoverCategory(projectType);
    const slug = project?.slug ?? decodeURIComponent(parts[1]);
    const name = project?.name ?? formatSlugLabel(parts[1]);
    const title = formatProjectSeoTitle(name, projectType);
    const categoryNames = (project?.categories ?? []).map((c) =>
      resolveCategoryDisplayName(c, context.categories),
    );
    const baseDescription =
      project?.summary?.trim() ||
      `Download ${name} (${typeLabel}) for Minecraft: Bedrock Edition on Veinry.`;
    const description =
      categoryNames.length > 0 && baseDescription.length < 130
        ? `${baseDescription} Categories: ${categoryNames.join(', ')}.`
        : baseDescription;
    const canonicalPath = `/${projectType}/${encodeURIComponent(slug)}`;
    const ogImage = project?.icon_url ?? project?.gallery?.[0]?.image_url ?? DEFAULT_OG_IMAGE;

    const breadcrumbItems: Array<Record<string, unknown>> = [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: discoverCat?.label ?? typeLabel,
        item: `${baseUrl}/discover/${projectType}`,
      },
    ];
    if (project?.categories?.[0]) {
      const firstSlug = project.categories[0];
      const firstName = resolveCategoryDisplayName(firstSlug, context.categories);
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 3,
        name: firstName,
        item: `${baseUrl}/discover/${projectType}?category=${encodeURIComponent(firstSlug)}`,
      });
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 4,
        name,
        item: `${baseUrl}${canonicalPath}`,
      });
    } else {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 3,
        name,
        item: `${baseUrl}${canonicalPath}`,
      });
    }

    const isSoftware =
      projectType === 'addons' ||
      projectType === 'resource-packs' ||
      projectType === 'behavior-packs' ||
      projectType === 'shaders';

    const entityNode: Record<string, unknown> = {
      '@type': isSoftware ? 'SoftwareApplication' : 'CreativeWork',
      name,
      description,
      url: `${baseUrl}${canonicalPath}`,
      image: ogImage,
      ...(isSoftware
        ? {
            applicationCategory: categoryNames[0] ?? typeLabel,
            operatingSystem: 'Windows, Linux, Android',
          }
        : {
            genre: categoryNames.length > 0 ? categoryNames : [typeLabel],
          }),
      ...(project
        ? {
            datePublished: project.created_at,
            dateModified: project.updated_at,
            author: {
              '@type': project.owner.owner_type === 'organization' ? 'Organization' : 'Person',
              name: project.owner.name,
              url:
                project.owner.owner_type === 'organization'
                  ? `${baseUrl}/org/${encodeURIComponent(project.owner.slug)}`
                  : `${baseUrl}/user/${encodeURIComponent(project.owner.slug)}`,
            },
            interactionStatistic: {
              '@type': 'InteractionCounter',
              interactionType: 'https://schema.org/DownloadAction',
              userInteractionCount: project.total_downloads,
            },
          }
        : {}),
    };

    return {
      title,
      description,
      status: 200,
      robots: project && project.visibility !== 'public' ? 'noindex, nofollow' : 'index, follow',
      canonicalPath,
      ogImage,
      keywords: [...categoryNames, typeLabel, 'Minecraft Bedrock', 'Veinry'],
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: breadcrumbItems,
          },
          entityNode,
        ],
      },
    };
  }

  if (parts.length === 3 && isValidDiscoverType(parts[0]) && parts[2] === 'settings') {
    return {
      title: 'Project Settings - Veinry',
      description: 'Manage your Veinry project metadata, releases, and publishing status.',
      status: 200,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  if (
    parts.length === 4 &&
    isValidDiscoverType(parts[0]) &&
    parts[2] === 'settings' &&
    (parts[3] === 'description' ||
      parts[3] === 'versions' ||
      parts[3] === 'gallery' ||
      parts[3] === 'license' ||
      parts[3] === 'links')
  ) {
    return {
      title: 'Project Settings - Veinry',
      description: 'Manage your Veinry project metadata, releases, and publishing status.',
      status: 200,
      robots: 'noindex, nofollow',
      canonicalPath: null,
    };
  }

  return {
    title: '404 Not Found - Veinry',
    description: 'The requested Veinry page could not be found.',
    status: 404,
    robots: 'noindex, nofollow',
    canonicalPath: null,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonLdStringify(obj: Record<string, unknown>): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export function renderSeoHeadTags(seo: RouteSeoMeta, baseUrl = 'https://veinry.com'): string {
  const title = escapeHtml(seo.title);
  const desc = escapeHtml(seo.description);
  const ogUrl = escapeHtml(`${baseUrl}${seo.canonicalPath ?? '/'}`);
  const ogImage = escapeHtml(seo.ogImage ?? DEFAULT_OG_IMAGE);
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}" />`,
    seo.keywords && seo.keywords.length > 0
      ? `<meta name="keywords" content="${escapeHtml(seo.keywords.join(', '))}" />`
      : null,
    `<meta name="robots" content="${seo.robots}" />`,
    seo.canonicalPath
      ? `<link rel="canonical" href="${escapeHtml(`${baseUrl}${seo.canonicalPath}`)}" />`
      : null,
    `<meta property="og:site_name" content="Veinry" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${ogUrl}" />`,
    `<meta property="og:image" content="${ogImage}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
    `<meta name="twitter:image" content="${ogImage}" />`,
    `<meta name="theme-color" content="#181C24" />`,
    seo.jsonLd
      ? `<script type="application/ld+json">${safeJsonLdStringify(seo.jsonLd)}</script>`
      : null,
  ].filter(Boolean);

  return tags.join('\n    ');
}
