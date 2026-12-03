import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { createServer as createViteServer } from 'vite';

const isProd = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 3000);
const rootDir = process.cwd();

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
      try {
        const url = req.url ?? '/';
        const rawTemplate = await readFile(resolve(rootDir, 'index.html'), 'utf-8');
        const template = await vite.transformIndexHtml(url, rawTemplate);
        const { render } = (await vite.ssrLoadModule('/src/entry-server.tsx')) as {
          render: (url: string) => { html: string; head: string; status: number };
        };
        const rendered = render(url);
        const html = template
          .replace('<!--app-head-->', rendered.head)
          .replace('<!--app-html-->', rendered.html);

        res.statusCode = rendered.status;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        res.statusCode = 500;
        res.end((err as Error).stack ?? 'SSR Error');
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
    render: (url: string) => { html: string; head: string; status: number };
  };

  Bun.serve({
    hostname: '127.0.0.1',
    port,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname.startsWith('/assets/')) {
        const filePath = resolve(clientDir, `.${url.pathname}`);
        if (filePath.startsWith(clientDir)) {
          const file = Bun.file(filePath);
          if (await file.exists()) {
            const ext = extname(filePath);
            return new Response(file, {
              headers: {
                'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
                'Cache-Control': 'public, max-age=31536000, immutable',
              },
            });
          }
        }
      }

      const rendered = ssrEntry.render(`${url.pathname}${url.search}`);
      const html = template
        .replace('<!--app-head-->', rendered.head)
        .replace('<!--app-html-->', rendered.html);

      return new Response(html, {
        status: rendered.status,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
        },
      });
    },
  });

  console.log(`Veinry Thin-SSR (prod) listening on http://127.0.0.1:${port}`);
}
