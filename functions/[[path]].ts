import { render } from '../dist/server/entry-server.js';
import {
  buildRobotsTxt,
  buildSitemapXml,
  fallbackErrorHtml,
  injectSsrHtml,
  resolveSsrSeoData,
} from '../src/ssr/runtime';

interface PagesEnv {
  ASSETS: {
    fetch(input: Request | URL | string): Promise<Response>;
  };
  API_PUBLIC_URL?: string;
  VITE_API_BASE_URL?: string;
  APP_PUBLIC_URL?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

let cachedTemplate: string | null = null;

async function getHtmlTemplate(env: PagesEnv, requestUrl: string): Promise<string> {
  if (cachedTemplate) return cachedTemplate;
  const res = await env.ASSETS.fetch(new URL('/index.html', requestUrl));
  if (!res.ok) {
    throw new Error(`Failed to fetch index.html template (${res.status})`);
  }
  cachedTemplate = await res.text();
  return cachedTemplate;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  const apiBaseUrl = (
    env.API_PUBLIC_URL ??
    env.VITE_API_BASE_URL ??
    'https://api.veinry.com'
  ).replace(/\/+$/, '');
  const appBaseUrl = (env.APP_PUBLIC_URL ?? url.origin).replace(/\/+$/, '');

  if (url.pathname === '/robots.txt' && (method === 'GET' || method === 'HEAD')) {
    return new Response(method === 'HEAD' ? null : buildRobotsTxt(appBaseUrl), {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (url.pathname === '/sitemap.xml' && (method === 'GET' || method === 'HEAD')) {
    const xml = await buildSitemapXml(appBaseUrl, apiBaseUrl);
    return new Response(method === 'HEAD' ? null : xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  const fullUrl = `${url.pathname}${url.search}`;

  try {
    const template = await getHtmlTemplate(env, request.url);

    if (method !== 'GET' && method !== 'HEAD') {
      const rendered = render(fullUrl, {
        statusOverride: 405,
        method,
        baseUrl: appBaseUrl,
      });
      const html = injectSsrHtml(template, rendered);
      return new Response(html, {
        status: 405,
        headers: {
          Allow: 'GET, HEAD',
          'Content-Type': 'text/html; charset=utf-8',
        },
      });
    }

    const { statusOverride, seoData } = await resolveSsrSeoData(
      fullUrl,
      apiBaseUrl,
      appBaseUrl,
    );
    const rendered = render(fullUrl, {
      statusOverride,
      seoData,
      baseUrl: appBaseUrl,
    });
    const html = injectSsrHtml(template, rendered);

    return new Response(method === 'HEAD' ? null : html, {
      status: rendered.status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      },
    });
  } catch {
    try {
      const template = await getHtmlTemplate(env, request.url);
      const rendered = render(fullUrl, {
        statusOverride: 500,
        baseUrl: appBaseUrl,
      });
      const html = injectSsrHtml(template, rendered);
      return new Response(html, {
        status: 500,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    } catch {
      return new Response(
        fallbackErrorHtml(
          500,
          'Server Error',
          'Veinry encountered an unexpected error while rendering this page.',
        ),
        {
          status: 500,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        },
      );
    }
  }
}
