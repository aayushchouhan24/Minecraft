export type RuntimeType = 'vanilla' | 'paper' | 'arclight' | 'arclight-optimized' | 'forge' | 'neoforge';
export type TierType = 'mini' | 'small' | 'medium' | 'large' | 'extreme' | 'ultra' | 'titan' | 'enterprise';

export interface PluginOrMod {
  name: string;
  type: 'plugin' | 'mod';
  loader: 'paper' | 'spigot' | 'bukkit' | 'forge' | 'neoforge' | 'fabric' | 'quilt' | 'any' | 'purpur' | 'folia' | string[];
  provider: 'modrinth' | 'curseforge' | 'sherycraft' | 'custom';
  source: string | Record<string, string>;
}

export interface RuntimePreset {
  id: RuntimeType;
  supportsPlugins: boolean;
  supportsMods: boolean;
  flags: string[];
  plugins: PluginOrMod[];
  mods: PluginOrMod[];
  configs: Record<string, any>;
}

export interface TierPreset {
  id: TierType;
  ram: string;
  vcpu: number;
  maxPlayers: number;
  viewDistance: number;
  simulationDistance: number;
  networkCompressionThreshold: number;
  chunkThreads: number;
  chunkIoThreads: number;
  autosaveInterval: number;
  autosaveChunkLimits: number;
  entityActivationRanges: {
    animals: number;
    monsters: number;
    raiders: number;
    misc: number;
    water: number;
    villagers: number;
    flyingMonsters: number;
  };
  mergeRadius: {
    item: number;
    exp: number;
  };
  mobcaps: {
    monsters: number;
    animals: number;
    waterAnimals: number;
    waterAmbient: number;
    ambient: number;
  };
  hopperTuning: {
    ticksPerItem: number;
    ticksPerAmount: number;
  };
  regionCacheSizes: number;
  asyncChunkSettings: boolean;
  paperOptimizations: Record<string, any>;
}

export interface ResolvedPreset {
  runtime: RuntimeType;
  tier: TierType;
  ram: string;
  flags: string[];
  plugins: PluginOrMod[];
  mods: PluginOrMod[];
  configs: Record<string, any>;
}
