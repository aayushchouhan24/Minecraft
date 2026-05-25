import { TierPreset } from '../types';

export const enterpriseTier: TierPreset = {
  id: 'enterprise',
  ram: '72G',
  vcpu: 64,
  maxPlayers: 1000,
  viewDistance: 32,
  simulationDistance: 24,
  networkCompressionThreshold: 1024,
  chunkThreads: 24,
  chunkIoThreads: 12,
  autosaveInterval: 6000,
  autosaveChunkLimits: 160,
  entityActivationRanges: {
    animals: 64,
    monsters: 64,
    raiders: 64,
    misc: 32,
    water: 32,
    villagers: 64,
    flyingMonsters: 64
  },
  mergeRadius: { item: 0.5, exp: 1.0 },
  mobcaps: { monsters: 150, animals: 30, waterAnimals: 15, waterAmbient: 20, ambient: 15 },
  hopperTuning: { ticksPerItem: 8, ticksPerAmount: 1 },
  regionCacheSizes: 16384,
  asyncChunkSettings: true,
  paperOptimizations: {
    'optimize-explosions': true,
    'mob-spawner-tick-rate': 1,
    'disable-chest-cat-detection': false,
    'armor-stands-do-collision-entity-lookups': true,
    'armor-stands-tick': true
  }
};
