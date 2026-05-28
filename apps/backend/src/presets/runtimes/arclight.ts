import { RuntimePreset } from '../types';
import { G1GC_FLAGS, ZGC_FLAGS, MODULES } from '../common';
import { paperRuntime } from './paper';

// Arclight: NeoForge + Paper API hybrid.
// ZGC on medium+ heaps, G1GC on mini/small (smallHeapFlags).
// Inherits Paper configs + adds neoforge-server.toml.
// Plugins installed as Paper plugins. Mods as NeoForge mods.
export const arclightRuntime: RuntimePreset = {
  id: 'arclight',
  supportsPlugins: true,
  supportsMods: true,
  flags: [...ZGC_FLAGS],
  smallHeapFlags: [...G1GC_FLAGS],
  plugins: [
    MODULES.ViaVersion,
    MODULES.ViaBackwards,
    MODULES.spark,
    MODULES.Chunky,
  ],
  mods: [
    MODULES.ModernFix,
    MODULES.FerriteCore,
    MODULES.Embeddium,
  ],
  configs: {
    // Arclight is Paper-API compatible — inherit Paper config structure
    ...paperRuntime.configs,
    // Raw string — NeoForge config system regenerates TOML if schema doesn't match
    'neoforge-server.toml': [
      '[server]',
      '\tasyncLocatorTask = false',
      '\tlogCascadingWorldGeneration = false',
      '\tfixVanillaRecipeGriefing = true',
    ].join('\n'),
  },
};
