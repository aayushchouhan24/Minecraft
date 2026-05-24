// @ts-expect-error
import { Pixxo } from '@sarangkale66/pixxo-sdk-node';

// ============================================================
// Pixxo Asset Management Service
// ============================================================

let pixxoClient: Pixxo | null = null;

export function getPixxo(): Pixxo {
  if (pixxoClient) {
    return pixxoClient;
  }

  const email = process.env.PIXXO_EMAIL;
  const password = process.env.PIXXO_PASSWORD;

  // Verify Pixxo credentials are set
  if (!email || !password) {
    console.warn('⚠️ PIXXO_EMAIL or PIXXO_PASSWORD is not set. Pixxo SDK operations will fail.');
  }

  pixxoClient = new Pixxo({ email: email || '', password: password || '' });
  return pixxoClient;
}

/**
 * Returns the CDN URL for a Pixxo asset.
 * Accepts either a structured backup URL or a legacy file ID string.
 */
export function getAssetUrl(backupIdOrUrl: string): string {
  // If it's already a full URL, return as-is
  if (backupIdOrUrl.startsWith('http://') || backupIdOrUrl.startsWith('https://')) {
    return backupIdOrUrl;
  }
  // Legacy: construct CDN URL from file ID
  return `https://px.pixxo.io/test/sherycraft/backups/${backupIdOrUrl}`;
}

/**
 * Deletes an asset from Pixxo by its file ID.
 * Used during server deletion to clean up backup objects.
 */
export async function deleteAsset(pixxoFileId: string): Promise<void> {
  if (!pixxoFileId) {
    return;
  }

  try {
    const pixxo = getPixxo();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    await (pixxo as unknown as { deleteFile: (id: string) => Promise<void> }).deleteFile(pixxoFileId);
    console.log(`✅ Deleted Pixxo asset: ${pixxoFileId}`);
  } catch (err) {
    console.error(`❌ Failed to delete Pixxo asset ${pixxoFileId}:`, err);
  }
}

