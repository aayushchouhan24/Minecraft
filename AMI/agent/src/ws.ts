import WebSocket from 'ws';
import os from 'os';
import fs from 'fs';
import { execSync } from 'child_process';
import { config } from './config.js';
import { getPlayerCount, getTps, getServerStartTime, getIdleTimeSeconds } from './executor.js';

let ws: WebSocket | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;
let currentStage = 'offline';

// For CPU % delta calculation between heartbeats
let prevCpuIdle = 0;
let prevCpuTotal = 0;

function readCpuPercent(): number {
  try {
    const stat = fs.readFileSync('/proc/stat', 'utf8').split('\n')[0];
    const parts = stat.replace('cpu  ', '').trim().split(/\s+/).map(Number);
    const idle = parts[3];
    const total = parts.reduce((a, b) => a + b, 0);
    const deltaIdle = idle - prevCpuIdle;
    const deltaTotal = total - prevCpuTotal;
    prevCpuIdle = idle;
    prevCpuTotal = total;
    if (deltaTotal === 0) return 0;
    return Math.round((1 - deltaIdle / deltaTotal) * 100 * 10) / 10;
  } catch {
    // non-Linux fallback using os.loadavg
    const load = os.loadavg()[0];
    const cores = os.cpus().length;
    return Math.min(100, Math.round((load / cores) * 100));
  }
}

function readRamMb(): { used: number; total: number } {
  try {
    const meminfo = fs.readFileSync('/proc/meminfo', 'utf8');
    const get = (key: string) => {
      const match = meminfo.match(new RegExp(`^${key}:\\s+(\\d+)`, 'm'));
      return match ? parseInt(match[1]) : 0;
    };
    const total = get('MemTotal');
    const available = get('MemAvailable');
    return { used: Math.round((total - available) / 1024), total: Math.round(total / 1024) };
  } catch {
    const total = Math.round(os.totalmem() / 1024 / 1024);
    const used = total - Math.round(os.freemem() / 1024 / 1024);
    return { used, total };
  }
}

let prevNetRx = 0;
let prevNetTx = 0;

function readNetworkKbps(): { rx: number; tx: number } {
  try {
    const netdev = fs.readFileSync('/proc/net/dev', 'utf8').split('\n');
    let rx = 0, tx = 0;
    for (const line of netdev.slice(2)) {
      const parts = line.trim().split(/\s+/);
      if (parts[0] && !parts[0].startsWith('lo')) {
        rx += parseInt(parts[1]) || 0;
        tx += parseInt(parts[9]) || 0;
      }
    }
    const deltaRx = Math.max(0, rx - prevNetRx);
    const deltaTx = Math.max(0, tx - prevNetTx);
    prevNetRx = rx;
    prevNetTx = tx;
    // divide by 1 (heartbeat interval) to get per-second bytes, then /1024 for KB/s
    return { rx: Math.round(deltaRx / 1024), tx: Math.round(deltaTx / 1024) };
  } catch {
    return { rx: 0, tx: 0 };
  }
}

function readDiskGb(): { used: number; total: number } {
  try {
    const out = execSync(`df -BG ${config.WORKSPACE_DIR} --output=size,used 2>/dev/null | tail -1`).toString().trim();
    const [totalStr, usedStr] = out.split(/\s+/);
    return {
      total: parseInt(totalStr),
      used: parseInt(usedStr),
    };
  } catch {
    return { used: 0, total: 0 };
  }
}

// Callbacks
export const commandHandlers: Record<string, (payload?: any) => Promise<void> | void> = {};

export function connectWebSocket(token: string) {
  if (ws && ws.readyState === WebSocket.OPEN) return;

  console.log('[WS] Connecting to gateway...');
  ws = new WebSocket(config.WS_URL);

  ws.on('open', () => {
    console.log('[WS] Connected to gateway.');
    
    // Auth
    ws!.send(JSON.stringify({ op: 'auth', token }));

    // Clear reconnect timer
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    startHeartbeat();
  });

  ws.on('message', async (data: string) => {
    try {
      const msg = JSON.parse(data);
      if (msg.op === 'auth_success') {
        console.log('[WS] Authenticated successfully. Session:', msg.sessionId);
      } else if (commandHandlers[msg.op]) {
        console.log(`[WS] Received command: ${msg.op}`);
        try {
          await commandHandlers[msg.op](msg);
          // ACK success
          ws!.send(JSON.stringify({ op: 'ack', command: msg.op, success: true }));
        } catch (e) {
          console.error(`[WS] Command ${msg.op} failed:`, e);
          ws!.send(JSON.stringify({ op: 'ack', command: msg.op, success: false }));
        }
      } else {
        console.log('[WS] Unhandled message:', msg);
      }
    } catch (e) {
      console.error('[WS] Message parse error:', e);
    }
  });

  ws.on('close', () => {
    console.log('[WS] Disconnected from gateway.');
    stopHeartbeat();
    scheduleReconnect(token);
  });

  ws.on('error', (err) => {
    console.error('[WS] Connection error:', err.message);
  });
}

import { authenticate } from './api.js';

function scheduleReconnect(oldToken: string) {
  if (reconnectTimer) return;
  console.log('[WS] Scheduling reconnect in 5 seconds...');
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      console.log('[WS] Fetching fresh token for reconnect...');
      const freshToken = await authenticate();
      connectWebSocket(freshToken);
    } catch (err) {
      console.error('[WS] Re-auth failed, retrying...', err);
      scheduleReconnect(oldToken);
    }
  }, 5000);
}



function startHeartbeat() {
  stopHeartbeat();
  heartbeatTimer = setInterval(async () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      const ram = readRamMb();
      const disk = readDiskGb();
      const net = readNetworkKbps();
      const startTime = getServerStartTime();
      const uptime = startTime ? Math.floor((Date.now() - startTime) / 1000) : 0;
      ws.send(JSON.stringify({
        op: 'heartbeat',
        cpu: readCpuPercent(),
        ramUsedMb: ram.used,
        ramTotalMb: ram.total,
        diskUsedGb: disk.used,
        diskTotalGb: disk.total,
        netRxKbps: net.rx,
        netTxKbps: net.tx,
        players: getPlayerCount(),
        tps: getTps(),
        status: currentStage,
        uptimeSeconds: uptime,
        idleTimeSeconds: getIdleTimeSeconds(),
      }));
    }
  }, 1000);
}

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

export function sendStageUpdate(stage: string) {
  currentStage = stage;
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ op: 'stage_update', stage }));
  }
}

export function sendLogs(lines: string[]) {
  if (ws && ws.readyState === WebSocket.OPEN && lines.length > 0) {
    ws.send(JSON.stringify({ op: 'logs', lines }));
  }
}

export function sendProvisionLogs(lines: string[]) {
  if (ws && ws.readyState === WebSocket.OPEN && lines.length > 0) {
    ws.send(JSON.stringify({ op: 'provision_logs', lines }));
  }
}

export function sendWs(payload: any) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}
