// ============================================================
// SheryCraft Shared Types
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
  sub: string;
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

export type ServerStatus = 
  | 'creating_instance' 
  | 'instance_booting' 
  | 'instance_online' 
  | 'fetching_manifest' 
  | 'provisioning' 
  | 'starting_server' 
  | 'running' 
  | 'stopping' 
  | 'stopped' 
  | 'error';
export type ServerTier = 'mini' | 'small' | 'medium' | 'large' | 'extreme' | 'ultra' | 'titan' | 'enterprise';
export type ServerRuntime = 'vanilla' | 'paper' | 'arclight' | 'arclight-optimized' | 'forge' | 'neoforge';

export interface ServerConfig {
  _id: string;
  loader: string;
  mincraftversion: string;
  tier: string;
  manifestHash?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerImage {
  _id: string;
  loader: string;
  mincraftversion: string;
  pixxoUrl: string;
  pixxoFileId: string;
  createdAt: string;
}

export interface ServerInstance {
  _id: string;
  name: string;
  config: ServerConfig | string;
  ip?: string;
  subdomain?: string;
  status: string;
  statusMessage?: string;
  instanceId?: string;
  backupId?: string;
  backupUrl?: string;
  backupFileId?: string;
  ownerId: string;
  agentSecret?: string;
  clientPackIds?: string[];
  clientMods?: any[];
  clientResourcePacks?: any[];
  clientShaders?: any[];
  clientManifest?: any;
  createdAt: string;
  updatedAt: string;
}

// ------ Agent Payloads ------

export interface AgentCommand {
  op: 'restart' | 'stop' | 'kill' | 'execute' | 'cancel';
  command?: string; // For RCON or shell execute
}

export interface AgentCommandAck {
  op: 'ack';
  command: string;
  success: boolean;
  error?: string;
}

export interface TelemetryMetrics {
  cpuPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  tps: number;
  playerCount: number;
  diskUsedGb: number;
  diskTotalGb: number;
  networkRxKbps: number;
  networkTxKbps: number;
  uptimeSeconds: number;
  idleTimeSeconds: number;
  onlinePlayers: { name: string; uuid: string }[];
}

export interface TierSpec {
  instanceType: string;
  ram: string;
  vcpu: number;
  pricePerHour: number;
}

export const TIER_SPECS: Record<ServerTier, TierSpec> = {
  mini:       { instanceType: 'c7a.large',     ram: '2GB',  vcpu: 2,  pricePerHour: 0.02 },
  small:      { instanceType: 'c7a.xlarge',   ram: '4GB',  vcpu: 4,  pricePerHour: 0.04 },
  medium:     { instanceType: 'c7a.2xlarge',  ram: '8GB',  vcpu: 8,  pricePerHour: 0.08 },
  large:      { instanceType: 'c7a.4xlarge',  ram: '16GB', vcpu: 16, pricePerHour: 0.17 },
  extreme:    { instanceType: 'c7a.8xlarge',  ram: '32GB', vcpu: 32, pricePerHour: 0.33 },
  ultra:      { instanceType: 'c7i.8xlarge',  ram: '16GB', vcpu: 32, pricePerHour: 0.34 },
  titan:      { instanceType: 'c7i.12xlarge', ram: '32GB', vcpu: 48, pricePerHour: 0.68 },
  enterprise: { instanceType: 'c7i.16xlarge', ram: '72GB', vcpu: 64, pricePerHour: 1.53 },
};
