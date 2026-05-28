import { WebSocketServer, WebSocket } from 'ws';
import { handleMessage, handleDisconnect } from './websocket/manager.js';
import { config } from 'dotenv';
import { resolve } from 'path';
import http from 'http';

// Load .env
config({ path: resolve(process.cwd(), '.env') });
config({ path: resolve(process.cwd(), '../../.env') });

const PORT = parseInt(process.env.WS_PORT || '4001', 10);

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end('WS Gateway Online');
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 * 1024 });

wss.on('connection', (ws: WebSocket & any, req) => {
  console.log('[WS Gateway] New connection pending auth...');
  
  // Attach IP if needed by manager.ts (req.socket.remoteAddress)
  ws._socket = req.socket;
  
  // uWebSockets.js uses ws.end(), ws uses ws.close()
  ws.end = (code?: number, msg?: string) => ws.close(code, msg);

  ws.authTimeout = setTimeout(() => {
    if (!ws.serverId) {
      console.warn('[WS Gateway] Connection closed due to auth timeout');
      ws.close(4008, 'Auth timeout');
    }
  }, 10000);

  ws.on('message', (message: Buffer, isBinary: boolean) => {
    try {
      const msgStr = message.toString();
      handleMessage(ws, msgStr);
    } catch (e) {
      console.error('[WS Gateway] Error parsing message', e);
    }
  });

  ws.on('close', (code: number, reason: Buffer) => {
    if (ws.authTimeout) clearTimeout(ws.authTimeout);
    handleDisconnect(ws);
  });
});

server.on('upgrade', (request, socket, head) => {
  if (request.url === '/ws/agent' || request.url === '/') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

import { redisPubSub } from './websocket/redis.js';
import { sendCommand } from './websocket/manager.js';

redisPubSub.psubscribe('sherycraft:agent_commands:*');
redisPubSub.on('pmessage', (pattern, channel, message) => {
  const serverId = channel.split(':')[2];
  try {
    const commandData = JSON.parse(message);
    sendCommand(serverId, commandData);
  } catch (e) {
    console.error(`[WS Gateway] Failed to route command to agent for server ${serverId}:`, e);
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Stateless WS Gateway running on port ${PORT}`);
});
