import { unzipSync } from 'fflate';
import type { BedrockVersionOption, ProjectEnvironment, ProjectType } from '../api/client';

export interface ParsedPackManifestSummary {
  name: string;
  uuid: string;
  version: string;
  minEngineVersion: string | null;
  moduleTypes: string[];
}

export interface PackInspectionResult {
  manifests: ParsedPackManifestSummary[];
  suggestedVersion: string | null;
  suggestedBedrockVersions: string[];
  suggestedEnvironment: ProjectEnvironment | null;
  skinDimensions: { width: number; height: number } | null;
  warning: string | null;
}

function readPngDimensions(buf: Uint8Array): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i += 1) {
    if (buf[i] !== sig[i]) return null;
  }
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  return { width, height };
}

function formatManifestVersionTuple(raw: unknown): string | null {
  if (Array.isArray(raw) && raw.length >= 3) {
    const nums = raw.slice(0, 3).map((n) => Number(n));
    if (nums.every((n) => Number.isInteger(n) && n >= 0)) {
      return `${nums[0]}.${nums[1]}.${nums[2]}`;
    }
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

function matchMinEngineToBedrockVersion(
  minEngineRaw: unknown,
  available: readonly BedrockVersionOption[],
): string | null {
  if (!Array.isArray(minEngineRaw) || minEngineRaw.length < 3) return null;
  const [maj, min, patch] = minEngineRaw.map((n) => Number(n));
  if (![maj, min, patch].every((n) => Number.isInteger(n) && n >= 0)) return null;

  const candidates =
    maj === 1 && min >= 26
      ? [`${min}.${patch}`, `${maj}.${min}.${patch}`]
      : [`${maj}.${min}.${patch}`];

  for (const c of candidates) {
    const hit = available.find((opt) => opt.value === c || opt.label === c);
    if (hit) return hit.value;
  }
  return null;
}

function isTopLevelManifestPath(path: string): boolean {
  const norm = path.replace(/\\/g, '/').replace(/^\/+/, '');
  if (norm === 'manifest.json') return true;
  const parts = norm.split('/').filter(Boolean);
  return parts.length === 2 && parts[1] === 'manifest.json';
}

function parseManifestBytes(rawBytes: Uint8Array): ParsedPackManifestSummary | null {
  try {
    const text = new TextDecoder().decode(rawBytes);
    const parsed = JSON.parse(text) as {
      header?: {
        name?: unknown;
        uuid?: unknown;
        version?: unknown;
        min_engine_version?: unknown;
      };
      modules?: Array<{ type?: unknown }>;
    };
    const header = parsed.header;
    if (!header || typeof header !== 'object') return null;

    const name = typeof header.name === 'string' && header.name.trim() ? header.name.trim() : 'Pack';
    const uuid = typeof header.uuid === 'string' ? header.uuid : '';
    const version = formatManifestVersionTuple(header.version) ?? '';
    const minEngineVersion = formatManifestVersionTuple(header.min_engine_version);
    const moduleTypes = Array.isArray(parsed.modules)
      ? parsed.modules
          .map((m) => (typeof m?.type === 'string' ? m.type : ''))
          .filter(Boolean)
      : [];

    return {
      name,
      uuid,
      version,
      minEngineVersion,
      moduleTypes,
    };
  } catch {
    return null;
  }
}

function inferVersionFromFileName(fileName: string): string | null {
  const m = fileName.match(/(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/);
  return m ? m[1] : null;
}

export async function inspectPackFile(
  file: File,
  projectType: ProjectType,
  availableBedrockVersions: readonly BedrockVersionOption[],
): Promise<PackInspectionResult> {
  const lower = file.name.toLowerCase();

  if (projectType === 'skins') {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const dims = readPngDimensions(buf);
      if (!dims) {
        return {
          manifests: [],
          suggestedVersion: null,
          suggestedBedrockVersions: [],
          suggestedEnvironment: null,
          skinDimensions: null,
          warning: 'Selected file does not appear to be a valid PNG image.',
        };
      }
      const valid =
        (dims.width === 64 && dims.height === 64) ||
        (dims.width === 64 && dims.height === 32) ||
        (dims.width === 128 && dims.height === 128);
      return {
        manifests: [],
        suggestedVersion: null,
        suggestedBedrockVersions: [],
        suggestedEnvironment: null,
        skinDimensions: dims,
        warning: valid
          ? null
          : `Skin PNG is ${dims.width}×${dims.height}. Expected 64×64, 64×32, or 128×128.`,
      };
    } catch {
      return {
        manifests: [],
        suggestedVersion: null,
        suggestedBedrockVersions: [],
        suggestedEnvironment: null,
        skinDimensions: null,
        warning: 'Could not inspect PNG image locally.',
      };
    }
  }

  if (projectType === 'worlds' || projectType === 'schematics') {
    return {
      manifests: [],
      suggestedVersion: inferVersionFromFileName(file.name),
      suggestedBedrockVersions: [],
      suggestedEnvironment: null,
      skinDimensions: null,
      warning: null,
    };
  }

  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const entries = unzipSync(buf, {
      filter: (entry) => {
        const name = entry.name.replace(/\\/g, '/');
        return isTopLevelManifestPath(name) || name.toLowerCase().endsWith('.mcpack');
      },
    });

    const manifests: ParsedPackManifestSummary[] = [];
    const matchedBedrock = new Set<string>();

    for (const [entryPath, data] of Object.entries(entries)) {
      if (isTopLevelManifestPath(entryPath)) {
        const summary = parseManifestBytes(data);
        if (summary) {
          manifests.push(summary);
          try {
            const rawObj = JSON.parse(new TextDecoder().decode(data)) as {
              header?: { min_engine_version?: unknown };
            };
            const matched = matchMinEngineToBedrockVersion(
              rawObj.header?.min_engine_version,
              availableBedrockVersions,
            );
            if (matched) matchedBedrock.add(matched);
          } catch {
            // ignore
          }
        }
      } else if (entryPath.toLowerCase().endsWith('.mcpack') && !entryPath.includes('/')) {
        try {
          const nested = unzipSync(data, {
            filter: (ne) => isTopLevelManifestPath(ne.name),
          });
          for (const [nPath, nData] of Object.entries(nested)) {
            if (isTopLevelManifestPath(nPath)) {
              const summary = parseManifestBytes(nData);
              if (summary) {
                manifests.push(summary);
                try {
                  const rawObj = JSON.parse(new TextDecoder().decode(nData)) as {
                    header?: { min_engine_version?: unknown };
                  };
                  const matched = matchMinEngineToBedrockVersion(
                    rawObj.header?.min_engine_version,
                    availableBedrockVersions,
                  );
                  if (matched) matchedBedrock.add(matched);
                } catch {
                  // ignore
                }
              }
            }
          }
        } catch {
          // ignore corrupted nested pack; backend will validate authoritatively
        }
      }
    }

    if (manifests.length === 0) {
      return {
        manifests: [],
        suggestedVersion: inferVersionFromFileName(file.name),
        suggestedBedrockVersions: [],
        suggestedEnvironment: null,
        skinDimensions: null,
        warning: lower.endsWith('.mcpack') || lower.endsWith('.mcaddon')
          ? 'No manifest.json was found inside this archive.'
          : null,
      };
    }

    const allModuleTypes = manifests.flatMap((m) => m.moduleTypes);
    const hasResources = allModuleTypes.includes('resources') || allModuleTypes.includes('skin_pack');
    const hasServerLogic = allModuleTypes.includes('data') || allModuleTypes.includes('script');

    let suggestedEnvironment: ProjectEnvironment | null = null;
    if (hasResources && hasServerLogic) {
      suggestedEnvironment = 'client_and_server';
    } else if (hasResources && !hasServerLogic) {
      suggestedEnvironment = 'client_only';
    } else if (!hasResources && hasServerLogic) {
      suggestedEnvironment = 'client_or_server';
    }

    const suggestedVersion =
      manifests.find((m) => m.version.length > 0)?.version ?? inferVersionFromFileName(file.name);

    return {
      manifests,
      suggestedVersion,
      suggestedBedrockVersions: Array.from(matchedBedrock),
      suggestedEnvironment,
      skinDimensions: null,
      warning: null,
    };
  } catch {
    return {
      manifests: [],
      suggestedVersion: inferVersionFromFileName(file.name),
      suggestedBedrockVersions: [],
      suggestedEnvironment: null,
      skinDimensions: null,
      warning: 'Could not read ZIP manifest locally; the server will validate on upload.',
    };
  }
}
