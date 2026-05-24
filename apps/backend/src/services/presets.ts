export interface ServerPreset {
  id: string;
  supportsSecurityMode: boolean;
  runtime: string;
  performanceMods?: string[];
  securityMods?: string[];
  performancePlugins?: string[];
  corePlugins?: string[];
  securityPlugins?: string[];
  securityMode?: {
    launcherRequired: boolean;
    jwtAuth: boolean;
    whitelistSync: boolean;
    sessionValidation: boolean;
    onlineMode: boolean;
    enforceSecureProfile: boolean;
  };
}

export const SERVER_PRESETS: Record<string, ServerPreset> = {
  "paper": {
    "id": "paper",
    "supportsSecurityMode": true,
    "runtime": "paper",
    "performancePlugins": [
      "spark",
      "ViaVersion",
      "ViaBackwards",
      "ViaRewind"
    ],
    "corePlugins": [
      "LuckPerms",
      "CoreProtect",
      "Vault",
      "PlaceholderAPI",
      "TAB",
      "EssentialsX",
      "ProtocolLib"
    ],
    "securityPlugins": [
      "AuthMe Reloaded",
      "ExploitFixer",
      "IllegalStack",
      "Negativity"
    ]
  },
  "forge": {
    "id": "forge",
    "supportsSecurityMode": false,
    "runtime": "forge",
    "performanceMods": [
      "ModernFix",
      "FerriteCore",
      "Clumps",
      "Cupboard",
      "Connectivity",
      "NoChatReports"
    ],
    "securityMods": [
      "NoChatReports"
    ]
  },
  "neoforge": {
    "id": "neoforge",
    "supportsSecurityMode": false,
    "runtime": "neoforge",
    "performanceMods": [
      "ModernFix",
      "FerriteCore",
      "Noisium",
      "ServerCore",
      "Cupboard",
      "Connectivity",
      "AlternateCurrent",
      "Clumps",
      "AIImprovements",
      "PacketFixer",
      "MemoryLeakFix",
      "Placebo",
      "FastSuite",
      "FastWorkbench",
      "SmoothChunkSave",
      "GetItTogetherDrops",
      "ChunkSending",
      "DynamicView",
      "NoChatReports"
    ],
    "securityMods": [
      "NoChatReports"
    ]
  },
  "arclight": {
    "id": "arclight-neoforge",
    "supportsSecurityMode": true,
    "runtime": "arclight",
    "performanceMods": [
      "ModernFix",
      "FerriteCore",
      "Noisium",
      "Clumps",
      "NoChatReports"
    ],
    "corePlugins": [
      "LuckPerms",
      "CoreProtect",
      "Vault",
      "ProtocolLib",
      "PlaceholderAPI",
      "spark",
      "TAB",
      "EssentialsX"
    ],
    "securityPlugins": [
      "AuthMe Reloaded",
      "ExploitFixer",
      "IllegalStack",
      "Negativity"
    ]
  },
  "arclight-optimized": {
    "id": "arclight-optimized",
    "supportsSecurityMode": true,
    "runtime": "arclight",
    "performanceMods": [
      "ModernFix",
      "FerriteCore",
      "Noisium",
      "Clumps",
      "NoChatReports"
    ],
    "corePlugins": [
      "LuckPerms",
      "CoreProtect",
      "Vault",
      "ProtocolLib",
      "PlaceholderAPI",
      "spark",
      "TAB",
      "EssentialsX",
      "ViaVersion",
      "ViaBackwards",
      "ViaRewind"
    ],
    "securityPlugins": [
      "AuthMe Reloaded",
      "ExploitFixer",
      "IllegalStack",
      "Negativity"
    ],
    "securityMode": {
      "launcherRequired": true,
      "jwtAuth": true,
      "whitelistSync": true,
      "sessionValidation": true,
      "onlineMode": false,
      "enforceSecureProfile": false
    }
  }
};
