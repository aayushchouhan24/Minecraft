import mongoose, { Schema, type Document } from 'mongoose';

// ============================================================
// Session Model (refresh token tracking)
// ============================================================

export interface SessionDocument extends Document {
  userId: string;
  sessionId: string;
  refreshToken: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  revoked: boolean;
}

const SessionSchema = new Schema<SessionDocument>(
  {
    userId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, unique: true },
    refreshToken: { type: String, required: true },
    userAgent: { type: String, default: null },
    ipAddress: { type: String, default: null },
    expiresAt: { type: Date, required: true },
    revoked: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// TTL index — MongoDB auto-deletes expired sessions
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
SessionSchema.index({ refreshToken: 1 });

export const SessionModel = mongoose.model<SessionDocument>('Session', SessionSchema);
