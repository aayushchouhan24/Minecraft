import { Router, type Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { CreateServerSchema } from '@sherycraft/manifest-schema';
import { TIER_SPECS } from '@sherycraft/shared-types';
import { ServerModel } from '../db/models/Server.model.js';
import { VersionManifestModel } from '../db/models/VersionManifest.model.js';
import { PackModel } from '../db/models/Pack.model.js';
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
import { uploadFile, deleteFile } from '../services/s3-storage.js';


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

    // Auto-Generate Client Pack
    const packId = `pack-${serverId}`;
    const packManifest = {
      id: packId,
      name: `${body.name} Official Pack`,
      description: `Auto-generated pack for ${body.name}`,
      version: '1.0.0',
      minecraft: body.minecraftVersion,
      loader: body.runtime,
      loaderVersion: loaderVer,
      java: javaVersion,
      ramRecommendedGb: parseInt(spec.ram, 10) || 4,
      server: { ip: '', port: 25565 },
      assets: [], // Start with empty assets; modules can be added if needed
      createdAt: now,
      updatedAt: now,
    };

    await PackModel.create({
      manifest: packManifest,
      pixxoFileId: null,
      downloadUrl: null,
      featured: false,
      playerCount: 0,
    });

    // Create DB record immediately
    const server = await ServerModel.create({
      manifest,
      status: 'provisioning_ec2',
      packId: packId,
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
        await PackModel.updateOne(
          { 'manifest.id': packId },
          { 'manifest.server.ip': publicIp }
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
    if (!server) {throw createError('Server not found', 404);}
    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

// ------ Claim Domain [Admin] ------

router.post('/:id/domain', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const { domainSlug } = req.body;
    if (!domainSlug || typeof domainSlug !== 'string' || !/^[a-z0-9-]+$/.test(domainSlug)) {
      return next(createError('Invalid domain slug', 400));
    }

    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    if (server.manifest.domain) {
      throw createError('Domain is already claimed for this server', 400);
    }

    const BASE_DOMAIN = process.env.BASE_DOMAIN || 'aayushchouhan.in';
    const domain = `${domainSlug}.${BASE_DOMAIN}`;

    // Check if domain is already taken by another server
    const existing = await ServerModel.findOne({ 'manifest.domain': domain });
    if (existing) {
      throw createError('Domain is already taken', 409);
    }

    // Also check Route53
    const isDomainInUseInRoute53 = await checkDomainInUseRoute53(domain);
    if (isDomainInUseInRoute53) {
      throw createError('Domain is already mapped in AWS Route53. Please choose another.', 409);
    }

    const publicIp = server.manifest.ip;
    if (!publicIp) {
      throw createError('Server does not have an IP yet. Wait for provisioning to finish.', 400);
    }

    // Assign route 53 record
    await updateRoute53Record(domain, publicIp);

    // Update DB
    server.manifest.domain = domain;
    await ServerModel.updateOne(
      { 'manifest.id': req.params.id },
      { 'manifest.domain': domain }
    );

    await PackModel.updateOne(
      { 'manifest.id': `pack-${req.params.id}` },
      { 'manifest.server.ip': domain }
    );

    res.json({ success: true, data: { domain } });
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
      if (server.packId) {
        const { PackModel } = await import('../db/models/Pack.model.js');
        await PackModel.updateOne(
          { 'manifest.id': server.packId },
          { 'manifest.server.ip': publicIp }
        );
      }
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

// ------ Modules / Plugins [Admin] ------

router.post('/:id/modules', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const { name, type, projectId, filename, url } = req.body;
    if (!type || !projectId || !filename) {
      throw createError('Missing required module fields', 400);
    }

    server.manifest.modules = server.manifest.modules || [];
    // Check if already installed
    if (server.manifest.modules.some(m => m.projectId === projectId)) {
      throw createError('Module already installed', 400);
    }

    // Resolve URL if missing and type is modrinth
    let finalUrl = url || '';
    if (!finalUrl && type === 'modrinth') {
      try {
        const { resolveModrinth } = await import('../services/resolvers.js');
        const resolved = await resolveModrinth(projectId, undefined, server.manifest.minecraftVersion, server.manifest.runtime);
        finalUrl = resolved.url;
      } catch (e) {
        console.warn('[Modules] Failed to resolve Modrinth URL immediately:', e);
      }
    }

    const isPlugin = type === 'spiget' || type === 'hangar' || req.body.isPlugin;

    server.manifest.modules.push({ name: name || filename, type, projectId, filename, url: finalUrl, isPlugin });
    server.markModified('manifest.modules');
    await server.save();

    // Push to agent if running and URL resolved
    if (finalUrl) {
      const { getIO } = await import('../services/socket.js');
      try {
        getIO().to(`agent:${server.manifest.id}`).emit('download_file', {
          type: isPlugin ? 'plugin' : 'mod',
          url: finalUrl,
          filename,
        });
      } catch (socketErr) {
        console.warn('[Modules] Failed to push download to agent:', socketErr);
      }
    }

    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/modules/:projectId', requireAuth, requireAdmin, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const targetModule = (server.manifest.modules || []).find(m => 
      m.projectId === req.params.projectId || m.name === req.params.projectId
    );

    server.manifest.modules = (server.manifest.modules || []).filter(m => 
      m.projectId !== req.params.projectId && m.name !== req.params.projectId
    );
    server.markModified('manifest.modules');
    await server.save();

    // Push delete command to agent if running
    if (targetModule) {
      const { getIO } = await import('../services/socket.js');
      try {
        const isPlugin = targetModule.isPlugin || (targetModule.type as string) === 'spiget' || (targetModule.type as string) === 'hangar';
        getIO().to(`agent:${server.manifest.id}`).emit('delete_file', {
          type: isPlugin ? 'plugin' : 'mod',
          filename: targetModule.filename,
        });
      } catch (socketErr) {
        console.warn('[Modules] Failed to push delete to agent:', socketErr);
      }
    }

    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

// ------ Get Physical Files from Agent [Admin/Auth] ------
router.get('/:id/physical-files', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const { getRedis } = await import('../services/redis.js');
    const redis = getRedis();
    let data = { mods: [], plugins: [], resourcePacks: [] };
    if (redis) {
      const cached = await redis.get(`server:${serverId}:physical_files`);
      if (cached) {
        data = JSON.parse(cached);
      }
    }
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ------ Delete Physical File from Agent [Admin/Auth] ------
router.delete('/:id/physical-files', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const { type, filename } = req.query;
    if (!type || !filename) {
      throw createError('Missing type or filename query parameters', 400);
    }

    const server = await ServerModel.findOne({ 'manifest.id': serverId });
    if (!server) {
      throw createError('Server not found', 404);
    }

    // Push delete command to agent if running
    const { getIO } = await import('../services/socket.js');
    try {
      getIO().to(`agent:${serverId}`).emit('delete_file', {
        type: type as 'mod' | 'plugin' | 'resourcepack',
        filename: filename as string,
      });
    } catch (socketErr) {
      console.warn('[PhysicalFiles] Failed to push delete to agent:', socketErr);
    }

    res.json({ success: true, message: 'Delete command sent to agent' });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// multer — memory storage for file uploads
// ============================================================

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 256 * 1024 * 1024 }, // 256 MB max
});

// ------ Upload JAR (mod or plugin) [Admin] ------

router.post('/:id/modules/upload', requireAuth, requireAdmin, upload.single('file'), async (req: AuthRequest, res: Response, next) => {
  try {
    if (!req.file) {throw createError('No file uploaded', 400);}

    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const originalName = req.file.originalname;
    if (!originalName.match(/\.(jar|zip)$/i)) {
      throw createError('Only .jar or .zip files are accepted', 400);
    }

    // Inspect the JAR to detect type and parse metadata
    const meta = inspectJar(req.file.buffer, originalName);

    // Use the parsed name or fallback to filename
    const moduleName = meta.name || originalName.replace(/\.jar$/i, '');
    const filename = originalName;
    const projectId = `upload-${uuidv4().slice(0, 8)}`;

    // Upload to S3
    const s3Key = `modules/${req.params.id}/${projectId}.jar`;
    let cdnUrl = '';
    try {
      cdnUrl = await uploadFile(s3Key, req.file.buffer, 'application/java-archive');
    } catch (uploadErr) {
      console.error('[Modules] S3 upload failed:', uploadErr);
      throw createError('Failed to upload module to storage', 500);
    }

    server.manifest.modules = server.manifest.modules || [];

    const isPlugin = meta.type === 'plugin' || originalName.toLowerCase().includes('plugin');

    server.manifest.modules.push({
      name: moduleName,
      type: 'direct',
      projectId,
      filename,
      url: cdnUrl,
      isPlugin,
    });

    server.markModified('manifest.modules');
    await server.save();

    // Push to the running agent immediately
    const { getIO } = await import('../services/socket.js');
    try {
      getIO().to(`agent:${server.manifest.id}`).emit('download_file', {
        type: isPlugin ? 'plugin' : 'mod',
        url: cdnUrl,
        filename,
      });
    } catch (socketErr) {
      console.warn('[Modules] Failed to push to agent:', socketErr);
    }

    res.json({ success: true, data: server, meta });
  } catch (err) {
    next(err);
  }
});

// ------ Resource Packs [Admin] ------

// GET — list packs
router.get('/:id/resource-packs', requireAuth, async (req, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}
    res.json({ success: true, data: (server.manifest as any).resourcePacks || [] });
  } catch (err) {
    next(err);
  }
});

// POST — upload a .zip resource pack to S3
router.post('/:id/resource-packs', requireAuth, requireAdmin, upload.single('file'), async (req: AuthRequest, res: Response, next) => {
  try {
    if (!req.file) {throw createError('No file uploaded', 400);}

    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const originalName = req.file.originalname;
    if (!originalName.match(/\.zip$/i)) {
      throw createError('Resource packs must be .zip files', 400);
    }

    // Validate it contains pack.mcmeta
    let packFormat = 0;
    let packDescription = '';
    let hasIcon = false;
    try {
      const zip = new AdmZip(req.file.buffer);
      const mcmeta = zip.getEntry('pack.mcmeta');
      if (!mcmeta) {throw new Error('Missing pack.mcmeta — not a valid resource pack');}

      const mcmetaJson = JSON.parse(mcmeta.getData().toString('utf-8'));
      packFormat = mcmetaJson?.pack?.pack_format ?? 0;
      packDescription = mcmetaJson?.pack?.description ?? '';
      hasIcon = !!zip.getEntry('pack.png');
    } catch (e: any) {
      throw createError(e.message || 'Invalid resource pack zip', 400);
    }

    // Generate SHA1
    const sha1 = crypto.createHash('sha1').update(req.file.buffer).digest('hex');

    // Upload to S3
    const packId = `rp-${uuidv4().slice(0, 8)}`;
    const s3Key = `resource-packs/${req.params.id}/${packId}.zip`;
    let cdnUrl = '';
    try {
      cdnUrl = await uploadFile(s3Key, req.file.buffer, 'application/zip');
    } catch (uploadErr) {
      // If S3 not configured, store as unhosted with a note
      console.warn('[ResourcePacks] S3 upload failed — pack saved without CDN URL:', uploadErr);
      cdnUrl = '';
    }

    const packEntry = {
      id: packId,
      name: (req.body.name || originalName.replace(/\.zip$/i, '')).trim(),
      description: packDescription,
      packFormat,
      sha1,
      url: cdnUrl,
      s3Key,
      required: req.body.required === 'true',
      size: req.file.size,
      hasIcon,
      uploadedAt: new Date().toISOString(),
    };

    if (!(server.manifest as any).resourcePacks) {
      (server.manifest as any).resourcePacks = [];
    }
    (server.manifest as any).resourcePacks.push(packEntry);
    server.markModified('manifest');
    await server.save();

    // Push download command to running agent immediately
    const { getIO } = await import('../services/socket.js');
    try {
      getIO().to(`agent:${server.manifest.id}`).emit('download_file', {
        type: 'resourcepack',
        url: cdnUrl,
        filename: `${packEntry.name.replace(/[^a-zA-Z0-9.-]/g, "_")}.zip`,
      });
    } catch (socketErr) {
      console.warn('[ResourcePacks] Failed to push to agent:', socketErr);
    }

    res.json({ success: true, data: server, pack: packEntry });
  } catch (err) {
    next(err);
  }
});

// POST — import resource pack from remote URL
router.post('/:id/resource-packs/import-url', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    let { url, name } = req.body;
    const { required, projectId, provider } = req.body;
    if (!url) {throw createError('URL is required', 400);}

    // Resolve Modrinth Project/Resource Pack URLs to direct CDN downloads
    if (provider === 'modrinth' || url.includes('modrinth.com/project/') || url.includes('modrinth.com/resourcepack/')) {
      try {
        const idOrSlug = projectId || url.split('/project/')[1]?.split('/')[0] || url.split('/resourcepack/')[1]?.split('/')[0];
        if (idOrSlug) {
          const versionRes = await fetch(`https://api.modrinth.com/v2/project/${idOrSlug}/version`);
          if (versionRes.ok) {
            const versions: any = await versionRes.json();
            const latestVersion = versions[0];
            const primaryFile = latestVersion?.files?.find((f: any) => f.primary) || latestVersion?.files?.[0];
            if (primaryFile?.url) {
              url = primaryFile.url;
              name = name || latestVersion.name || idOrSlug;
            }
          }
        }
      } catch (err) {
        console.error('Failed to resolve Modrinth resource pack direct link:', err);
      }
    }

    // Resolve CurseForge Project/Resource Pack URLs to direct CDN downloads
    if ((provider === 'curseforge' || url.includes('curseforge.com')) && projectId) {
      const API_KEY = process.env.CURSEFORGE_API_KEY;
      if (API_KEY) {
        try {
          const rescf = await fetch(`https://api.curseforge.com/v1/mods/${projectId}/files`, {
            headers: { 'x-api-key': API_KEY }
          });
          if (rescf.ok) {
            const data: any = await rescf.json();
            const files = data.data || [];
            const latestFile = files[0];
            if (latestFile?.downloadUrl) {
              url = latestFile.downloadUrl;
              name = name || latestFile.displayName || projectId;
            }
          }
        } catch (err) {
          console.error('Failed to resolve CurseForge resource pack direct link:', err);
        }
      }
    }

    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const packId = `rp-${uuidv4().slice(0, 8)}`;
    const packEntry = {
      id: packId,
      name: (name || url.split('/').pop() || 'Resource Pack').replace(/\.zip$/i, ''),
      description: '',
      packFormat: 0,
      sha1: '',
      url,
      s3Key: null,
      required: !!required,
      size: 0,
      hasIcon: false,
      uploadedAt: new Date().toISOString(),
      source: 'url',
      projectId: projectId || null,
      provider: provider || null,
    };

    const currentPacks = (server.manifest as any).resourcePacks || [];
    currentPacks.push(packEntry);
    server.set('manifest.resourcePacks', currentPacks);
    server.markModified('manifest.resourcePacks');
    await server.save();

    // Push download command to running agent immediately
    const { getIO } = await import('../services/socket.js');
    try {
      getIO().to(`agent:${server.manifest.id}`).emit('download_file', {
        type: 'resourcepack',
        url: url,
        filename: `${packEntry.name.replace(/[^a-zA-Z0-9.-]/g, "_")}.zip`,
      });
    } catch (socketErr) {
      console.warn('[ResourcePacks] Failed to push to agent:', socketErr);
    }

    res.json({ success: true, data: server, pack: packEntry });
  } catch (err) {
    next(err);
  }
});

