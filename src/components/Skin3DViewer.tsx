import { useEffect, useRef, useState, type PointerEvent } from 'react';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface FaceDef {
  p0: Vec3;
  p1: Vec3;
  p2: Vec3;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  shade: number;
  layerOrder: number;
  flipX?: boolean;
}

function rotatePoint(p: Vec3, yawRad: number, pitchRad: number): Vec3 {
  // Yaw around Y axis (positive yaw rotates character's front toward viewer's right)
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;
  const y1 = p.y;

  // Pitch around X axis (positive pitch tilts camera up so top faces are visible)
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);
  const y2 = y1 * cosP - z1 * sinP;
  const z2 = y1 * sinP + z1 * cosP;

  return { x: x1, y: y2, z: z2 };
}

function addBoxFaces(
  faces: FaceDef[],
  center: Vec3,
  size: Vec3,
  uvX: number,
  uvY: number,
  texW: number,
  texH: number,
  texD: number,
  scale: number,
  layerOrder: number,
  mirrorX = false,
) {
  const hx = size.x / 2;
  const hy = size.y / 2;
  const hz = size.z / 2;

  const pt = (dx: number, dy: number, dz: number): Vec3 => ({
    x: center.x + dx,
    y: center.y + dy,
    z: center.z + dz,
  });

  const s = scale;
  // Front (+Z)
  faces.push({
    p0: pt(-hx, hy, hz),
    p1: pt(hx, hy, hz),
    p2: pt(-hx, -hy, hz),
    sx: (uvX + texD) * s,
    sy: (uvY + texD) * s,
    sw: texW * s,
    sh: texH * s,
    shade: 0,
    layerOrder,
    flipX: mirrorX,
  });
  // Back (-Z)
  faces.push({
    p0: pt(hx, hy, -hz),
    p1: pt(-hx, hy, -hz),
    p2: pt(hx, -hy, -hz),
    sx: (uvX + texD + texW + texD) * s,
    sy: (uvY + texD) * s,
    sw: texW * s,
    sh: texH * s,
    shade: 0.16,
    layerOrder,
    flipX: mirrorX,
  });
  // Character Left / Viewer Right (+X)
  faces.push({
    p0: pt(hx, hy, hz),
    p1: pt(hx, hy, -hz),
    p2: pt(hx, -hy, hz),
    sx: (mirrorX ? uvX : uvX + texD + texW) * s,
    sy: (uvY + texD) * s,
    sw: texD * s,
    sh: texH * s,
    shade: 0.1,
    layerOrder,
    flipX: mirrorX,
  });
  // Character Right / Viewer Left (-X)
  faces.push({
    p0: pt(-hx, hy, -hz),
    p1: pt(-hx, hy, hz),
    p2: pt(-hx, -hy, -hz),
    sx: (mirrorX ? uvX + texD + texW : uvX) * s,
    sy: (uvY + texD) * s,
    sw: texD * s,
    sh: texH * s,
    shade: 0.12,
    layerOrder,
    flipX: mirrorX,
  });
  // Top (+Y)
  faces.push({
    p0: pt(-hx, hy, -hz),
    p1: pt(hx, hy, -hz),
    p2: pt(-hx, hy, hz),
    sx: (uvX + texD) * s,
    sy: uvY * s,
    sw: texW * s,
    sh: texD * s,
    shade: 0,
    layerOrder,
    flipX: mirrorX,
  });
  // Bottom (-Y)
  faces.push({
    p0: pt(-hx, -hy, hz),
    p1: pt(hx, -hy, hz),
    p2: pt(-hx, -hy, -hz),
    sx: (uvX + texD + texW) * s,
    sy: uvY * s,
    sw: texW * s,
    sh: texD * s,
    shade: 0.24,
    layerOrder,
    flipX: mirrorX,
  });
}

