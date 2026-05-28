import { PluginOrMod } from './types';

// ============================================================
// Shared Base — works with any GC
// ============================================================

export const BASE_JVM_FLAGS = [
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:+AlwaysPreTouch',
  '-XX:+PerfDisableSharedMem',
  '-XX:+ParallelRefProcEnabled',
  '-Dterminal.jline=false',
  '-Dterminal.ansi=true',
];

// ============================================================
// G1GC — Paper / Purpur / Vanilla / small modded heaps
// Use when: <= ~8GB RAM, or non-modded runtimes always
// ============================================================

export const G1GC_FLAGS = [
  '-XX:+UseG1GC',
  '-XX:MaxGCPauseMillis=100',
  '-XX:+ParallelRefProcEnabled',
  ...BASE_JVM_FLAGS,
  '-XX:G1NewSizePercent=20',
  '-XX:G1MaxNewSizePercent=40',
  '-XX:G1HeapRegionSize=8M',
  '-XX:G1ReservePercent=15',
  '-XX:InitiatingHeapOccupancyPercent=15',
  '-XX:G1MixedGCCountTarget=4',
  '-XX:G1MixedGCLiveThresholdPercent=90',
  '-XX:SurvivorRatio=32',
  '-XX:MaxTenuringThreshold=1',
];

// ============================================================
// Generational ZGC — Fabric / NeoForge / Forge / Arclight on large heaps
// Use when: >= 8GB RAM, modern modded runtimes
// ============================================================

export const ZGC_FLAGS = [
  '-XX:+UseZGC',
  '-XX:+ZGenerational',
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:+AlwaysPreTouch',
  '-XX:+PerfDisableSharedMem',
  '-XX:+ParallelRefProcEnabled',
];

// ============================================================
// server.properties — common to all main server runtimes
// ============================================================

export const COMMON_SERVER_PROPERTIES = {
  'server-ip': '127.0.0.1',
  'server-port': 25567,
  'online-mode': false,
  'use-native-transport': true,
  'sync-chunk-writes': false,
  'allow-flight': false,
  'enforce-secure-profile': false,
  'prevent-proxy-connections': false,
  'rate-limit': 0,
  'network-compression-threshold': 512,
  'enable-status': true,
  'entity-broadcast-range-percentage': 100,
};

// ============================================================
// Module Registry
// ============================================================

export const MODULES: Record<string, PluginOrMod> = {
  // ── Performance Plugins (Paper / Purpur / Arclight) ──────────
  ViaVersion: {
    name: 'ViaVersion', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'viaversion',
  },
  ViaBackwards: {
    name: 'ViaBackwards', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'viabackwards',
  },
  ViaRewind: {
    name: 'ViaRewind', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'viarewind',
  },
  spark: {
    name: 'spark', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'spark',
  },
  Chunky: {
    name: 'Chunky', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'chunky',
  },
  ExploitFixer: {
    name: 'AnarchyExploitFixes', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'anarchyexploitfixes',
  },
  LuckPerms: {
    name: 'LuckPerms', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'Vebnzrzj',
  },
  CoreProtect: {
    name: 'CoreProtect', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'Lu3KuzdV',
  },
  ProtocolLib: {
    name: 'ProtocolLib', type: 'plugin', loader: 'paper',
    provider: 'custom',
    source: {
      '1.8 through 1.21.8': 'https://github.com/dmulloy2/ProtocolLib/releases/download/5.4.0/ProtocolLib.jar',
      '1.21.9 through 1.26.1': 'https://github.com/dmulloy2/ProtocolLib/releases/download/dev-build/ProtocolLib.jar',
    },
  },
  PlaceholderAPI: {
    name: 'PlaceholderAPI', type: 'plugin', loader: 'paper',
    provider: 'modrinth', source: 'placeholderapi',
  },

  // ── Velocity Proxy Plugins ───────────────────────────────────
  LimboAuth: {
    name: 'LimboAuth', type: 'plugin', loader: 'any',
    provider: 'modrinth', source: 'limboauth',
  },

  // ── Shared Fabric/Forge/NeoForge Mods ───────────────────────
  ModernFix: {
    name: 'ModernFix', type: 'mod',
    loader: ['fabric', 'forge', 'neoforge'],
    provider: 'modrinth', source: 'modernfix',
  },
  FerriteCore: {
    name: 'FerriteCore', type: 'mod',
    loader: ['fabric', 'forge', 'neoforge'],
    provider: 'modrinth', source: 'ferrite-core',
  },

  // ── Forge / NeoForge Only Mods ───────────────────────────────
  Embeddium: {
    name: 'Embeddium', type: 'mod',
    loader: ['forge', 'neoforge'],
    provider: 'modrinth', source: 'embeddium',
  },
  EntityCullingForge: {
    name: 'EntityCulling', type: 'mod',
    loader: ['forge', 'neoforge'],
    provider: 'modrinth', source: 'entityculling',
  },
  ChunkyForge: {
    name: 'Chunky', type: 'mod',
    loader: ['forge', 'neoforge'],
    provider: 'modrinth', source: 'chunky',
  },

  // ── Fabric Only Mods ────────────────────────────────────────
  FabricAPI: {
    name: 'Fabric API', type: 'mod', loader: 'fabric',
    provider: 'modrinth', source: 'fabric-api',
  },
  Lithium: {
    name: 'Lithium', type: 'mod', loader: 'fabric',
    provider: 'modrinth', source: 'lithium',
  },
  Krypton: {
    name: 'Krypton', type: 'mod', loader: 'fabric',
    provider: 'modrinth', source: 'krypton',
  },
  EntityCullingFabric: {
    name: 'EntityCulling', type: 'mod', loader: 'fabric',
    provider: 'modrinth', source: 'entityculling',
  },
  ChunkyFabric: {
    name: 'Chunky', type: 'mod', loader: 'fabric',
    provider: 'modrinth', source: 'chunky',
  },
  ViaFabricPlus: {
    name: 'ViaFabricPlus', type: 'mod', loader: 'fabric',
    provider: 'modrinth', source: 'viafabricplus',
  },
  FabricProxyLite: {
    name: 'FabricProxy-Lite', type: 'mod', loader: 'fabric',
    provider: 'modrinth', source: 'fabricproxy-lite',
  },
  ProxyCompatibleForge: {
    name: 'Proxy Compatible Forge', type: 'mod',
    loader: ['forge', 'neoforge'],
    provider: 'modrinth', source: 'proxy-compatible-forge',
  },
  NeoForgedVelocitySupport: {
    name: 'NeoForged Velocity Support', type: 'mod',
    loader: ['neoforge'],
    provider: 'modrinth', source: 'neoforged-velocity-support',
  },
};