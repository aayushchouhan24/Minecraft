import uWS from 'uWebSockets.js';
import { handleMessage, handleDisconnect } from './websocket/manager.js';
import { config } from 'dotenv';
import { resolve } from 'path';

// Load .env
config({ path: resolve(process.cwd(), '.env') });
config({ path: resolve(process.cwd(), '../../.env') });

const PORT = parseInt(process.env.WS_PORT || '4001', 10);

const app = uWS.App().ws('/ws/agent', {
  idleTimeout: 60, // disconnect if no ping/pong or messages for 60s
  maxPayloadLength: 16 * 1024 * 1024, // 16MB for batched logs
  
  open: (ws) => {
    console.log('[WS Gateway] New connection pending auth...');
    // Add a connection timeout for auth
    ws.authTimeout = setTimeout(() => {
      if (!(ws as any).serverId) {
        console.warn('[WS Gateway] Connection closed due to auth timeout');
        ws.close(4008, 'Auth timeout');
      }
    }, 10000);
  },

  message: (ws, message, isBinary) => {
    try {
      const msgStr = Buffer.from(message).toString();
      handleMessage(ws, msgStr);
    } catch (e) {
      console.error('[WS Gateway] Error parsing message', e);
    }
  },

  close: (ws, code, message) => {
    if ((ws as any).authTimeout) clearTimeout((ws as any).authTimeout);
    handleDisconnect(ws);
  }
});

app.listen(PORT, (token) => {
  if (token) {
    console.log(`🚀 Stateless WS Gateway running on port ${PORT}`);
  } else {
    console.error(`❌ WS Gateway failed to listen on port ${PORT}`);
    process.exit(1);
  }
});
