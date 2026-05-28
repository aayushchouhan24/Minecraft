import { RuntimePreset } from '../types';
import { G1GC_FLAGS, ZGC_FLAGS, COMMON_SERVER_PROPERTIES, MODULES } from '../common';

// NeoForge: ZGC on medium+ heaps (8GB+), G1GC on mini/small.
// smallHeapFlags used by resolvePreset automatically for mini/small tiers.
export const neoforgeRuntime: RuntimePreset = {
  id: 'neoforge',
  supportsPlugins: false,
  supportsMods: true,
  flags: [...ZGC_FLAGS],
  smallHeapFlags: [...G1GC_FLAGS],
  plugins: [],
  mods: [
    MODULES.ModernFix,
    MODULES.FerriteCore,
    MODULES.ChunkyForge,
    MODULES.ProxyCompatibleForge,
  ],
  configs: {
    'server.properties': { ...COMMON_SERVER_PROPERTIES },
    // Written as a raw string so NeoForge's config system does not regenerate the file and wipe the secret.
    'config/proxy-compatible-forge.toml': [
      '[forwarding]',
      '\t# Enable or disable player info forwarding.',
      '\tenabled = true',
      '\t# The type of forwarding to use.',
      '\tmode = "MODERN"',
      '\t# The secret used to verify the player connection comes from your proxy.',
      '\tsecret = "sherycraft_velocity_forwarding_secret_2026"',
    ].join('\n'),
    'neoforge-server.toml': [
      '[server]',
      '\tasyncLocatorTask = false',
      '\tlogCascadingWorldGeneration = false',
      '\tfixVanillaRecipeGriefing = true',
    ].join('\n'),
  },
};
