import { useEffect, useId, useRef, useState } from 'react';

export function GameVersionsStrip({
  versions,
  emptyLabel = '—',
}: {
  versions: readonly string[];
  emptyLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();

  const updateCoords = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const popoverWidth = 256;
    const maxLeft = Math.max(8, window.innerWidth - popoverWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= 160 ? rect.bottom + 6 : Math.max(8, rect.top - 140);
    setCoords({ top, left });
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => updateCoords();
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  if (versions.length === 0) {
    return <span className="font-mono text-xs text-muted">{emptyLabel}</span>;
  }

  const primary = versions[0];
  const restCount = versions.length - 1;

  return (
    <div className="inline-flex max-w-full flex-nowrap items-center gap-1 whitespace-nowrap">
      <span className="mc-slot inline-flex h-6 shrink-0 items-center px-2 font-mono text-xs text-logo-secondary">
        {primary}
      </span>

      {restCount > 0 && (
        <div
          ref={wrapperRef}
          className="relative inline-block shrink-0"
          onMouseEnter={() => {
            updateCoords();
            setOpen(true);
          }}
          onMouseLeave={() => setOpen(false)}
          onBlur={(e) => {
            if (!wrapperRef.current?.contains(e.relatedTarget as Node | null)) {
              setOpen(false);
            }
          }}
        >
          <button
            ref={triggerRef}
            type="button"
            aria-expanded={open}
            aria-describedby={open ? tooltipId : undefined}
            aria-label={`${versions.length} compatible Bedrock versions: ${versions.join(', ')}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!open) updateCoords();
              setOpen((prev) => !prev);
            }}
            onFocus={() => {
              updateCoords();
              setOpen(true);
            }}
            className={`mc-slot inline-flex h-6 cursor-pointer items-center px-2 font-mono text-[11px] font-bold transition ${
              open
                ? 'border-accent text-accent'
                : 'text-accent hover:border-accent hover:text-main'
            }`}
          >
            +{restCount}
          </button>

          {open && (
            <div
              id={tooltipId}
              role="tooltip"
              style={
                coords
                  ? { position: 'fixed', top: `${coords.top}px`, left: `${coords.left}px` }
                  : undefined
              }
              className="mc-panel z-50 w-64 space-y-2 p-2.5 shadow-2xl whitespace-normal"
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-extrabold uppercase tracking-wider text-muted">
                <span>Bedrock Versions</span>
                <span className="text-accent">{versions.length}</span>
              </div>
              <div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto">
                {versions.map((gv) => (
                  <span
                    key={gv}
                    className="mc-slot inline-flex h-6 items-center px-2 font-mono text-xs text-logo-secondary"
                  >
                    {gv}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
