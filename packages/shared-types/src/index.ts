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

export type ServerStatus = 'provisioning_ec2' | 'starting_docker' | 'running' | 'stopping' | 'stopped' | 'error';
export type ServerTier = 'mini' | 'small' | 'medium' | 'large' | 'extreme' | 'ultra' | 'titan' | 'enterprise';

export type ServerRuntime = 'vanilla' | 'arclight' | 'arclight-optimized';

export interface ServerManifest {
  id: string;
  name: string;
  description?: string;
  runtime: ServerRuntime;
  minecraftVersion: string;
  neoforge: string;
  tier: ServerTier;
  ram: string;
  customMods: boolean;
  security: {
    enabled: boolean;
    whitelistEnabled: boolean;
    whitelistedEmails: string[];
    bannedEmails: string[];
  };
  domain: string;
  port: number;
  createdAt: string;
}

export interface ServerInstance {
  _id: string;
  manifest: ServerManifest;
  status: ServerStatus;
  ec2InstanceId?: string | null;
  ec2PublicIp?: string | null;
  packId?: string | null;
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
  mini:       { instanceType: 't3.small',   ram: '2GB',   vcpu: 2,  pricePerHour: 0.02 },
  small:      { instanceType: 't3.medium',  ram: '4GB',   vcpu: 2,  pricePerHour: 0.04 },
  medium:     { instanceType: 't3.large',   ram: '8GB',   vcpu: 2,  pricePerHour: 0.08 },
  large:      { instanceType: 't3.xlarge',  ram: '16GB',  vcpu: 4,  pricePerHour: 0.17 },
  extreme:    { instanceType: 't3.2xlarge', ram: '32GB',  vcpu: 8,  pricePerHour: 0.33 },
  ultra:      { instanceType: 'c5.2xlarge', ram: '16GB',  vcpu: 8,  pricePerHour: 0.34 },
  titan:      { instanceType: 'c5.4xlarge', ram: '32GB',  vcpu: 16, pricePerHour: 0.68 },
  enterprise: { instanceType: 'c5.9xlarge', ram: '72GB',  vcpu: 36, pricePerHour: 1.53 },
};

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
  hashes: Record<string, string>;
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
