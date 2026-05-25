import { RuntimePreset } from '../types';
import { COMMON_JVM_FLAGS, COMMON_SERVER_PROPERTIES, MODULES } from '../common';

export const neoforgeRuntime: RuntimePreset = {
  id: 'neoforge',
  supportsPlugins: false,
  supportsMods: true,
  flags: [...COMMON_JVM_FLAGS],
  plugins: [],
  mods: [
    MODULES.ModernFix,
    MODULES.FerriteCore,
    MODULES.Noisium,
    MODULES.ServerCore,
    MODULES.Connectivity,
    MODULES.AlternateCurrent,
    MODULES.Clumps,
    MODULES.NoChatReports,
    MODULES.SheryCraftAuthModNeoForge
  ],
  configs: {
    'server.properties': { ...COMMON_SERVER_PROPERTIES },
    'neoforge-server.toml': {
      'server': {
        'asyncLocatorTask': true,
        'logCascadingWorldGeneration': false,
        'fixVanillaRecipeGriefing': true
      }
    }
  }
};
