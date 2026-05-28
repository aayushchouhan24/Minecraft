import { config } from 'dotenv';
import { resolve, join } from 'path';

// Load .env from the monorepo root
config({ path: resolve(process.cwd(), '.env') });
// Fallback: also try 2 levels up from apps/backend
config({ path: resolve(process.cwd(), '../../.env') });
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import { WebSocketServer, WebSocket } from 'ws';
import { redisPubSub, redisClient, localEmitter } from './websocket/redis.js';
import { sendCommand, connectionMap, handleMessage, handleDisconnect } from './websocket/manager.js';

import { connectMongo } from './db/mongoose.js';

import authRouter from './routes/auth.js';
import serversRouter from './routes/servers.js';
import searchRouter from './routes/search.js';
import agentRouter from './routes/agent.js';
import agentUploadsRouter from './routes/agent-uploads.js';
import velocityAuthRouter from './routes/velocityAuth.js';
import clientPacksRouter from './routes/clientpacks.js';
import { errorHandler } from './middleware/errorHandler.js';
import { startWatchdog } from './services/watchdog.js';

// ============================================================
// SheryCraft Backend — Express App
// Shared by: Website, Admin Panel, Tauri Launcher
// Domain: minecraft.aayushchouhan.in (API at /api/*)
// ============================================================

const app = express();
app.set('trust proxy', 1);
const httpServer = http.createServer(app);



// -- Security headers --
app.use(helmet());

// -- CORS (accepts from web, admin, tauri) --
const allowedOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
  .split(',')
  .map(o => o.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, Tauri)
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith('tauri://')) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: Origin ${origin} not allowed`));
      }
    },
    credentials: true,
  })
);

// -- Body parsing --
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// -- Compression --
app.use(compression());

// -- Logging --
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', {
  skip: (req, res) => {
    // Skip annoying polling/streaming logs
    if (req.url.startsWith('/api/servers/') && req.method === 'GET' && (res.statusCode === 304 || res.statusCode === 200)) {return true;}
    if (req.url.includes('/log') && req.method === 'POST') {return true;}
    return false;
  }
}));

// -- Rate limiting (global) --
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.url.startsWith('/api/agent/'),
    message: { success: false, error: 'Too many requests, please try again later.' },
  })
);

// -- Health check --
app.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'healthy',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV ?? 'development',
    },
  });
});

// -- API Routes --
app.use('/api/auth', authRouter);
app.use('/api/servers', serversRouter);
app.use('/api/search', searchRouter);
app.use('/api/agent', agentRouter);
app.use('/api/agent/upload', agentUploadsRouter);
app.use('/api/internal/velocity', velocityAuthRouter);
app.use('/api/clientpacks', clientPacksRouter);

// -- 404 handler --
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// -- Global error handler --
app.use(errorHandler);

// -- Start --
const PORT = parseInt(process.env.PORT ?? '4000', 10);

(async () => {
  try {
    console.log('🌌 SheryCraft Backend — Starting...');
    await connectMongo();
    startWatchdog();

    // -- Socket.IO for Frontend --
    const io = new SocketIOServer(httpServer, {
      cors: { origin: allowedOrigins, credentials: true },
    });

    // Subscribe to all relevant Redis channels ONCE globally (not per-socket)
    await redisPubSub.psubscribe('sherycraft:logs:*');
    await redisPubSub.psubscribe('sherycraft:provision_logs:*');
    await redisPubSub.psubscribe('sherycraft:live_status:*');

    io.on('connection', (socket) => {
      socket.on('subscribe_console', ({ serverId }) => {
        socket.join(`console:${serverId}`);
        // Immediately tell this socket whether the agent is already online
        socket.emit('agent_status', { connected: connectionMap.has(serverId) });
      });

      socket.on('send_command', async ({ serverId, command }) => {
        try {
          await redisClient.publish(`sherycraft:agent_commands:${serverId}`, JSON.stringify({ op: 'console_command', command }));
        } catch (e) {
          console.error('Failed to send command to agent', e);
        }
      });

      socket.on('subscribe:server', (serverId) => {
        socket.join(`server:${serverId}`);
      });
    });

    redisPubSub.on('pmessage', (_pattern, channel, message) => {
      // Forward all redis messages to the local event emitter for SSE
      localEmitter.emit('message', channel, message);

      if (channel.startsWith('sherycraft:logs:')) {
        const serverId = channel.split(':')[2];
        try {
          const lines = JSON.parse(message);
          lines.forEach((line: string) => {
            io.to(`console:${serverId}`).emit('console_log', { serverId, log: line });
          });
        } catch (e) { /* ignore */ }
      } else if (channel.startsWith('sherycraft:live_status:')) {
        const serverId = channel.split(':')[2];
        try {
          const data = JSON.parse(message);
          io.to(`server:${serverId}`).emit('live_status', { serverId, ...data });
          if (data.telemetry) {
            io.to(`server:${serverId}`).emit('telemetry', data.telemetry);
          }
          if (typeof data.agentConnected === 'boolean') {
            io.to(`console:${serverId}`).emit('agent_status', { connected: data.agentConnected });
          }
        } catch (e) { /* ignore */ }
      } else if (channel.startsWith('sherycraft:agent_commands:')) {
        const serverId = channel.split(':')[2];
        try {
          sendCommand(serverId, JSON.parse(message));
        } catch (e) { /* agent not connected, ignore */ }
      }
    });




    // -- Agent WebSocket Gateway (on the same httpServer, path /ws/agent) --
    const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 * 1024 });

    httpServer.on('upgrade', (request, socket, head) => {
      // Let Socket.IO handle its own upgrade requests
      if (request.url?.startsWith('/socket.io')) return;
      if (request.url === '/ws/agent' || request.url === '/') {
        wss.handleUpgrade(request, socket, head, (agentWs) => {
          wss.emit('connection', agentWs, request);
        });
      } else {
        socket.destroy();
      }
    });

    wss.on('connection', (agentWs: WebSocket & any, req) => {
      agentWs._socket = req.socket;
      agentWs.headers = req.headers;
      agentWs.end = (code?: number, msg?: string) => agentWs.close(code, msg);

      agentWs.authTimeout = setTimeout(() => {
        if (!agentWs.serverId) {
          console.warn('[WS Gateway] Connection closed due to auth timeout');
          agentWs.close(4008, 'Auth timeout');
        }
      }, 10000);

      agentWs.on('message', (message: Buffer) => {
        try {
          handleMessage(agentWs, message.toString());
        } catch (e) {
          console.error('[WS Gateway] Error parsing message', e);
        }
      });

      agentWs.on('close', () => {
        if (agentWs.authTimeout) clearTimeout(agentWs.authTimeout);
        handleDisconnect(agentWs);
      });
    });

    // -- Redis PubSub: also route agent commands (logs/live_status already handled above) --
    redisPubSub.psubscribe('sherycraft:agent_commands:*');

    httpServer.listen(PORT, () => {
      console.log(`✅ Server running on http://localhost:${PORT}`);
      console.log(`🎮 Environment: ${process.env.NODE_ENV ?? 'development'}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
})();

export { app, httpServer };
