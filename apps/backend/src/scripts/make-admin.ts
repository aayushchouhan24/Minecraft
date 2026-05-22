#!/usr/bin/env tsx
/**
 * One-time admin setup script.
 * Usage: pnpm --filter @sherycraft/backend make-admin <email>
 */
import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env') });
config({ path: resolve(process.cwd(), '../../.env') });

import mongoose from 'mongoose';
import { UserModel } from '../db/models/User.model.js';

const email = process.argv[2];
if (!email) {
  console.error('Usage: pnpm --filter @sherycraft/backend make-admin <email>');
  process.exit(1);
}

void (async () => {
  const uri = process.env.MONGODB_URI!;
  await mongoose.connect(uri);
  console.log('✅ Connected to MongoDB');

  const result = await UserModel.updateOne(
    { email },
    { $set: { role: 'admin' } }
  );

  if (result.matchedCount === 0) {
    console.error(`❌ No user found with email: ${email}`);
  } else {
    console.log(`✅ User "${email}" promoted to admin with all permissions`);
  }

  await mongoose.disconnect();
  process.exit(0);
})();
