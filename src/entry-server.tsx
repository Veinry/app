import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import { WebPlatformBridge } from './platform/web-bridge';
import {
  renderSeoHeadTags,
  resolveRouteSeo,
  type ErrorHttpStatus,
  type SsrSeoContext,
} from './seo/routeMeta';

export interface SsrRenderResult {
  html: string;
  head: string;
  status: number;
}

export interface SsrRenderOptions {
  statusOverride?: ErrorHttpStatus;
  method?: string;
  seoData?: SsrSeoContext;
  baseUrl?: string;
}

export function render(url: string, options: SsrRenderOptions = {}): SsrRenderResult {
  const bridge = new WebPlatformBridge();
  const baseUrl = options.baseUrl ?? 'https://veinry.com';
  const seo = resolveRouteSeo(url, options.statusOverride, options.seoData, baseUrl);

  const html = renderToString(
    <StrictMode>
      <App
        bridge={bridge}
        initialPath={url}
        errorStatus={options.statusOverride}
        errorMethod={options.method}
      />
    </StrictMode>,
  );

  const head = renderSeoHeadTags(seo, baseUrl);

  return { html, head, status: seo.status };
}
