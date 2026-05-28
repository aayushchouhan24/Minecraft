import { RuntimeType, TierType, RuntimePreset, TierPreset, ResolvedPreset } from './types';
import { vanillaRuntime } from './runtimes/vanilla';
import { paperRuntime } from './runtimes/paper';
import { purpurRuntime } from './runtimes/purpur';
import { fabricRuntime } from './runtimes/fabric';
import { forgeRuntime } from './runtimes/forge';
import { neoforgeRuntime } from './runtimes/neoforge';
import { arclightRuntime } from './runtimes/arclight';

import { miniTier } from './tiers/mini';
import { smallTier } from './tiers/small';
import { mediumTier } from './tiers/medium';
import { largeTier } from './tiers/large';
import { extremeTier } from './tiers/extreme';
import { ultraTier } from './tiers/ultra';
import { titanTier } from './tiers/titan';
import { enterpriseTier } from './tiers/enterprise';

export const RUNTIMES: Record<RuntimeType, RuntimePreset> = {
  vanilla: vanillaRuntime,
  paper: paperRuntime,
  purpur: purpurRuntime,
  fabric: fabricRuntime,
  forge: forgeRuntime,
  neoforge: neoforgeRuntime,
  arclight: arclightRuntime,
};

export const TIERS: Record<TierType, TierPreset> = {
  mini: miniTier,
  small: smallTier,
  medium: mediumTier,
  large: largeTier,
  extreme: extremeTier,
  ultra: ultraTier,
  titan: titanTier,
  enterprise: enterpriseTier,
};

// ── GC Strategy ───────────────────────────────────────────────
// Modded runtimes (fabric/neoforge/forge/arclight) use ZGC on large heaps
// but fall back to G1GC for mini/small where ZGC has more overhead than benefit.
const MODDED_RUNTIMES: RuntimeType[] = ['fabric', 'neoforge', 'forge', 'arclight'];
const SMALL_HEAP_TIERS: TierType[] = ['mini', 'small'];

function resolveGcFlags(runtime: RuntimePreset, tierId: TierType): string[] {
  if (
    MODDED_RUNTIMES.includes(runtime.id) &&
    SMALL_HEAP_TIERS.includes(tierId) &&
    runtime.smallHeapFlags
  ) {
    return runtime.smallHeapFlags;
  }
  return runtime.flags;
}

// ── Paper-compatible runtimes (get spigot/paper config merges) ──
const PAPER_COMPATIBLE: RuntimeType[] = ['paper', 'purpur', 'arclight'];

// ── Simple deep merge helper ──────────────────────────────────

function deepMerge(target: any, source: any): any {
  if (!target) { target = {}; }
  for (const key of Object.keys(source)) {
    if (source[key] instanceof Object && !Array.isArray(source[key]) && key in target) {
      Object.assign(source[key], deepMerge(target[key], source[key]));
    }
  }
  Object.assign(target, source);
  return target;
}

// ── Main Resolver ─────────────────────────────────────────────

export function resolvePreset(runtimeId: RuntimeType, tierId: TierType): ResolvedPreset {
  const runtime = RUNTIMES[runtimeId];
  const tier = TIERS[tierId];

  if (!runtime) { throw new Error(`Runtime ${runtimeId} not found`); }
  if (!tier) { throw new Error(`Tier ${tierId} not found`); }

  // Deep clone to avoid mutating the source presets
  const mergedConfigs = JSON.parse(JSON.stringify(runtime.configs));

  // 1. server.properties — apply tier-specific overrides
  mergedConfigs['server.properties'] = {
    ...(mergedConfigs['server.properties'] || {}),
    'max-players': tier.maxPlayers,
    'view-distance': tier.viewDistance,
    'simulation-distance': tier.simulationDistance,
    'network-compression-threshold': tier.networkCompressionThreshold,
  };

  // 2. Paper / Purpur / Arclight config merges
  if (PAPER_COMPATIBLE.includes(runtimeId)) {
    deepMerge(mergedConfigs, {
      'spigot.yml': {
        'world-settings': {
          'default': {
            'merge-radius': {
              'item': tier.mergeRadius.item,
              'exp': tier.mergeRadius.exp,
            },
            'entity-activation-range': {
              'animals': tier.entityActivationRanges.animals,
              'monsters': tier.entityActivationRanges.monsters,
              'raiders': tier.entityActivationRanges.raiders,
              'misc': tier.entityActivationRanges.misc,
              'water': tier.entityActivationRanges.water,
              'villagers': tier.entityActivationRanges.villagers,
              'flying-monsters': tier.entityActivationRanges.flyingMonsters,
            },
            'hopper-amount': tier.hopperTuning.ticksPerAmount,
            'hopper-transfer': tier.hopperTuning.ticksPerItem,
            'hopper-check': tier.hopperTuning.ticksPerItem,
          },
        },
      },
      'paper-global.yml': {
        'chunk-system': {
          'io-threads': tier.chunkIoThreads,
          'worker-threads': tier.chunkThreads,
        },
      },
      'paper-world-defaults.yml': {
        'chunks': {
          'auto-save-interval': 'default',
          'max-auto-save-chunks-per-tick': tier.autosaveChunkLimits,
          'entity-per-chunk-save-limit': {
            'experience_orb': -1,
            'snowball': -1,
            'ender_pearl': -1,
            'arrow': -1,
            'fireball': -1,
            'small_fireball': -1,
          },
        },
        'entities': {
          'armor-stands': {
            'do-collision-entity-lookups': tier.paperOptimizations['armor-stands-do-collision-entity-lookups'] ?? false,
            'tick': tier.paperOptimizations['armor-stands-tick'] ?? false,
          },
          'spawning': {
            'wateranimal-mobcap': tier.mobcaps.waterAnimals,
            'ambient-mobcap': tier.mobcaps.ambient,
            'waterambient-mobcap': tier.mobcaps.waterAmbient,
            'animal-mobcap': tier.mobcaps.animals,
            'monster-mobcap': tier.mobcaps.monsters,
          },
        },
        'environment': {
          'optimize-explosions': tier.paperOptimizations['optimize-explosions'] ?? true,
        },
        'tick-rates': {
          'mob-spawner': tier.paperOptimizations['mob-spawner-tick-rate'] ?? 1,
        },
      },
      'bukkit.yml': {
        'ticks-per': {
          'autosave': tier.autosaveInterval,
        },
      },
    });
  }

  // 3. Resolve GC strategy — ZGC for large modded heaps, G1GC for small/vanilla
  const gcFlags = resolveGcFlags(runtime, tierId);
  const finalFlags = [
    `-Xms${tier.ram}`,
    `-Xmx${tier.ram}`,
    ...gcFlags,
  ];

  return {
    runtime: runtime.id,
    tier: tier.id,
    ram: tier.ram,
    flags: finalFlags,
    plugins: runtime.plugins,
    mods: runtime.mods,
    configs: mergedConfigs,
  };
}