// PUT — update pack (toggle required, rename)
router.put('/:id/resource-packs/:packId', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const packs: any[] = (server.manifest as any).resourcePacks || [];
    const idx = packs.findIndex((p: any) => p.id === req.params.packId);
    if (idx === -1) {throw createError('Resource pack not found', 404);}

    const { required, name } = req.body;
    if (required !== undefined) {packs[idx].required = !!required;}
    if (name) {packs[idx].name = name;}

    server.set('manifest.resourcePacks', packs);
    server.markModified('manifest.resourcePacks');
    await server.save();

    res.json({ success: true, data: server });
  } catch (err) {
    next(err);
  }
});

// DELETE — remove resource pack
router.delete('/:id/resource-packs/:packId', requireAuth, requireAdmin, async (req: AuthRequest, res: Response, next) => {
  try {
    const server = await ServerModel.findOne({ 'manifest.id': req.params.id });
    if (!server) {throw createError('Server not found', 404);}

    const packs: any[] = (server.manifest as any).resourcePacks || [];
    const pack = packs.find((p: any) => p.id === req.params.packId);

    if (pack?.s3Key) {
      try { await deleteFile(pack.s3Key); } catch (e) {
        console.warn('[ResourcePacks] Failed to delete from S3:', e);
      }
    }

    server.set('manifest.resourcePacks', packs.filter((p: any) => p.id !== req.params.packId));
    server.markModified('manifest.resourcePacks');
    await server.save();

    // Push delete command to agent if running
    if (pack) {
      const { getIO } = await import('../services/socket.js');
      try {
        const safeName = pack.name.replace(/[^a-zA-Z0-9.-]/g, "_") + ".zip";
        getIO().to(`agent:${server.manifest.id}`).emit('delete_file', {
          type: 'resourcepack',
          filename: safeName,
        });
      } catch (socketErr) {
        console.warn('[ResourcePacks] Failed to push delete to agent:', socketErr);
      }
    }

    res.json({ success: true, data: server });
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
