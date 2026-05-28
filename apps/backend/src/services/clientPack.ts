import { ClientPackModel, type ClientPackDocument } from '../db/models/ClientPack.model.js';
import { ServerModel } from '../db/models/Server.model.js';
import { resolveDownloadUrl, type Provider, type Loader } from './resolvers.js';
import redis from './redis.js';
import crypto from 'crypto';

export interface ClientManifestFile {
  name: string;
  type: 'mod' | 'resourcepack' | 'shader';
  provider: string;
  url: string;
  sha1?: string;
  size?: number;
  fileName: string;
}

export interface ClientManifest {
  packId: string;
  runtime: string;
  gameVersion: string;
  manifestHash: string;
  files: ClientManifestFile[];
}

// Runtime → what Modrinth loader string to use for client-side resolution
const RUNTIME_TO_CLIENT_LOADER: Record<string, Loader> = {
  vanilla: 'fabric', // Vanilla client uses fabric mods via standard resolution fallback
  fabric: 'fabric',
  forge: 'forge',
  neoforge: 'neoforge',
  paper: 'fabric',   // Paper servers can still have fabric client packs
  purpur: 'fabric',
  arclight: 'neoforge',
};

async function resolveFile(
  item: { name: string; provider: string; source: string },
  type: ClientManifestFile['type'],
  gameVersion: string,
  loader: Loader
): Promise<ClientManifestFile | null> {
  if (item.provider === 'custom') {
    // Custom provider: source is a direct URL
    const url = item.source;
    const fileName = url.split('/').pop()?.split('?')[0] || `${item.name}.jar`;
    return { name: item.name, type, provider: 'custom', url, fileName };
  }

  try {
    const resolved = await resolveDownloadUrl({
      provider: item.provider as Provider,
      id: item.source,
      version: gameVersion,
      loader,
    });
    return {
      name: item.name,
      type,
      provider: item.provider,
      url: resolved.url,
      fileName: resolved.fileName,
    };
  } catch (err: any) {
    console.warn(`[ClientPack] Skipping ${item.name} — not available for ${gameVersion} on ${loader}: ${err.message}`);
    return null;
  }
}

export async function generateClientManifest(
  packIds: string[],
  gameVersion: string,
  overrides?: {
    mods?: Array<{ name: string; provider: string; source: string; enabled: boolean }>;
    resourcePacks?: Array<{ name: string; provider: string; source: string; enabled: boolean }>;
    shaders?: Array<{ name: string; provider: string; source: string; enabled: boolean }>;
  }
): Promise<ClientManifest> {
  const packs = await ClientPackModel.find({ _id: { $in: packIds } });
  if (packs.length === 0) throw new Error(`No ClientPacks found for ids: ${packIds.join(',')}`);

  // Use the runtime of the first pack as the primary loader
  const primaryPack = packs[0];
  const loader = RUNTIME_TO_CLIENT_LOADER[primaryPack.runtime] ?? 'fabric';

  const sortedPackIds = [...packIds].sort().join(',');
  // Check Redis cache (only for base packs without overrides)
  const cacheKey = `client_manifest:${sortedPackIds}:${gameVersion}`;
  if (!overrides) {
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }
  }

  const enabledMods = packs.flatMap(p => p.mods).filter(m => m.enabled);
  const enabledResourcePacks = packs.flatMap(p => p.resourcePacks).filter(m => m.enabled);
  const enabledShaders = packs.flatMap(p => p.shaders).filter(m => m.enabled);

  // Merge overrides on top of base pack items
  const allMods = [...enabledMods, ...(overrides?.mods?.filter(m => m.enabled) ?? [])];
  const allResourcePacks = [...enabledResourcePacks, ...(overrides?.resourcePacks?.filter(m => m.enabled) ?? [])];
  const allShaders = [...enabledShaders, ...(overrides?.shaders?.filter(m => m.enabled) ?? [])];

  // Resolve all files in parallel
  const [modFiles, resourcePackFiles, shaderFiles] = await Promise.all([
    Promise.all(allMods.map(m => resolveFile(m, 'mod', gameVersion, loader))),
    Promise.all(allResourcePacks.map(m => resolveFile(m, 'resourcepack', gameVersion, loader))),
    Promise.all(allShaders.map(m => resolveFile(m, 'shader', gameVersion, loader))),
  ]);

  const files: ClientManifestFile[] = [
    ...modFiles.filter(Boolean) as ClientManifestFile[],
    ...resourcePackFiles.filter(Boolean) as ClientManifestFile[],
    ...shaderFiles.filter(Boolean) as ClientManifestFile[],
  ];

  const manifestHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ packIds: sortedPackIds, gameVersion, files }))
    .digest('hex');

  const manifest: ClientManifest = {
    packId: sortedPackIds,
    runtime: primaryPack.runtime,
    gameVersion,
    manifestHash,
    files,
  };

  // Cache base pack manifest (no overrides) for 2 hours
  if (!overrides) {
    await redis.setex(cacheKey, 7200, JSON.stringify(manifest));
  }

  return manifest;
}

export async function invalidateClientPackCache(packId: string): Promise<void> {
  const keys = await redis.keys(`client_manifest:${packId}:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}
