import { Router, type Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { CreateServerSchema } from '@sherycraft/manifest-schema';
import { TIER_SPECS } from '@sherycraft/shared-types';
import { ServerModel } from '../db/models/Server.model.js';
import { VersionManifestModel } from '../db/models/VersionManifest.model.js';
import { requireAuth, requireAdmin, type AuthRequest } from '../middleware/auth.js';
import {
  provisionServer,
  terminateServer,
  updateRoute53Record,
  deleteRoute53Record,
  checkDomainInUseRoute53,
} from '../services/aws.js';
import { getRedis, setServerState, getServerState } from '../services/redis.js';
import { SERVER_PRESETS } from '../services/presets.js';
import { emitServerStatus } from '../services/socket.js';
import { createError } from '../middleware/errorHandler.js';
import { inspectJar } from '../services/jar-inspector.js';
import { uploadFile, deleteFile } from '../services/storage.js';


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
    const data = await Promise.all(servers.map(async s => {
      const obj = s.toObject();
      const redis = getRedis();
      const state = await getServerState(obj.manifest.id);
      if (state) {obj.status = state;}
      if (redis) {
        const msg = await redis.get(`server:${obj.manifest.id}:statusMessage`);
        if (msg) {obj.statusMessage = msg;}
      }
      return obj;
    }));
    res.json({ success: true, data });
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
    const data = server.toObject();
    const redis = getRedis();
    const state = await getServerState(req.params.id);
    if (state) {data.status = state;}
    if (redis) {
      const msg = await redis.get(`server:${req.params.id}:statusMessage`);
      if (msg) {data.statusMessage = msg;}
    }
    res.json({ success: true, data });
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
    res.json(server.toObject().manifest);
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
    
    // Enforce unique server name
    const existingServer = await ServerModel.findOne({ 'manifest.name': { $regex: new RegExp(`^${body.name}$`, 'i') } });
    if (existingServer) {
      throw createError('A server with this name already exists. Please choose a unique name.', 409);
    }

    const spec = TIER_SPECS[body.tier];
    const serverId = `srv-${uuidv4().slice(0, 8)}`;
    const slugName = body.name.toLowerCase().replace(/\s+/g, '-');
    const now = new Date().toISOString();

    // 1. Resolve dynamic manifest
    const vManifest = await VersionManifestModel.findOne({ 
      minecraft: body.minecraftVersion,
      'server.type': body.runtime 
    });

    let javaVersion = '21';
    let loaderVer = 'latest';

    if (vManifest) {
      javaVersion = vManifest.java;
      loaderVer = vManifest.loader?.version || 'latest';
    } else {
      // Fallback
      if (body.minecraftVersion.startsWith('1.16') || body.minecraftVersion.startsWith('1.17')) {javaVersion = '16';}
      else if (body.minecraftVersion.startsWith('1.18') || body.minecraftVersion.startsWith('1.19')) {javaVersion = '17';}
      else if (body.minecraftVersion.startsWith('1.20') || body.minecraftVersion.startsWith('1.21')) {javaVersion = '21';}
      else {javaVersion = '25';} // For 1.22+, 26.x, etc.
    }

    const finalModules: any[] = body.modules || [];
    
    // Auto-resolve preset mods/plugins based on server type and settings
    // Defer resolution to agent startup
    const addPreset = (name: string, isPlugin: boolean) => {
      if (!finalModules.find(m => m.name === name)) {
        finalModules.push({
          name: name,
          type: 'unresolved',
          projectId: '',
          filename: '',
          url: '',
          isPlugin: isPlugin
        });
      }
    };

    const presetConfig = SERVER_PRESETS[body.runtime];
    if (presetConfig) {
      if (presetConfig.performanceMods) {
        for (const modName of presetConfig.performanceMods) {
          if (body.minecraftVersion === '1.21.1' && (modName === 'FerriteCore' || modName === 'Clumps')) {
            continue;
          }
          addPreset(modName, false);
        }
      }
      if (presetConfig.performancePlugins) {
        for (const pluginName of presetConfig.performancePlugins) {
          addPreset(pluginName, true);
        }
      }
      
      if (body.securityMode && presetConfig.supportsSecurityMode) {
        if (presetConfig.corePlugins) {
          for (const pluginName of presetConfig.corePlugins) {
            addPreset(pluginName, true);
          }
        }
        if (presetConfig.securityPlugins) {
          for (const pluginName of presetConfig.securityPlugins) {
            addPreset(pluginName, true);
          }
        }
        if (presetConfig.securityMods) {
          for (const modName of presetConfig.securityMods) {
            addPreset(modName, false);
          }
        }
      }
    }
    const manifest = {
      id: serverId,
      name: body.name,
      runtime: body.runtime,
      minecraftVersion: body.minecraftVersion,
      neoforge: loaderVer,
      tier: body.tier,
      ram: spec.ram,
      java: javaVersion,
      modules: finalModules,
      security: {
        enabled: body.securityMode,
        whitelistEnabled: false,
        whitelistedEmails: [],
        bannedEmails: [],
        ...(body.securityMode && presetConfig?.securityMode ? presetConfig.securityMode : {})
      },
      domain: null,
      port: 25565,
      createdAt: now,
    };


    const server = await ServerModel.create({
      manifest,
      status: 'provisioning_ec2',
      ownerId: req.user!.sub,
    });

    // Set initial Redis state
    await setServerState(serverId, 'provisioning_ec2');
    emitServerStatus(serverId, 'provisioning_ec2');

    // Provision EC2 asynchronously
    provisionServer(
      serverId,
      body.tier,
      20,
      undefined, // Uses the default Custom AMI set in aws.ts
      body.minecraftVersion,
      body.runtime,
      javaVersion,
      body.modules,
      undefined // domain
    )
      .then(async ({ ec2InstanceId, publicIp }) => {
        await ServerModel.updateOne(
          { 'manifest.id': serverId },
          { 
            ec2InstanceId, 
            status: 'provisioning_ec2',
            'manifest.ip': publicIp
          }
        );
        await setServerState(serverId, 'provisioning_ec2');
        emitServerStatus(serverId, 'provisioning_ec2');

    }).catch(async err => {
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


// ------ Start Server [Admin] ------

router.post('/:id/start', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const server = await ServerModel.findOne({ 'manifest.id': serverId });
    if (!server) {throw createError('Server not found', 404);}

    await ServerModel.updateOne({ 'manifest.id': serverId }, { status: 'provisioning_ec2' });
    await setServerState(serverId, 'provisioning_ec2');
    emitServerStatus(serverId, 'provisioning_ec2');

    // Provision a NEW EC2 instance
    provisionServer(
      server.manifest.id,
      server.manifest.tier,
      20, // default playerCount
      undefined, // amiId
      server.manifest.minecraftVersion,
      server.manifest.runtime,
      server.manifest.java,
      (server.manifest.modules || []).map(m => m.name),
      server.manifest.domain || undefined
    )
    .then(async ({ ec2InstanceId, publicIp }) => {
      await ServerModel.updateOne(
        { 'manifest.id': serverId },
        { 
          ec2InstanceId, 
          status: 'provisioning_ec2',
          'manifest.ip': publicIp
        }
      );
    })
    .catch(async err => {
      console.error(`❌ EC2 provisioning failed for start ${serverId}:`, err);
      await ServerModel.updateOne({ 'manifest.id': serverId }, { status: 'error' });
      await setServerState(serverId, 'error');
      emitServerStatus(serverId, 'error');
    });

    res.json({ success: true, data: { message: 'Server starting' } });
  } catch (err) {
    next(err);
  }
});

// ------ Stop Server [Admin] ------

router.post('/:id/stop', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    // Set state to stopping. The agent will detect this via socket,
    // upload a backup to Pixxo, and then call /backup to terminate EC2.
    await ServerModel.updateOne({ 'manifest.id': req.params.id }, { status: 'stopping' });
    await setServerState(req.params.id, 'stopping');
    emitServerStatus(req.params.id, 'stopping');

    res.json({ success: true, data: { message: 'Server stopping (backing up...)' } });
  } catch (err) {
    next(err);
  }
});

