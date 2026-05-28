import { RuntimePreset } from '../types';
import { G1GC_FLAGS, ZGC_FLAGS, COMMON_SERVER_PROPERTIES, MODULES } from '../common';

// Forge: ZGC on medium+ heaps (8GB+), G1GC on mini/small.
// smallHeapFlags used by resolvePreset automatically for mini/small tiers.
export const forgeRuntime: RuntimePreset = {
  id: 'forge',
  supportsPlugins: false,
  supportsMods: true,
  flags: [...ZGC_FLAGS],
  smallHeapFlags: [...G1GC_FLAGS],
  plugins: [],
  mods: [
    MODULES.ModernFix,
    MODULES.FerriteCore,
    MODULES.Embeddium,
    MODULES.EntityCullingForge,
    MODULES.ChunkyForge,
    MODULES.ProxyCompatibleForge,
  ],
  configs: {
    'server.properties': { ...COMMON_SERVER_PROPERTIES },
    // Raw strings — Forge config system regenerates TOML files if schema doesn't match
    'config/proxy-compatible-forge.toml': [
      '[forwarding]',
      '\t# Enable or disable player info forwarding.',
      '\tenabled = true',
      '\t# The type of forwarding to use.',
      '\tmode = "MODERN"',
      '\t# The secret used to verify the player connection comes from your proxy.',
      '\tsecret = "sherycraft_velocity_forwarding_secret_2026"',
    ].join('\n'),
    'forge-server.toml': [
      '[server]',
      '\tasyncLocatorTask = false',
      '\tlogCascadingWorldGeneration = false',
      '\tfixVanillaRecipeGriefing = true',
      '',
      '[player]',
      '\tdormantPlayerSleepTime = 24000',
    ].join('\n'),
  },
};
