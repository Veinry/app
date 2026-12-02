import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import { WebPlatformBridge } from './platform/web-bridge';

export interface SsrRenderResult {
  html: string;
  head: string;
}

export function render(url: string): SsrRenderResult {
  const safePath = url.split('?')[0] || '/';
  const bridge = new WebPlatformBridge();

  const html = renderToString(
    <StrictMode>
      <App bridge={bridge} />
    </StrictMode>,
  );

  const head = [
    `<meta name="description" content="Veinry cross-platform Minecraft: Bedrock Edition launcher and verified add-on hub." />`,
    `<meta property="og:title" content="Veinry — Bedrock Launcher & Add-on Hub" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="https://veinry.com${safePath}" />`,
    `<meta name="theme-color" content="#181C24" />`,
  ].join('\n    ');

  return { html, head };
}
