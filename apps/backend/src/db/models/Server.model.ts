import mongoose, { Schema, type Document } from 'mongoose';
import type { ServerInstance, ServerStatus, ServerTier, ServerModule } from '@sherycraft/shared-types';

// ============================================================
// Server Instance Model
// ============================================================

export interface ServerDocument extends Omit<ServerInstance, '_id'>, Document {}

const ServerManifestSubSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    runtime: { type: String, enum: ['vanilla', 'arclight', 'arclight-optimized'], required: true },
    minecraftVersion: { type: String, required: true },
    neoforge: { type: String, required: true },
    tier: {
      type: String,
      enum: ['mini', 'small', 'medium', 'large', 'extreme', 'ultra', 'titan', 'enterprise'] as ServerTier[],
      required: true,
    },
    ram: { type: String, required: true },
    customMods: { type: Boolean, default: false },
    security: {
      enabled: { type: Boolean, default: false },
      whitelistEnabled: { type: Boolean, default: false },
      whitelistedEmails: { type: [String], default: [] },
      bannedEmails: { type: [String], default: [] },
    },
    domain: { type: String, required: true },
    port: { type: Number, required: true, default: 25565 },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const ServerSchema = new Schema<ServerDocument>(
  {
    manifest: { type: ServerManifestSubSchema, required: true },
    status: {
      type: String,
      enum: ['provisioning_ec2', 'starting_docker', 'running', 'stopping', 'stopped', 'error'] as ServerStatus[],
      default: 'provisioning_ec2',
    },
    ec2InstanceId: { type: String, default: null },
    ec2PublicIp: { type: String, default: null },
    packId: { type: String, default: null },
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
