import { RuntimePreset } from '../types';
import { COMMON_JVM_FLAGS, MODULES } from '../common';
import { paperRuntime } from './paper';

export const arclightRuntime: RuntimePreset = {
  id: 'arclight',
  supportsPlugins: true,
  supportsMods: true,
  flags: [...COMMON_JVM_FLAGS],
  plugins: [
    MODULES.LuckPerms,
    MODULES.CoreProtect,
    MODULES.Vault,
    MODULES.ProtocolLib,
    MODULES.PlaceholderAPI,
    MODULES.EssentialsX,
    MODULES.spark,
    MODULES.ExploitFixer,
    MODULES.IllegalStack,
    MODULES.SheryCraftAuthPlugin
  ],
  mods: [
    MODULES.ModernFix,
    MODULES.FerriteCore,
    MODULES.Noisium
  ],
  configs: {
    ...paperRuntime.configs,
    'forge-server.toml': {
      'server': {
        'asyncLocatorTask': true,
        'logCascadingWorldGeneration': false,
        'fixVanillaRecipeGriefing': true
      }
    }
  }
};