// ------ Force Stop Server [Admin] ------

router.post('/:id/force-stop', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    if (server.ec2InstanceId) {
      await terminateServer(server.ec2InstanceId);
      server.ec2InstanceId = null;
    }

    server.status = 'stopped';
    await server.save();
    
    await setServerState(req.params.id, 'stopped');
    emitServerStatus(req.params.id, 'stopped');

    res.json({ success: true, data: { message: 'Server forcefully stopped' } });
  } catch (err) {
    next(err);
  }
});


// ------ Restart Server [Admin] ------

router.post('/:id/restart', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const { emitRestartAgent } = await import('../services/socket.js');
    emitRestartAgent(server.manifest.id);
    
    await ServerModel.updateOne({ 'manifest.id': req.params.id }, { status: 'starting_docker' });
    await setServerState(req.params.id, 'starting_docker');
    emitServerStatus(req.params.id, 'starting_docker');

    res.json({ success: true, data: { message: 'Server restarting' } });
  } catch (err) {
    next(err);
  }
});

// ------ Manual Backup [Admin] ------

router.post('/:id/backup/manual', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    if (server.status !== 'running') {
      throw createError('Server must be running to trigger a manual backup', 400);
    }

    const { emitTriggerManualBackup } = await import('../services/socket.js');
    emitTriggerManualBackup(server.manifest.id);

    res.json({ success: true, data: { message: 'Manual backup triggered. Check console for progress.' } });
  } catch (err) {
    next(err);
  }
});

