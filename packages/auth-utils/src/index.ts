import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import type { JWTPayload, UserRole } from '@sherycraft/shared-types';

// ============================================================
// SheryCraft Auth Utilities
// RSA RS256 JWT sign/verify — shared by backend & server plugin
// ============================================================

export interface SignOptions {
  userId: string;
  username: string;
  sessionId: string;
  role: UserRole;
  launcherVersion?: string;
  packVersion?: string;
  expiresIn?: string | number;
}

/**
 * Sign a JWT with the RSA private key (RS256)
 */
export function signJWT(options: SignOptions, privateKey: string): string {
  const payload: Omit<JWTPayload, 'exp' | 'iat'> = {
    iss: process.env.JWT_ISSUER ?? 'SheryCraft-Auth-System',
    sub: options.userId,
    username: options.username,
    sessionId: options.sessionId,
    role: options.role,
    launcherVersion: options.launcherVersion,
    packVersion: options.packVersion,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return jwt.sign(payload, privateKey, {
    algorithm: 'RS256',
    expiresIn: (options.expiresIn ?? '7d') as any,  // ms-compatible format
  });
}

/**
 * Verify a JWT with the RSA public key and return the decoded payload.
 * Throws if invalid or expired.
 */
export function verifyJWT(token: string, publicKey: string): JWTPayload {
  const decoded = jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
  });
  return decoded as JWTPayload;
}

/**
 * Decode a JWT without verifying signature.
 * Use ONLY for debugging/logging — never trust unverified claims.
 */
export function decodeJWT(token: string): JWTPayload | null {
  try {
    return jwt.decode(token) as JWTPayload | null;
  } catch {
    return null;
  }
}

/**
 * Generate a cryptographically secure session ID
 */
export function generateSessionId(): string {
  return `sess_${crypto.randomBytes(12).toString('hex')}`;
}

/**
 * Generate an RSA key pair (2048-bit) for JWT signing.
 * Run once and store base64-encoded in env vars.
 */
export function generateRSAKeyPair(): { privateKey: string; publicKey: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { privateKey, publicKey };
}

/**
 * Load RSA private key from base64-encoded env var
 */
export function loadPrivateKey(): string {
  const b64 = process.env.JWT_PRIVATE_KEY_BASE64;
  if (!b64) {
    throw new Error('JWT_PRIVATE_KEY_BASE64 is not set in environment');
  }
  return Buffer.from(b64, 'base64').toString('utf-8');
}

export function loadPublicKey(): string {
  const b64 = process.env.JWT_PUBLIC_KEY_BASE64;
  if (!b64) {
    throw new Error('JWT_PUBLIC_KEY_BASE64 is not set in environment');
  }
  return Buffer.from(b64, 'base64').toString('utf-8');
}

/**
 * Sign a JWT for an EC2 agent using a symmetric secret
 */
export function signAgentToken(serverId: string): string {
  const secret = process.env.AGENT_SECRET;
  if (!secret) throw new Error('AGENT_SECRET is not set in environment');

  const payload = {
    serverId,
    role: 'agent' as UserRole
  };

  return jwt.sign(payload, secret, {
    expiresIn: '24h'
  });
}

/**
 * Verify an EC2 agent JWT
 */
export function verifyAgentToken(token: string): { serverId: string; role: string } {
  const secret = process.env.AGENT_SECRET;
  if (!secret) throw new Error('AGENT_SECRET is not set in environment');

  const decoded = jwt.verify(token, secret);
  return decoded as { serverId: string; role: string };
}

export type { JWTPayload, UserRole };
