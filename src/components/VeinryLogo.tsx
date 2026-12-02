export function VeinryLogo({ size = 32 }: { size?: number }) {
  return (
    <div
      className="inline-flex items-center justify-center rounded-md border border-border bg-icon-bg shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.68)}
        height={Math.round(size * 0.68)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Top isometric voxel face */}
        <path d="M12 2L21 7L12 12L3 7L12 2Z" fill="#88C0D0" />
        {/* Left face */}
        <path d="M3 7L12 12V22L3 17V7Z" fill="#5EB2E5" />
        {/* Right face */}
        <path d="M21 7L12 12V22L21 17V7Z" fill="#3C87B8" />
        {/* Inner vein highlight */}
        <path d="M12 12L17 9.2M12 12V17.5" stroke="#ECEFF4" strokeWidth="1.35" strokeLinecap="square" />
      </svg>
    </div>
  );
}
