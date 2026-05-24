import { Server as SocketIOServer, type Socket } from 'socket.io';
import type { Server as HttpServer } from 'http';
import type { TelemetryMetrics } from '@sherycraft/shared-types';
import { verifyJWT, loadPublicKey, verifyAgentToken } from '@sherycraft/auth-utils';
// ============================================================
// Socket.IO Real-time Engine
// Handles live telemetry, server events, and console streaming
// ============================================================

const connectedAgents = new Set<string>();

let io: SocketIOServer | null = null;

export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:5173')
        .split(',')
        .map(o => o.trim()),
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // -- Auth middleware for Socket.IO --
  io.use((socket: Socket, next) => {
    let token = socket.handshake.auth?.token as string | undefined;
    if (!token && socket.handshake.headers.cookie) {
      const match = socket.handshake.headers.cookie.match(/token=([^;]+)/);
      if (match) {token = match[1];}
    }
    if (!token) {
      return next(new Error('Authentication required'));
    }


      // First try to verify as an Agent
      try {
        const agentPayload = verifyAgentToken(token);
        if (agentPayload && agentPayload.role === 'agent') {
          socket.data.isAgent = true;
          socket.data.serverId = agentPayload.serverId;
          return next();
        }
      } catch (err) {
        // Not a valid agent token, fall through to user JWT check
      }

    try {
      const publicKey = loadPublicKey();
      const payload = verifyJWT(token, publicKey);
      socket.data.user = payload;
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    if (socket.data.isAgent) {
      console.log(`🔌 Agent connected: ${socket.data.serverId}`);
      void socket.join(`agent:${socket.data.serverId}`);
      connectedAgents.add(socket.data.serverId);
      io?.to(`server:${socket.data.serverId}`).emit('agent_status', { connected: true });

      // Auto-heal IP if missing based on agent connection
      (async () => {
        try {
          const { ServerModel } = await import('../db/models/Server.model.js');
          const server = await ServerModel.findOne({ 'manifest.id': socket.data.serverId });
          if (server && (!server.manifest.ip || server.manifest.ip === '')) {
            let clientIp = socket.handshake.headers['x-forwarded-for'] as string || socket.handshake.address;
            if (clientIp.includes(',')) {clientIp = clientIp.split(',')[0].trim();}
            if (clientIp.includes('::ffff:')) {clientIp = clientIp.replace('::ffff:', '');}
            // Only update if it's a valid remote IP (ignore local dev loops if possible, but fine if local)
            if (clientIp) {
              await ServerModel.updateOne(
                { 'manifest.id': socket.data.serverId },
                { 'manifest.ip': clientIp }
              );
              console.log(`[Agent] Auto-recovered IP for ${socket.data.serverId} -> ${clientIp}`);
            }
          }
        } catch (e) {
          console.error('[Agent] Failed to auto-recover IP', e);
        }
      })();

      socket.on('disconnect', () => {
        console.log(`🔌 Agent disconnected: ${socket.data.serverId}`);
        connectedAgents.delete(socket.data.serverId);
        io?.to(`server:${socket.data.serverId}`).emit('agent_status', { connected: false });
      });
      
      socket.on('agent_log', async (line: string) => {
        emitConsoleLog(socket.data.serverId, line);
        const { getRedis } = await import('./redis.js');
        const redis = getRedis();
        if (redis) {
          await redis.rpush(`logs:${socket.data.serverId}`, line);
          await redis.ltrim(`logs:${socket.data.serverId}`, -1000, -1);
          await redis.expire(`logs:${socket.data.serverId}`, 3600);
        }
      });

      socket.on('physical_files', async (data: { mods: string[], plugins: string[], resourcePacks: string[] }) => {
        const serverId = socket.data.serverId;
        const { getRedis } = await import('./redis.js');
        const redis = getRedis();
        if (redis) {
          await redis.set(`server:${serverId}:physical_files`, JSON.stringify(data));
          io?.to(`server:${serverId}`).emit('physical_files_updated', data);
        }
      });
      
      socket.on('agent_running', async () => {
        const serverId = socket.data.serverId;
        // Import ServerModel here to avoid circular dependency if possible, or just require it
        const { ServerModel } = await import('../db/models/Server.model.js');
        const { setServerState } = await import('./redis.js');
        
        await ServerModel.updateOne({ 'manifest.id': serverId }, { status: 'running' });
        await setServerState(serverId, 'running');
        emitServerStatus(serverId, 'running');
        console.log(`[Agent] Server ${serverId} is now RUNNING via WebSocket!`);
      });
    } else {
      const user = socket.data.user as { username: string; role: string };
      console.log(`👤 Client connected: ${user.username}`);

      // Clients subscribe to server + console rooms for live logs & status
      socket.on('subscribe_console', async ({ serverId }: { serverId: string }) => {
        void socket.join(`server:${serverId}`);
        void socket.join(`console:${serverId}`);
        socket.emit('agent_status', { connected: connectedAgents.has(serverId) });
        console.log(`[Socket] ${user.username} subscribed to server ${serverId}`);
        
        // Send buffered logs so they don't miss boot sequence
        const { getRedis } = await import('./redis.js');
        const redis = getRedis();
        if (redis) {
          const logs = await redis.lrange(`logs:${serverId}`, 0, -1);
          for (const line of logs) {
            socket.emit('console_log', { serverId, log: line });
          }
        }
      });
    }

    // -- Subscribe to server room for telemetry --
    socket.on('subscribe:server', (serverId: string) => {
      void socket.join(`server:${serverId}`);
      void socket.join(`console:${serverId}`);
      socket.emit('subscribed', { serverId });
    });

    socket.on('unsubscribe:server', (serverId: string) => {
      void socket.leave(`server:${serverId}`);
      void socket.leave(`console:${serverId}`);
    });

    socket.on('send_command', async ({ serverId, command }: { serverId: string, command: string }) => {
      if (socket.data.isAgent) {return;} // Agents don't send commands
      const user = socket.data.user as { username: string; role: string };
      const isAdmin = user?.role === 'admin';
      if (!isAdmin) {return;}
      if (!command || typeof command !== 'string') {return;}
      
      // Strict regex validation: reject shell injection characters
      if (/[\&\|\;\$\>\<\`\n\r]/.test(command)) {
        console.warn(`[Audit] Blocked malicious command attempt by ${user.username} on ${serverId}: ${command}`);
        socket.emit('error', { message: 'Invalid command characters detected' });
        return;
      }

      // Simple rate limiting: 10 cmds / sec
      const now = Date.now();
      socket.data.lastCommands = socket.data.lastCommands || [];
      socket.data.lastCommands = socket.data.lastCommands.filter((t: number) => now - t < 1000);
      if (socket.data.lastCommands.length >= 10) {
        socket.emit('error', { message: 'Rate limit exceeded' });
        return;
      }
      socket.data.lastCommands.push(now);

      console.log(`[Audit] Executed command by ${user.username} on ${serverId}: ${command}`);
      io?.to(`agent:${serverId}`).emit('execute_command', command);
    });

    socket.on('disconnect', () => {
      if (socket.data.isAgent) {
        console.log(`🔌 Agent disconnected: ${socket.data.serverId}`);
      } else {
        const user = socket.data.user as { username: string; role: string };
        console.log(`🔌 Socket disconnected: ${user?.username}`);
      }
    });
  });

  return io;
}

export function getIO(): SocketIOServer {
  if (!io) {
    throw new Error('Socket.IO not initialized');
  }
  return io;
}

// ------ Emit helpers (called from background jobs / routes) ------

export function emitTelemetry(serverId: string, metrics: TelemetryMetrics): void {
  getIO().to(`server:${serverId}`).emit('telemetry', metrics);
}

export function emitServerStatus(serverId: string, status: string): void {
  getIO().to(`server:${serverId}`).emit('status', { serverId, status });
  getIO().to(`agent:${serverId}`).emit('request_status', { status });
}

export function emitRestartAgent(serverId: string): void {
  getIO().to(`agent:${serverId}`).emit('restart_agent');
}

export function emitTriggerManualBackup(serverId: string): void {
  getIO().to(`agent:${serverId}`).emit('trigger_manual_backup');
}

export function emitTriggerManualRestore(serverId: string): void {
  getIO().to(`agent:${serverId}`).emit('trigger_manual_restore');
}

export function emitConsoleLog(serverId: string, line: string): void {
  getIO().to(`console:${serverId}`).emit('console_log', { serverId, log: line });
}