// ------ Manual Restore [Admin] ------

router.post('/:id/restore/manual', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    if (server.status === 'stopped') {
      res.json({ success: true, data: { message: 'Server is stopped. Starting it will automatically restore the latest backup.' } });
      return;
    }

    if (server.status !== 'running') {
      throw createError('Cannot restore right now. Server is currently transitioning state.', 400);
    }

    const { emitTriggerManualRestore } = await import('../services/socket.js');
    emitTriggerManualRestore(server.manifest.id);

    await ServerModel.updateOne({ 'manifest.id': req.params.id }, { status: 'starting_docker' });
    await setServerState(req.params.id, 'starting_docker');
    emitServerStatus(req.params.id, 'starting_docker');

    res.json({ success: true, data: { message: 'Restoring from backup. Server is restarting.' } });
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

    if (server.manifest.domain && server.manifest.ip) {
      await deleteRoute53Record(server.manifest.domain, server.manifest.ip);
    }

    // Clean up Pixxo backup assets
    const { deleteAsset } = await import('../services/pixxo.js');
    if (server.backup?.pixxoFileId) {
      await deleteAsset(server.backup.pixxoFileId);
    }
    if (server.manifestLock?.pixxoFileId) {
      await deleteAsset(server.manifestLock.pixxoFileId);
    }
    // Clean up historical backups
    for (const hist of server.backupHistory || []) {
      if (hist.pixxoFileId) {
        await deleteAsset(hist.pixxoFileId);
      }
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


import net from 'net';

function pollServerStatus(serverId: string, ip: string) {
  let attempts = 0;
  const interval = setInterval(() => {
    attempts++;
    if (attempts > 60) { // 5 minutes max
      clearInterval(interval);
      console.log(`[Polling] Stopped polling ${serverId} after 5 minutes`);
      return;
    }

    const socket = new net.Socket();
    socket.setTimeout(2000);
    
    socket.on('connect', async () => {
      socket.destroy();
      clearInterval(interval);
      console.log(`[Polling] Server ${serverId} is RUNNING!`);
      await ServerModel.updateOne({ 'manifest.id': serverId }, { status: 'running' });
      await setServerState(serverId, 'running');
      emitServerStatus(serverId, 'running');
    });

    socket.on('error', () => { socket.destroy(); });
    socket.on('timeout', () => { socket.destroy(); });

    socket.connect(25565, ip);
  }, 5000);
}
