import { TierPreset } from '../types';

export const smallTier: TierPreset = {
  id: 'small',
  ram: '4G',
  vcpu: 4,
  maxPlayers: 30,
  viewDistance: 10,
  simulationDistance: 8,
  networkCompressionThreshold: 256,
  chunkThreads: 2,
  chunkIoThreads: 2,
  autosaveInterval: 6000,
  autosaveChunkLimits: 24,
  entityActivationRanges: {
    animals: 32,
    monsters: 32,
    raiders: 48,
    misc: 16,
    water: 16,
    villagers: 32,
    flyingMonsters: 32
  },
  mergeRadius: { item: 2.5, exp: 4.0 },
  mobcaps: { monsters: 70, animals: 12, waterAnimals: 5, waterAmbient: 5, ambient: 10 },
  hopperTuning: { ticksPerItem: 8, ticksPerAmount: 1 },
  regionCacheSizes: 512,
  asyncChunkSettings: true,
  paperOptimizations: {
    'optimize-explosions': true,
    'mob-spawner-tick-rate': 1,
    'disable-chest-cat-detection': false,
    'armor-stands-do-collision-entity-lookups': true,
    'armor-stands-tick': true
  }
};
