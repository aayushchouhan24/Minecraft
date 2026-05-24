import { Router, type Response, type Request } from 'express';
import type { ServerDocument } from '../db/models/Server.model.js';
import { ServerModel } from '../db/models/Server.model.js';
import { setServerState } from '../services/redis.js';
import { emitServerStatus, emitConsoleLog } from '../services/socket.js';
import { terminateServer } from '../services/aws.js';
import {
  resolveVanillaServer,
  resolvePaperServer,
  resolveForgeInstaller,
  resolveNeoForgeInstaller,
  resolveArclight,
  resolveAdoptiumJava,
  resolveModrinth,
  getLink
} from '../services/resolvers.js';
import { getRedis } from '../services/redis.js';
import { getPixxo } from '../services/pixxo.js';
import { getLatestBackupUrl, uploadBackupToPixxo, rotateBackupHistory } from '../services/backup.js';
import { signAgentToken } from '@sherycraft/auth-utils';
import fs from 'fs';
import path from 'path';
import os from 'os';

const router = Router();

// ============================================================
// Agent Routes
// These routes are called by the EC2 instances themselves
// ============================================================

// 1. EC2 Boot: Request manifest and URLs
router.get('/:serverId/manifest', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const server = await ServerModel.findOne({ 'manifest.id': serverId });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    const m = server.manifest;
    let coreJarUrl = '';

    // Dynamically resolve the core jar
    if (m.runtime === 'vanilla') {
      coreJarUrl = await resolveVanillaServer(m.minecraftVersion);
    } else if (m.runtime === 'paper') {
      coreJarUrl = await resolvePaperServer(m.minecraftVersion);
    } else if (m.runtime === 'forge') {
      coreJarUrl = await resolveForgeInstaller(m.minecraftVersion);
    } else if (m.runtime === 'neoforge') {
      coreJarUrl = await resolveNeoForgeInstaller(m.minecraftVersion);
    } else if (m.runtime.startsWith('arclight')) {
      coreJarUrl = await resolveArclight(m.minecraftVersion);
    }

    // Resolve Java
    const javaUrl = await resolveAdoptiumJava(m.java);

    // Resolve backup URL from structured backup or legacy backupId
    const backupUrl = getLatestBackupUrl(server);
    const backupCompression = server.backup?.compression || 'gzip';

    // Determine the main loader for modrinth filtering
    let loaderName = 'vanilla';
    if (m.runtime === 'paper') { loaderName = 'paper'; }
    else if (m.runtime === 'forge') { loaderName = 'forge'; }
    else if (m.runtime === 'neoforge') { loaderName = 'neoforge'; }
    else if (m.runtime.startsWith('arclight')) { loaderName = 'neoforge'; }

    // Resolve module URLs
    const mods: { name: string; url: string }[] = [];
    const plugins: { name: string; url: string }[] = [];

    await Promise.all(m.modules.map(async (modDoc: any) => {
      const mod = typeof modDoc.toObject === 'function' ? modDoc.toObject() : modDoc;
      let url = mod.url;
      let filename = mod.filename;
      
      if (mod.type === 'modrinth' && !mod.url) {
        try {
          const resolved = await resolveModrinth(mod.projectId, mod.versionId, m.minecraftVersion, loaderName);
          url = resolved.url;
          filename = resolved.filename;
        } catch (e) {
          console.error(`Failed to resolve modrinth ${mod.projectId}`, e);
        }
      } else if ((mod.type === 'unresolved' || !mod.url) && mod.name) {
        try {
          const resolved = await getLink(
            mod.name,
            mod.isPlugin ? 'plugin' : 'mod',
            m.minecraftVersion,
            loaderName
          );
          if (resolved && resolved.url) {
            url = resolved.url;
            filename = resolved.filename;
          }
        } catch (e) {
          console.error(`Failed to resolve preset/unresolved module ${mod.name}`, e);
        }
      }

      const entry = {
        name: filename || mod.name || mod.projectId,
        url: url
      };

      // Put paper/spigot/bukkit stuff in plugins, everything else in mods
      if (mod.isPlugin || loaderName === 'paper' || mod.type === 'spiget' || mod.type === 'hangar') {
        plugins.push(entry);
      } else {
        mods.push(entry);
      }
    }));

    // Output exact schema for the EC2 boot script
    res.json({
      id: server.manifest.id,
      name: server.manifest.name,
      minecraft: {
        version: m.minecraftVersion,
        java: m.java
      },
      runtime: {
        type: m.runtime,
        serverJar: coreJarUrl,
        loader: {
          type: loaderName,
          version: m.neoforge
        }
      },
      security: {
        onlineMode: m.security?.onlineMode ?? false,
        enforceSecureProfile: m.security?.enforceSecureProfile ?? false,
        jwtAuth: m.security?.jwtAuth ?? false,
        launcherRequired: m.security?.launcherRequired ?? false,
        whitelistSync: m.security?.whitelistSync ?? false,
        sessionValidation: m.security?.sessionValidation ?? false
      },
      mods,
      plugins,
      resourcePacks: (server.manifest as any).resourcePacks || [],
      backupUrl,
      backupCompression,
    });
  } catch (err) {
    next(err);
  }
});

