import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useRouter } from '../router/Router';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const { fullPath, navigate } = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      const next = encodeURIComponent(fullPath || '/profile');
      navigate(`/login?next=${next}`, { replace: true });
    }
  }, [fullPath, navigate, status]);

  if (status === 'initializing') {
    return (
      <div className="mc-panel p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-xs font-bold tracking-wide text-muted uppercase">
            Restoring encrypted Veinry session...
          </span>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  return <>{children}</>;
}
