// @ts-ignore — Pixxo SDK is a drop-in ImageKit replacement, no bundled types
import Pixxo from '@sarangkale66/pixxo-sdk-node';
import crypto from 'crypto';

// ============================================================
// Pixxo Storage Service
// Handles ALL file storage: modpack zips, avatars,
// banners, icons, and world archives
// ============================================================

let pixxoClient: InstanceType<typeof Pixxo> | null = null;

function getPixxo(): InstanceType<typeof Pixxo> {
  if (pixxoClient) {
    return pixxoClient;
  }

  const email = process.env.PIXXO_EMAIL;
  const password = process.env.PIXXO_PASSWORD;

  if (!email || !password) {
    throw new Error('PIXXO_EMAIL and PIXXO_PASSWORD must be set in environment');
  }

  pixxoClient = new Pixxo({ email, password });
  return pixxoClient;
}

// ------ Upload interfaces ------

export interface UploadResult {
  fileId: string;
  url: string;
  name: string;
  size: number;
}

export interface UploadOptions {
  fileName: string;
  folder?: string;
  buffer?: Buffer;
  base64?: string;
  url?: string;
}

// ------ Upload a file ------

export async function uploadFile(options: UploadOptions): Promise<UploadResult> {
  const pixxo = getPixxo();

  const fileContent = options.buffer
    ? options.buffer.toString('base64')
    : options.base64 ?? options.url;

  if (!fileContent) {
    throw new Error('Must provide buffer, base64, or url for upload');
  }

  const result = await pixxo.upload({
    file: fileContent,
    fileName: options.fileName,
    folder: options.folder ?? '/sherycraft',
  });

  return {
    fileId: result.fileId as string,
    url: result.url as string,
    name: result.name as string,
    size: result.size as number,
  };
}

// ------ Upload a modpack zip bundle ------

export async function uploadModpackZip(
  buffer: Buffer,
  packId: string,
  version: string
): Promise<UploadResult> {
  return uploadFile({
    buffer,
    fileName: `${packId}-${version}.zip`,
    folder: '/sherycraft/modpacks',
  });
}

// ------ Upload a user avatar ------

export async function uploadAvatar(
  buffer: Buffer,
  userId: string
): Promise<UploadResult> {
  return uploadFile({
    buffer,
    fileName: `avatar-${userId}-${Date.now()}.webp`,
    folder: '/sherycraft/avatars',
  });
}

// ------ Upload a pack banner ------

export async function uploadPackBanner(
  buffer: Buffer,
  packId: string
): Promise<UploadResult> {
  return uploadFile({
    buffer,
    fileName: `banner-${packId}.webp`,
    folder: '/sherycraft/banners',
  });
}

// ------ Delete a file by ID ------

export async function deleteFile(fileId: string): Promise<void> {
  const pixxo = getPixxo();
  // eslint-disable-next-line @typescript-eslint/no-unsafe-call
  await (pixxo as unknown as { deleteFile: (id: string) => Promise<void> }).deleteFile(fileId);
}

// ------ Compute SHA-256 hash of a buffer ------

export function computeSHA256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}
