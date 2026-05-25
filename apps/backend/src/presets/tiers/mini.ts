import { TierPreset } from '../types';

export const miniTier: TierPreset = {
  id: 'mini',
  ram: '2G',
  vcpu: 2,
  maxPlayers: 15,
  viewDistance: 8,
  simulationDistance: 6,
  networkCompressionThreshold: 256,
  chunkThreads: 2,
  chunkIoThreads: 1,
  autosaveInterval: 6000,
  autosaveChunkLimits: 16,
  entityActivationRanges: {
    animals: 24,
    monsters: 32,
    raiders: 48,
    misc: 12,
    water: 12,
    villagers: 24,
    flyingMonsters: 32
  },
  mergeRadius: { item: 3.5, exp: 5.0 },
  mobcaps: { monsters: 70, animals: 10, waterAnimals: 5, waterAmbient: 5, ambient: 5 },
  hopperTuning: { ticksPerItem: 8, ticksPerAmount: 1 },
  regionCacheSizes: 256,
  asyncChunkSettings: true,
  paperOptimizations: {
    'optimize-explosions': true,
    'mob-spawner-tick-rate': 1,
    'disable-chest-cat-detection': false,
    'armor-stands-do-collision-entity-lookups': false,
    'armor-stands-tick': false
  }
};
