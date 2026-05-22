#!/usr/bin/env tsx
import 'dotenv/config';
import { generateRSAKeyPair } from '@sherycraft/auth-utils';

// ============================================================
// One-time RSA key pair generator
// Run: pnpm --filter @sherycraft/backend generate-keys
// Then copy the output into your .env file
// ============================================================

const { privateKey, publicKey } = generateRSAKeyPair();

const privateB64 = Buffer.from(privateKey).toString('base64');
const publicB64 = Buffer.from(publicKey).toString('base64');

console.log('\n🔑 RSA Key Pair Generated\n');
console.log('Add these to your .env file:\n');
console.log(`JWT_PRIVATE_KEY_BASE64=${privateB64}`);
console.log(`JWT_PUBLIC_KEY_BASE64=${publicB64}`);
console.log('\n⚠️  Keep JWT_PRIVATE_KEY_BASE64 secret! Share only the public key.');
console.log('📋 The public key is also available at: GET /api/auth/public-key\n');
