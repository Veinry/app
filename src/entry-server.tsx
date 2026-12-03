import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import { isValidDiscoverType } from './constants/discover';
import { WebPlatformBridge } from './platform/web-bridge';

export interface SsrRenderResult {
  html: string;
  head: string;
  status: number;
}

function resolveHttpStatus(rawUrl: string): number {
  const parsed = new URL(rawUrl, 'https://veinry.com');
  const p = parsed.pathname || '/';

  if (
    p === '/' ||
    p === '/login' ||
    p === '/settings' ||
    p === '/settings/' ||
    p === '/settings/profile' ||
    p === '/settings/security' ||
    p === '/settings/sessions' ||
    p === '/settings/tokens' ||
    p === '/dashboard' ||
    p === '/dashboard/' ||
    p === '/dashboard/projects' ||
    p === '/dashboard/organizations' ||
    p === '/dashboard/analytics' ||
    p === '/dashboard/revenue' ||
    p === '/download' ||
    p === '/tooling' ||
    p === '/status' ||
    p === '/profiles' ||
    p.startsWith('/auth/callback/')
  ) {
    return 200;
  }

  if (p.startsWith('/user/')) {
    const username = p.slice('/user/'.length);
    return username.length > 0 && !username.includes('/') ? 200 : 404;
  }

  if (p.startsWith('/discover/')) {
    const slug = p.slice('/discover/'.length);
    return !slug.includes('/') && isValidDiscoverType(slug) ? 200 : 404;
  }

  return 404;
}

export function render(url: string): SsrRenderResult {
  const safePath = url.split('?')[0] || '/';
  const bridge = new WebPlatformBridge();
  const status = resolveHttpStatus(url);

  const html = renderToString(
    <StrictMode>
      <App bridge={bridge} initialPath={url} />
    </StrictMode>,
  );

  const head = [
    `<meta name="description" content="Veinry cross-platform Minecraft: Bedrock Edition launcher and verified add-on hub." />`,
    `<meta property="og:title" content="Veinry — Bedrock Launcher & Add-on Hub" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="https://veinry.com${safePath}" />`,
    `<meta property="og:image" content="https://cdn.veinry.com/brand/social/avatar-512x512.png" />`,
    `<meta name="theme-color" content="#181C24" />`,
  ].join('\n    ');

  return { html, head, status };
}
