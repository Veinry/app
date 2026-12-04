import { ArrowLeft, Compass, RotateCcw } from 'lucide-react';
import { Link } from '../router/Router';
import type { ErrorHttpStatus } from '../seo/routeMeta';

const ERROR_META: Record<
  ErrorHttpStatus,
  {
    codeLabel: string;
    heading: string;
    detail: (pathname?: string, method?: string) => string;
  }
> = {
  404: {
    codeLabel: '404 • Not Found',
    heading: 'Page Not Found',
    detail: (pathname) =>
      pathname
        ? `No Veinry route matches ${pathname}.`
        : 'The page you requested could not be found.',
  },
  405: {
    codeLabel: '405 • Method Not Allowed',
    heading: 'Method Not Allowed',
    detail: (pathname, method) =>
      method && pathname
        ? `HTTP ${method} is not supported for ${pathname}. Use GET to view this page.`
        : 'This HTTP method is not supported for the requested page.',
  },
  500: {
    codeLabel: '500 • Server Error',
    heading: 'Something Went Wrong',
    detail: () =>
      'Veinry ran into an unexpected error while rendering this page. Try reloading in a moment.',
  },
};

export function ErrorPage({
  status,
  pathname,
  method,
}: {
  status: ErrorHttpStatus;
  pathname?: string;
  method?: string;
}) {
  const meta = ERROR_META[status];

  return (
    <section className="mx-auto max-w-xl py-8 sm:py-16">
      <div className="mc-panel p-6 sm:p-8 space-y-5">
        <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-status-err uppercase">
          {meta.codeLabel}
        </span>

        <div className="space-y-2">
          <h1 className="text-2xl font-black tracking-tight text-main sm:text-3xl">
            {meta.heading}
          </h1>
          <p className="text-base leading-relaxed text-muted">
            {meta.detail(pathname, method)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link to="/" className="mc-btn-accent px-4 py-2 text-sm font-bold">
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Back to Home</span>
          </Link>

          {status === 500 ? (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="mc-btn cursor-pointer px-4 py-2 text-sm font-bold text-muted hover:text-main"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>Reload Page</span>
            </button>
          ) : (
            <Link
              to="/discover/addons"
              className="mc-btn px-4 py-2 text-sm font-bold text-muted hover:text-main"
            >
              <Compass className="h-4 w-4 shrink-0 text-accent" />
              <span>Browse Addons</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
