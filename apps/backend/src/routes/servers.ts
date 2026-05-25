import { Router, type Response, type Request } from 'express';
import { ServerModel } from '../db/models/Server.model.js';
import { ConfigModel } from '../db/models/Config.model.js';
import { requireAuth } from '../middleware/auth.js';
import { requireApiKey } from '../middleware/apiKey.js';
import type { AuthRequest } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';
import redis from '../services/redis.js';
import { generateDeploymentManifest } from '../services/server.js';
import type { RuntimeType, TierType } from '../presets/types.js';

const router = Router();

router.get('/', async (_req, res: Response, next) => {
  try {
    const servers = await ServerModel.find().populate('config').sort({ createdAt: -1 });
    res.json({ success: true, data: servers });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findById(req.params.id).populate('config');
    if (!server) {
      return res.status(404).json({ success: false, error: 'Server not found' });
    }
    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const { name, tier, runtime, minecraftVersion } = req.body;

    const loader = runtime || 'vanilla';
    const mincraftversion = minecraftVersion || '1.20.4';
    const targetTier = tier || 'mini';

    let config = await ConfigModel.findOne({ loader, mincraftversion, tier: targetTier });
    if (!config) {
      config = await ConfigModel.create({
        loader,
        mincraftversion,
        tier: targetTier
      });
    }

    const server = await ServerModel.create({
      name,
      config: config._id,
      ip: null,
      status: 'provisioning_ec2',
      instanceId: uuidv4(),
      ownerId: req.user!.sub,
    });

    res.status(201).json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

router.get('/manifest/:configId', requireApiKey, async (req: Request, res: Response, next) => {
  try {
    const configId = req.params.configId;
    const config = await ConfigModel.findById(configId);
    
    if (!config) {
      return res.status(404).json({ success: false, error: 'Config not found' });
    }

    const cacheKey = `manifest:${configId}`;
    const cachedManifest = await redis.get(cacheKey);

    if (cachedManifest) {
      return res.json({ success: true, data: JSON.parse(cachedManifest), cached: true });
    }

    const manifest = await generateDeploymentManifest(
      config.loader as RuntimeType,
      config.tier as TierType,
      config.mincraftversion
    );

    // Cache for 1 hour
    await redis.setex(cacheKey, 3600, JSON.stringify(manifest));

    res.json({ success: true, data: manifest, cached: false });
  } catch (err) {
    next(err);
  }
});

export default router;
