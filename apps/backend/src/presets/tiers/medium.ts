import { TierPreset } from '../types';

export const mediumTier: TierPreset = {
  id: 'medium',
  ram: '8G',
  vcpu: 8,
  maxPlayers: 60,
  viewDistance: 12,
  simulationDistance: 10,
  networkCompressionThreshold: 512,
  chunkThreads: 4,
  chunkIoThreads: 2,
  autosaveInterval: 6000,
  autosaveChunkLimits: 32,
  entityActivationRanges: {
    animals: 32,
    monsters: 32,
    raiders: 48,
    misc: 16,
    water: 16,
    villagers: 32,
    flyingMonsters: 32
  },
  mergeRadius: { item: 2.5, exp: 3.0 },
  mobcaps: { monsters: 70, animals: 15, waterAnimals: 15, waterAmbient: 20, ambient: 15 },
  hopperTuning: { ticksPerItem: 8, ticksPerAmount: 1 },
  regionCacheSizes: 1024,
  asyncChunkSettings: true,
  paperOptimizations: {
    'optimize-explosions': true,
    'mob-spawner-tick-rate': 1,
    'disable-chest-cat-detection': false,
    'armor-stands-do-collision-entity-lookups': true,
    'armor-stands-tick': true
  }
};
