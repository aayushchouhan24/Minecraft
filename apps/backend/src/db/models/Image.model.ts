import mongoose, { Schema, type Document } from 'mongoose';

export interface ImageDocument extends Document {
  loader: string;
  mincraftversion: string;
  pixxoUrl: string;
  pixxoFileId: string;
}

const ImageSchema = new Schema<ImageDocument>(
  {
    loader: { type: String, required: true },
    mincraftversion: { type: String, required: true },
    pixxoUrl: { type: String, required: true },
    pixxoFileId: { type: String, required: true },
  },
  { timestamps: true, versionKey: false }
);

ImageSchema.index({ loader: 1, mincraftversion: 1 }, { unique: true });

export const ImageModel = mongoose.model<ImageDocument>('Image', ImageSchema);
