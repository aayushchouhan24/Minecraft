import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { ServerModel } from '../db/models/Server.model.js';

const router = Router();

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

export default router;
