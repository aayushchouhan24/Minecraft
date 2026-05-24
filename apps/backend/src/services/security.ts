import jwt from 'jsonwebtoken';
import type { JWTPayload, UserRole } from '@sherycraft/shared-types';

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_key';

export function generateLauncherToken(
  userId: string,
  username: string,
  role: UserRole,
  sessionId: string,
  launcherVersion: string,
  packVersion: string
): string {
  const payload: JWTPayload = {
    iss: 'sherycraft-auth-server',
    sub: userId,
    username,
    role,
    sessionId,
    launcherVersion,
    packVersion,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (60 * 60 * 24), // 24 hour expiry
  };

  return jwt.sign(payload, JWT_SECRET);
}

export function verifyLauncherToken(token: string): JWTPayload {
  try {
    return jwt.verify(token, JWT_SECRET) as JWTPayload;
  } catch (err) {
    throw new Error('Invalid or expired launcher token');
  }
}
