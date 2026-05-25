import { TierPreset } from '../types';

export const titanTier: TierPreset = {
  id: 'titan',
  ram: '32G',
  vcpu: 48,
  maxPlayers: 500,
  viewDistance: 28,
  simulationDistance: 18,
  networkCompressionThreshold: 1024,
  chunkThreads: 16,
  chunkIoThreads: 8,
  autosaveInterval: 6000,
  autosaveChunkLimits: 100,
  entityActivationRanges: {
    animals: 48,
    monsters: 48,
    raiders: 64,
    misc: 24,
    water: 24,
    villagers: 48,
    flyingMonsters: 48
  },
  mergeRadius: { item: 1.0, exp: 1.5 },
  mobcaps: { monsters: 100, animals: 25, waterAnimals: 15, waterAmbient: 20, ambient: 15 },
  hopperTuning: { ticksPerItem: 8, ticksPerAmount: 1 },
  regionCacheSizes: 8192,
  asyncChunkSettings: true,
  paperOptimizations: {
    'optimize-explosions': true,
    'mob-spawner-tick-rate': 1,
    'disable-chest-cat-detection': false,
    'armor-stands-do-collision-entity-lookups': true,
    'armor-stands-tick': true
  }
};
