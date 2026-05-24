import mongoose, { Schema, type Document } from 'mongoose';
import type { PixxoAsset } from '@sherycraft/shared-types';

export interface PixxoAssetDocument extends Omit<PixxoAsset, '_id'>, Document {}

const PixxoAssetSchema = new Schema<PixxoAssetDocument>(
  {
    assetId: { type: String, required: true, unique: true },
    url: { type: String, required: true },
    type: { type: String, enum: ['mod', 'plugin', 'resourcepack', 'shader', 'image'], required: true },
    filename: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

PixxoAssetSchema.index({ type: 1 });

export const PixxoAssetModel = mongoose.model<PixxoAssetDocument>('PixxoAsset', PixxoAssetSchema);
