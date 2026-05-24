import mongoose, { Schema, type Document } from 'mongoose';
import type { Pack } from '@sherycraft/shared-types';

// ============================================================
// Pack (Modpack) Model
// ============================================================

export interface PackDocument extends Omit<Pack, '_id'>, Document {}

const ClientPackManifestSubSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    version: { type: String, required: true },
    minecraft: { type: String, required: true },
    loader: { type: String, default: 'neoforge' },
    loaderVersion: { type: String, required: true },
    java: { type: String, required: true },
    ramRecommendedGb: { type: Number, required: true },
    server: {
      ip: { type: String, default: '' },
      port: { type: Number, required: true },
    },
    assets: {
      type: [
        {
          id: { type: String, required: true },
          type: { type: String, enum: ['mod', 'plugin', 'resourcepack', 'shader', 'config'], required: true },
          filename: { type: String, required: true },
          url: { type: String, required: true },
          hash: { type: String, required: true },
        },
      ],
      default: [],
    },
    bannerUrl: { type: String, default: null },
    iconUrl: { type: String, default: null },
    changelog: { type: String, default: null },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { _id: false }
);

const PackSchema = new Schema<PackDocument>(
  {
    manifest: { type: ClientPackManifestSubSchema, required: true },
    pixxoFileId: { type: String, default: null },
    downloadUrl: { type: String, default: null },
    featured: { type: Boolean, default: false },
    playerCount: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

PackSchema.index({ 'manifest.id': 1 }, { unique: true });
PackSchema.index({ featured: -1 });

export const PackModel = mongoose.model<PackDocument>('Pack', PackSchema);
