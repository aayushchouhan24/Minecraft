import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ImageModel } from '../db/models/Image.model.js';
import { ServerModel } from '../db/models/Server.model.js';
import { uploadToPixxo } from '../services/pixxo.js';
import { EC2Client, TerminateInstancesCommand } from '@aws-sdk/client-ec2';

// Set up multer for disk storage (since files can be large, memory storage could crash node)
const upload = multer({ dest: 'uploads/' });
const router = Router();

const ec2Client = new EC2Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

// Validation schema for base image upload
const imageUploadSchema = z.object({
  loader: z.string(),
  mincraftversion: z.string(),
});

router.post('/image', upload.single('file'), async (req, res) => {
  try {
    // Basic auth check would go here (e.g., middleware to verify short-lived agent JWT)
    
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const parsed = imageUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Invalid payload', details: parsed.error });
    }

    const { loader, mincraftversion } = parsed.data;

    // Upload to Pixxo
    const pixxoResult = await uploadToPixxo(
      req.file.path,
      `base-${loader}-${mincraftversion}.zip`, // or tar.gz depending on agent
      '/base-images'
    );

    // Save Image record
    const imageDoc = await ImageModel.findOneAndUpdate(
      { loader, mincraftversion },
      {
        loader,
        mincraftversion,
        pixxoUrl: pixxoResult.url,
        pixxoFileId: pixxoResult.fileId,
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: imageDoc });
  } catch (error) {
    console.error('[Agent Upload Image Error]', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Validation schema for server backup upload
const backupUploadSchema = z.object({
  serverId: z.string(),
});

router.post('/backup', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const parsed = backupUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Invalid payload' });
    }

    const { serverId } = parsed.data;

    const server = await ServerModel.findById(serverId);
    if (!server) {
      return res.status(404).json({ success: false, error: 'Server not found' });
    }

    // Upload backup to Pixxo
    const pixxoResult = await uploadToPixxo(
      req.file.path,
      `backup-${serverId}-${Date.now()}.zip`,
      '/server-backups'
    );

    // Update Server with backup URL
    server.backupUrl = pixxoResult.url;
    server.backupFileId = pixxoResult.fileId;
    
    // Set server status to stopped once backup is successfully uploaded
    server.status = 'stopped';
    await server.save();

    // Now terminate the EC2 instance since we safely have the backup
    if (server.instanceId) {
      console.log(`[Backup System] Terminating EC2 instance ${server.instanceId} for server ${serverId}`);
      try {
        await ec2Client.send(new TerminateInstancesCommand({
          InstanceIds: [server.instanceId]
        }));
        // Nullify instanceId so we know it's destroyed
        server.instanceId = undefined;
        await server.save();
      } catch (ec2Error) {
        console.error(`[Backup System] Failed to terminate EC2 instance ${server.instanceId}:`, ec2Error);
      }
    }

    res.json({ success: true, backupUrl: pixxoResult.url });
  } catch (error) {
    console.error('[Agent Upload Backup Error]', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

export default router;
