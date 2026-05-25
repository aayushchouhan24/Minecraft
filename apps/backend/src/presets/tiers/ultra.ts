import { TierPreset } from '../types';

export const ultraTier: TierPreset = {
  id: 'ultra',
  ram: '16G',
  vcpu: 32,
  maxPlayers: 300,
  viewDistance: 24,
  simulationDistance: 16,
  networkCompressionThreshold: 1024,
  chunkThreads: 10,
  chunkIoThreads: 4,
  autosaveInterval: 6000,
  autosaveChunkLimits: 80,
  entityActivationRanges: {
    animals: 48,
    monsters: 48,
    raiders: 64,
    misc: 24,
    water: 24,
    villagers: 48,
    flyingMonsters: 48
  },
  mergeRadius: { item: 1.5, exp: 2.0 },
  mobcaps: { monsters: 80, animals: 20, waterAnimals: 15, waterAmbient: 20, ambient: 15 },
  hopperTuning: { ticksPerItem: 8, ticksPerAmount: 1 },
  regionCacheSizes: 4096,
  asyncChunkSettings: true,
  paperOptimizations: {
    'optimize-explosions': true,
    'mob-spawner-tick-rate': 1,
    'disable-chest-cat-detection': false,
    'armor-stands-do-collision-entity-lookups': true,
    'armor-stands-tick': true
  }
};
