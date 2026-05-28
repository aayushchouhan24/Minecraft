import { RuntimePreset } from '../types';
import { G1GC_FLAGS, ZGC_FLAGS, COMMON_SERVER_PROPERTIES, MODULES } from '../common';

// Fabric: ZGC on medium+ heaps (8GB+), G1GC on mini/small.
// smallHeapFlags used by resolvePreset automatically for mini/small tiers.
export const fabricRuntime: RuntimePreset = {
  id: 'fabric',
  supportsPlugins: false,
  supportsMods: true,
  flags: [...ZGC_FLAGS],
  smallHeapFlags: [...G1GC_FLAGS],
  plugins: [],
  mods: [
    MODULES.FabricAPI,
    MODULES.Lithium,
    MODULES.FerriteCore,
    MODULES.ModernFix,
    MODULES.Krypton,
    MODULES.EntityCullingFabric,
    MODULES.ChunkyFabric,
    MODULES.ViaFabricPlus,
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
