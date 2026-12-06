import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  buildRobotsTxt,
  buildSitemapXml,
  fallbackErrorHtml,
  injectSsrHtml,
  resolveSsrSeoData,
  type SsrRenderFn,
} from './src/ssr/runtime';

const isProd = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 3000);
const rootDir = process.cwd();
const apiBaseUrl = (
  process.env.API_PUBLIC_URL ??
  process.env.VITE_API_BASE_URL ??
  process.env.VITE_API_URL ??
  'http://127.0.0.1:8080'
).replace(/\/+$/, '');
const appBaseUrl = (process.env.APP_PUBLIC_URL ?? 'https://veinry.com').replace(/\/+$/, '');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

if (!isProd) {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'custom',
  });

  const http = await import('node:http');
  const server = http.createServer((req, res) => {
    vite.middlewares(req, res, async () => {
      const url = req.url ?? '/';
      const method = (req.method ?? 'GET').toUpperCase();
      const pathname = url.split('?')[0] || '/';

      try {
        if (pathname === '/robots.txt' && (method === 'GET' || method === 'HEAD')) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(method === 'HEAD' ? '' : buildRobotsTxt(appBaseUrl));
          return;
        }

        if (pathname === '/sitemap.xml' && (method === 'GET' || method === 'HEAD')) {
          const xml = await buildSitemapXml(appBaseUrl, apiBaseUrl);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/xml; charset=utf-8');
          res.setHeader('Cache-Control', 'public, max-age=300');
          res.end(method === 'HEAD' ? '' : xml);
          return;
        }

        const rawTemplate = await readFile(resolve(rootDir, 'index.html'), 'utf-8');
        const template = await vite.transformIndexHtml(url, rawTemplate);
        const { render } = (await vite.ssrLoadModule('/src/entry-server.tsx')) as {
          render: SsrRenderFn;
        };

        if (method !== 'GET' && method !== 'HEAD') {
          const rendered = render(url, { statusOverride: 405, method, baseUrl: appBaseUrl });
          const html = injectSsrHtml(template, rendered);
          res.statusCode = 405;
          res.setHeader('Allow', 'GET, HEAD');
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
          return;
        }

        const { statusOverride, seoData } = await resolveSsrSeoData(url, apiBaseUrl, appBaseUrl);
        const rendered = render(url, { statusOverride, seoData, baseUrl: appBaseUrl });
        const html = injectSsrHtml(template, rendered);

        res.statusCode = rendered.status;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(method === 'HEAD' ? '' : html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(
          fallbackErrorHtml(
            500,
            'Server Error',
            'Veinry encountered an unexpected error while rendering this page.',
          ),
        );
      }
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Veinry Thin-SSR (dev) listening on http://127.0.0.1:${port}`);
  });
} else {
  const clientDir = resolve(rootDir, 'dist/client');
  const template = await readFile(join(clientDir, 'index.html'), 'utf-8');
  const ssrEntry = (await import(resolve(rootDir, 'dist/server/entry-server.js'))) as {
    render: SsrRenderFn;
  };

  Bun.serve({
    hostname: '127.0.0.1',
    port,
    async fetch(req) {
      const url = new URL(req.url);
      const method = req.method.toUpperCase();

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

      if ((method === 'GET' || method === 'HEAD') && url.pathname.startsWith('/assets/')) {
        const filePath = resolve(clientDir, `.${url.pathname}`);
        if (filePath.startsWith(clientDir)) {
          const file = Bun.file(filePath);
          if (await file.exists()) {
            const ext = extname(filePath);
            return new Response(method === 'HEAD' ? null : file, {
              headers: {
                'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
                'Cache-Control': 'public, max-age=31536000, immutable',
              },
            });
          }
        }
      }

      const fullUrl = `${url.pathname}${url.search}`;

      try {
        if (method !== 'GET' && method !== 'HEAD') {
          const rendered = ssrEntry.render(fullUrl, {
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
        const rendered = ssrEntry.render(fullUrl, {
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
          const rendered = ssrEntry.render(fullUrl, {
            statusOverride: 500,
            baseUrl: appBaseUrl,
          });
          const html = injectSsrHtml(template, rendered);
          return new Response(html, {
            status: 500,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
            },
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
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
              },
            },
          );
        }
      }
    },
  });

  console.log(`Veinry Thin-SSR (prod) listening on http://127.0.0.1:${port}`);
}
