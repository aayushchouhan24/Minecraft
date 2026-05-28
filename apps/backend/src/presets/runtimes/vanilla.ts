import { RuntimePreset } from '../types';
import { G1GC_FLAGS, COMMON_SERVER_PROPERTIES, MODULES } from '../common';

// Vanilla: Wrapped in Fabric for Velocity proxy compatibility.
// Uses FabricProxy-Lite to allow modern forwarding. No other mods are installed to preserve pure vanilla mechanics.
export const vanillaRuntime: RuntimePreset = {
  id: 'vanilla',
  supportsPlugins: false,
  supportsMods: true, // Needs to be true so the modloader downloads the mod
  flags: [...G1GC_FLAGS],
  plugins: [],
  mods: [
    MODULES.FabricProxyLite,
  ],
  configs: {
    'server.properties': { ...COMMON_SERVER_PROPERTIES },
    // Raw string — Fabric's config loader regenerates TOML if schema doesn't match
    'config/FabricProxy-Lite.toml': [
      '# Enable FabricProxy-Lite forwarding',
      'hackEarlySend = false',
      'hackOnlineMode = false',
      'secret = "sherycraft_velocity_forwarding_secret_2026"',
    ].join('\n'),
  },
};
