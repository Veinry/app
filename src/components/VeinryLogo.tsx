import { useState } from "react";

export const VEINRY_BRAND_CDN = "https://cdn.veinry.com/brand";

export function VeinryLogo({
  size = 36,
  framed = true,
}: {
  size?: number;
  framed?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const src =
    size >= 128
      ? `${VEINRY_BRAND_CDN}/app/desktop-256x256.png`
      : size >= 64
        ? `${VEINRY_BRAND_CDN}/app/desktop-128x128.png`
        : `${VEINRY_BRAND_CDN}/app/desktop-64x64.png`;

  const innerSize = framed ? Math.max(18, size - 8) : size;

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden`}
      style={{ width: size, height: size }}
    >
      {!imgFailed ? (
        <img
          src={src}
          alt="Veinry logo"
          width={innerSize}
          height={innerSize}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain p-0.5 select-none"
          style={{ imageRendering: "auto" }}
        />
      ) : (
        <svg
          width={Math.round(innerSize * 0.8)}
          height={Math.round(innerSize * 0.8)}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Veinry logo"
        >
          <path d="M12 2L21 7L12 12L3 7L12 2Z" fill="#88C0D0" />
          <path d="M3 7L12 12V22L3 17V7Z" fill="#5EB2E5" />
          <path d="M21 7L12 12V22L21 17V7Z" fill="#3C87B8" />
        </svg>
      )}
    </div>
  );
}
