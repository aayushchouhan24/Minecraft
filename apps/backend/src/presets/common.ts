import { PluginOrMod } from './types';

export const COMMON_JVM_FLAGS = [
  '-XX:+UseG1GC',
  '-XX:+ParallelRefProcEnabled',
  '-XX:MaxGCPauseMillis=200',
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:+AlwaysPreTouch',
  '-XX:G1NewSizePercent=30',
  '-XX:G1MaxNewSizePercent=40',
  '-XX:G1HeapRegionSize=8M',
  '-XX:G1ReservePercent=20',
  '-XX:G1HeapWastePercent=5',
  '-XX:G1MixedGCCountTarget=4',
  '-XX:InitiatingHeapOccupancyPercent=15',
  '-XX:G1MixedGCLiveThresholdPercent=90',
  '-XX:G1RSetUpdatingPauseTimePercent=5',
  '-XX:SurvivorRatio=32',
  '-XX:+PerfDisableSharedMem',
  '-XX:MaxTenuringThreshold=1',
  '-Dusing.aikars.flags=https://mcflags.emc.gs',
  '-Daikars.new.flags=true'
];

export const COMMON_SERVER_PROPERTIES = {
  'use-native-transport': true,
  'sync-chunk-writes': false,
  'allow-flight': false,
  'enforce-secure-profile': false,
  'prevent-proxy-connections': false,
  'rate-limit': 0,
  'network-compression-threshold': 256,
};

export const MODULES: Record<string, PluginOrMod> = {
    // Plugins
    LuckPerms: { name: 'LuckPerms', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'Vebnzrzj' },
    CoreProtect: { name: 'CoreProtect', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'Lu3KuzdV' },
    Vault: { name: 'Vault', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'vaultunlocked' },
    ProtocolLib: {
        name: 'ProtocolLib',
        type: 'plugin',
        loader: 'paper',
        provider: 'custom',
        source: {
            "1.8 through 1.21.8": "https://files.dmulloy2.net/ProtocolLib-5.4.0.jar",
            "1.21.9 through 1.26.1": "https://github.com/dmulloy2/ProtocolLib/releases/download/dev-build/ProtocolLib.jar",
            "1.21.9-11": "https://files.dmulloy2.net/ProtocolLib-5.4.1-SNAPSHOT.jar"
        }
    },
    PlaceholderAPI: { name: 'PlaceholderAPI', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'placeholderapi' },
    EssentialsX: { name: 'EssentialsX', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'essentialsx' },
    TAB: { name: 'TAB', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'tab-was-taken' },
    spark: { name: 'spark', type: 'plugin', loader: 'paper', provider: 'custom', source: {
        "1.8 through 1.21": "https://www.spigotmc.org/resources/spark.57242/download?version=567862"
    } },
    ViaVersion: { name: 'ViaVersion', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'viaversion' },
    ViaBackwards: { name: 'ViaBackwards', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'viabackwards' },
    ExploitFixer: { name: 'AnarchyExploitFixes', type: 'plugin', loader: 'paper', provider: 'modrinth', source: 'anarchyexploitfixes' },
    IllegalStack: {
        name: 'IllegalStack', type: 'plugin', loader: 'paper', provider: 'custom', source: {
            "1.8 through 1.20.6": "https://www.spigotmc.org/resources/dupe-fixes-illegal-stack-remover.44411/download?version=549855"
        }
    },
    SheryCraftAuthPlugin: {
        name: 'SheryCraftAuth',
        type: 'plugin',
        loader: 'paper',
        provider: 'custom',
        source: { "1.8 through 1.21.11": "https://cdn.sherycraft.com/artifacts/sherycraft-auth-plugin.jar" }
    },

    // Shared Mods (Forge & NeoForge)
    ModernFix: { name: 'ModernFix', type: 'mod', loader: ['forge', 'neoforge'], provider: 'modrinth', source: 'modernfix' },
    FerriteCore: { name: 'FerriteCore', type: 'mod', loader: ['forge', 'neoforge'], provider: 'modrinth', source: 'ferrite-core' },
    Clumps: { name: 'Clumps', type: 'mod', loader: ['forge', 'neoforge'], provider: 'modrinth', source: 'clumps' },
    Connectivity: { name: 'Connectivity', type: 'mod', loader: ['forge', 'neoforge'], provider: 'curseforge', source: '470193' },
    NoChatReports: { name: 'NoChatReports', type: 'mod', loader: ['forge', 'neoforge'], provider: 'modrinth', source: 'no-chat-reports' },
    Noisium: { name: 'Noisium', type: 'mod', loader: ['forge', 'neoforge'], provider: 'modrinth', source: 'noisium' },
    ServerCore: { name: 'ServerCore', type: 'mod', loader: ['forge', 'neoforge'], provider: 'modrinth', source: 'servercore' },
    AlternateCurrent: { name: 'Alternate Current', type: 'mod', loader: ['forge', 'neoforge'], provider: 'modrinth', source: 'alternate-current' },

    // Auth Mods
    SheryCraftAuthModForge: {
        name: 'SheryCraftAuth',
        type: 'mod',
        loader: 'forge',
        provider: 'custom',
        source: { "1.8 through 1.21.11": "https://cdn.sherycraft.com/artifacts/sherycraft-auth-forge.jar" }
    },
    SheryCraftAuthModNeoForge: {
        name: 'SheryCraftAuth',
        type: 'mod',
        loader: 'neoforge',
        provider: 'custom',
        source: { "1.8 through 1.21.11": "https://cdn.sherycraft.com/artifacts/sherycraft-auth-neoforge.jar" }
    }
};