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
    ext: '.png',
    desc: 'Curated character skins in standard 64x64 or 128x128 PNG format ready for Bedrock.',
  },
] as const;

export interface ProjectTypeCapabilities {
  isSingleAsset: boolean;
  isWorld: boolean;
  isPack: boolean;
  supportsVersions: boolean;
  supportsGameVersions: boolean;
  supportsChannels: boolean;
  supportsDependencies: boolean;
  supportsEnvironment: boolean;
}

export function getProjectTypeCapabilities(
  projectType: DiscoverCategory['slug'],
): ProjectTypeCapabilities {
  const isSingleAsset = projectType === 'schematics' || projectType === 'skins';
  const isWorld = projectType === 'worlds';
  const isPack = !isSingleAsset && !isWorld;
  return {
    isSingleAsset,
    isWorld,
    isPack,
    supportsVersions: !isSingleAsset,
    supportsGameVersions: projectType !== 'skins',
    supportsChannels: isPack,
    supportsDependencies: isPack,
    supportsEnvironment: isPack,
  };
}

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
