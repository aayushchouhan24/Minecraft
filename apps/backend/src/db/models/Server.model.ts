import mongoose, { Schema, type Document } from 'mongoose';
import type { ServerManifest, ServerStatus, ServerTier, ServerBackup, ServerManifestLock } from '@sherycraft/shared-types';

// ============================================================
// Server Instance Model
// ============================================================

export interface ServerDocument extends Document {
  manifest: ServerManifest;
  status: ServerStatus;
  statusMessage?: string;
  ec2InstanceId: string | null;
  packId: string | null;
  /** @deprecated Use `backup` instead. Kept for migration compatibility. */
  backupId: string | null;
  backup: ServerBackup | null;
  manifestLock: ServerManifestLock | null;
  backupHistory: ServerBackup[];
  ownerId: string;
}

const ServerModuleSubSchema = new Schema(
  {
    name: { type: String, required: true },
    type: { type: String, default: 'unresolved' },
    projectId: { type: String, default: '' },
    versionId: { type: String },
    filename: { type: String, default: '' },
    url: { type: String, default: '' },
    isPlugin: { type: Boolean },
  },
  { _id: false }
);

const ServerResourcePackSubSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    packFormat: { type: Number, default: 0 },
    sha1: { type: String, default: '' },
    url: { type: String, required: true },
    s3Key: { type: String, default: null },
    required: { type: Boolean, default: false },
    size: { type: Number, default: 0 },
    hasIcon: { type: Boolean, default: false },
    uploadedAt: { type: String, required: true },
    source: { type: String, default: 'url' },
    projectId: { type: String, default: null },
    provider: { type: String, default: null },
  },
  { _id: false }
);

const ServerManifestSubSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    runtime: { type: String, enum: ['vanilla', 'paper', 'arclight', 'arclight-optimized', 'forge', 'neoforge'], required: true },
    minecraftVersion: { type: String, required: true },
    neoforge: { type: String, required: true },
    tier: {
      type: String,
      enum: ['mini', 'small', 'medium', 'large', 'extreme', 'ultra', 'titan', 'enterprise'] as ServerTier[],
      required: true,
    },
    ram: { type: String, required: true },
    security: {
      enabled: { type: Boolean, default: false },
      whitelistEnabled: { type: Boolean, default: false },
      whitelistedEmails: { type: [String], default: [] },
      bannedEmails: { type: [String], default: [] },
      onlineMode: { type: Boolean },
      enforceSecureProfile: { type: Boolean },
      jwtAuth: { type: Boolean },
      launcherRequired: { type: Boolean },
      whitelistSync: { type: Boolean },
      sessionValidation: { type: Boolean },
    },
    java: { type: String, required: true },
    modules: { type: [ServerModuleSubSchema], default: [] },
    resourcePacks: { type: [ServerResourcePackSubSchema], default: [] },
    domain: { type: String, default: null },
    ip: { type: String, default: null },
    port: { type: Number, required: true, default: 25565 },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

// ------ Ephemeral Backup Sub-schemas ------

const BackupSubSchema = new Schema(
  {
    id: { type: String, required: true },
    pixxoFileId: { type: String, required: true },
    url: { type: String, required: true },
    size: { type: Number, default: 0 },
    compression: { type: String, enum: ['zstd', 'gzip'], default: 'zstd' },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const ManifestLockSubSchema = new Schema(
  {
    id: { type: String, required: true },
    pixxoFileId: { type: String, required: true },
    url: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const ServerSchema = new Schema<ServerDocument>(
  {
    manifest: { type: ServerManifestSubSchema, required: true },
    status: {
      type: String,
      enum: [
        'provisioning_ec2', 'starting_docker', 'running', 'stopping',
        'backing_up', 'restoring_backup', 'stopped', 'error',
      ] as ServerStatus[],
      default: 'provisioning_ec2',
    },
    statusMessage: { type: String, required: false },
    ec2InstanceId: { type: String, default: null },
    packId: { type: String, default: null },
    /** @deprecated Kept for migration. Use `backup` for new code. */
    backupId: { type: String, default: null },
    backup: { type: BackupSubSchema, default: null },
    manifestLock: { type: ManifestLockSubSchema, default: null },
    backupHistory: { type: [BackupSubSchema], default: [] },
    ownerId: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

ServerSchema.index({ ownerId: 1 });
ServerSchema.index({ status: 1 });
ServerSchema.index({ 'manifest.id': 1 }, { unique: true });

export const ServerModel = mongoose.model<ServerDocument>('Server', ServerSchema);

