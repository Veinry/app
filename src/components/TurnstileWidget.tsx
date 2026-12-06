import { useEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'dark' | 'light' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    __veinryTurnstileScriptPromise?: Promise<TurnstileApi | null>;
  }
}

function loadTurnstileScript(): Promise<TurnstileApi | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (window.__veinryTurnstileScriptPromise) {
    return window.__veinryTurnstileScriptPromise;
  }

  window.__veinryTurnstileScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.turnstile ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return window.__veinryTurnstileScriptPromise;
}

export function TurnstileWidget({
  siteKey,
  resetKey = 0,
  onToken,
  onUnsupported,
}: {
  siteKey: string | null;
  resetKey?: number;
  onToken: (token: string | null) => void;
  onUnsupported?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onUnsupportedRef = useRef(onUnsupported);
  const [unavailable, setUnavailable] = useState(false);

  onTokenRef.current = onToken;
  onUnsupportedRef.current = onUnsupported;

  useEffect(() => {
    if (!siteKey) return;
    if (typeof window !== 'undefined' && window.location.protocol === 'tauri:') {
      setUnavailable(true);
      onTokenRef.current(null);
      onUnsupportedRef.current?.();
      return;
    }

    let cancelled = false;
    setUnavailable(false);

    void loadTurnstileScript().then((api) => {
      if (cancelled) return;
      if (!api || !containerRef.current) {
        setUnavailable(true);
        onTokenRef.current(null);
        onUnsupportedRef.current?.();
        return;
      }

      if (widgetIdRef.current) {
        try {
          api.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup errors
        }
        widgetIdRef.current = null;
      }

      try {
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token) => {
            if (!cancelled) onTokenRef.current(token);
          },
          'expired-callback': () => {
            if (!cancelled) onTokenRef.current(null);
          },
          'error-callback': () => {
            if (!cancelled) {
              setUnavailable(true);
              onTokenRef.current(null);
              onUnsupportedRef.current?.();
            }
          },
        });
      } catch {
        setUnavailable(true);
        onTokenRef.current(null);
        onUnsupportedRef.current?.();
      }
    });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey === 0 || !widgetIdRef.current || !window.turnstile) return;
    try {
      window.turnstile.reset(widgetIdRef.current);
    } catch {
      // Ignore reset errors
    }
    onTokenRef.current(null);
  }, [resetKey]);

  if (!siteKey) return null;

  if (unavailable) {
    return (
      <div className="mc-slot px-3 py-2 text-xs text-muted">
        Human verification widget is unavailable in this webview. Use Google, GitHub, or Discord sign-in, or open Veinry Web in your browser.
      </div>
    );
  }

  return <div ref={containerRef} className="min-h-[65px]" />;
}
