// ============================================================
// SheryCraft Shared Types
// Used across backend, web, admin, and launcher
// ============================================================

// ------ User & Auth ------

export type UserRole = 'player' | 'admin';

export interface User {
  _id: string;
  username: string;
  email: string;
  googleId?: string;
  provider: 'local' | 'google';
  role: UserRole;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  lastLogin?: string;
  banned: boolean;
  banReason?: string;
}

export interface PublicUser {
  _id: string;
  username: string;
  avatarUrl?: string;
  role: UserRole;
  createdAt: string;
}

export interface JWTPayload {
  iss: string;
  sub: string;       // userId
  username: string;
  role: UserRole;
  sessionId: string;
  launcherVersion?: string;
  packVersion?: string;
  exp: number;
  iat: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// ------ Server ------

export type ServerStatus = 'provisioning_ec2' | 'starting_docker' | 'running' | 'stopping' | 'backing_up' | 'restoring_backup' | 'stopped' | 'error';
export type ServerTier = 'mini' | 'small' | 'medium' | 'large' | 'extreme' | 'ultra' | 'titan' | 'enterprise';

export type ServerRuntime = 'vanilla' | 'paper' | 'arclight' | 'arclight-optimized' | 'forge' | 'neoforge';

export interface ServerModule {
  name: string;
  type?: 'unresolved' | 'modrinth' | 'curseforge' | 'spiget' | 'direct';
  projectId?: string;
  versionId?: string;
  filename?: string;
  url: string;
  isPlugin?: boolean;
}

export interface ServerManifest {
  id: string;
  name: string;
  description?: string;
  runtime: ServerRuntime;
  minecraftVersion: string;
  neoforge: string;
  tier: ServerTier;
  ram: string;
  security: {
    enabled: boolean;
    whitelistEnabled: boolean;
    whitelistedEmails: string[];
    bannedEmails: string[];
    onlineMode?: boolean;
    enforceSecureProfile?: boolean;
    jwtAuth?: boolean;
    launcherRequired?: boolean;
    whitelistSync?: boolean;
    sessionValidation?: boolean;
  };
  java: string;
  modules: ServerModule[];
  domain: string | null;
  ip?: string;
  port: number;
  createdAt: string;
}

export interface ServerInstance {
  _id: string;
  manifest: ServerManifest;
  status: ServerStatus;
  statusMessage?: string;
  ec2InstanceId?: string | null;
  packId?: string | null;
  /** @deprecated Use `backup` instead. Kept for migration compatibility. */
  backupId?: string | null;
  backup?: ServerBackup | null;
  manifestLock?: ServerManifestLock | null;
  backupHistory?: ServerBackup[];
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TierSpec {
  instanceType: string;
  ram: string;
  vcpu: number;
  pricePerHour: number;
}

export const TIER_SPECS: Record<ServerTier, TierSpec> = {
  mini:       { instanceType: 't3.large',     ram: '2GB',   vcpu: 2,  pricePerHour: 0.02 },
  small:      { instanceType: 'c7a.xlarge',   ram: '4GB',   vcpu: 4,  pricePerHour: 0.04 },
  medium:     { instanceType: 'c7a.2xlarge',  ram: '8GB',   vcpu: 8,  pricePerHour: 0.08 },
  large:      { instanceType: 'c7a.4xlarge',  ram: '16GB',  vcpu: 16, pricePerHour: 0.17 },
  extreme:    { instanceType: 'c7a.8xlarge',  ram: '32GB',  vcpu: 32, pricePerHour: 0.33 },
  ultra:      { instanceType: 'c7i.8xlarge',  ram: '16GB',  vcpu: 32, pricePerHour: 0.34 },
  titan:      { instanceType: 'c7i.12xlarge', ram: '32GB',  vcpu: 48, pricePerHour: 0.68 },
  enterprise: { instanceType: 'c7i.16xlarge', ram: '72GB',  vcpu: 64, pricePerHour: 1.53 },
};

// ------ Dynamic Ecosystem Types ------

export interface VersionManifest {
  _id: string;
  minecraft: string;
  java: string;
  server: {
    type: ServerRuntime;
    version: string;
  };
  loader?: {
    type: string;
    version: string;
  };
  compatibleModules: string[];
}

export interface ModuleManifest {
  _id: string;
  id: string;
  name: string;
  description: string;
  category: 'gameplay' | 'utility' | 'optimization' | 'security';
  jars: { url: string; filename: string }[];
}

export interface PixxoAsset {
  _id: string;
  assetId: string; // from Pixxo SDK
  url: string;
  type: 'mod' | 'plugin' | 'resourcepack' | 'shader' | 'image';
  filename: string;
  createdAt: string;
}

// ------ Ephemeral Backup ------

export interface ServerBackup {
  id: string;
  pixxoFileId: string;
  url: string;
  size: number;
  compression: 'zstd' | 'gzip';
  createdAt: string;
}

export interface ServerManifestLock {
  id: string;
  pixxoFileId: string;
  url: string;
  createdAt: string;
}

export interface ManifestLockContent {
  serverType: string;
  mcVersion: string;
  loaderVersion: string;
  javaVersion: string;
  modules: {
    name: string;
    url: string;
    hash: string;
    type: 'mod' | 'plugin';
    filename: string;
  }[];
  resourcePacks: {
    name: string;
    url: string;
    hash: string;
  }[];
  generatedAt: string;
}

/** Mutable paths to include in backup — only player/generated data */
export const BACKUP_INCLUDE_PATTERNS = [
  'world*',
  'plugins/*/data',
  'plugins/*/playerdata',
  'plugins/*/*.db',
  'plugins/*/*.yml',
  'plugins/*/*.json',
  'config',
  'server.properties',
  'ops.json',
  'whitelist.json',
  'banned-players.json',
  'banned-ips.json',
  'usercache.json',
] as const;

/** Immutable paths to NEVER backup — reproducible from manifest */
export const BACKUP_EXCLUDE_PATTERNS = [
  'plugins/*.jar',
  'mods',
  'libraries',
  'cache',
  'logs',
  'crash-reports',
  'versions',
  '.fabric',
  '*.jar',
  'tmp',
] as const;

// ------ Pack ------

export interface ClientPackManifest {
  id: string;
  name: string;
  description?: string;
  version: string;
  minecraft: string;
  loader: string;
  loaderVersion: string;
  java: string;
  ramRecommendedGb: number;
  server: { ip: string; port: number; };
  assets: {
    id: string;
    type: 'mod' | 'plugin' | 'resourcepack' | 'shader' | 'config';
    filename: string;
    url: string;
    hash: string;
  }[];
  bannerUrl?: string | null;
  iconUrl?: string | null;
  changelog?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Pack {
  _id: string;
  manifest: ClientPackManifest;
  pixxoFileId: string;
  downloadUrl: string;
  featured: boolean;
  playerCount: number;
  createdAt: string;
  updatedAt: string;
}

// ------ Telemetry ------

export interface TelemetryMetrics {
  serverId: string;
  timestamp: string;
  tps: number;
  ramUsedGb: number;
  ramTotalGb: number;
  cpuPercent: number;
  networkInKbps: number;
  networkOutKbps: number;
  playerCount: number;
  onlinePlayers?: string[];
}
