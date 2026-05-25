import mongoose, { Schema, type Document } from 'mongoose';

export interface ServerDocument extends Document {
  name: string;
  config: mongoose.Types.ObjectId;
  ip?: string;
  status: string;
  instanceId?: string;
  ownerId: string;
  agentSecret?: string;
  backupUrl?: string;
  backupFileId?: string;
}

const ServerSchema = new Schema<ServerDocument>(
  {
    name: { type: String, required: true },
    config: { type: Schema.Types.ObjectId, ref: 'Config', required: true },
    ip: { type: String, default: null },
    status: {
      type: String,
      default: 'creating_instance',
    },
    instanceId: { type: String, default: null },
    ownerId: { type: String, required: true },
    agentSecret: { type: String, select: false },
    backupUrl: { type: String, default: null },
    backupFileId: { type: String, default: null },
  },
  { timestamps: true, versionKey: false }
);

ServerSchema.index({ ownerId: 1 });
ServerSchema.index({ status: 1 });

export const ServerModel = mongoose.model<ServerDocument>('Server', ServerSchema);

