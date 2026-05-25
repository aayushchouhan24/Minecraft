import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import type { JWTPayload, UserRole } from '@sherycraft/shared-types';

export function signJWT(payload: Record<string, any>, privateKey: string): string {
  return jwt.sign(
    { iss: process.env.JWT_ISSUER ?? 'SheryCraft-Auth-System', ...payload },
    privateKey,
    { algorithm: 'RS256', expiresIn: '7d' as any }
  );
}

export function verifyJWT(token: string, publicKey: string): JWTPayload {
  return jwt.verify(token, publicKey, { algorithms: ['RS256'] }) as JWTPayload;
}

export function generateSessionId(): string {
  return `sess_${crypto.randomBytes(12).toString('hex')}`;
}

export function loadPrivateKey(): string {
  const b64 = process.env.JWT_PRIVATE_KEY_BASE64;
  if (!b64) throw new Error('JWT_PRIVATE_KEY_BASE64 is not set');
  return Buffer.from(b64, 'base64').toString('utf-8');
}

export function loadPublicKey(): string {
  const b64 = process.env.JWT_PUBLIC_KEY_BASE64;
  if (!b64) throw new Error('JWT_PUBLIC_KEY_BASE64 is not set');
  return Buffer.from(b64, 'base64').toString('utf-8');
}

export type { JWTPayload, UserRole };