// 2. EC2 Status Poll
router.get('/:serverId/status', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const server = await ServerModel.findOne({ 'manifest.id': serverId });
    if (!server) {return res.status(404).json({ error: 'Server not found' });}
    res.json({ success: true, data: { status: server.status, statusMessage: server.statusMessage } });
  } catch (err) {
    next(err);
  }
});

// 2.5 EC2 Status Update — Live only via Redis + Socket. DB only for major states.
router.post('/:serverId/status', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const { statusMessage, status } = req.body;

    // Major states that should be persisted to DB
    const DB_PERSIST_STATES = new Set([
      'provisioning_ec2', 'online', 'offline', 'failed',
      'provision_failed', 'terminated', 'stopping'
    ]);

    // Always emit live via socket (no DB needed)
    if (status || statusMessage) {
      const redis = getRedis();

      // Store in Redis for fast reads
      if (status) {
        await redis.set(`server:${serverId}:state`, status);
      }
      if (statusMessage) {
        await redis.setex(`server:${serverId}:statusMessage`, 300, statusMessage);
      }

      // Emit live to frontend via Socket.IO
      const { getIO } = await import('../services/socket.js');
      getIO().to(`server:${serverId}`).emit('live_status', {
        serverId,
        status: status || undefined,
        statusMessage: statusMessage || undefined,
      });
    }

    // Only persist major state transitions to MongoDB
    if (status && DB_PERSIST_STATES.has(status)) {
      let dbStatus = status;
      if (status === 'online') {
        dbStatus = 'running';
      } else if (status === 'offline' || status === 'terminated') {
        dbStatus = 'stopped';
      } else if (status === 'failed' || status === 'provision_failed') {
        dbStatus = 'error';
      }

      await ServerModel.updateOne(
        { 'manifest.id': serverId },
        { status: dbStatus, ...(statusMessage ? { statusMessage } : {}) }
      );
    } else if (statusMessage && !status) {
      // If only a message came in (no status code), just store the message
      await ServerModel.updateOne(
        { 'manifest.id': serverId },
        { statusMessage }
      );
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// 2.6 EC2 Boot Log Streaming — streams setup logs to frontend BEFORE the agent connects
router.post('/:serverId/log', async (req: Request, res: Response) => {
  const { serverId } = req.params;
  const { line } = req.body;
  if (line && typeof line === 'string') {
    emitConsoleLog(serverId, line);
    const redis = getRedis();
    if (redis) {
      await redis.rpush(`logs:${serverId}`, line);
      // Keep last 1000 lines
      await redis.ltrim(`logs:${serverId}`, -1000, -1);
      await redis.expire(`logs:${serverId}`, 3600); // 1 hour expiration
    }
  }
  res.json({ success: true });
});

// 2.7 Serve Agent Script
router.get('/:serverId/script', (req: Request, res: Response) => {
  const { serverId } = req.params;
  const backendUrl = (process.env.API_URL || 'https://api.aayushchouhan.in').replace(/\/$/, '');
  const agentToken = signAgentToken(serverId);

  const agentScript = `const { io } = require("socket.io-client");
const fs = require("fs");
const { spawn, execSync } = require("child_process");
const http = require("http");
const https = require("https");
const url = require("url");

let hasStartedEngine = false;

const SERVER_DIR = "/home/ubuntu/server";
const BACKEND_URL = "${backendUrl}";
const SERVER_ID = "${serverId}";

// HTTP helper — works on Node 12+ (no fetch needed)
function httpRequest(reqUrl, options, body) {
  return new Promise((resolve, reject) => {
    const parsed = new url.URL(reqUrl);
    const mod = parsed.protocol === "https:" ? https : http;
    const opts = {
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: options.method || "GET",
      headers: options.headers || {}
    };
    const req = mod.request(opts, (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        try { resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, data: JSON.parse(data) }); }
        catch (e) { resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, data }); }
      });
    });
    req.on("error", reject);
    if (body && typeof body === "string") { req.write(body); }
    else if (body && typeof body.pipe === "function") { body.pipe(req); return; }
    req.end();
  });
}

function postStatus(status, statusMessage) {
  httpRequest(
    BACKEND_URL + "/api/agent/" + SERVER_ID + "/status",
    { method: "POST", headers: { "Content-Type": "application/json" } },
    JSON.stringify({ status, statusMessage })
  ).catch(() => {});
}

console.log("[Agent] Connecting to", BACKEND_URL);
const socket = io(BACKEND_URL, {
  auth: { token: "${agentToken}" },
  transports: ["websocket", "polling"]
});

socket.on("connect", () => {
  console.log("[Agent] Connected to backend websocket.");
  if (!hasStartedEngine) {
    postStatus("connecting_agent", "Agent connected to backend...");
  }
});

socket.on("connect_error", (err) => {
  console.error("[Agent] Connection error:", err.message);
});

let mcProcess = null;

// Listen for commands from the backend
socket.on("execute_command", (cmd) => {
  if (cmd && mcProcess && mcProcess.stdin) {
    console.log("[Agent] Executing command:", cmd);
    try {
      mcProcess.stdin.write(cmd + "\\n");
    } catch (e) {
      console.error("Failed to execute command", e.message);
    }
  } else if (!mcProcess) {
    console.log("[Agent] Cannot execute command, Minecraft is not running.");
  }
});

function startMinecraft() {
  if (!fs.existsSync(SERVER_DIR + "/start.sh")) {
    postStatus("waiting_for_server_ready", "Waiting for Minecraft to initialize...");
    setTimeout(startMinecraft, 1000);
    return;
  }

  hasStartedEngine = true;
  postStatus("starting_engine", "Starting Minecraft engine...");
  console.log("[Agent] Spawning start.sh...");
  mcProcess = spawn("bash", ["start.sh"], { cwd: SERVER_DIR });

  mcProcess.stdout.on("data", (data) => {
    const lines = data.toString().split("\\n");
    for (const line of lines) {
      if (line.trim()) {
        const trimmed = line.trim();
        // Detect server fully started
        if (trimmed.includes('Done (') && trimmed.includes('! For help, type "help"')) {
          postStatus("online", "Server is online!");
          socket.emit("agent_running");
        }
        socket.emit("agent_log", trimmed);
      }
    }
  });

  mcProcess.stderr.on("data", (data) => {
    const lines = data.toString().split("\\n");
    for (const line of lines) {
      if (line.trim()) {
        socket.emit("agent_log", "[STDERR] " + line.trim());
      }
    }
  });

  mcProcess.on("close", (code) => {
    console.log("[Agent] Minecraft process exited with code", code);
  });
}

function backupAndTerminate() {
  console.log("[Agent] Initiating ephemeral shutdown sequence...");
  postStatus("saving_world", "Saving world data...");
  if (mcProcess && mcProcess.stdin && mcProcess.exitCode === null) {
    mcProcess.stdin.write("save-all flush\\n");
    mcProcess.stdin.write("save-off\\n");
  }

  // Wait for save-all flush to complete
  setTimeout(() => {
    if (mcProcess && mcProcess.stdin && mcProcess.exitCode === null) {
      mcProcess.stdin.write("stop\\n");
    }

    let waitChecks = 0;
    function checkExitAndBackup() {
      if (mcProcess && mcProcess.exitCode === null && waitChecks < 30) {
        waitChecks++;
        setTimeout(checkExitAndBackup, 1000);
        return;
      }

      // ============================================================
      // EPHEMERAL BACKUP: Only archive mutable data
      // ============================================================
      socket.emit("agent_log", "[Agent] Syncing mutable data to /server-data...");
      console.log("[Agent] Syncing mutable data...");
      postStatus("creating_backup", "Archiving world data (mutable only)...");

      try {
        // Sync mutable data from working /server to /server-data
        execSync("mkdir -p /home/ubuntu/server-data");

        // Worlds
        execSync("cd /home/ubuntu/server && cp -a world* /home/ubuntu/server-data/ 2>/dev/null || true");

        // Config directory (Forge/NeoForge configs)
        execSync("cd /home/ubuntu/server && cp -a config /home/ubuntu/server-data/ 2>/dev/null || true");

        // Server config files
        const configFiles = ["server.properties", "ops.json", "whitelist.json", "banned-players.json", "banned-ips.json", "usercache.json"];
        for (const f of configFiles) {
          execSync("cd /home/ubuntu/server && cp -a " + f + " /home/ubuntu/server-data/ 2>/dev/null || true");
        }

        // Plugin data directories (NOT the JARs)
        execSync("mkdir -p /home/ubuntu/server-data/plugins");
        execSync("cd /home/ubuntu/server/plugins && for d in */; do if [ -d \\"$d\\" ]; then mkdir -p \\"/home/ubuntu/server-data/plugins/$d\\" && cp -a \\"$d\\"* \\"/home/ubuntu/server-data/plugins/$d\\" 2>/dev/null || true; fi; done 2>/dev/null || true");
        // Copy top-level plugin configs
        execSync("cd /home/ubuntu/server/plugins && cp -a *.yml *.json *.db /home/ubuntu/server-data/plugins/ 2>/dev/null || true");
      } catch (e) {
        socket.emit("agent_log", "[Agent] Warning during data sync: " + e.message);
      }

      // Determine compression method
      let compression = "gzip";
      let tarFlags = "-czf";
      let backupExt = ".tar.gz";
      try {
        compression = fs.readFileSync("/home/ubuntu/.backup_compression", "utf-8").trim();
      } catch (e) { /* default to gzip */ }

      if (compression === "zstd") {
        tarFlags = "--zstd -cf";
        backupExt = ".tar.zst";
      }

      const backupFile = "/home/ubuntu/backup" + backupExt;

      socket.emit("agent_log", "[Agent] Compressing mutable data with " + compression + "...");
      try {
        execSync("cd /home/ubuntu/server-data && tar " + tarFlags + " " + backupFile + " .");
      } catch (e) {
        socket.emit("agent_log", "[Agent] Error during tar: " + e.message);
        console.log("[Agent] Error during tar:", e.message);
        // Fallback to gzip if zstd failed
        if (compression === "zstd") {
          socket.emit("agent_log", "[Agent] Falling back to gzip...");
          try {
            execSync("cd /home/ubuntu/server-data && tar -czf /home/ubuntu/backup.tar.gz .");
            compression = "gzip";
          } catch (e2) {
            socket.emit("agent_log", "[Agent] Gzip fallback also failed: " + e2.message);
          }
        }
      }

      const finalBackupFile = compression === "zstd" ? "/home/ubuntu/backup.tar.zst" : "/home/ubuntu/backup.tar.gz";
      let backupSize = 0;
      try { backupSize = fs.statSync(finalBackupFile).size; } catch (e) { /* */ }

      socket.emit("agent_log", "[Agent] Backup size: " + Math.round(backupSize / 1024 / 1024) + " MB (mutable data only)");
      socket.emit("agent_log", "[Agent] Requesting backup upload URL...");
      console.log("[Agent] Getting upload URL from backend...");
      postStatus("requesting_upload_url", "Requesting backup upload URL...");

      httpRequest(BACKEND_URL + "/api/agent/" + SERVER_ID + "/backup/upload-url", { method: "GET" })
        .then(res => {
          if (!res.ok || !res.data.success || !res.data.data.uploadUrl) throw new Error("Failed to get upload URL");
          
          socket.emit("agent_log", "[Agent] Uploading backup to cloud storage...");
          console.log("[Agent] Uploading to Pixxo...");
          postStatus("uploading_backup", "Uploading " + Math.round(backupSize / 1024 / 1024) + " MB backup...");
          const uploadUrl = res.data.data.uploadUrl;
          
          function uploadWithRetry(uploadTarget, filePath, retries) {
            retries = retries || 3;
            if (!fs.existsSync(filePath)) return Promise.reject(new Error("Backup file not found"));
            const stats = fs.statSync(filePath);
            let attempt = 0;
            
            function tryUpload() {
              if (attempt >= retries) return Promise.reject(new Error("Upload failed after retries"));
              attempt++;
              const stream = fs.createReadStream(filePath);
              return httpRequest(uploadTarget, {
                method: "PUT",
                headers: { "Content-Length": String(stats.size), "Content-Type": "application/gzip" }
              }, stream).then(upRes => {
                if (upRes.ok) {
                  socket.emit("agent_log", "[Agent] Upload successful.");
                  return upRes.data;
                }
                socket.emit("agent_log", "[Agent] Upload failed with status " + upRes.status + ". Retrying...");
                console.log("Upload failed with status " + upRes.status + ". Retrying...");
                return new Promise(r => setTimeout(r, 2000)).then(tryUpload);
              }).catch(e => {
                socket.emit("agent_log", "[Agent] Upload error: " + e.message + ". Retrying...");
                console.log("Upload error: " + e.message + ". Retrying...");
                return new Promise(r => setTimeout(r, 2000)).then(tryUpload);
              });
            }
            return tryUpload();
          }

          return uploadWithRetry(uploadUrl, finalBackupFile).then(uploadResult => {
            socket.emit("agent_log", "[Agent] Backup uploaded successfully.");
            postStatus("backup_uploaded", "Backup uploaded successfully.");
            socket.emit("agent_log", "[Agent] Triggering EC2 termination...");

            return httpRequest(BACKEND_URL + "/api/agent/" + SERVER_ID + "/backup", {
              method: "POST",
              headers: { "Content-Type": "application/json" }
            }, JSON.stringify({
              pixxoFileId: uploadResult.fileId || "",
              url: uploadResult.url || "",
              size: backupSize,
              compression: compression,
            }));
          });
        })
        .then(() => {
          socket.emit("agent_log", "[Agent] Server is terminating. Goodbye!");
          postStatus("terminated", "Server terminated.");
          // Do NOT exit(0), otherwise PM2 instantly restarts us before AWS pulls the plug!
          setInterval(() => {}, 60000);
        })
        .catch(err => {
          socket.emit("agent_log", "[Agent] Backup failed: " + err.message);
          console.error("[Agent] Backup failed:", err);
          process.exit(1);
        });
    }

    // Wait 3 seconds for save-all flush before checking exit
    setTimeout(checkExitAndBackup, 3000);
  }, 2000); // Wait 2 seconds after save-all flush and save-off
}

socket.on("request_status", (data) => {
  if (data && data.status === "stopping") {
    backupAndTerminate();
  }
});

socket.on("trigger_manual_backup", () => {
  console.log("[Agent] Received manual backup command.");
  socket.emit("agent_log", "[Agent] Manual backup requested. Flushing and suspending saves...");
  
  if (mcProcess && mcProcess.stdin && mcProcess.exitCode === null) {
    mcProcess.stdin.write("save-all flush\\n");
    mcProcess.stdin.write("save-off\\n");
    
    // Wait for the flush to complete before syncing
    setTimeout(() => {
      socket.emit("agent_log", "[Agent] Syncing mutable data for manual backup...");

      try {
        execSync("mkdir -p /home/ubuntu/server-data");
        execSync("cd /home/ubuntu/server && cp -a world* /home/ubuntu/server-data/ 2>/dev/null || true");
        execSync("cd /home/ubuntu/server && cp -a config /home/ubuntu/server-data/ 2>/dev/null || true");
        const configFiles = ["server.properties", "ops.json", "whitelist.json", "banned-players.json", "banned-ips.json", "usercache.json"];
        for (const f of configFiles) {
          execSync("cd /home/ubuntu/server && cp -a " + f + " /home/ubuntu/server-data/ 2>/dev/null || true");
        }
        execSync("mkdir -p /home/ubuntu/server-data/plugins");
        execSync("cd /home/ubuntu/server/plugins && for d in */; do if [ -d \\"$d\\" ]; then mkdir -p \\"/home/ubuntu/server-data/plugins/$d\\" && cp -a \\"$d\\"* \\"/home/ubuntu/server-data/plugins/$d\\" 2>/dev/null || true; fi; done 2>/dev/null || true");
        execSync("cd /home/ubuntu/server/plugins && cp -a *.yml *.json *.db /home/ubuntu/server-data/plugins/ 2>/dev/null || true");
      } catch (e) {
        socket.emit("agent_log", "[Agent] Warning during data sync: " + e.message);
      }

      let compression = "gzip";
      let tarFlags = "-czf";
      let backupExt = ".tar.gz";
      try {
        compression = fs.readFileSync("/home/ubuntu/.backup_compression", "utf-8").trim();
      } catch (e) { /* default to gzip */ }

      if (compression === "zstd") {
        tarFlags = "--zstd -cf";
        backupExt = ".tar.zst";
      }

      const backupFile = "/home/ubuntu/backup" + backupExt;

      socket.emit("agent_log", "[Agent] Compressing mutable data with " + compression + "...");
      try {
        execSync("cd /home/ubuntu/server-data && tar " + tarFlags + " " + backupFile + " .");
      } catch (e) {
        socket.emit("agent_log", "[Agent] Error during tar: " + e.message);
        if (compression === "zstd") {
          try {
            execSync("cd /home/ubuntu/server-data && tar -czf /home/ubuntu/backup.tar.gz .");
            compression = "gzip";
          } catch (e2) {
            socket.emit("agent_log", "[Agent] Gzip fallback also failed: " + e2.message);
            mcProcess.stdin.write("save-on\\n");
            return;
          }
        } else {
          mcProcess.stdin.write("save-on\\n");
          return;
        }
      }

      const finalBackupFile = compression === "zstd" ? "/home/ubuntu/backup.tar.zst" : "/home/ubuntu/backup.tar.gz";
      let backupSize = 0;
      try { backupSize = fs.statSync(finalBackupFile).size; } catch (e) { /* */ }

      socket.emit("agent_log", "[Agent] Manual backup size: " + Math.round(backupSize / 1024 / 1024) + " MB");
      
      httpRequest(BACKEND_URL + "/api/agent/" + SERVER_ID + "/backup/upload-url", { method: "GET" })
        .then(res => {
          if (!res.ok || !res.data.success || !res.data.data.uploadUrl) throw new Error("Failed to get upload URL");
          
          socket.emit("agent_log", "[Agent] Uploading manual backup to cloud storage...");
          const uploadUrl = res.data.data.uploadUrl;
          
          function uploadWithRetry(uploadTarget, filePath, retries) {
            retries = retries || 3;
            if (!fs.existsSync(filePath)) return Promise.reject(new Error("Backup file not found"));
            const stats = fs.statSync(filePath);
            let attempt = 0;
            
            function tryUpload() {
              if (attempt >= retries) return Promise.reject(new Error("Upload failed after retries"));
              attempt++;
              const stream = fs.createReadStream(filePath);
              return httpRequest(uploadTarget, {
                method: "PUT",
                headers: { "Content-Length": String(stats.size), "Content-Type": "application/gzip" }
              }, stream).then(upRes => {
                if (upRes.ok) {
                  socket.emit("agent_log", "[Agent] Upload successful.");
                  return upRes.data;
                }
                socket.emit("agent_log", "[Agent] Upload failed with status " + upRes.status + ". Retrying...");
                return new Promise(r => setTimeout(r, 2000)).then(tryUpload);
              }).catch(e => {
                socket.emit("agent_log", "[Agent] Upload error: " + e.message + ". Retrying...");
                return new Promise(r => setTimeout(r, 2000)).then(tryUpload);
              });
            }
            return tryUpload();
          }

          return uploadWithRetry(uploadUrl, finalBackupFile).then(uploadResult => {
            socket.emit("agent_log", "[Agent] Manual backup uploaded successfully.");
            return httpRequest(BACKEND_URL + "/api/agent/" + SERVER_ID + "/backup?manual=true", {
              method: "POST",
              headers: { "Content-Type": "application/json" }
            }, JSON.stringify({
              pixxoFileId: uploadResult.fileId || "",
              url: uploadResult.url || "",
              size: backupSize,
              compression: compression,
            }));
          });
        })
        .then(() => {
          socket.emit("agent_log", "[Agent] Resuming world saving.");
          mcProcess.stdin.write("save-on\\n");
        })
        .catch(err => {
          socket.emit("agent_log", "[Agent] Manual backup failed: " + err.message);
          mcProcess.stdin.write("save-on\\n");
        });
    }, 3000); // Wait 3 seconds for save-all flush to complete
  }
});

socket.on("trigger_manual_restore", () => {
  console.log("[Agent] Received manual restore command. Killing MC process...");
  socket.emit("agent_log", "[Agent] Manual restore requested. Terminating current instance to load latest backup...");
  if (mcProcess && mcProcess.exitCode === null) {
    // Kill the process forcefully so the normal exit handler doesn't trigger a backup
    mcProcess.kill('SIGKILL');
  }
  // Let PM2 automatically restart the script which will download the backup fresh.
  setTimeout(() => {
    process.exit(0);
  }, 1000);
});

function scanPhysicalFiles() {
  try {
    const modsDir = "/home/ubuntu/server/mods";
    const pluginsDir = "/home/ubuntu/server/plugins";
    const rpDir = "/home/ubuntu/server/resourcepacks";
    
    const mods = fs.existsSync(modsDir) ? fs.readdirSync(modsDir).filter(f => f.endsWith(".jar")) : [];
    const plugins = fs.existsSync(pluginsDir) ? fs.readdirSync(pluginsDir).filter(f => f.endsWith(".jar")) : [];
    const resourcePacks = fs.existsSync(rpDir) ? fs.readdirSync(rpDir).filter(f => f.endsWith(".zip")) : [];
    
    socket.emit("physical_files", { mods, plugins, resourcePacks });
  } catch (e) {
    console.error("[Agent] Failed to scan physical files:", e.message);
  }
}

socket.on("restart_agent", () => {
  console.log("[Agent] Received restart command. Stopping MC process...");
  postStatus("stopping", "Restarting server engine...");
  if (mcProcess && mcProcess.stdin && mcProcess.exitCode === null) {
    mcProcess.stdin.write("stop\\n");
  }
  try {
    execSync('curl -s "' + BACKEND_URL + '/api/agent/' + SERVER_ID + '/script" -o /home/ubuntu/agent/agent.js || true');
  } catch (e) {
    // Suppress self-update fail
  }
  // Wait 8 seconds for graceful shutdown before letting PM2 reboot
  setTimeout(() => {
    console.log("[Agent] Exiting to let PM2 restart us.");
    process.exit(0);
  }, 8000);
});

socket.on("download_file", (data) => {
  if (data && data.url && data.filename && data.type) {
    console.log("[Agent] Downloading file via push:", data.filename);
    socket.emit("agent_log", "[Agent] Downloading " + data.type + ": " + data.filename);
    const dir = data.type === "mod" ? "/home/ubuntu/server-runtime/mods" : data.type === "plugin" ? "/home/ubuntu/server-runtime/plugins" : "/home/ubuntu/server-runtime/resourcepacks";
    const targetDir = data.type === "mod" ? "/home/ubuntu/server/mods" : data.type === "plugin" ? "/home/ubuntu/server/plugins" : "/home/ubuntu/server/resourcepacks";
    
    execSync('mkdir -p "' + dir + '" "' + targetDir + '"');
    const filePath = dir + "/" + data.filename;
    const targetPath = targetDir + "/" + data.filename;
    
    // Download to runtime cache, copy to working dir
    execSync('wget -qO "' + filePath + '" "' + data.url + '" && cp -a "' + filePath + '" "' + targetPath + '" || true');
    
    scanPhysicalFiles();
  }
});

socket.on("delete_file", (data) => {
  if (data && data.filename && data.type) {
    console.log("[Agent] Deleting file via push:", data.filename);
    socket.emit("agent_log", "[Agent] Deleting " + data.type + ": " + data.filename);
    const dir = data.type === "mod" ? "/home/ubuntu/server-runtime/mods" : data.type === "plugin" ? "/home/ubuntu/server-runtime/plugins" : "/home/ubuntu/server-runtime/resourcepacks";
    const targetDir = data.type === "mod" ? "/home/ubuntu/server/mods" : data.type === "plugin" ? "/home/ubuntu/server/plugins" : "/home/ubuntu/server/resourcepacks";
    
    execSync('rm -f "' + dir + '/' + data.filename + '" "' + targetDir + '/' + data.filename + '" || true');
    scanPhysicalFiles();
  }
});

socket.on("connect", () => {
  scanPhysicalFiles();
});

function syncAndStart() {
  console.log("[Agent] Syncing mods, plugins, and resource packs from manifest...");
  postStatus("resolving_modules", "Syncing server files...");
  
  httpRequest(BACKEND_URL + "/api/agent/" + SERVER_ID + "/manifest", { method: "GET" })
    .then(res => {
      if (!res.ok) throw new Error("Failed to fetch manifest: " + res.status);
      const manifest = res.data;
      
      // Ensure runtime directories exist
      execSync("mkdir -p /home/ubuntu/server-runtime/mods /home/ubuntu/server-runtime/plugins /home/ubuntu/server-runtime/resourcepacks");
      execSync("mkdir -p /home/ubuntu/server/mods /home/ubuntu/server/plugins /home/ubuntu/server/resourcepacks");
      
      // Download mods
      const mods = manifest.mods || [];
      for (const mod of mods) {
        if (mod.url && mod.name) {
          const filePath = "/home/ubuntu/server-runtime/mods/" + mod.name;
          if (!fs.existsSync(filePath)) {
            console.log("[Agent] Downloading mod:", mod.name);
            socket.emit("agent_log", "[Agent] Downloading mod: " + mod.name);
            execSync('wget -qO "' + filePath + '" "' + mod.url + '" || true');
          }
        }
      }
      
      // Download plugins
      const plugins = manifest.plugins || [];
      for (const plugin of plugins) {
        if (plugin.url && plugin.name) {
          const filePath = "/home/ubuntu/server-runtime/plugins/" + plugin.name;
          if (!fs.existsSync(filePath)) {
            console.log("[Agent] Downloading plugin:", plugin.name);
            socket.emit("agent_log", "[Agent] Downloading plugin: " + plugin.name);
            execSync('wget -qO "' + filePath + '" "' + plugin.url + '" || true');
          }
        }
      }
      
      // Download resource packs
      const resourcePacks = manifest.resourcePacks || [];
      for (const rp of resourcePacks) {
        if (rp.url && rp.name) {
          const safeName = rp.name.replace(/[^a-zA-Z0-9.-]/g, "_") + ".zip";
          const filePath = "/home/ubuntu/server-runtime/resourcepacks/" + safeName;
          if (!fs.existsSync(filePath)) {
            console.log("[Agent] Downloading resource pack:", safeName);
            socket.emit("agent_log", "[Agent] Downloading resource pack: " + safeName);
            execSync('wget -qO "' + filePath + '" "' + rp.url + '" || true');
          }
        }
      }
      
      // Clean up deleted/untracked files from runtime and working directories
      const manifestModNames = new Set(mods.map(m => m.name));
      if (fs.existsSync("/home/ubuntu/server-runtime/mods")) {
        fs.readdirSync("/home/ubuntu/server-runtime/mods").forEach(f => {
          if (!manifestModNames.has(f)) {
            console.log("[Agent] Deleting untracked runtime mod:", f);
            try { fs.unlinkSync("/home/ubuntu/server-runtime/mods/" + f); } catch (e) {}
          }
        });
      }
      if (fs.existsSync("/home/ubuntu/server/mods")) {
        fs.readdirSync("/home/ubuntu/server/mods").forEach(f => {
          if (f.endsWith(".jar") && !manifestModNames.has(f)) {
            console.log("[Agent] Deleting untracked working mod:", f);
            try { fs.unlinkSync("/home/ubuntu/server/mods/" + f); } catch (e) {}
          }
        });
      }

      const manifestPluginNames = new Set(plugins.map(p => p.name));
      if (fs.existsSync("/home/ubuntu/server-runtime/plugins")) {
        fs.readdirSync("/home/ubuntu/server-runtime/plugins").forEach(f => {
          if (!manifestPluginNames.has(f)) {
            console.log("[Agent] Deleting untracked runtime plugin:", f);
            try { fs.unlinkSync("/home/ubuntu/server-runtime/plugins/" + f); } catch (e) {}
          }
        });
      }
      if (fs.existsSync("/home/ubuntu/server/plugins")) {
        fs.readdirSync("/home/ubuntu/server/plugins").forEach(f => {
          if (f.endsWith(".jar") && !manifestPluginNames.has(f)) {
            console.log("[Agent] Deleting untracked working plugin:", f);
            try { fs.unlinkSync("/home/ubuntu/server/plugins/" + f); } catch (e) {}
          }
        });
      }

      const manifestRpNames = new Set(resourcePacks.map(rp => rp.name.replace(/[^a-zA-Z0-9.-]/g, "_") + ".zip"));
      if (fs.existsSync("/home/ubuntu/server-runtime/resourcepacks")) {
        fs.readdirSync("/home/ubuntu/server-runtime/resourcepacks").forEach(f => {
          if (!manifestRpNames.has(f)) {
            console.log("[Agent] Deleting untracked runtime resourcepack:", f);
            try { fs.unlinkSync("/home/ubuntu/server-runtime/resourcepacks/" + f); } catch (e) {}
          }
        });
      }
      if (fs.existsSync("/home/ubuntu/server/resourcepacks")) {
        fs.readdirSync("/home/ubuntu/server/resourcepacks").forEach(f => {
          if (f.endsWith(".zip") && !manifestRpNames.has(f)) {
            console.log("[Agent] Deleting untracked working resourcepack:", f);
            try { fs.unlinkSync("/home/ubuntu/server/resourcepacks/" + f); } catch (e) {}
          }
        });
      }

      // Sync runtime files into working /server directory
      console.log("[Agent] Merging downloaded files into working directory...");
      execSync("cp -a /home/ubuntu/server-runtime/mods/* /home/ubuntu/server/mods/ 2>/dev/null || true");
      execSync("cp -a /home/ubuntu/server-runtime/plugins/* /home/ubuntu/server/plugins/ 2>/dev/null || true");
      execSync("cp -a /home/ubuntu/server-runtime/resourcepacks/* /home/ubuntu/server/resourcepacks/ 2>/dev/null || true");
      
      // Write resource pack to server.properties if a required one exists
      const requiredPack = resourcePacks.find(p => p.required && p.url);
      if (requiredPack) {
        console.log("[Agent] Setting required resource pack in server.properties...");
        try {
          let props = "";
          const propsPath = "/home/ubuntu/server/server.properties";
          if (fs.existsSync(propsPath)) {
            props = fs.readFileSync(propsPath, "utf-8");
          }
          props = props.split("\\n").filter(line => !line.startsWith("resource-pack")).join("\\n");
          props += "\\nresource-pack=" + requiredPack.url;
          if (requiredPack.sha1) {
            props += "\\nresource-pack-sha1=" + requiredPack.sha1;
          }
          fs.writeFileSync(propsPath, props, "utf-8");
        } catch (propsErr) {
          console.error("[Agent] Failed to write resource pack to server.properties:", propsErr);
        }
      }

      startMinecraft();
      scanPhysicalFiles();
    })
    .catch(err => {
      console.error("[Agent] Sync failed, starting Minecraft anyway:", err.message);
      socket.emit("agent_log", "[Agent] Warning: Sync failed: " + err.message);
      startMinecraft();
    });
}

syncAndStart();
`;

  res.type('application/javascript').send(agentScript);
});

// 3.1 Get Pixxo Presigned Upload URL
router.get('/:serverId/backup/upload-url', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const server = await ServerModel.findOne({ 'manifest.id': serverId });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }
    const newBackupId = `backup_${serverId}_${Date.now()}.tar.gz`;
    const backendUrl = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
    const uploadUrl = `${backendUrl}/api/agent/${serverId}/backup/upload?id=${newBackupId}`;
    res.json({ success: true, data: { uploadUrl, backupId: newBackupId } });
  } catch (err) {
    next(err);
  }
});

