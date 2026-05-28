import mongoose, { Schema, type Document } from 'mongoose';
import type { ClientPackItem } from './ClientPack.model.js';

export interface ServerDocument extends Document {
  name: string;
  subdomain: string;
  config: mongoose.Types.ObjectId;
  ip?: string;
  port?: number;
  status: string;
  instanceId?: string;
  ownerId: string;
  agentSecret?: string;
  backupUrl?: string;
  backupFileId?: string;
  // Client Pack linking
  clientPackIds: mongoose.Types.ObjectId[];
  clientMods: ClientPackItem[];
  clientResourcePacks: ClientPackItem[];
  clientShaders: ClientPackItem[];
  createdAt: Date;
  updatedAt: Date;
}

const ClientPackItemSchema = new Schema(
  {
    name: { type: String, required: true },
    provider: { type: String, enum: ['modrinth', 'curseforge', 'custom'], required: true },
    source: { type: String, required: true },
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const ServerSchema = new Schema<ServerDocument>(
  {
    name: { type: String, required: true },
    subdomain: { type: String, required: true, unique: true },
    config: { type: Schema.Types.ObjectId, ref: 'Config', required: true },
    ip: { type: String, default: null },
    port: { type: Number },
    status: {
      type: String,
      default: 'creating_instance',
    },
    instanceId: { type: String, default: null },
    ownerId: { type: String, required: true },
    agentSecret: { type: String, select: false },
    backupUrl: { type: String, default: null },
    backupFileId: { type: String, default: null },
    clientPackIds: [{ type: Schema.Types.ObjectId, ref: 'ClientPack', default: [] }],
    clientMods: { type: [ClientPackItemSchema], default: [] },
    clientResourcePacks: { type: [ClientPackItemSchema], default: [] },
    clientShaders: { type: [ClientPackItemSchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

ServerSchema.index({ ownerId: 1 });
ServerSchema.index({ status: 1 });


export const ServerModel = mongoose.model<ServerDocument>('Server', ServerSchema);

