import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';

// ============================================================
// S3 Storage Service — resource pack CDN hosting
// Uses existing AWS credentials from environment.
// ============================================================

let s3Client: S3Client | null = null;

function getS3(): S3Client {
  if (s3Client) {return s3Client;}
  s3Client = new S3Client({
    region: process.env.AWS_REGION ?? 'eu-central-1',
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });
  return s3Client;
}

const BUCKET = process.env.RESOURCE_PACK_BUCKET ?? 'sherycraft-resource-packs';
const REGION = process.env.AWS_REGION ?? 'eu-central-1';

export async function uploadFile(
  key: string,
  buffer: Buffer,
  contentType = 'application/zip'
): Promise<string> {
  const s3 = getS3();
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      // Public read so Minecraft clients can download directly
      ACL: 'public-read' as any,
    })
  );
  return `https://${BUCKET}.s3.${REGION}.amazonaws.com/${key}`;
}

export async function deleteFile(key: string): Promise<void> {
  const s3 = getS3();
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key,
    })
  );
}