// 3.2 Handle actual upload from agent to backend, then relay to Pixxo
router.put('/:serverId/backup/upload', (req: Request, res: Response, next) => {
  const { serverId } = req.params;
  const backupId = req.query.id as string;
  if (!backupId) {return res.status(400).json({ error: 'Missing backup ID' });}
  
  const tmpPath = path.join(os.tmpdir(), backupId);
  const writeStream = fs.createWriteStream(tmpPath);
  
  req.pipe(writeStream);
  
  writeStream.on('finish', async () => {
    try {
      const pixxo = getPixxo();
      const result = await pixxo.upload({
        file: tmpPath,
        fileName: backupId,
        folder: '/sherycraft/backups'
      });
      if (fs.existsSync(tmpPath)) {fs.unlinkSync(tmpPath);}
      res.json({ success: true, url: result.url, fileId: result.fileId });
    } catch (err) {
      console.error(`[Agent Route] Pixxo upload failed for ${serverId}:`, err);
      if (fs.existsSync(tmpPath)) {fs.unlinkSync(tmpPath);}
      res.status(500).json({ error: 'Pixxo upload failed' });
    }
  });

  writeStream.on('error', (err) => {
    if (fs.existsSync(tmpPath)) {fs.unlinkSync(tmpPath);}
    next(err);
  });
});

