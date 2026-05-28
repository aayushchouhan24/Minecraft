import { authenticate, getManifest, uploadBackup, uploadImage, terminateSelf } from './api.js';
import { connectWebSocket, sendLogs, sendStageUpdate, commandHandlers, sendWs } from './ws.js';
import { executePipeline } from './pipeline.js';
import { runInstaller, startServer, stopServer, getPlayerCount, writeToConsole } from './executor.js';
import { config } from './config.js';
import { exec } from 'child_process';
import AdmZip from 'adm-zip';
import path from 'path';
import fs from 'fs';
import { promisify } from 'util';

const execAsync = promisify(exec);

const velocityDbDir = path.resolve(path.join(config.WORKSPACE_DIR, '..', 'velocity', 'plugins', 'limboauth'));
const velocityDbPath = path.join(velocityDbDir, 'limboauth.db');

async function runSql(dbPath: string, sql: string): Promise<string> {
  try {
    const sanitizedSql = sql.trim().replace(/\s+/g, ' ');
    const escapedSql = sanitizedSql.replace(/"/g, '""');
    const cmd = `sqlite3 "${dbPath}" "${escapedSql}"`;
    const { stdout, stderr } = await execAsync(cmd);
    if (stderr && stderr.trim()) {
      console.warn(`[Agent SQLite Warning] ${stderr}`);
    }
    return stdout;
  } catch (err: any) {
    console.error(`[Agent SQLite Error] Failed to execute SQL: ${err.message}`);
    throw err;
  }
}

async function syncMinecraftAuth() {
  try {
    const res = await axios.get(`${config.API_URL}/api/auth/velocity/users`, {
      headers: {
        'x-internal-key': config.INTERNAL_API_KEY,
      },
    });

    if (!res.data || !res.data.success || !Array.isArray(res.data.users)) {
      console.error('[Agent Sync] Failed to fetch users: invalid response format');
      return;
    }

    const activeUsers: { username: string; hash: string }[] = res.data.users;

    if (!fs.existsSync(velocityDbDir)) {
      fs.mkdirSync(velocityDbDir, { recursive: true });
    }

    const createTableSql = `
      CREATE TABLE IF NOT EXISTS "AUTH" (
        "LOWERCASENICKNAME" TEXT PRIMARY KEY,
        "NICKNAME" TEXT NOT NULL,
        "HASH" TEXT NOT NULL,
        "IP" TEXT,
        "TOTPTOKEN" TEXT,
        "REGDATE" INTEGER,
        "UUID" TEXT,
        "PREMIUMUUID" TEXT,
        "LOGINIP" TEXT,
        "LOGINDATE" INTEGER,
        "ISSUEDTIME" INTEGER
      );
    `;
    await runSql(velocityDbPath, createTableSql);

    const selectSql = `SELECT "LOWERCASENICKNAME" FROM "AUTH";`;
    const selectOutput = await runSql(velocityDbPath, selectSql);
    const existingNicknames = selectOutput
      ? selectOutput.split(/[\r\n]+/).map((n: string) => n.trim().toLowerCase()).filter(Boolean)
      : [];

    const activeUsernamesLower = activeUsers.map((u: any) => u.username.toLowerCase());

    for (const nickname of existingNicknames) {
      if (!activeUsernamesLower.includes(nickname)) {
        console.log(`[Agent Sync] Pruning expired user: ${nickname}`);
        const deleteSql = `DELETE FROM "AUTH" WHERE "LOWERCASENICKNAME" = '${nickname}';`;
        await runSql(velocityDbPath, deleteSql);
      }
    }

    const nowMs = Date.now();
    for (const user of activeUsers) {
      const nicknameLower = user.username.toLowerCase();
      const nicknameEscaped = user.username.replace(/'/g, "''");
      const hashEscaped = user.hash.replace(/'/g, "''");

      const upsertSql = `
        INSERT OR REPLACE INTO "AUTH" (
          "LOWERCASENICKNAME", "NICKNAME", "HASH", "REGDATE", "LOGINDATE", "ISSUEDTIME"
        ) VALUES (
          '${nicknameLower}', '${nicknameEscaped}', '${hashEscaped}', ${nowMs}, ${nowMs}, ${nowMs}
        );
      `;
      await runSql(velocityDbPath, upsertSql);
    }
  } catch (err: any) {
    console.error('[Agent Sync Error]:', err.message);
  }
}

async function zipFolder(sourceDir: string, destFile: string, excludePaths: string[]) {
  const zip = new AdmZip();
  // Simplified zip. Real implementation would traverse and exclude files like eula.txt for Image, or java logs.
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  zip.addLocalFolder(sourceDir);
  zip.writeZip(destFile);
}

// Register WebSocket command handlers
commandHandlers['start'] = async () => {
  // Assuming manifest is already executed
  // We need to fetch manifest again if it's not in memory, but this is handled centrally
  sendLogs(['[Agent] Start command received.']);
  const manifest = await getManifest();
  await startServer(manifest);
};

commandHandlers['stop'] = () => {
  sendLogs(['[Agent] Stop command received.']);
  stopServer(false, 'manual');
};

commandHandlers['kill'] = () => {
  sendLogs(['[Agent] Kill command received.']);
  stopServer(true);
};

commandHandlers['restart'] = async () => {
  sendLogs(['[Agent] Restart command received.']);
  stopServer(false, 'manual');
  // Needs logic to wait for stop then start, skipping for simplicity in plan
};

commandHandlers['console_command'] = async (payload: any) => {
  if (payload.command) {
    writeToConsole(payload.command);
  }
};

function safePath(targetPath: string) {
  // Remove leading slashes so path.join doesn't treat it as absolute
  const normalizedTarget = (targetPath || '').replace(/^[\/\\]+/, '');
  const resolved = path.resolve(path.join(config.WORKSPACE_DIR, normalizedTarget));
  if (!resolved.startsWith(path.resolve(config.WORKSPACE_DIR))) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

commandHandlers['list_files'] = async (payload: any) => {
  try {
    const target = safePath(payload.path || '');
    if (!fs.existsSync(target)) return;
    const items = fs.readdirSync(target, { withFileTypes: true });
    const files = items.map(item => ({
      name: item.name,
      isDirectory: item.isDirectory(),
      size: item.isDirectory() ? 0 : fs.statSync(path.join(target, item.name)).size
    }));
    sendWs({ op: 'file_list', requestId: payload.requestId, path: payload.path, files });
  } catch (err: any) {
    sendWs({ op: 'file_error', requestId: payload.requestId, error: err.message });
  }
};

commandHandlers['read_file'] = async (payload: any) => {
  try {
    const target = safePath(payload.path);
    if (!fs.existsSync(target)) return;
    const content = fs.readFileSync(target, 'utf-8');
    sendWs({ op: 'file_content', requestId: payload.requestId, path: payload.path, content });
  } catch (err: any) {
    sendWs({ op: 'file_error', requestId: payload.requestId, error: err.message });
  }
};

commandHandlers['write_file'] = async (payload: any) => {
  try {
    const target = safePath(payload.path);
    fs.writeFileSync(target, payload.content || '');
    sendWs({ op: 'ack', requestId: payload.requestId, command: 'write_file', success: true });
  } catch (err: any) {
    sendWs({ op: 'file_error', requestId: payload.requestId, error: err.message });
  }
};

commandHandlers['delete_file'] = async (payload: any) => {
  try {
    const target = safePath(payload.path);
    if (fs.existsSync(target)) {
      if (fs.statSync(target).isDirectory()) {
        fs.rmSync(target, { recursive: true, force: true });
      } else {
        fs.unlinkSync(target);
      }
    }
    sendWs({ op: 'ack', requestId: payload.requestId, command: 'delete_file', success: true });
  } catch (err: any) {
    sendWs({ op: 'file_error', requestId: payload.requestId, error: err.message });
  }
};

import axios from 'axios';

commandHandlers['install_mod'] = async (payload: any) => {
  try {
    const { url, type, fileName } = payload;
    let targetFolder = '';
    if (type === 'mod') targetFolder = path.join(config.WORKSPACE_DIR, 'mods');
    else if (type === 'plugin') targetFolder = path.join(config.WORKSPACE_DIR, 'plugins');
    else if (type === 'resource') targetFolder = path.join(config.WORKSPACE_DIR, 'resourcepacks');
    else targetFolder = config.WORKSPACE_DIR;
    
    if (!fs.existsSync(targetFolder)) fs.mkdirSync(targetFolder, { recursive: true });
    const targetPath = path.join(targetFolder, fileName || path.basename(url));
    
    sendLogs([`[Agent] Downloading ${type}: ${fileName}...`]);
    const res = await axios.get(url, { responseType: 'arraybuffer' });
    fs.writeFileSync(targetPath, res.data);
    
    sendLogs([`[Agent] Successfully installed ${fileName}!`]);
    sendWs({ op: 'ack', command: 'install_mod', success: true });
  } catch (err: any) {
    sendLogs([`[Agent] Failed to install mod: ${err.message}`]);
    sendWs({ op: 'ack', command: 'install_mod', success: false, error: err.message });
  }
};

commandHandlers['reset_world'] = async () => {
  sendLogs(['[Agent] Reset World requested. Stopping server...']);
  stopServer(true); // Kill instantly
  
  const worlds = ['world', 'world_nether', 'world_the_end'];
  for (const w of worlds) {
    const wPath = path.join(config.WORKSPACE_DIR, w);
    if (fs.existsSync(wPath)) {
      fs.rmSync(wPath, { recursive: true, force: true });
    }
  }
  
  sendLogs(['[Agent] World folders deleted. Booting fresh world...']);
  const manifest = await getManifest();
  await startServer(manifest);
};

commandHandlers['create_backup'] = async () => {
  sendLogs(['[Agent] Creating backup...']);
  const zipPath = path.join(config.WORKSPACE_DIR, 'backup-upload.zip');
  await zipFolder(config.WORKSPACE_DIR, zipPath, []);
  sendLogs(['[Agent] Uploading backup...']);
  await uploadBackup(zipPath);
  sendLogs(['[Agent] Backup created and uploaded.']);
};

commandHandlers['create_image'] = async () => {
  sendLogs(['[Agent] Creating image...']);
  const manifest = await getManifest();
  const zipPath = path.join(config.WORKSPACE_DIR, 'image-upload.zip');
  await zipFolder(config.WORKSPACE_DIR, zipPath, []); // Exclude world, logs, etc in real impl
  sendLogs(['[Agent] Uploading image...']);
  await uploadImage(zipPath, manifest.runtime, manifest.gameVersion);
  sendLogs(['[Agent] Image created and uploaded.']);
};

function startIdleWatchdog() {
  let emptyTicks = 0; // Each tick is 1 minute
  setInterval(() => {
    if (getPlayerCount() === 0) {
      emptyTicks++;
      sendLogs([`[Agent] Idle watchdog: ${emptyTicks}/10 minutes empty.`]);
      if (emptyTicks >= 10) {
        sendLogs(['[Agent] Server idle for 10 minutes. Initiating auto-shutdown.']);
        stopServer(false, 'idle'); // Graceful shutdown, will resolve startServer()
      }
    } else {
      emptyTicks = 0; // Reset if someone is online
    }
  }, 60000);
}

async function main() {
  console.log(`[Agent] Booting for Server ${config.SERVER_ID}...`);

  // 1. Authenticate
  sendStageUpdate('agent_booting');
  const token = await authenticate();

  // 2. Connect WebSocket
  sendStageUpdate('agent_connecting');
  connectWebSocket(token);

  // Start Minecraft auth synchronization loop
  syncMinecraftAuth().catch((err) => console.error('[Agent] Initial sync failed:', err.message));
  setInterval(() => {
    syncMinecraftAuth().catch((err) => console.error('[Agent] Sync loop failed:', err.message));
  }, 10000);

  // 3. Fetch Manifest
  sendStageUpdate('fetching_manifest');
  const manifest = await getManifest();

  // Dynamic player count configuration for Velocity proxy
  try {
    const maxPlayers = manifest.configs?.['server.properties']?.['max-players'];
    if (maxPlayers !== undefined) {
      const velocityTomlPath = path.resolve(path.join(config.WORKSPACE_DIR, '..', 'velocity', 'velocity.toml'));
      if (fs.existsSync(velocityTomlPath)) {
        console.log(`[Agent] Updating Velocity show-max-players to ${maxPlayers}...`);
        let content = fs.readFileSync(velocityTomlPath, 'utf-8');
        content = content.replace(/(show-max-players\s*=\s*)\d+/, `$1${maxPlayers}`);
        fs.writeFileSync(velocityTomlPath, content, 'utf-8');

        // Restart Velocity proxy to apply the new player count
        exec('pm2 restart sherycraft-velocity', (err) => {
          if (err) {
            console.error('[Agent] Failed to restart Velocity:', err.message);
          } else {
            console.log('[Agent] Velocity proxy restarted successfully to apply player count.');
          }
        });
      }
    }
  } catch (err: any) {
    console.error('[Agent] Error updating Velocity max players:', err.message);
  }

  // 4. Run Pipeline
  sendStageUpdate('provisioning');
  await executePipeline(manifest);

  // 5. Check if installer needs to be run
  if (manifest.runtimeUrls) {
    const installer = manifest.runtimeUrls.find((r: any) => r.type === 'installer');
    if (installer) {
      await runInstaller(installer.name, manifest.gameVersion);
    }
  }

  // 6. Start Server and Watchdog
  startIdleWatchdog();
  const serverExit = await startServer(manifest);

  // 7. Ephemeral Backup & Termination Sequence
  if (!serverExit.graceful) {
    console.log(`[Agent] Server exited due to ${serverExit.reason}; skipping backup and termination.`);
    sendLogs([`[Agent] Server exited unexpectedly (${serverExit.reason}). Waiting for user command.`]);
    return;
  }

  console.log('[Agent] Server process closed cleanly. Initiating auto-backup sequence...');
  sendLogs(['[Agent] Server closed cleanly. Creating automated ephemeral backup...']);
  
  try {
    const zipPath = path.join(config.WORKSPACE_DIR, 'backup-upload.zip');
    await zipFolder(config.WORKSPACE_DIR, zipPath, []);
    
    sendLogs(['[Agent] Uploading automated backup to Pixxo...']);
    await uploadBackup(zipPath);
    
    sendLogs(['[Agent] Backup successful. Self-terminating EC2 instance.']);
    await terminateSelf();
  } catch (err: any) {
    console.error('[Agent] Auto-backup sequence failed!', err.message);
    sendLogs(['[Agent] CRITICAL ERROR: Failed to upload backup. Instance will NOT terminate to prevent data loss.']);
    // We purposefully do not terminate if backup fails, otherwise the world data is lost forever.
  }
}

void main().catch((err: any) => {
  let errMsg = err.message;
  if (err.response?.data && typeof err.response.data === 'string') {
    errMsg = err.response.data;
  } else if (err.response?.data && !err.response.data._writeState) {
    try { errMsg = JSON.stringify(err.response.data); } catch (e) {}
  }
  console.error(`[Agent] Fatal Error: ${errMsg}`);
  sendLogs([`[Agent] Fatal error during startup: ${errMsg}`]);
});

setInterval(() => {}, 60000);
