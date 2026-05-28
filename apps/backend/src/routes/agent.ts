import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { ServerModel } from '../db/models/Server.model.js';
import { ImageModel } from '../db/models/Image.model.js';
import { uploadToPixxo } from '../services/pixxo.js';

const router = Router();
const upload = multer({ dest: 'uploads/' });

// Validation schema for auth
const authSchema = z.object({
  serverId: z.string(),
  agentSecret: z.string(),
  agentVersion: z.string().optional(),
});

router.post('/auth', async (req, res) => {
  try {
    const parsed = authSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Invalid payload' });
    }

    const { serverId, agentSecret, agentVersion } = parsed.data;

    if (!serverId || serverId.length !== 24) {
      return res.status(400).json({ success: false, error: 'Invalid serverId format' });
    }

    // Fetch server including the hidden agentSecret
    const server = await ServerModel.findById(serverId).select('+agentSecret');
    
    if (!server) {
      return res.status(404).json({ success: false, error: 'Server not found' });
    }

    // Validate the secret
    if (!server.agentSecret || server.agentSecret !== agentSecret) {
      // For security, don't indicate whether the server doesn't exist or secret is wrong
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    // Optional: Log or track agent version
    if (agentVersion) {
      console.log(`[Agent Auth] Server ${serverId} authenticated with agent version ${agentVersion}`);
    }

    // Generate short-lived JWT (e.g., 5 minutes)
    const token = jwt.sign(
      { serverId: server._id.toString(), type: 'agent_ws' },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '5m' }
    );

    res.json({ success: true, token });
  } catch (error) {
    console.error('[Agent Route Error]', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Middleware to verify short-lived agent JWT for REST calls
const authenticateAgent = (req: any, res: any, next: any) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Missing or invalid token' });
  }
  
  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret') as any;
    if (payload.type !== 'agent_ws') {
      return res.status(401).json({ success: false, error: 'Invalid token type' });
    }
    req.agentServerId = payload.serverId;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Token expired or invalid' });
  }
};

// ---------------------------------------------------------
// AGENT UPLOAD ROUTES
// ---------------------------------------------------------

router.post('/upload/backup', authenticateAgent, upload.single('file'), async (req: any, res: any) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });
    
    const serverId = req.agentServerId;
    const server = await ServerModel.findById(serverId);
    if (!server) return res.status(404).json({ success: false, error: 'Server not found' });
    
    const pixxoRes = await uploadToPixxo(req.file.path, `backup-${serverId}-${Date.now()}.zip`, '/backups');
    
    server.backupUrl = pixxoRes.url;
    await server.save();
    
    res.json({ success: true, url: pixxoRes.url });
  } catch (error) {
    console.error('[Agent Upload Backup Error]', error);
    res.status(500).json({ success: false, error: 'Failed to upload backup' });
  }
});

router.post('/upload/image', authenticateAgent, upload.single('file'), async (req: any, res: any) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });
    
    const { loader, gameVersion } = req.body;
    if (!loader || !gameVersion) {
      return res.status(400).json({ success: false, error: 'Missing loader or gameVersion in form data' });
    }
    
    const pixxoRes = await uploadToPixxo(req.file.path, `image-${loader}-${gameVersion}-${Date.now()}.zip`, '/images');
    
    await ImageModel.findOneAndUpdate(
      { loader, mincraftversion: gameVersion },
      { pixxoUrl: pixxoRes.url, pixxoFileId: pixxoRes.fileId },
      { upsert: true, new: true }
    );
    
    res.json({ success: true, url: pixxoRes.url });
  } catch (error) {
    console.error('[Agent Upload Image Error]', error);
    res.status(500).json({ success: false, error: 'Failed to upload image' });
  }
});

router.post('/terminate', authenticateAgent, async (req: any, res: any) => {
  try {
    const serverId = req.agentServerId;
    const server = await ServerModel.findById(serverId);
    if (!server) return res.status(404).json({ success: false, error: 'Server not found' });
    
    server.status = 'terminated';
    await server.save();
    
    console.log(`[Agent Terminate] Agent requested termination for server ${serverId}. Implement AWS TerminateInstances here.`);
    
    res.json({ success: true, message: 'Termination scheduled' });
  } catch (error) {
    console.error('[Agent Terminate Error]', error);
    res.status(500).json({ success: false, error: 'Failed to schedule termination' });
  }
});

export default router;
