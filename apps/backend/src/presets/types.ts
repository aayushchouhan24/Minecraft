export type RuntimeType =
  | 'vanilla'
  | 'paper'
  | 'purpur'
  | 'fabric'
  | 'neoforge'
  | 'forge'
  | 'arclight';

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
  /**
   * Default JVM flags — used for medium+ tiers.
   * For G1GC-only runtimes (vanilla/paper/purpur) this is always G1GC.
   * For modded runtimes (fabric/neoforge/forge/arclight) this is ZGC for large heaps.
   */
  flags: string[];
  /**
   * Fallback JVM flags used when the tier heap is small (mini/small).
   * Modded runtimes set this to G1GC because ZGC performs worse on small heaps.
   * If undefined, `flags` is always used.
   */
  smallHeapFlags?: string[];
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
  /**
   * Always false — async chunk loading is dangerous to force globally.
   * Enable per-runtime in bootstrap scripts only when the runtime fully supports it.
   */
  asyncChunkSettings: false;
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
