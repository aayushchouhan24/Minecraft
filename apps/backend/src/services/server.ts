import { resolvePreset } from '../presets/index.js';
import {
  resolveDownloadUrl,
  Loader,
  Provider,
  resolveVanillaServer,
  resolvePaperServer,
  resolvePurpurServer,
  resolveFabricServer,
  resolveArclight,
  resolveNeoForgeInstaller,
  resolveForgeInstaller,
} from './resolvers.js';
import { RuntimeType, TierType } from '../presets/types.js';

export interface FinalManifest {
  runtime: RuntimeType;
  tier: TierType;
  gameVersion: string;
  ram: string;
  flags: string[];
  runtimeUrls: Array<{
    name: string;
    type: 'server' | 'installer';
    url: string;
  }>;
  imageUrl?: string | null;
  backupUrl?: string | null;
  configs: Record<string, any>;
  downloads: Array<{
    name: string;
    type: 'plugin' | 'mod';
    provider: Provider;
    version: string;
    fileName: string;
    url: string;
  }>;
}

export async function generateDeploymentManifest(
  runtimeType: RuntimeType,
  tierType: TierType,
  gameVersion: string
): Promise<FinalManifest> {
  // 1. Resolve the abstract preset combining hardware tier and runtime limits
  const preset = resolvePreset(runtimeType, tierType);

  const allModules = [...preset.plugins, ...preset.mods];

  // 2. Resolve Runtime Engine URLs
  const runtimeUrls: Array<{ name: string; type: 'server' | 'installer'; url: string }> = [];
  try {
    if (runtimeType === 'vanilla' || runtimeType === 'fabric') {
      const fabricUrls = await resolveFabricServer(gameVersion);
      fabricUrls.forEach((url, i) => {
        runtimeUrls.push({ name: i === 0 ? 'fabric-server-launch.jar' : `fabric-extra-${i}.jar`, type: 'server', url });
      });
    } else if (runtimeType === 'paper') {
      runtimeUrls.push({ name: 'paper.jar', type: 'server', url: await resolvePaperServer(gameVersion) });
    } else if (runtimeType === 'purpur') {
      runtimeUrls.push({ name: 'purpur.jar', type: 'server', url: await resolvePurpurServer(gameVersion) });

    } else if (runtimeType === 'arclight') {
      // arclight needs both the arclight jar and the neoforge installer
      runtimeUrls.push({ name: `arclight-${gameVersion}.jar`, type: 'server', url: await resolveArclight(gameVersion) });
      runtimeUrls.push({ name: `neoforge-installer-${gameVersion}.jar`, type: 'installer', url: await resolveNeoForgeInstaller(gameVersion) });
    } else if (runtimeType === 'neoforge') {
      runtimeUrls.push({ name: `neoforge-installer-${gameVersion}.jar`, type: 'installer', url: await resolveNeoForgeInstaller(gameVersion) });
    } else if (runtimeType === 'forge') {
      runtimeUrls.push({ name: `forge-installer-${gameVersion}.jar`, type: 'installer', url: await resolveForgeInstaller(gameVersion) });
    }
  } catch (error) {
    console.error(`[Manifest] Failed to resolve runtime URLs for ${runtimeType} ${gameVersion}:`, error);
  }

  // 3. Resolve hard download URLs for every required module based on game version and loader
  const results = await Promise.all(
    allModules.map(async (mod) => {
      try {
        let targetLoader = mod.loader;
        if (Array.isArray(targetLoader)) {
          if (runtimeType === 'fabric') {
            targetLoader = 'fabric';
          } else if (runtimeType === 'neoforge' || runtimeType === 'arclight') {
            targetLoader = 'neoforge';
          } else if (runtimeType === 'forge') {
            targetLoader = 'forge';
          } else {
            targetLoader = targetLoader[0] as Loader;
          }
        }

        const resolved = await resolveDownloadUrl({
          provider: mod.provider as Provider,
          id: mod.source,
          version: gameVersion,
          loader: targetLoader as Loader,
        });

        return {
          name: mod.name,
          type: mod.type as 'plugin' | 'mod',
          provider: resolved.provider as Provider,
          version: resolved.version,
          fileName: resolved.fileName,
          url: resolved.url,
        };
      } catch (error) {
        console.warn(
          `[Manifest] Skipping ${mod.name} (${mod.type}) — not available for ${gameVersion} on ${mod.loader}: ${(error as Error).message}`
        );
        return null;
      }
    })
  );

  const downloads = results.filter(Boolean) as FinalManifest['downloads'];

  // 4. Return the fully saturated, ready-to-deploy clean manifest
  return {
    runtime: preset.runtime,
    tier: preset.tier,
    gameVersion,
    ram: preset.ram,
    flags: preset.flags,
    runtimeUrls,
    configs: preset.configs,
    downloads,
  };
}
