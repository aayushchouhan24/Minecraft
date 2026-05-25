import { RuntimePreset } from '../types';
import { COMMON_JVM_FLAGS, MODULES } from '../common';
import { paperRuntime } from './paper';

export const arclightOptimizedRuntime: RuntimePreset = {
  id: 'arclight-optimized',
  supportsPlugins: true,
  supportsMods: true,
  flags: [
    ...COMMON_JVM_FLAGS,
    '-XX:+UseZGC',
    '-XX:+ZProactive'
  ],
  plugins: [
    MODULES.LuckPerms,
    MODULES.CoreProtect,
    MODULES.Vault,
    MODULES.ProtocolLib,
    MODULES.PlaceholderAPI,
    MODULES.EssentialsX,
    MODULES.TAB,
    MODULES.spark,
    MODULES.ViaVersion,
    MODULES.ViaBackwards,
    MODULES.ExploitFixer,
    MODULES.IllegalStack,
    MODULES.SheryCraftAuthPlugin
  ],
  mods: [
    MODULES.ModernFix,
    MODULES.FerriteCore,
    MODULES.Noisium,
    MODULES.ServerCore, 
    MODULES.Connectivity,
    MODULES.AlternateCurrent, 
    MODULES.Clumps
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
