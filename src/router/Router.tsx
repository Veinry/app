import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

interface RouterContextValue {
  pathname: string;
  search: string;
  fullPath: string;
  searchParams: URLSearchParams;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function splitUrl(raw: string): { pathname: string; search: string } {
  const qIndex = raw.indexOf('?');
  if (qIndex === -1) {
    return { pathname: raw || '/', search: '' };
  }
  return {
    pathname: raw.slice(0, qIndex) || '/',
    search: raw.slice(qIndex),
  };
}

export function RouterProvider({
  initialPath,
  children,
}: {
  initialPath?: string;
  children: ReactNode;
}) {
  const [locationState, setLocationState] = useState<{ pathname: string; search: string }>(() => {
    if (initialPath !== undefined) {
      return splitUrl(initialPath);
    }
    if (typeof window !== 'undefined') {
      return {
        pathname: window.location.pathname || '/',
        search: window.location.search || '',
      };
    }
    return { pathname: '/', search: '' };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname || '/',
        search: window.location.search || '',
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const next = splitUrl(to);
    if (typeof window !== 'undefined') {
      const target = `${next.pathname}${next.search}`;
      if (options?.replace) {
        window.history.replaceState(null, '', target);
      } else {
        window.history.pushState(null, '', target);
      }
    }
    setLocationState(next);
  }, []);

  const value = useMemo<RouterContextValue>(() => {
    const searchParams = new URLSearchParams(locationState.search);
    return {
      pathname: locationState.pathname,
      search: locationState.search,
      fullPath: `${locationState.pathname}${locationState.search}`,
      searchParams,
      navigate,
    };
  }, [locationState.pathname, locationState.search, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used within a RouterProvider');
  }
  return ctx;
}

export function Link({
  to,
  onClick,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string }) {
  const { navigate } = useRouter();

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    navigate(to);
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
