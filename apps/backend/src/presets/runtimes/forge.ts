import { RuntimePreset } from '../types';
import { COMMON_JVM_FLAGS, COMMON_SERVER_PROPERTIES, MODULES } from '../common';

export const forgeRuntime: RuntimePreset = {
  id: 'forge',
  supportsPlugins: false,
  supportsMods: true,
  flags: [...COMMON_JVM_FLAGS],
  plugins: [],
  mods: [
    MODULES.ModernFix,
    MODULES.FerriteCore,
    MODULES.Clumps,
    MODULES.Connectivity,
    MODULES.NoChatReports,
    MODULES.SheryCraftAuthModForge
  ],
  configs: {
    'server.properties': { ...COMMON_SERVER_PROPERTIES },
    'forge-server.toml': {
      'server': {
        'asyncLocatorTask': true,
        'logCascadingWorldGeneration': false,
        'fixVanillaRecipeGriefing': true
      },
      'player': {
        'dormantPlayerSleepTime': 24000
      }
    }
  }
};
