import type { ServiceStatus } from '../api/client';

type BadgeTone = ServiceStatus | 'loading';

export function StatusBadge({
  status,
  label,
}: {
  status: BadgeTone;
  label?: string;
}) {
  const config: Record<BadgeTone, { dot: string; text: string; defaultLabel: string }> = {
    ok: {
      dot: 'bg-status-ok',
      text: 'text-status-ok border-status-ok/30 bg-status-ok/10',
      defaultLabel: 'Operational',
    },
    degraded: {
      dot: 'bg-status-exp',
      text: 'text-status-exp border-status-exp/30 bg-status-exp/10',
      defaultLabel: 'Degraded',
    },
    down: {
      dot: 'bg-status-err',
      text: 'text-status-err border-status-err/30 bg-status-err/10',
      defaultLabel: 'Unavailable',
    },
    loading: {
      dot: 'bg-accent animate-pulse',
      text: 'text-accent border-accent/30 bg-accent/10',
      defaultLabel: 'Checking...',
    },
  };

  const current = config[status];

  return (
    <span
      className={`inline-flex items-center gap-2 rounded border px-2.5 py-0.5 text-xs font-medium tracking-wide ${current.text}`}
    >
      <span className={`h-2 w-2 rounded-xs ${current.dot}`} />
      {label ?? current.defaultLabel}
    </span>
  );
}
