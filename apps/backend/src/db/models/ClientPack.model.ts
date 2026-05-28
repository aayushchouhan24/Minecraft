import mongoose, { Schema, type Document } from 'mongoose';
import type { RuntimeType } from '../../presets/types.js';

export interface ClientPackItem {
  name: string;
  provider: 'modrinth' | 'curseforge' | 'custom';
  source: string; // modrinth slug/id, curseforge id, or direct URL
  enabled: boolean;
}

export interface ClientPackDocument extends Document {
  name: string;
  description?: string;
  icon?: string;
  runtime: RuntimeType;
  // Mods — only valid for fabric, forge, neoforge
  mods: ClientPackItem[];
  // Resource packs — valid for all runtimes
  resourcePacks: ClientPackItem[];
  // Shaders — user is responsible for including Iris/OptiFine in mods[]
  shaders: ClientPackItem[];
  createdAt: Date;
  updatedAt: Date;
}

const ClientPackItemSchema = new Schema<ClientPackItem>(
  {
    name: { type: String, required: true },
    provider: { type: String, enum: ['modrinth', 'curseforge', 'custom'], required: true },
    source: { type: String, required: true },
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const ClientPackSchema = new Schema<ClientPackDocument>(
  {
    name: { type: String, required: true },
    description: { type: String, default: '' },
    icon: { type: String, default: null },
    runtime: {
      type: String,
      enum: ['vanilla', 'paper', 'purpur', 'fabric', 'neoforge', 'forge', 'arclight'],
      required: true,
    },
    mods: { type: [ClientPackItemSchema], default: [] },
    resourcePacks: { type: [ClientPackItemSchema], default: [] },
    shaders: { type: [ClientPackItemSchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

ClientPackSchema.index({ runtime: 1 });

export const ClientPackModel = mongoose.model<ClientPackDocument>('ClientPack', ClientPackSchema);
