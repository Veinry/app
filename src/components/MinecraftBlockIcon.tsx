export type MinecraftBlockId =
  | 'grass'
  | 'ice'
  | 'diamond_ore'
  | 'emerald_block'
  | 'oak_log'
  | 'crafting_table'
  | 'furnace'
  | 'tnt'
  | 'amethyst'
  | 'netherite'
  | 'gold_block'
  | 'redstone_block'
  | 'deepslate'
  | 'end_stone'
  | 'prismarine'
  | 'magma';

export interface MinecraftBlockMeta {
  id: MinecraftBlockId;
  label: string;
}

export const MINECRAFT_BLOCKS: readonly MinecraftBlockMeta[] = [
  { id: 'grass', label: 'Grass Block' },
  { id: 'ice', label: 'Packed Ice' },
  { id: 'diamond_ore', label: 'Diamond Ore' },
  { id: 'emerald_block', label: 'Emerald Block' },
  { id: 'oak_log', label: 'Oak Log' },
  { id: 'crafting_table', label: 'Crafting Table' },
  { id: 'furnace', label: 'Furnace' },
  { id: 'tnt', label: 'TNT' },
  { id: 'amethyst', label: 'Amethyst Block' },
  { id: 'netherite', label: 'Netherite Block' },
  { id: 'gold_block', label: 'Gold Block' },
  { id: 'redstone_block', label: 'Redstone Block' },
  { id: 'deepslate', label: 'Deepslate' },
  { id: 'end_stone', label: 'End Stone' },
  { id: 'prismarine', label: 'Prismarine' },
  { id: 'magma', label: 'Magma Block' },
];

export function resolveMinecraftBlockId(raw?: string | null): MinecraftBlockId {
  if (raw && MINECRAFT_BLOCKS.some((b) => b.id === raw)) {
    return raw as MinecraftBlockId;
  }
  switch (raw?.toUpperCase()) {
    case '#88C0D0':
      return 'ice';
    case '#34D399':
      return 'emerald_block';
    case '#F59E0B':
      return 'gold_block';
    case '#F87171':
      return 'tnt';
    case '#5EB2E5':
      return 'diamond_ore';
    default:
      return 'grass';
  }
}

interface Palette {
  top: string;
  left: string;
  right: string;
  accent?: string;
  accentDark?: string;
}

const PALETTES: Record<MinecraftBlockId, Palette> = {
  grass: { top: '#6BBF4A', left: '#8E623F', right: '#6B482D', accent: '#569B3A', accentDark: '#457F2D' },
  ice: { top: '#A8DCFF', left: '#7EC4F2', right: '#5BA4DA', accent: '#D8F1FF', accentDark: '#4789C0' },
  diamond_ore: { top: '#8A9099', left: '#6D727A', right: '#555A62', accent: '#5EEAD4', accentDark: '#2DD4BF' },
  emerald_block: { top: '#4ADE80', left: '#22C55E', right: '#15803D', accent: '#86EFAC', accentDark: '#166534' },
  oak_log: { top: '#BA9462', left: '#7B5836', right: '#5A3E24', accent: '#946F45', accentDark: '#47301B' },
  crafting_table: { top: '#C79258', left: '#9A6B3F', right: '#754F2D', accent: '#54371F', accentDark: '#D9AD77' },
  furnace: { top: '#8A8E94', left: '#696D73', right: '#50545A', accent: '#26282C', accentDark: '#F97316' },
  tnt: { top: '#DF483E', left: '#C9362D', right: '#9E2720', accent: '#F3F4F6', accentDark: '#18181B' },
  amethyst: { top: '#C084FC', left: '#9333EA', right: '#6B21A8', accent: '#E9D5FF', accentDark: '#581C87' },
  netherite: { top: '#595358', left: '#423D42', right: '#2E2A2E', accent: '#766E75', accentDark: '#1E1B1E' },
  gold_block: { top: '#FDE047', left: '#EAB308', right: '#CA8A04', accent: '#FEF08A', accentDark: '#A16207' },
  redstone_block: { top: '#F87171', left: '#DC2626', right: '#991B1B', accent: '#FCA5A5', accentDark: '#7F1D1D' },
  deepslate: { top: '#5B606B', left: '#434750', right: '#2E3138', accent: '#6E7482', accentDark: '#202227' },
  end_stone: { top: '#EFE9B1', left: '#D4CD93', right: '#B2AB75', accent: '#DCD69C', accentDark: '#948D5B' },
  prismarine: { top: '#5EEAD4', left: '#2AA396', right: '#1E7B71', accent: '#99F6E4', accentDark: '#155E57' },
  magma: { top: '#78281F', left: '#581E18', right: '#3E1410', accent: '#FB923C', accentDark: '#FACC15' },
};

