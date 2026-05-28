import { Router, type Response, type Request } from 'express';
import { ServerModel } from '../db/models/Server.model.js';
import { ConfigModel } from '../db/models/Config.model.js';
import { requireAuth } from '../middleware/auth.js';
import { requireApiKey } from '../middleware/apiKey.js';
import type { AuthRequest } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';
import redis from '../services/redis.js';
import { generateDeploymentManifest } from '../services/server.js';
import { generateClientManifest } from '../services/clientPack.js';
import { ImageModel } from '../db/models/Image.model.js';
import { sendCommand, connectionMap } from '../websocket/manager.js';
import { redisClient, getLogs, localEmitter } from '../websocket/redis.js';
import type { RuntimeType, TierType } from '../presets/types.js';
import { deleteDnsRecord, checkDomainAvailable, upsertDnsRecord } from '../services/route53.js';
import { getSupportedVersions } from '../services/resolvers.js';
import { EC2Client, TerminateInstancesCommand } from '@aws-sdk/client-ec2';
import { provisionServer } from '../services/ec2.js';
import { router as filesRouter } from './files.js';

const ec2Client = new EC2Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const router = Router();

router.use('/:id/files', filesRouter);

router.get('/:id/stream', requireAuth, async (req: AuthRequest, res: Response) => {
  const serverId = req.params.id;
  const server = await ServerModel.findById(serverId);
  if (!server || server.ownerId !== req.user!.sub) {
    return res.status(403).json({ success: false, error: 'Unauthorized' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Send initial data
  const status = await redisClient.get(`sherycraft:server:${serverId}:status`) || server.status;
  const metricsStr = await redisClient.get(`sherycraft:server:${serverId}:metrics`);
  const agentConnected = connectionMap.has(serverId);
  
  res.write(`data: ${JSON.stringify({ type: 'status', status })}\n\n`);
  res.write(`data: ${JSON.stringify({ type: 'live_status', payload: { agentConnected } })}\n\n`);
  
  if (metricsStr) {
    try {
      const telemetry = JSON.parse(metricsStr);
      res.write(`data: ${JSON.stringify({ type: 'telemetry', telemetry })}\n\n`);
    } catch (e) {}
  }

  const recentLogs = await getLogs(serverId);
  if (recentLogs.length > 0) {
    res.write(`data: ${JSON.stringify({ type: 'logs', lines: recentLogs })}\n\n`);
  }

  if (typeof (res as any).flush === 'function') {
    (res as any).flush();
  }

  // Subscribe to local event emitter for live updates
  const handleMessage = (channel: string, message: string) => {
    try {
      if (channel === `sherycraft:live_status:${serverId}`) {
        const data = JSON.parse(message);
        res.write(`data: ${JSON.stringify({ type: 'live_status', payload: data })}\n\n`);
        if (data.telemetry) {
          res.write(`data: ${JSON.stringify({ type: 'telemetry', telemetry: data.telemetry })}\n\n`);
        }
        if (typeof data.agentConnected === 'boolean') {
          res.write(`data: ${JSON.stringify({ type: 'agent_status', connected: data.agentConnected })}\n\n`);
        }
      } else if (channel === `sherycraft:logs:${serverId}` || channel === `sherycraft:provision_logs:${serverId}`) {
        res.write(`data: ${JSON.stringify({ type: 'logs', lines: JSON.parse(message) })}\n\n`);
      }
      if (typeof (res as any).flush === 'function') {
        (res as any).flush();
      }
    } catch (e) { /* ignore */ }
  };

  localEmitter.on('message', handleMessage);

  req.on('close', () => {
    localEmitter.off('message', handleMessage);
  });
});

router.get('/', async (_req, res: Response, next) => {
  try {
    const servers = await ServerModel.find().populate('config').sort({ createdAt: -1 });
    res.json({ success: true, data: servers });
  } catch (err) {
  }
});

router.get('/versions', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const runtime = req.query.runtime as string;
    if (!runtime) return res.status(400).json({ success: false, error: 'runtime query parameter is required' });
    
    // Check cache
    const cacheKey = `versions:${runtime}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return res.json({ success: true, data: JSON.parse(cached) });
    }

    const versions = await getSupportedVersions(runtime);
    await redis.setex(cacheKey, 3600, JSON.stringify(versions)); // Cache for 1 hour
    
    res.json({ success: true, data: versions });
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

    // Generate subdomain
    const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const reserved = ['sherycraft', 'www', 'api', 'admin', 'mail', 'ftp', 'ns1', 'ns2', 'blog'];
    
    let subdomain = baseSlug;
    if (!subdomain || reserved.includes(subdomain)) {
      subdomain = `${subdomain || 'server'}-${Math.floor(Math.random() * 1000)}`;
    }
    
    // Check if taken in DB or actual DNS
    let dbExists = await ServerModel.exists({ subdomain });
    let dnsAvailable = await checkDomainAvailable(subdomain);
    let counter = 1;
    
    while (dbExists || !dnsAvailable) {
      subdomain = `${baseSlug}-${counter}`;
      dbExists = await ServerModel.exists({ subdomain });
      dnsAvailable = await checkDomainAvailable(subdomain);
      counter++;
    }

    const server = await ServerModel.create({
      name,
      subdomain,
      config: config._id,
      ip: null,
      status: 'provisioning_ec2',
      ownerId: req.user!.sub,
    });

    // Fire and forget provisioning so the user doesn't wait 10+ seconds for AWS
    provisionServer(server, targetTier).catch(err => {
        console.error('Failed to provision EC2 instance for server', server._id, err);
    });

    res.status(201).json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const server = await ServerModel.findById(req.params.id);
    if (!server) return res.status(404).json({ success: false, error: 'Server not found' });
    if (server.ownerId !== req.user!.sub) return res.status(403).json({ success: false, error: 'Unauthorized' });

    // 1. Terminate EC2 if exists
    if (server.instanceId) {
      try {
        await ec2Client.send(new TerminateInstancesCommand({ InstanceIds: [server.instanceId] }));
      } catch (err) {
        console.error(`Failed to terminate EC2 ${server.instanceId}`, err);
      }
    }

    // 2. Delete DNS record if it has an IP
    if (server.ip) {
      await deleteDnsRecord(server.subdomain, server.ip);
    }

    // 3. Delete from DB
    await ServerModel.findByIdAndDelete(server._id);

    res.json({ success: true, message: 'Server deleted successfully' });
  } catch (err) {
    next(err);
  }
});

router.get('/manifest/:serverId', requireApiKey, async (req: Request, res: Response, next) => {
  try {
    const serverId = req.params.serverId;
    const server = await ServerModel.findById(serverId);
    
    if (!server) {
      return res.status(404).json({ success: false, error: 'Server not found' });
    }

    const config = await ConfigModel.findById(server.config);
    if (!config) {
      return res.status(404).json({ success: false, error: 'Config not found' });
    }

    const cacheKey = `manifest:${server.config.toString()}`;
    let manifestData: any;
    
    const cachedManifest = await redis.get(cacheKey);
    if (cachedManifest) {
      manifestData = JSON.parse(cachedManifest);
    } else {
      manifestData = await generateDeploymentManifest(
        config.loader as RuntimeType,
        config.tier as TierType,
        config.mincraftversion
      );
      // Cache the generic config portion for 1 hour
      await redis.setex(cacheKey, 3600, JSON.stringify(manifestData));
    }

    // Lookup base image dynamically
    const baseImage = await ImageModel.findOne({
      loader: config.loader,
      mincraftversion: config.mincraftversion,
    });

    // Attach server-specific and image-specific URLs
    manifestData.imageUrl = baseImage ? baseImage.pixxoUrl : null;
    manifestData.backupUrl = server.backupUrl || null;

    // Optimize payload based on layered architecture
    if (manifestData.imageUrl) {
      // Base Image contains runtime and preset items (downloads)
      manifestData.runtimeUrls = [];
      manifestData.downloads = [];
    }
    
    if (manifestData.backupUrl) {
      // Backup contains world data, custom items, and server configs
      manifestData.configs = {};
    }

    // Flags and RAM are never backed up or imaged, so they are always sent.

    // Attach client manifest if client packs are linked
    let clientManifest = null;
    if (server.clientPackIds && server.clientPackIds.length > 0) {
      try {
        clientManifest = await generateClientManifest(
          server.clientPackIds.map(id => id.toString()),
          config.mincraftversion,
          {
            mods: server.clientMods as any,
            resourcePacks: server.clientResourcePacks as any,
            shaders: server.clientShaders as any,
          }
        );
      } catch (err: any) {
        console.warn(`[Manifest] Failed to resolve client manifest for server ${serverId}:`, err.message);
      }
    }

    res.json({ success: true, data: { ...manifestData, clientManifest }, cached: !!cachedManifest });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------
// SERVER CONTROL ROUTES (Proxy to Agent via WebSocket)
// ---------------------------------------------------------

router.post('/:id/action', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const { action } = req.body; // 'start', 'stop', 'restart', 'kill'
    
    // Verify ownership
    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    if (!['start', 'stop', 'restart', 'kill'].includes(action)) {
      return res.status(400).json({ success: false, error: 'Invalid action' });
    }

    // Send command to the connected Agent
    sendCommand(server._id.toString(), { op: action });

    res.json({ success: true, message: `Command '${action}' sent to agent` });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') {
      return res.status(503).json({ success: false, error: 'Server agent is currently offline' });
    }
    next(err);
  }
});

router.post('/:id/command', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const { command } = req.body;
    if (!command) return res.status(400).json({ success: false, error: 'Command string is required' });

    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    sendCommand(server._id.toString(), { op: 'console_command', command });
    res.json({ success: true, message: 'Command sent' });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') return res.status(503).json({ success: false, error: 'Agent offline' });
    next(err);
  }
});

router.put('/:id/domain', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const { subdomain } = req.body;
    if (!subdomain) return res.status(400).json({ success: false, error: 'subdomain is required' });

    // Validate reserved words
    const reserved = ['sherycraft', 'www', 'api', 'admin', 'mail', 'ftp', 'ns1', 'ns2', 'blog'];
    if (reserved.includes(subdomain)) {
      return res.status(400).json({ success: false, error: 'Subdomain is reserved' });
    }

    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    // Check if another server already owns it
    const existing = await ServerModel.findOne({ subdomain });
    if (existing && existing._id.toString() !== server._id.toString()) {
      return res.status(400).json({ success: false, error: 'Subdomain already taken' });
    }

    const oldSubdomain = server.subdomain;
    
    // Update MongoDB
    server.subdomain = subdomain;
    await server.save();

    // Update Route53 if server has an IP (is running)
    if (server.ip) {
      if (oldSubdomain) {
        await deleteDnsRecord(oldSubdomain, server.ip);
      }
      await upsertDnsRecord(subdomain, server.ip);
    }

    res.json({ success: true, subdomain });
  } catch (err: any) {
    next(err);
  }
});

router.post('/:id/install-mod', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const { url, type, fileName } = req.body;
    if (!url || !type) return res.status(400).json({ success: false, error: 'url and type required' });

    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    sendCommand(server._id.toString(), { op: 'install_mod', url, type, fileName });
    res.json({ success: true, message: 'Install mod command sent' });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') return res.status(503).json({ success: false, error: 'Agent offline' });
    next(err);
  }
});

router.post('/:id/reset-world', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    sendCommand(server._id.toString(), { op: 'reset_world' });
    res.json({ success: true, message: 'World reset command sent' });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') return res.status(503).json({ success: false, error: 'Agent offline' });
    next(err);
  }
});

router.post('/:id/backup', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    sendCommand(server._id.toString(), { op: 'create_backup' });
    res.json({ success: true, message: 'Backup creation initiated' });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') return res.status(503).json({ success: false, error: 'Agent offline' });
    next(err);
  }
});

router.post('/:id/image', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    sendCommand(server._id.toString(), { op: 'create_image' });
    res.json({ success: true, message: 'Image creation initiated' });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') return res.status(503).json({ success: false, error: 'Agent offline' });
    next(err);
  }
});

// ── Link / Unlink a Client Pack to a Server ──────────────────
router.put('/:id/client-pack', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const { clientPackIds } = req.body; // array of IDs
    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== req.user!.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    server.clientPackIds = clientPackIds || [];
    await server.save();
    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

// ── Update per-server client overrides (mods/resourcepacks/shaders) ──
router.put('/:id/client-overrides', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const { clientMods, clientResourcePacks, clientShaders } = req.body;
    const server = await ServerModel.findById(req.params.id);
    if (!server || server.ownerId !== req.user!.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    if (clientMods !== undefined) server.clientMods = clientMods;
    if (clientResourcePacks !== undefined) server.clientResourcePacks = clientResourcePacks;
    if (clientShaders !== undefined) server.clientShaders = clientShaders;
    await server.save();
    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

export default router;
