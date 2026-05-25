import { resolvePreset } from '../presets';
import { resolveDownloadUrl, Loader, Provider } from './resolvers';
import { RuntimeType, TierType } from '../presets/types';

export interface FinalManifest {
  runtime: RuntimeType;
  tier: TierType;
  gameVersion: string;
  ram: string;
  flags: string[];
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
  
  // 2. Resolve hard download URLs for every required module based on game version and loader
  const results = await Promise.all(
    allModules.map(async (mod) => {
      try {
        let targetLoader = mod.loader;
        if (Array.isArray(targetLoader)) {
          if (runtimeType.includes('neoforge') || runtimeType.includes('arclight')) {
            targetLoader = 'neoforge';
          } else if (runtimeType.includes('forge')) {
            targetLoader = 'forge';
          } else {
            targetLoader = targetLoader[0] as Loader;
          }
        }

        const resolved = await resolveDownloadUrl({
          provider: mod.provider as Provider,
          id: mod.source,
          version: gameVersion,
          loader: targetLoader as Loader
        });
        
        return {
          name: mod.name,
          type: mod.type as 'plugin' | 'mod',
          provider: resolved.provider as Provider,
          version: resolved.version,
          fileName: resolved.fileName,
          url: resolved.url
        };
      } catch (error) {
        console.warn(`[Manifest] Skipping ${mod.name} (${mod.type}) — not available for ${gameVersion} on ${mod.loader}: ${(error as Error).message}`);
        return null;
      }
    })
  );

  const downloads = results.filter(Boolean) as FinalManifest['downloads'];

  // 3. Return the fully saturated, ready-to-deploy clean manifest
  return {
    runtime: preset.runtime,
    tier: preset.tier,
    gameVersion,
    ram: preset.ram,
    flags: preset.flags,
    configs: preset.configs,
    downloads
  };
}