export function MinecraftBlockIcon({
  block,
  size = 36,
  className = '',
}: {
  block?: string | null;
  size?: number;
  className?: string;
}) {
  const id = resolveMinecraftBlockId(block);
  const p = PALETTES[id];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Isometric 3D cube faces */}
      <polygon points="16,2 29,9 16,16 3,9" fill={p.top} />
      <polygon points="3,9 16,16 16,30 3,23" fill={p.left} />
      <polygon points="29,9 16,16 16,30 29,23" fill={p.right} />

      {/* Block-specific crisp 3D surface details */}
      {id === 'grass' && (
        <>
          <polygon points="3,9 16,16 16,20 12,18 9,19 6,16 3,15" fill={p.accent} />
          <polygon points="29,9 16,16 16,20 20,18 23,19 26,16 29,15" fill={p.accentDark} />
        </>
      )}

      {id === 'diamond_ore' && (
        <>
          <polygon points="6,14 9,15.5 9,18.5 6,17" fill={p.accent} />
          <polygon points="11,19 14,20.5 14,23.5 11,22" fill={p.accent} />
          <polygon points="20,16 23,14.5 23,17.5 20,19" fill={p.accentDark} />
          <polygon points="24,19 27,17.5 27,20.5 24,22" fill={p.accent} />
          <polygon points="14,7 17,5.5 20,7 17,8.5" fill={p.accent} />
        </>
      )}

      {id === 'oak_log' && (
        <>
          <polygon points="16,4.5 24,9 16,13.5 8,9" fill={p.accent} />
          <polygon points="16,6.5 20.5,9 16,11.5 11.5,9" fill={p.top} />
          <polygon points="6,11 8,12 8,25.5 6,24.5" fill={p.accentDark} />
          <polygon points="11,13.5 13,14.5 13,28 11,27" fill={p.accentDark} />
          <polygon points="21,13.5 23,12.5 23,26 21,27" fill={p.accentDark} />
        </>
      )}

      {id === 'crafting_table' && (
        <>
          <polygon points="16,4 25,9 16,14 7,9" fill={p.accent} opacity="0.55" />
          <polygon points="6,14 13,17.5 13,22 6,18.5" fill={p.accent} />
          <polygon points="19,17.5 26,14 26,18.5 19,22" fill={p.accent} />
          <polygon points="11,7 16,9.5 14,10.5 9,8" fill={p.accentDark} />
        </>
      )}

      {id === 'furnace' && (
        <>
          <polygon points="6,14 13,17.5 13,20.5 6,17" fill={p.accent} />
          <polygon points="7,20.5 12,23 12,26.5 7,24" fill={p.accentDark} />
        </>
      )}

      {id === 'tnt' && (
        <>
          <polygon points="3,14 16,21 16,25 3,18" fill={p.accent} />
          <polygon points="29,14 16,21 16,25 29,18" fill="#D1D5DB" />
          <polygon points="7,17 12,19.5 12,21.5 7,19" fill={p.accentDark} />
          <polygon points="20,19.5 25,17 25,19 20,21.5" fill={p.accentDark} />
        </>
      )}

      {(id === 'ice' || id === 'emerald_block' || id === 'gold_block' || id === 'redstone_block' || id === 'amethyst' || id === 'prismarine') && (
        <>
          <polygon points="16,4.2 24.5,9 16,13.8 7.5,9" fill={p.accent} opacity="0.35" />
          <polygon points="5,13 9,15 9,20 5,18" fill={p.accent} opacity="0.3" />
        </>
      )}

      {id === 'magma' && (
        <>
          <polygon points="12,7 16,9 14,11 10,9" fill={p.accent} />
          <polygon points="6,15 11,17.5 11,21 6,18.5" fill={p.accentDark} />
          <polygon points="19,18 24,15.5 24,19.5 19,22" fill={p.accent} />
        </>
      )}

      {(id === 'netherite' || id === 'deepslate' || id === 'end_stone') && (
        <>
          <polygon points="6,14 10,16 10,19 6,17" fill={p.accent} opacity="0.45" />
          <polygon points="20,18 25,15.5 25,19 20,21.5" fill={p.accentDark} opacity="0.45" />
        </>
      )}

      {/* Crisp isometric edges */}
      <polyline points="3,9 16,2 29,9 29,23 16,30 3,23 3,9" stroke="#0B111A" strokeWidth="1.2" strokeLinejoin="round" />
      <polyline points="3,9 16,16 29,9" stroke="#0B111A" strokeWidth="1.1" strokeLinejoin="round" />
      <line x1="16" y1="16" x2="16" y2="30" stroke="#0B111A" strokeWidth="1.1" />
    </svg>
  );
}
