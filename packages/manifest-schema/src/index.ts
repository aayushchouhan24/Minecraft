import { z } from 'zod';

// ============================================================
// SheryCraft Manifest Schemas (Zod)
// Validates server and client pack manifests at runtime
// ============================================================

// ------ Server Manifest ------

export const ServerModuleSchema = z.enum([
  'performance',
  'security',
  'voicechat',
  'webdisplays',
  'dynmap',
]);

export const ServerTierSchema = z.enum([
  'mini',
  'small',
  'medium',
  'large',
  'extreme',
  'ultra',
  'titan',
  'enterprise',
]);

export const SecurityConfigSchema = z.object({
  enabled: z.boolean().default(false),
  whitelistEnabled: z.boolean().default(false),
  whitelistedEmails: z.array(z.string().email()).default([]),
  bannedEmails: z.array(z.string().email()).default([]),
});

export const ServerManifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(64),
  runtime: z.enum(['vanilla', 'paper', 'arclight', 'arclight-optimized', 'forge', 'neoforge']),
  minecraftVersion: z.string().regex(/^\d+\.\d+(\.\d+)?$/, 'Must be a valid Minecraft version'),
  neoforge: z.string().min(1),
  tier: ServerTierSchema,
  ram: z.string().regex(/^\d+G$/, 'Must be in format like "16G"'),
  security: SecurityConfigSchema,
  domain: z.string().min(1),
  port: z.number().int().min(1024).max(65535),
  createdAt: z.string().datetime(),
});

export type ServerManifestInput = z.infer<typeof ServerManifestSchema>;

// ------ Client Pack Manifest ------

export const ModFileHashSchema = z.record(z.string(), z.string());

export const ClientPackManifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(64),
  description: z.string().max(512).default(''),
  version: z.string().min(1),
  minecraft: z.string().regex(/^\d+\.\d+(\.\d+)?$/),
  loader: z.string().default('vanilla'),
  loaderVersion: z.string().min(1),
  java: z.string().min(1),
  ramRecommendedGb: z.number().int().min(2).max(32),
  server: z.object({
    ip: z.string().min(1),
    port: z.number().int().min(1024).max(65535),
  }),
  assets: z.array(z.object({
    id: z.string().min(1),
    type: z.enum(['mod', 'plugin', 'resourcepack', 'shader', 'config']),
    filename: z.string().min(1),
    url: z.string().url(),
    hash: z.string().min(1),
  })).default([]),
  bannerUrl: z.string().url().optional(),
  iconUrl: z.string().url().optional(),
  changelog: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type ClientPackManifestInput = z.infer<typeof ClientPackManifestSchema>;

// ------ Delta Sync ------

export const DeltaSyncRequestSchema = z.object({
  packId: z.string().min(1),
  clientHashes: ModFileHashSchema,
});

// ------ Auth ------

export const RegisterSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password too long'),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

// ------ Create Server ------

export const CreateServerSchema = z.object({
  name: z.string().min(1).max(64),
  tier: ServerTierSchema,
  runtime: z.enum(['vanilla', 'paper', 'arclight', 'arclight-optimized', 'forge', 'neoforge']),
  minecraftVersion: z.string().regex(/^\d+\.\d+(\.\d+)?$/, 'Must be a valid Minecraft version'),
  securityMode: z.boolean().default(false),
  packId: z.string().optional(),
  modules: z.array(z.string()).default([]),
});

export type CreateServerInput = z.infer<typeof CreateServerSchema>;