function buildCharacterFaces(
  imgWidth: number,
  imgHeight: number,
  slim: boolean,
  showOuterLayer: boolean,
): FaceDef[] {
  const s = imgWidth / 64;
  const hasNewFormat = imgHeight === imgWidth; // 64x64 or 128x128
  const faces: FaceDef[] = [];
  const armW = slim ? 3 : 4;
  const armX = slim ? 5.5 : 6;

  // Head + Hat
  addBoxFaces(faces, { x: 0, y: 12, z: 0 }, { x: 8, y: 8, z: 8 }, 0, 0, 8, 8, 8, s, 0);
  if (showOuterLayer) {
    addBoxFaces(faces, { x: 0, y: 12, z: 0 }, { x: 8.8, y: 8.8, z: 8.8 }, 32, 0, 8, 8, 8, s, 1);
  }

  // Body + Jacket
  addBoxFaces(faces, { x: 0, y: 2, z: 0 }, { x: 8, y: 12, z: 4 }, 16, 16, 8, 12, 4, s, 0);
  if (hasNewFormat && showOuterLayer) {
    addBoxFaces(faces, { x: 0, y: 2, z: 0 }, { x: 8.5, y: 12.5, z: 4.5 }, 16, 32, 8, 12, 4, s, 1);
  }

  // Right Arm (-X) + Sleeve
  addBoxFaces(faces, { x: -armX, y: 2, z: 0 }, { x: armW, y: 12, z: 4 }, 40, 16, armW, 12, 4, s, 0);
  if (hasNewFormat && showOuterLayer) {
    addBoxFaces(
      faces,
      { x: -armX, y: 2, z: 0 },
      { x: armW + 0.5, y: 12.5, z: 4.5 },
      40,
      32,
      armW,
      12,
      4,
      s,
      1,
    );
  }

  // Left Arm (+X) + Sleeve
  if (hasNewFormat) {
    addBoxFaces(faces, { x: armX, y: 2, z: 0 }, { x: armW, y: 12, z: 4 }, 32, 48, armW, 12, 4, s, 0);
    if (showOuterLayer) {
      addBoxFaces(
        faces,
        { x: armX, y: 2, z: 0 },
        { x: armW + 0.5, y: 12.5, z: 4.5 },
        48,
        48,
        armW,
        12,
        4,
        s,
        1,
      );
    }
  } else {
    addBoxFaces(
      faces,
      { x: armX, y: 2, z: 0 },
      { x: armW, y: 12, z: 4 },
      40,
      16,
      armW,
      12,
      4,
      s,
      0,
      true,
    );
  }

  // Right Leg (-X) + Pants
  addBoxFaces(faces, { x: -2, y: -10, z: 0 }, { x: 4, y: 12, z: 4 }, 0, 16, 4, 12, 4, s, 0);
  if (hasNewFormat && showOuterLayer) {
    addBoxFaces(faces, { x: -2, y: -10, z: 0 }, { x: 4.5, y: 12.5, z: 4.5 }, 0, 32, 4, 12, 4, s, 1);
  }

  // Left Leg (+X) + Pants
  if (hasNewFormat) {
    addBoxFaces(faces, { x: 2, y: -10, z: 0 }, { x: 4, y: 12, z: 4 }, 16, 48, 4, 12, 4, s, 0);
    if (showOuterLayer) {
      addBoxFaces(faces, { x: 2, y: -10, z: 0 }, { x: 4.5, y: 12.5, z: 4.5 }, 0, 48, 4, 12, 4, s, 1);
    }
  } else {
    addBoxFaces(faces, { x: 2, y: -10, z: 0 }, { x: 4, y: 12, z: 4 }, 0, 16, 4, 12, 4, s, 0, true);
  }

  return faces;
}

