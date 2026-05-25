import mongoose, { Schema, type Document } from 'mongoose';

export interface ConfigDocument extends Document {
  loader: string;
  mincraftversion: string;
  tier: string;
}

const ConfigSchema = new Schema<ConfigDocument>(
  {
    loader: { type: String, required: true, default: 'vanilla' },
    mincraftversion: { type: String, required: true },
    tier: { type: String, required: true },
  },
  { timestamps: true, versionKey: false }
);

ConfigSchema.index({ loader: 1, mincraftversion: 1, tier: 1 }, { unique: true });

export const ConfigModel = mongoose.model<ConfigDocument>('Config', ConfigSchema);