// 3. EC2 Shutdown: Post new backup data and trigger termination
router.post('/:serverId/backup', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const { pixxoFileId, url, size, compression, backupId: legacyBackupId } = req.body;

    const server = await ServerModel.findOne({ 'manifest.id': serverId });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    // Build structured backup object (new format) or fall back to legacy
    if (pixxoFileId || url) {
      const newBackup = {
        id: `backup_${serverId}_${Date.now()}`,
        pixxoFileId: pixxoFileId || '',
        url: url || '',
        size: size || 0,
        compression: (compression as 'zstd' | 'gzip') || 'gzip',
        createdAt: new Date().toISOString(),
      };

      // Rotate backup history
      const { backup, backupHistory } = rotateBackupHistory(
        server.backupHistory || [],
        newBackup
      );

      server.backup = backup;
      server.backupHistory = backupHistory;
      // Also set legacy field for backward compat
      server.backupId = newBackup.pixxoFileId || newBackup.id;
    } else if (legacyBackupId) {
      // Legacy agent — just store the string
      server.backupId = legacyBackupId;
    }

    if (req.query.manual !== 'true') {
      server.status = 'stopped';
    }
    await server.save();

    if (req.query.manual !== 'true') {
      await setServerState(serverId, 'stopped');
      emitServerStatus(serverId, 'stopped');

      // Terminate the EC2 instance now that data is safe in Pixxo
      if (server.ec2InstanceId) {
        console.log(`[Agent] Terminating EC2 instance ${server.ec2InstanceId} for server ${serverId}...`);
        await terminateServer(server.ec2InstanceId);
        server.ec2InstanceId = null;
        await server.save();
      }
    } else {
      console.log(`[Agent] Manual backup for ${serverId} complete. Skipping termination.`);
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// 3.5 EC2 Running: Mark server as running
router.post('/:serverId/running', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const server = await ServerModel.findOne({ 'manifest.id': serverId });
    if (!server) {
      return res.status(404).json({ error: 'Server not found' });
    }

    if (server.status !== 'running') {
      server.status = 'running';
      await server.save();
      await setServerState(serverId, 'running');
      emitServerStatus(serverId, 'running');
      console.log(`[Agent] Server ${serverId} is now RUNNING!`);
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// 4. EC2 Console Logs
router.post('/:serverId/console', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const { line } = req.body;
    if (line) {
      emitConsoleLog(serverId, line);
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// 5. EC2 Poll Commands
router.get('/:serverId/commands', async (req: Request, res: Response, next) => {
  try {
    const { serverId } = req.params;
    const redis = getRedis();
    
    // Pop all pending commands
    const commands: string[] = [];
    let hasMore = true;
    while (hasMore) {
      const cmd = await redis.lpop(`server:${serverId}:commands`);
      if (!cmd) {
        hasMore = false;
      } else {
        commands.push(cmd);
      }
    }

    res.json({ success: true, data: { commands } });
  } catch (err) {
    next(err);
  }
});

// GET /api/agent/resolve-module
// Dynamically resolves a module link at download-time for EC2 agents
router.get('/resolve-module', async (req: Request, res: Response, next) => {
  try {
    const { name, type, mcVersion, platform } = req.query;
    if (!name || !type || !mcVersion || !platform) {
      return res.status(400).json({ success: false, message: 'Missing required query parameters: name, type, mcVersion, platform' });
    }
    
    const resolved = await getLink(
      name as string, 
      type as 'mod' | 'plugin', 
      mcVersion as string, 
      platform as string
    );
    
    res.json({ success: true, data: resolved });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
