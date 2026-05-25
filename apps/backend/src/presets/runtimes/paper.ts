import { RuntimePreset } from '../types';
import { COMMON_JVM_FLAGS, COMMON_SERVER_PROPERTIES, MODULES } from '../common';

export const paperRuntime: RuntimePreset = {
  id: 'paper',
  supportsPlugins: true,
  supportsMods: false,
  flags: [...COMMON_JVM_FLAGS],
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
  mods: [],
  configs: {
    'server.properties': { ...COMMON_SERVER_PROPERTIES },
    'bukkit.yml': {
      'settings': {
        'allow-end': true,
        'warn-on-overload': true,
        'permissions-file': 'permissions.yml',
        'update-folder': 'update',
        'plugin-profiling': false,
        'connection-throttle': 4000,
        'query-plugins': true,
        'deprecated-verbose': false,
        'shutdown-message': 'Server closed',
        'minimum-api': 'none'
      },
      'spawn-limits': {
        'monsters': 70,
        'animals': 10,
        'water-animals': 5,
        'water-ambient': 20,
        'ambient': 15
      }
    },
    'spigot.yml': {
      'settings': {
        'save-user-cache-on-stop-only': true,
        'bungeecord': false,
        'player-shuffle': 0,
        'user-cache-size': 1000,
        'moved-wrongly-threshold': 0.0625,
        'moved-too-quickly-multiplier': 10.0,
        'timeout-time': 60,
        'restart-on-crash': true,
        'restart-script': './start.sh',
        'netty-threads': 4
      }
    },
    'paper-global.yml': {
      'unsupported-settings': {
        'allow-permanent-block-break-exploits': false,
        'allow-piston-duplication': false,
        'allow-headless-pistons': false
      },
      'packet-limiter': {
        'kick-message': '&cToo many packets, please try again later.',
        'limits': {
          'all': {
            'interval': 7.0,
            'max-packet-rate': 500.0
          }
        }
      }
    },
    'paper-world-defaults.yml': {
      'delay-chunk-unloads-by': '10s',
      'prevent-moving-into-unloaded-chunks': true,
      'optimize-explosions': true,
      'disable-method-profiler': true,
      'entity-tracking-range': {
        'players': 48,
        'animals': 48,
        'monsters': 48,
        'misc': 32,
        'display': 128,
        'other': 64
      },
      'tick-inactive-villagers': false
    }
  }
};
