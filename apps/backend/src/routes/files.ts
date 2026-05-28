import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { ServerModel } from '../db/models/Server.model.js';
import { sendCommand, agentEvents, connectionMap } from '../websocket/manager.js';
import { randomUUID } from 'crypto';

export const router = Router({ mergeParams: true }); // Mounted at /api/servers/:id/files

// Utility to wrap agent request into a Promise
async function requestFromAgent(serverId: string, op: string, payload: any, timeoutMs = 15000): Promise<any> {
  if (!connectionMap.has(serverId)) {
    throw new Error('Server agent not connected');
  }

  const requestId = randomUUID();
  
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`Agent request '${op}' timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    const onResponse = (data: any) => {
      cleanup();
      resolve(data);
    };

    const onError = (data: any) => {
      cleanup();
      reject(new Error(data.error || 'Agent file operation failed'));
    };

    // The response event depends on the op
    const responseOp = op === 'list_files' ? 'file_list' 
                     : op === 'read_file' ? 'file_content'
                     : op === 'write_file' || op === 'delete_file' ? 'ack' 
                     : null;

    if (!responseOp) {
      cleanup();
      return reject(new Error(`Unknown response mapping for op '${op}'`));
    }

    const eventKey = `${serverId}:${responseOp}:${requestId}`;
    const errEventKey = `${serverId}:file_error:${requestId}`;

    agentEvents.once(eventKey, onResponse);
    agentEvents.once(errEventKey, onError);

    function cleanup() {
      clearTimeout(timeout);
      agentEvents.off(eventKey, onResponse);
      agentEvents.off(errEventKey, onError);
    }

    // Dispatch the command to the agent over WebSocket via Redis
    sendCommand(serverId, { op, requestId, ...payload });
  });
}

// GET /api/servers/:id/files/list?path=/plugins
router.get('/list', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const path = req.query.path as string || '';

    const server = await ServerModel.findById(serverId);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    const data = await requestFromAgent(serverId, 'list_files', { path });
    res.json({ success: true, files: data.files, path: data.path });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') {
      return res.status(503).json({ success: false, error: 'Agent offline' });
    }
    next(err);
  }
});

// GET /api/servers/:id/files/content?path=/server.properties
router.get('/content', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const path = req.query.path as string;
    
    if (!path) return res.status(400).json({ success: false, error: 'path is required' });

    const server = await ServerModel.findById(serverId);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    const data = await requestFromAgent(serverId, 'read_file', { path });
    res.json({ success: true, content: data.content, path: data.path });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') {
      return res.status(503).json({ success: false, error: 'Agent offline' });
    }
    next(err);
  }
});

// PUT /api/servers/:id/files/content
router.put('/content', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const { path, content } = req.body;
    
    if (!path) return res.status(400).json({ success: false, error: 'path is required' });

    const server = await ServerModel.findById(serverId);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    await requestFromAgent(serverId, 'write_file', { path, content });
    res.json({ success: true });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') {
      return res.status(503).json({ success: false, error: 'Agent offline' });
    }
    next(err);
  }
});

// DELETE /api/servers/:id/files
router.delete('/', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const { path } = req.body;
    
    if (!path) return res.status(400).json({ success: false, error: 'path is required' });

    const server = await ServerModel.findById(serverId);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    await requestFromAgent(serverId, 'delete_file', { path });
    res.json({ success: true });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') {
      return res.status(503).json({ success: false, error: 'Agent offline' });
    }
    next(err);
  }
});

// GET /api/servers/:id/files/physical-files
router.get('/physical-files', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const server = await ServerModel.findById(serverId);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    // Try to list each directory, but don't fail if they don't exist
    const getDir = async (path: string) => {
      try {
        const data = await requestFromAgent(serverId, 'list_files', { path }, 5000);
        return (data.files || []).filter((f: any) => !f.isDirectory).map((f: any) => f.name);
      } catch (e) {
        return [];
      }
    };

    const [mods, plugins, resourcePacks] = await Promise.all([
      getDir('/mods'),
      getDir('/plugins'),
      getDir('/resourcepacks')
    ]);

    res.json({ success: true, data: { mods, plugins, resourcePacks } });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') {
      return res.status(503).json({ success: false, error: 'Agent offline' });
    }
    next(err);
  }
});

// DELETE /api/servers/:id/files/physical-files
router.delete('/physical-files', requireAuth, async (req: Request, res: Response, next) => {
  try {
    const serverId = req.params.id;
    const type = req.query.type as string;
    const filename = req.query.filename as string;

    if (!type || !filename) return res.status(400).json({ success: false, error: 'type and filename required' });

    const server = await ServerModel.findById(serverId);
    if (!server || server.ownerId !== (req as any).user.sub) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    const folderMap: Record<string, string> = {
      mod: '/mods',
      plugin: '/plugins',
      resourcepack: '/resourcepacks'
    };

    const folder = folderMap[type];
    if (!folder) return res.status(400).json({ success: false, error: 'Invalid type' });

    const targetPath = `${folder}/${filename}`;
    await requestFromAgent(serverId, 'delete_file', { path: targetPath });
    
    res.json({ success: true });
  } catch (err: any) {
    if (err.message === 'Server agent not connected') {
      return res.status(503).json({ success: false, error: 'Agent offline' });
    }
    next(err);
  }
});
