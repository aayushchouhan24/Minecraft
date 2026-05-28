import { RuntimePreset } from '../types';
import { G1GC_FLAGS, MODULES } from '../common';
import { paperRuntime } from './paper';

// Purpur: Paper fork. G1GC always. Same configs as Paper. Strict plugin list per spec.
export const purpurRuntime: RuntimePreset = {
  id: 'purpur',
  supportsPlugins: true,
  supportsMods: false,
  flags: [...G1GC_FLAGS],
  plugins: [
    MODULES.ViaVersion,
    MODULES.ViaBackwards,
    MODULES.spark,
    MODULES.Chunky,
  ],
  mods: [],
  // Purpur is API-compatible with Paper — same config shape
  configs: { ...paperRuntime.configs },
};
