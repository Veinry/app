import { useEffect, type ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Link, useRouter } from '../router/Router';

export function RequireModerator({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const { fullPath, navigate } = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      const next = encodeURIComponent(fullPath || '/moderation');
      navigate(`/login?next=${next}`, { replace: true });
    }
  }, [fullPath, navigate, status]);

  if (status === 'initializing') {
    return (
      <div className="mc-panel p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-xs font-bold tracking-wide text-muted uppercase">
            Verifying Veinry moderation permissions...
          </span>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  if (!user || user.role !== 'moderator') {
    return (
      <section className="mc-panel p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-status-err">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span className="font-mono text-xs font-extrabold tracking-wide uppercase">
            403 • Moderator Access Required
          </span>
        </div>
        <h1 className="text-xl font-black text-main">Access Restricted</h1>
        <p className="text-base text-muted">
          This workspace is restricted to active Veinry moderators.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/" className="mc-btn-accent px-4 py-2 text-sm font-bold">
            Back to Home
          </Link>
          <Link to="/creator" className="mc-btn px-4 py-2 text-sm font-bold text-muted">
            Creator Dashboard
          </Link>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
