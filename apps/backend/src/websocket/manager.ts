import jwt from 'jsonwebtoken';
import { setServerStatus, setProvisionStage, updateHeartbeat, removeSession, publishLog, publishProvisionLog } from './redis.js';

// In-memory connection map for instant command routing
// Only ONE websocket per serverId is allowed.
export const connectionMap = new Map<string, any>(); // Map<serverId, WebSocket>

// Tracking inflight commands for timeouts
const inflightCommands = new Map<string, NodeJS.Timeout>();

export async function handleConnectionAuth(ws: any, token: string, sessionId?: string) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret') as any;
    
    if (payload.type !== 'agent_ws') {
      ws.close(4001, 'Invalid token type');
      return;
    }

    const serverId = payload.serverId;

    // Enforce Single Active Session
    if (connectionMap.has(serverId)) {
      console.warn(`[WS Gateway] Booting out stale connection for server ${serverId}`);
      const oldWs = connectionMap.get(serverId);
      oldWs.close(4009, 'Replaced by new session');
      connectionMap.delete(serverId);
    }

    ws.serverId = serverId;
    ws.sessionId = sessionId || Date.now().toString(); // Resume ID
    connectionMap.set(serverId, ws);

    await setServerStatus(serverId, 'instance_online');
    
    ws.send(JSON.stringify({ op: 'auth_success', sessionId: ws.sessionId }));
    console.log(`[WS Gateway] Server ${serverId} connected (Session: ${ws.sessionId})`);

  } catch (error) {
    ws.close(4001, 'Unauthorized');
  }
}

export async function handleMessage(ws: any, messageStr: string) {
  try {
    const data = JSON.parse(messageStr);

    // If not authenticated, the only allowed op is 'auth'
    if (!ws.serverId) {
      if (data.op === 'auth') {
        await handleConnectionAuth(ws, data.token, data.sessionId);
      } else {
        ws.close(4001, 'Unauthorized');
      }
      return;
    }

    const serverId = ws.serverId;

    switch (data.op) {
      case 'heartbeat':
        await updateHeartbeat(serverId, {
          players: data.players || 0,
          cpu: data.cpu || 0,
          ram: data.ram || 0,
        });
        if (data.status) await setServerStatus(serverId, data.status);
        break;

      case 'stage_update':
        if (data.stage) await setProvisionStage(serverId, data.stage);
        break;

      case 'logs':
        // Expecting batched logs: { op: 'logs', lines: ["line1", "line2"] }
        if (Array.isArray(data.lines)) {
          await publishLog(serverId, data.lines);
        }
        break;

      case 'provision_logs':
        if (Array.isArray(data.lines)) {
          await publishProvisionLog(serverId, data.lines);
        }
        break;

      case 'ack':
        // Command acknowledgement: { op: 'ack', command: 'restart', success: true }
        const ackKey = `${serverId}:${data.command}`;
        if (inflightCommands.has(ackKey)) {
          clearTimeout(inflightCommands.get(ackKey)!);
          inflightCommands.delete(ackKey);
          console.log(`[WS Gateway] Server ${serverId} ACKed command '${data.command}'. Success: ${data.success}`);
        }
        break;

      default:
        console.warn(`[WS Gateway] Unknown op '${data.op}' from server ${serverId}`);
    }
  } catch (error) {
    console.error('[WS Gateway Error processing message]', error);
  }
}

export function sendCommand(serverId: string, commandData: any) {
  const ws = connectionMap.get(serverId);
  if (!ws) {
    throw new Error('Server agent not connected');
  }

  ws.send(JSON.stringify(commandData));

  // Command Timeout Tracking
  if (commandData.op && commandData.op !== 'heartbeat') {
    const ackKey = `${serverId}:${commandData.op}`;
    const timeout = setTimeout(() => {
      console.error(`[WS Gateway] Command timeout: '${commandData.op}' for server ${serverId} failed (no ACK within 10s)`);
      inflightCommands.delete(ackKey);
    }, 10000);

    inflightCommands.set(ackKey, timeout);
  }
}

export function handleDisconnect(ws: any) {
  if (ws.serverId) {
    // Grace period before completely marking as offline
    setTimeout(async () => {
      const currentWs = connectionMap.get(ws.serverId);
      // Only remove session from Redis if the socket hasn't reconnected/replaced the map
      if (!currentWs || currentWs === ws) {
        connectionMap.delete(ws.serverId);
        await removeSession(ws.serverId);
        console.log(`[WS Gateway] Server ${ws.serverId} disconnected (Grace period expired)`);
      } else {
        console.log(`[WS Gateway] Server ${ws.serverId} successfully resumed connection within grace period.`);
      }
    }, 45000); // 45s grace period
  }
}
