export interface DiscoverCategory {
  slug:
    | 'addons'
    | 'resource-packs'
    | 'behavior-packs'
    | 'shaders'
    | 'worlds'
    | 'schematics'
    | 'skins';
  label: string;
  ext: string;
  desc: string;
}

export const DISCOVER_CATEGORIES: readonly DiscoverCategory[] = [
  {
    slug: 'addons',
    label: 'Addons',
    ext: '.mcaddon',
    desc: 'Complete behavior + resource bundles and @minecraft/server gameplay expansions.',
  },
  {
    slug: 'resource-packs',
    label: 'Resource Packs',
    ext: '.mcpack',
    desc: 'Clean UIs, pixel-consistent textures, custom models, and sound packs.',
  },
  {
    slug: 'behavior-packs',
    label: 'Behavior Packs',
    ext: '.mcpack',
    desc: 'Custom entities, loot tables, recipes, and Script API mechanics.',
  },
  {
    slug: 'shaders',
    label: 'Shaders',
    ext: 'PBR',
    desc: 'Deferred / Vibrant Visuals lighting and atmospheric Frost-inspired palettes.',
  },
  {
    slug: 'worlds',
    label: 'Worlds',
    ext: '.mcworld',
    desc: 'Adventure maps, survival templates, and technical redstone showcases.',
  },
  {
    slug: 'schematics',
    label: 'Schematics',
    ext: '.mcstructure',
    desc: 'Reusable structures, redstone contraptions, and architectural prefabs.',
  },
  {
    slug: 'skins',
    label: 'Skins',
    ext: '.mcpack',
    desc: 'Curated character skins and Bedrock skin packs ready for import.',
  },
] as const;

export function isValidDiscoverType(
  value: string | null | undefined,
): value is DiscoverCategory['slug'] {
  if (!value) return false;
  return DISCOVER_CATEGORIES.some((cat) => cat.slug === value);
}

export function getDiscoverCategory(
  value: string | null | undefined,
): DiscoverCategory | undefined {
  if (!value) return undefined;
  return DISCOVER_CATEGORIES.find((cat) => cat.slug === value);
}
