import { Server as SocketIOServer, type Socket } from 'socket.io';
import type { Server as HttpServer } from 'http';
import type { TelemetryMetrics } from '@sherycraft/shared-types';
import { verifyJWT, loadPublicKey } from '@sherycraft/auth-utils';

// ============================================================
// Socket.IO Real-time Engine
// Handles live telemetry, server events, and console streaming
// ============================================================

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
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error('Authentication required'));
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
    const user = socket.data.user as { username: string; role: string };
    console.log(`🔌 Socket connected: ${user.username} (${socket.id})`);

    // -- Subscribe to server room for telemetry --
    socket.on('subscribe:server', (serverId: string) => {
      void socket.join(`server:${serverId}`);
      socket.emit('subscribed', { serverId });
    });

    socket.on('unsubscribe:server', (serverId: string) => {
      void socket.leave(`server:${serverId}`);
    });

    // -- Console stream room (admins only) --
    socket.on('subscribe:console', (serverId: string) => {
      const isAdmin = user.role === 'admin';
      if (!isAdmin) {
        socket.emit('error', { message: 'Unauthorized' });
        return;
      }
      void socket.join(`console:${serverId}`);
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Socket disconnected: ${user.username}`);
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
}

export function emitConsoleLog(serverId: string, line: string): void {
  getIO().to(`console:${serverId}`).emit('console:line', { serverId, line });
}
