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

import { connectMongo } from './db/mongoose.js';
import { connectRedis } from './services/redis.js';
import { initSocketIO } from './services/socket.js';

import authRouter from './routes/auth.js';
import packsRouter from './routes/packs.js';
import serversRouter from './routes/servers.js';
import telemetryRouter from './routes/telemetry.js';
import playersRouter from './routes/players.js';
import agentRouter from './routes/agent.js';
import searchRouter from './routes/search.js';
import { errorHandler } from './middleware/errorHandler.js';

// ============================================================
// SheryCraft Backend — Express App
// Shared by: Website, Admin Panel, Tauri Launcher
// Domain: minecraft.aayushchouhan.in (API at /api/*)
// ============================================================

const app = express();
app.set('trust proxy', 1);
const httpServer = http.createServer(app);

// -- Socket.IO --
initSocketIO(httpServer);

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
app.use('/api/packs', packsRouter);
app.use('/api/servers', serversRouter);
app.use('/api/telemetry', telemetryRouter);
app.use('/api/players', playersRouter);
app.use('/api/agent', agentRouter);
app.use('/api/search', searchRouter);

// -- 404 handler --
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// -- Global error handler --
app.use(errorHandler);

// -- Start --
const PORT = parseInt(process.env.PORT ?? '4000', 10);

async function bootstrap() {
  try {
    console.log('🌌 SheryCraft Backend — Starting...');
    await connectMongo();
    
    // Migrate legacy status values in existing server documents to match standard ServerStatus
    const { ServerModel } = await import('./db/models/Server.model.js');
    await ServerModel.updateMany({ status: 'online' }, { status: 'running' });
    await ServerModel.updateMany({ status: 'offline' }, { status: 'stopped' });
    await ServerModel.updateMany({ status: 'terminated' }, { status: 'stopped' });
    await ServerModel.updateMany({ status: 'failed' }, { status: 'error' });
    
    await connectRedis();
    httpServer.listen(PORT, () => {
      console.log(`✅ Server running on http://localhost:${PORT}`);
      console.log(`🎮 Environment: ${process.env.NODE_ENV ?? 'development'}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
}

bootstrap();

// Touch to trigger tsx watch reload
export { app, httpServer };
