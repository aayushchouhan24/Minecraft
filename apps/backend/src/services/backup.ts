import type { ServerDocument } from '../db/models/Server.model.js';
import type { ServerBackup, ServerManifestLock, ManifestLockContent } from '@sherycraft/shared-types';
import { getPixxo } from './pixxo.js';

// ============================================================
// Ephemeral Backup Service
// Handles mutable-data-only backup lifecycle for ephemeral EC2s.
// Stores: backup archives (tar.zst) and manifest lockfiles (JSON)
// ============================================================

const MAX_BACKUP_HISTORY = 3;

// ------ Generate Manifest Lockfile ------

/**
 * Builds a deterministic manifest lockfile JSON from the current server state.
 * This captures the EXACT URLs, filenames, and types of every module
 * so the server can be reconstructed identically from scratch.
 */
export function generateManifestLock(server: ServerDocument): ManifestLockContent {
  const m = server.manifest;

  const modules = (m.modules || []).map((mod) => {
    const modObj = typeof (mod as any).toObject === 'function' ? (mod as any).toObject() : mod;
    return {
      name: modObj.name || modObj.filename || 'unknown',
      url: modObj.url || '',
      hash: '', // Populated by agent after download if available
      type: (modObj.isPlugin ? 'plugin' : 'mod') as 'mod' | 'plugin',
      filename: modObj.filename || `${modObj.name || 'unknown'}.jar`,
    };
  });

  const resourcePacks = ((m as any).resourcePacks || []).map((rp: any) => ({
    name: rp.name || 'resource-pack',
    url: rp.url || '',
    hash: rp.sha1 || '',
  }));

  return {
    serverType: m.runtime,
    mcVersion: m.minecraftVersion,
    loaderVersion: m.neoforge || 'latest',
    javaVersion: m.java,
    modules,
    resourcePacks,
    generatedAt: new Date().toISOString(),
  };
}

// ------ Upload Backup Archive to Pixxo ------

/**
 * Uploads a backup archive file to Pixxo and returns structured metadata.
 * Called by the agent relay endpoint after receiving the archive stream.
 */
export async function uploadBackupToPixxo(
  serverId: string,
  tmpFilePath: string,
  compression: 'zstd' | 'gzip' = 'zstd'
): Promise<ServerBackup> {
  const pixxo = getPixxo();
  const backupId = `backup_${serverId}_${Date.now()}`;
  const ext = compression === 'zstd' ? '.tar.zst' : '.tar.gz';
  const fileName = `${backupId}${ext}`;

  const result = await pixxo.upload({
    file: tmpFilePath,
    fileName,
    folder: '/sherycraft/backups',
  });

  return {
    id: backupId,
    pixxoFileId: result.fileId as string,
    url: result.url as string,
    size: result.size as number,
    compression,
    createdAt: new Date().toISOString(),
  };
}

// ------ Upload Manifest Lockfile to Pixxo ------

/**
 * Uploads the manifest lockfile JSON to Pixxo for reproducible server rebuilds.
 */
export async function uploadManifestLockToPixxo(
  serverId: string,
  lockContent: ManifestLockContent
): Promise<ServerManifestLock> {
  const pixxo = getPixxo();
  const lockId = `lock_${serverId}_${Date.now()}`;
  const fileName = `${lockId}.json`;
  const jsonBuffer = Buffer.from(JSON.stringify(lockContent, null, 2), 'utf-8');

  const result = await pixxo.upload({
    file: jsonBuffer.toString('base64'),
    fileName,
    folder: '/sherycraft/manifests',
  });

  return {
    id: lockId,
    pixxoFileId: result.fileId as string,
    url: result.url as string,
    createdAt: new Date().toISOString(),
  };
}

// ------ Get Latest Backup URL ------

/**
 * Returns the download URL for the server's latest backup.
 * Falls back to legacy backupId → asset URL conversion.
 */
export function getLatestBackupUrl(server: ServerDocument): string | null {
  // New structured backup
  if (server.backup?.url) {
    return server.backup.url;
  }

  // Legacy migration: old backupId is a Pixxo file name
  if (server.backupId) {
    return `https://px.pixxo.io/test/sherycraft/backups/${server.backupId}`;
  }

  return null;
}

// ------ Rotate Backup History ------

/**
 * Pushes a new backup into the server's history and trims to MAX_BACKUP_HISTORY.
 * Returns the updated history array and the fields to $set on the document.
 */
export function rotateBackupHistory(
  currentHistory: ServerBackup[],
  newBackup: ServerBackup,
  maxHistory = MAX_BACKUP_HISTORY
): { backup: ServerBackup; backupHistory: ServerBackup[] } {
  const history = [...(currentHistory || [])];

  // Push the new backup to front (most recent first)
  history.unshift(newBackup);

  // Trim to max
  const trimmed = history.slice(0, maxHistory);

  return {
    backup: newBackup,
    backupHistory: trimmed,
  };
}
