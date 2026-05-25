import { TierPreset } from '../types';

export const largeTier: TierPreset = {
  id: 'large',
  ram: '16G',
  vcpu: 16,
  maxPlayers: 150,
  viewDistance: 16,
  simulationDistance: 12,
  networkCompressionThreshold: 512,
  chunkThreads: 6,
  chunkIoThreads: 3,
  autosaveInterval: 6000,
  autosaveChunkLimits: 48,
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
  regionCacheSizes: 2048,
  asyncChunkSettings: true,
  paperOptimizations: {
    'optimize-explosions': true,
    'mob-spawner-tick-rate': 1,
    'disable-chest-cat-detection': false,
    'armor-stands-do-collision-entity-lookups': true,
    'armor-stands-tick': true
  }
};
