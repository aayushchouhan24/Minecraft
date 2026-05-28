import jwt from 'jsonwebtoken';
import { setServerStatus, setProvisionStage, updateHeartbeat, removeSession, publishLog, publishProvisionLog, publishAgentStatus, redisClient } from './redis.js';
import { EventEmitter } from 'events';
import { ServerModel } from '../db/models/Server.model.js';
import { upsertDnsRecord } from '../services/route53.js';

export const agentEvents = new EventEmitter();

// In-memory connection map for instant command routing
// Only ONE websocket per serverId is allowed.
export const connectionMap = new Map<string, any>(); // Map<serverId, WebSocket>

// Tracking inflight commands for timeouts
const inflightCommands = new Map<string, NodeJS.Timeout>();

function getClientIp(ws: any): string | null {
  // 1. Try Cloudflare Tunnel IP
  let ip = ws.headers?.['cf-connecting-ip'] || ws.headers?.['x-forwarded-for'];
  if (ip && typeof ip === 'string') {
    ip = ip.split(',')[0].trim();
    if (ip) return ip;
  }

  // 2. Try socket.io / ws raw remote address
  ip = ws.handshake?.address || ws._socket?.remoteAddress;
  if (ip) {
    // Clean up IPv6 mapped IPv4 (e.g. ::ffff:192.168.1.1)
    if (ip.startsWith('::ffff:')) {
      ip = ip.substring(7);
    }
    return ip;
  }
  return null;
}

export async function handleConnectionAuth(ws: any, token: string, sessionId?: string) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret') as any;
    
    if (payload.type !== 'agent_ws') {
      ws.end(4001, 'Invalid token type');
      return;
    }

    const serverId = payload.serverId;

    // Enforce Single Active Session
    if (connectionMap.has(serverId)) {
      console.warn(`[WS Gateway] Booting out stale connection for server ${serverId}`);
      const oldWs = connectionMap.get(serverId);
      oldWs.end(4009, 'Replaced by new session');
      connectionMap.delete(serverId);
    }

    ws.serverId = serverId;
    ws.sessionId = sessionId || Date.now().toString(); // Resume ID
    connectionMap.set(serverId, ws);

    await setServerStatus(serverId, 'instance_online');
    await publishAgentStatus(serverId, true);
    
    ws.send(JSON.stringify({ op: 'auth_success', sessionId: ws.sessionId }));
    console.log(`[WS Gateway] Server ${serverId} connected (Session: ${ws.sessionId})`);

    // Save the agent's IP to the server document and map DNS
    const clientIp = getClientIp(ws);
    if (clientIp) {
      const srv = await ServerModel.findByIdAndUpdate(serverId, { ip: clientIp }, { new: true });
      if (srv && srv.subdomain && clientIp !== '::1' && clientIp !== '127.0.0.1') {
        await upsertDnsRecord(srv.subdomain, clientIp);
      }
    }

  } catch (error) {
    ws.end(4001, 'Unauthorized');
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
        ws.end(4001, 'Unauthorized');
      }
      return;
    }

    const serverId = ws.serverId;

    switch (data.op) {
        case 'heartbeat': {
        const metrics = {
          playerCount:    data.players    ?? 0,
          cpuPercent:     data.cpu        ?? 0,
          ramUsedGb:      (data.ramUsedMb  ?? 0) / 1024,
          ramTotalGb:     (data.ramTotalMb ?? 0) / 1024,
          diskUsedGb:     data.diskUsedGb ?? 0,
          diskTotalGb:    data.diskTotalGb ?? 0,
          networkRxKbps:  data.netRxKbps  ?? 0,
          networkTxKbps:  data.netTxKbps  ?? 0,
          tps:            data.tps        ?? 20.0,
          uptimeSeconds:  data.uptimeSeconds ?? 0,
          idleTimeSeconds: data.idleTimeSeconds ?? 0,
          onlinePlayers:  data.onlinePlayers ?? [],
        };
        await updateHeartbeat(serverId, metrics);
        // Push live to browser via existing live_status channel
        await redisClient.publish(`sherycraft:live_status:${serverId}`, JSON.stringify({ telemetry: metrics }));
        if (data.status) await setServerStatus(serverId, data.status);
        break;
      }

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
        // Also emit for dynamic waiting
        if (data.requestId) {
          agentEvents.emit(`${serverId}:ack:${data.requestId}`, data);
        } else {
          agentEvents.emit(`${serverId}:ack:${data.command}`, data);
        }
        break;

      case 'file_list':
      case 'file_content':
      case 'file_error':
        agentEvents.emit(`${serverId}:${data.op}:${data.requestId}`, data);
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
        await publishAgentStatus(ws.serverId, false);
        console.log(`[WS Gateway] Server ${ws.serverId} disconnected (Grace period expired)`);
      } else {
        console.log(`[WS Gateway] Server ${ws.serverId} successfully resumed connection within grace period.`);
      }
    }, 45000); // 45s grace period
  }
}
