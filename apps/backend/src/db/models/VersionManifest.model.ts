import mongoose, { Schema, type Document } from 'mongoose';
import type { VersionManifest } from '@sherycraft/shared-types';

export interface VersionManifestDocument extends Omit<VersionManifest, '_id'>, Document {}

const VersionManifestSchema = new Schema<VersionManifestDocument>(
  {
    minecraft: { type: String, required: true },
    java: { type: String, required: true },
    server: {
      type: { type: String, enum: ['vanilla', 'paper', 'arclight', 'arclight-optimized'], required: true },
      version: { type: String, required: true },
    },
    loader: {
      type: { type: String },
      version: { type: String },
    },
    compatibleModules: { type: [String], default: [] },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

VersionManifestSchema.index({ minecraft: 1, 'server.type': 1 });

export const VersionManifestModel = mongoose.model<VersionManifestDocument>('VersionManifest', VersionManifestSchema);
