import mongoose, { Schema, type Document } from 'mongoose';

export interface ConfigDocument extends Document {
  loader: string;
  mincraftversion: string;
  tier: string;
  ram?: string;
  flags?: string[];
  configs?: Record<string, any>;
  downloads?: any[];
}

const ConfigSchema = new Schema<ConfigDocument>(
  {
    loader: { type: String, required: true, default: 'vanilla' },
    mincraftversion: { type: String, required: true },
    tier: { type: String, required: true },
    ram: { type: String, default: '4G' },
    flags: { type: [String], default: [] },
    configs: { type: Schema.Types.Mixed, default: {} },
    downloads: { type: [Schema.Types.Mixed], default: [] },
  },
  { timestamps: true, versionKey: false }
);

ConfigSchema.index({ loader: 1, mincraftversion: 1, tier: 1 }, { unique: true });

export const ConfigModel = mongoose.model<ConfigDocument>('Config', ConfigSchema);
