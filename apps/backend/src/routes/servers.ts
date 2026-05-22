import { Router, type Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { CreateServerSchema } from '@sherycraft/manifest-schema';
import { TIER_SPECS } from '@sherycraft/shared-types';
import { ServerModel } from '../db/models/Server.model.js';
import { requireAuth, requireAdmin, type AuthRequest } from '../middleware/auth.js';
import {
  provisionServer,
  terminateServer,
  startServer,
  stopServer,
  describeInstance,
} from '../services/aws.js';
import { setServerState, getServerState } from '../services/redis.js';
import { emitServerStatus } from '../services/socket.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Server Orchestration Routes
// GET    /api/servers              — list all servers
// GET    /api/servers/:id          — server detail
// POST   /api/servers              — [admin] create server
// DELETE /api/servers/:id         — [admin] terminate server
// POST   /api/servers/:id/start   — [admin] start server
// POST   /api/servers/:id/stop    — [admin] stop server
// POST   /api/servers/:id/restart — [admin] restart server
// GET    /api/servers/:id/manifest — get server manifest
// GET    /api/servers/:id/status   — get live status from Redis
// ============================================================

const router = Router();
const BASE_DOMAIN = process.env.BASE_DOMAIN ?? 'aayushchouhan.in';

// ------ List Servers (public) ------

router.get('/', async (_req, res: Response, next) => {
  try {
    const servers = await ServerModel.find().sort({ createdAt: -1 });
    res.json({ success: true, data: servers });
  } catch (err) {

    next(err);
  }
});

// ------ Single Server ------

router.get('/:id', requireAuth, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {
      throw createError('Server not found', 404);
    }
    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

// ------ Server Manifest ------

router.get('/:id/manifest', requireAuth, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {
      throw createError('Server not found', 404);
    }
    res.json(server.manifest);
  } catch (err) {
    next(err);
  }
});

// ------ Live Status ------

router.get('/:id/status', requireAuth, async (req, res: Response, next) => {
  try {
    const state = await getServerState(req.params.id);
    res.json({ success: true, data: { serverId: req.params.id, status: state ?? 'unknown' } });
  } catch (err) {
    next(err);
  }
});

// ------ Create Server [Admin] ------

router.post('/', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const body = CreateServerSchema.parse(req.body);
    const spec = TIER_SPECS[body.tier];
    const serverId = `srv-${uuidv4().slice(0, 8)}`;
    const serverDomain = `${body.name.toLowerCase().replace(/\s+/g, '-')}.${BASE_DOMAIN}`;
    const now = new Date().toISOString();

    // Determine neoforge version based on minecraft version
    let neoforgeVer = '21.1.0'; // fallback
    if (body.minecraftVersion === '1.20.1') neoforgeVer = '47.1.106';
    else if (body.minecraftVersion === '1.20.4') neoforgeVer = '20.4.237';
    else if (body.minecraftVersion === '1.21') neoforgeVer = '21.0.167';

    const manifest = {
      id: serverId,
      name: body.name,
      runtime: body.runtime,
      minecraftVersion: body.minecraftVersion,
      neoforge: neoforgeVer,
      tier: body.tier,
      ram: `${spec.ram}G`,
      customMods: body.customMods,
      security: {
        enabled: body.securityMode,
        whitelistEnabled: false,
        whitelistedEmails: [],
        bannedEmails: [],
      },
      domain: serverDomain,
      port: 25565,
      createdAt: now,
    };

    // Create DB record immediately
    const server = await ServerModel.create({
      manifest,
      status: 'provisioning_ec2',
      packId: body.packId,
      ownerId: req.user!.sub,
    });

    // Set initial Redis state
    await setServerState(serverId, 'provisioning_ec2');
    emitServerStatus(serverId, 'provisioning_ec2');

    // Provision EC2 asynchronously
    provisionServer(serverId, body.tier, 20, 'ami-0faab6bdbac9486fb', body.minecraftVersion, body.runtime)
      .then(async ({ ec2InstanceId, ec2PublicIp }) => {
        await ServerModel.updateOne(
          { 'manifest.id': serverId },
          { ec2InstanceId, ec2PublicIp, status: 'starting_docker' }
        );
        await setServerState(serverId, 'starting_docker');
        emitServerStatus(serverId, 'starting_docker');
      })
      .catch(async err => {
        console.error(`❌ EC2 provisioning failed for ${serverId}:`, err);
        await ServerModel.updateOne({ 'manifest.id': serverId }, { status: 'error' });
        await setServerState(serverId, 'error');
        emitServerStatus(serverId, 'error');
      });

    res.status(201).json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

// ------ Update Security [Admin] ------

router.put('/:id/security', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const { enabled, whitelistEnabled, whitelistedEmails, bannedEmails } = req.body;
    const server = await ServerModel.findOneAndUpdate(
      { 'manifest.id': req.params.id },
      { 
        $set: { 
          'manifest.security.enabled': !!enabled,
          'manifest.security.whitelistEnabled': !!whitelistEnabled,
          'manifest.security.whitelistedEmails': Array.isArray(whitelistedEmails) ? whitelistedEmails : [],
          'manifest.security.bannedEmails': Array.isArray(bannedEmails) ? bannedEmails : [],
        } 
      },
      { new: true }
    );
    if (!server) throw createError('Server not found', 404);
    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

// ------ Start Server [Admin] ------

router.post('/:id/start', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {
      throw createError('Server not found', 404);
    }
    if (!server.ec2InstanceId) {
      throw createError('Server has no EC2 instance', 400);
    }

    await startServer(server.ec2InstanceId);
    await ServerModel.updateOne({ 'manifest.id': req.params.id }, { status: 'starting' });
    await setServerState(req.params.id, 'starting');
    emitServerStatus(req.params.id, 'starting');

    res.json({ success: true, data: { message: 'Server starting' } });
  } catch (err) {
    next(err);
  }
});

// ------ Stop Server [Admin] ------

router.post('/:id/stop', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {
      throw createError('Server not found', 404);
    }
    if (!server.ec2InstanceId) {
      throw createError('Server has no EC2 instance', 400);
    }

    await stopServer(server.ec2InstanceId);
    await ServerModel.updateOne({ 'manifest.id': req.params.id }, { status: 'stopping' });
    await setServerState(req.params.id, 'stopping');
    emitServerStatus(req.params.id, 'stopping');

    res.json({ success: true, data: { message: 'Server stopping' } });
  } catch (err) {
    next(err);
  }
});

// ------ Restart Server [Admin] ------

router.post('/:id/restart', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server?.ec2InstanceId) {
      throw createError('Server not found or has no instance', 404);
    }

    await stopServer(server.ec2InstanceId);
    await new Promise(r => setTimeout(r, 5000));
    await startServer(server.ec2InstanceId);
    await ServerModel.updateOne({ 'manifest.id': req.params.id }, { status: 'starting' });
    await setServerState(req.params.id, 'starting');
    emitServerStatus(req.params.id, 'starting');

    res.json({ success: true, data: { message: 'Server restarting' } });
  } catch (err) {
    next(err);
  }
});

// ------ Terminate Server [Admin] ------

router.delete('/:id', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {
      throw createError('Server not found', 404);
    }

    if (server.ec2InstanceId) {
      await terminateServer(server.ec2InstanceId);
    }

    await ServerModel.deleteOne({ 'manifest.id': req.params.id });
    await setServerState(req.params.id, 'stopped');
    emitServerStatus(req.params.id, 'terminated');

    res.json({ success: true, data: { message: 'Server terminated and deleted' } });
  } catch (err) {
    next(err);
  }
});

export default router;