export function Skin3DViewer({
  skinUrl,
  alt,
  width = 88,
  height = 104,
  interactive = false,
  slim = false,
  showOuterLayer = true,
  initialYaw = -26,
  initialPitch = 12,
  viewPreset,
  className = '',
}: {
  skinUrl: string;
  alt: string;
  width?: number;
  height?: number;
  interactive?: boolean;
  slim?: boolean;
  showOuterLayer?: boolean;
  initialYaw?: number;
  initialPitch?: number;
  viewPreset?: { yaw: number; pitch: number; nonce: number };
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [yaw, setYaw] = useState(initialYaw);
  const [pitch, setPitch] = useState(initialPitch);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  useEffect(() => {
    setYaw(initialYaw);
    setPitch(initialPitch);
  }, [initialYaw, initialPitch, skinUrl]);

  useEffect(() => {
    if (!viewPreset) return;
    setYaw(viewPreset.yaw);
    setPitch(viewPreset.pitch);
  }, [viewPreset]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    setLoaded(false);
    setFailed(false);

    const img = new Image();
    img.onload = () => {
      if (!active) return;
      imgRef.current = img;
      setLoaded(true);
    };
    img.onerror = () => {
      if (!active) return;
      imgRef.current = null;
      setFailed(true);
    };
    img.src = skinUrl;

    return () => {
      active = false;
    };
  }, [skinUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !loaded) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const yawRad = (yaw * Math.PI) / 180;
    const pitchRad = (pitch * Math.PI) / 180;
    const unitPx = Math.min(width / 22, height / 36) * dpr;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    const project = (v: Vec3) => ({
      sx: cx + v.x * unitPx,
      sy: cy - v.y * unitPx,
      z: v.z,
    });

    const rawFaces = buildCharacterFaces(
      img.naturalWidth || 64,
      img.naturalHeight || 64,
      slim,
      showOuterLayer,
    );
    const visible: Array<{
      face: FaceDef;
      p0: { sx: number; sy: number; z: number };
      p1: { sx: number; sy: number; z: number };
      p2: { sx: number; sy: number; z: number };
      depth: number;
    }> = [];

    for (const face of rawFaces) {
      const r0 = rotatePoint(face.p0, yawRad, pitchRad);
      const r1 = rotatePoint(face.p1, yawRad, pitchRad);
      const r2 = rotatePoint(face.p2, yawRad, pitchRad);
      const p0 = project(r0);
      const p1 = project(r1);
      const p2 = project(r2);

      const cross =
        (p1.sx - p0.sx) * (p2.sy - p0.sy) - (p1.sy - p0.sy) * (p2.sx - p0.sx);
      if (cross <= 0.01) continue;

      const r3 = {
        x: r1.x + r2.x - r0.x,
        y: r1.y + r2.y - r0.y,
        z: r1.z + r2.z - r0.z,
      };
      const depth = (r0.z + r1.z + r2.z + r3.z) / 4 + face.layerOrder * 0.08;
      visible.push({ face, p0, p1, p2, depth });
    }

    visible.sort((a, b) => a.depth - b.depth);

    for (const item of visible) {
      const { face, p0, p1, p2 } = item;
      const drawP0 = face.flipX ? p1 : p0;
      const drawP1 = face.flipX ? p0 : p1;
      const drawP2 = face.flipX
        ? { sx: p1.sx + p2.sx - p0.sx, sy: p1.sy + p2.sy - p0.sy, z: p2.z }
        : p2;

      const a = (drawP1.sx - drawP0.sx) / face.sw;
      const b = (drawP1.sy - drawP0.sy) / face.sw;
      const c = (drawP2.sx - drawP0.sx) / face.sh;
      const d = (drawP2.sy - drawP0.sy) / face.sh;
      const e = drawP0.sx;
      const f = drawP0.sy;

      ctx.save();
      ctx.setTransform(a, b, c, d, e, f);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, face.sx, face.sy, face.sw, face.sh, 0, 0, face.sw, face.sh);
      if (face.shade > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${face.shade})`;
        ctx.fillRect(0, 0, face.sw, face.sh);
      }
      ctx.restore();
    }
  }, [height, loaded, pitch, showOuterLayer, slim, width, yaw]);

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, yaw, pitch };
    setDragging(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setYaw(dragRef.current.yaw + dx * 0.65);
    setPitch(Math.max(-65, Math.min(65, dragRef.current.pitch + dy * 0.45)));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setDragging(false);
  };

  if (failed) {
    return (
      <div
        style={{ width, height }}
        className={`flex items-center justify-center font-mono text-xs font-bold text-muted ${className}`}
      >
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={`${alt} 3D skin preview`}
      style={{ width, height }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`block shrink-0 touch-none select-none ${
        interactive ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''
      } ${className}`}
    />
  );
}
