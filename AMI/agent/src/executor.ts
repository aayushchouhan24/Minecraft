// @ts-ignore
import pm2 from 'pm2';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { config } from './config.js';
import { sendLogs, sendStageUpdate } from './ws.js';

let isPm2Connected = false;
let playerCount = 0;
let currentTps = 20.0;
let serverStartTime: number | null = null;
let idleTimeSeconds = 0;
let watchdogInterval: NodeJS.Timeout | null = null;
let shutdownReason: 'manual' | 'idle' | 'force' | null = null;
let pm2Bus: any = null;
let activeResolve: ((val: any) => void) | null = null;

export function getPlayerCount(): number {
  return playerCount;
}

export function getTps(): number {
  return currentTps;
}

export function getServerStartTime(): number | null {
  return serverStartTime;
}

export function getIdleTimeSeconds(): number {
  return idleTimeSeconds;
}

function ensurePm2Connected(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (isPm2Connected) {
      resolve();
      return;
    }
    pm2.connect((err: any) => {
      if (err) reject(err);
      else {
        isPm2Connected = true;
        resolve();
      }
    });
  });
}

function resolveJavaPath(gameVersion?: string): string {
  if (process.platform !== 'linux') return 'java';
  if (!gameVersion) return '/opt/java/21/bin/java';
  
  const parts = gameVersion.split('.');
  const minor = parseInt(parts[1] || '0', 10);
  const patch = parseInt(parts[2] || '0', 10);

  if (minor <= 16) return '/opt/java/8/bin/java';
  
  if (minor >= 17 && minor <= 20) {
    if (minor === 20 && patch >= 5) return '/opt/java/21/bin/java';
    return '/opt/java/17/bin/java';
  }
  
  if (minor >= 21 && minor < 26) {
    return '/opt/java/21/bin/java';
  }
  
  if (minor >= 26) {
    return '/opt/java/25/bin/java';
  }
  
  return '/opt/java/21/bin/java';
}

export async function runInstaller(installerName: string, gameVersion?: string): Promise<void> {
  sendStageUpdate('installing_runtime');
  const installerPath = path.join(config.WORKSPACE_DIR, installerName);

  // Idempotency: skip if already installed
  const markerPath = path.join(config.WORKSPACE_DIR, '.runtime-installed');
  if (fs.existsSync(markerPath)) {
    const marker = JSON.parse(fs.readFileSync(markerPath, 'utf-8'));
    if (marker.installerName === installerName) {
      sendLogs([`[Executor] Runtime already installed (${installerName}). Skipping.`]);
      return;
    }
  }

  if (!fs.existsSync(installerPath)) {
    throw new Error(`[Executor] Installer not found: ${installerPath}`);
  }

  return new Promise((resolve, reject) => {
    sendLogs([`[Executor] Running installer: ${installerName}...`]);
    const javaPath = resolveJavaPath(gameVersion);

    // Detect installer type for correct arguments
    const isFabric = installerName.toLowerCase().includes('fabric');
    const args = isFabric
      ? ['-jar', installerPath, 'server', '-mcversion', gameVersion || '1.21.1', '-downloadMinecraft']
      : ['-jar', installerPath, '--installServer'];

    const proc = spawn(javaPath, args, { cwd: config.WORKSPACE_DIR });

    proc.stdout.on('data', (data) => {
      const lines = data.toString().split('\n').filter((l: string) => l.trim().length > 0);
      sendLogs(lines);
    });

    proc.stderr.on('data', (data) => {
      const lines = data.toString().split('\n').filter((l: string) => l.trim().length > 0);
      sendLogs(lines);
    });

    proc.on('close', (code) => {
      if (code === 0) {
        // Write idempotency marker
        fs.writeFileSync(markerPath, JSON.stringify({ installerName, gameVersion, installedAt: new Date().toISOString() }));
        sendLogs([`[Executor] Installer finished successfully.`]);
        resolve();
      } else {
        reject(new Error(`Installer exited with code ${code}`));
      }
    });
  });
}

function startIdleWatchdog() {
  if (watchdogInterval) clearInterval(watchdogInterval);
  watchdogInterval = setInterval(() => {
    if (playerCount === 0) {
      idleTimeSeconds += 10;
    } else {
      idleTimeSeconds = 0;
    }
    
    if (idleTimeSeconds >= 600) {
      if (shutdownReason === null) {
        sendLogs(['[Executor] Idle timeout reached. Stopping server.']);
        stopServer(false, 'idle');
      }
    }
  }, 10000);
}

export function startServer(manifest: any): Promise<{ code: number | null; graceful: boolean; reason: 'manual' | 'idle' | 'force' | 'crash' }> {
  return new Promise(async (resolve, reject) => {
    try {
      sendStageUpdate('launching_server');
      shutdownReason = null;
      serverStartTime = null;
      idleTimeSeconds = 0;
      activeResolve = resolve;
      playerCount = 0;

      await ensurePm2Connected();

      // Delete existing PM2 process if any
      await new Promise<void>((res) => {
        pm2.delete('sherycraft-minecraft', () => {
          res();
        });
      });

      let serverJarName = '';
      if (manifest.runtimeUrls) {
        const serverDef = manifest.runtimeUrls.find((r: any) => r.type === 'server');
        if (serverDef) {
          serverJarName = serverDef.name;
        }
      }

      if (!serverJarName) {
        const files = fs.readdirSync(config.WORKSPACE_DIR);
        const possibleJars = files.filter(f => f.endsWith('.jar') && !f.includes('installer'));
        const preferred = possibleJars.find(f => f.includes('paper') || f.includes('arclight') || f.includes('server') || f.includes('forge'));
        if (preferred) serverJarName = preferred;
      }

      let args: string[] = [];
      if (serverJarName) {
        args = [...(manifest.flags || []), '-jar', serverJarName, 'nogui'];
      } else {
        const libs = path.join(config.WORKSPACE_DIR, 'libraries');
        if (fs.existsSync(libs)) {
          const findArgsTxt = (dir: string): string | null => {
            const files = fs.readdirSync(dir);
            for (const file of files) {
              const fullPath = path.join(dir, file);
              if (fs.statSync(fullPath).isDirectory()) {
                const res = findArgsTxt(fullPath);
                if (res) return res;
              } else if (file === 'unix_args.txt') {
                return fullPath;
              }
            }
            return null;
          }
          const argsFile = findArgsTxt(libs);
          if (argsFile) {
            const relativeArgsFile = path.relative(config.WORKSPACE_DIR, argsFile);
            args = [...(manifest.flags || []), `@${relativeArgsFile}`, 'nogui'];
          } else {
            return reject(new Error('Could not find server jar or unix_args.txt'));
          }
        } else {
          return reject(new Error('Could not find server jar or libraries folder'));
        }
      }

      const javaPath = resolveJavaPath(manifest.gameVersion);
      sendLogs([`[Executor] Starting server as PM2 process 'sherycraft-minecraft'...`]);
      sendLogs([`[Executor] Command: ${javaPath} ${args.join(' ')}`]);

      const handleLines = (lines: string[]) => {
        for (const line of lines) {
          if (line.includes('joined the game')) {
            playerCount++;
          } else if (line.includes('left the game')) {
            playerCount = Math.max(0, playerCount - 1);
          } else if (line.includes('TPS from last 1m')) {
            const match = line.match(/1m, 5m, 15m:\s*([0-9.]+)/);
            if (match) currentTps = parseFloat(match[1]);
          } else if (line.includes('TPS:')) {
            const match = line.match(/TPS:\s*([0-9.]+)/);
            if (match) currentTps = parseFloat(match[1]);
          } else if (line.includes('Done (') || line.includes('For help, type "help"')) {
            if (!serverStartTime) {
              serverStartTime = Date.now();
              startIdleWatchdog();
              sendStageUpdate('server_online');
            }
          }
        }
        sendLogs(lines);
      };

      const handleExit = () => {
        if (!activeResolve) return;
        if (watchdogInterval) clearInterval(watchdogInterval);
        watchdogInterval = null;
        serverStartTime = null;
        idleTimeSeconds = 0;
        const reason = shutdownReason || 'crash';
        if (reason === 'crash') {
          sendStageUpdate('server_crashed');
        } else if (reason === 'idle') {
          sendStageUpdate('server_idle_shutdown');
        } else {
          sendStageUpdate('server_stopped');
        }
        const resolveFn = activeResolve;
        activeResolve = null;
        resolveFn({
          code: 0,
          graceful: reason === 'manual' || reason === 'idle',
          reason
        });
      };

      // Set up log bus before starting the PM2 process
      if (!pm2Bus) {
        pm2.launchBus((err: any, bus: any) => {
          if (err) {
            console.error('[Executor] Failed to launch PM2 bus:', err.message);
            return;
          }
          pm2Bus = bus;
          bus.on('log:out', (log: any) => {
            if (log.process.name === 'sherycraft-minecraft') {
              const lines = log.data.toString().split('\n').filter((l: string) => l.trim().length > 0);
              handleLines(lines);
            }
          });
          bus.on('log:err', (log: any) => {
            if (log.process.name === 'sherycraft-minecraft') {
              const lines = log.data.toString().split('\n').filter((l: string) => l.trim().length > 0);
              sendLogs(lines);
            }
          });
          bus.on('process:event', (data: any) => {
            if (data.process.name === 'sherycraft-minecraft' && data.event === 'exit') {
              sendLogs([`[Executor] PM2 process 'sherycraft-minecraft' exited.`]);
              handleExit();
            }
          });
        });
      }

      // Write a tiny Node.js wrapper so we can receive PM2 IPC messages and pipe them to Java stdin
      const wrapperScript = path.join(config.WORKSPACE_DIR, 'mc-wrapper.js');
      fs.writeFileSync(wrapperScript, `
const { spawn } = require('child_process');
const exe = process.env.MC_EXE;
const args = JSON.parse(process.env.MC_ARGS);

const child = spawn(exe, args, {
  cwd: process.cwd(),
  stdio: ['pipe', 'inherit', 'inherit']
});

process.on('message', (msg) => {
  if (msg && msg.type === 'process:msg' && msg.data && msg.data.type === 'input') {
    if (child.stdin) {
      child.stdin.write(msg.data.data);
    }
  }
});

process.on('SIGINT', () => {
  if (child.stdin) child.stdin.write('stop\\n');
});

child.on('close', (code) => {
  process.exit(code || 0);
});
      `);

      // Start server as PM2 process via wrapper
      pm2.start({
        name: 'sherycraft-minecraft',
        script: wrapperScript,
        env: {
          MC_EXE: javaPath,
          MC_ARGS: JSON.stringify(args)
        },
        cwd: config.WORKSPACE_DIR,
        autorestart: false,
        exec_mode: 'fork'
      } as any, (err: any) => {
        if (err) {
          activeResolve = null;
          reject(err);
        }
      });

    } catch (err) {
      activeResolve = null;
      reject(err);
    }
  });
}

export function stopServer(force = false, reason: 'manual' | 'idle' | 'force' = force ? 'force' : 'manual') {
  shutdownReason = reason;
  if (force) {
    pm2.delete('sherycraft-minecraft', (err: any) => {
      if (err) console.error('[Executor] Failed to delete PM2 process:', err.message);
    });
  } else {
    writeToConsole('stop');
  }
}

export function writeToConsole(command: string) {
  pm2.describe('sherycraft-minecraft', (descErr: any, proc: any[]) => {
    if (descErr || !proc || proc.length === 0) {
      console.error('[Executor] Failed to write to console: Process not found.');
      return;
    }
    const pmId = proc[0].pm_id;
    (pm2 as any).sendDataToProcessId(pmId, {
      type: 'process:msg',
      data: {
        type: 'input',
        data: `${command}\n`
      },
      topic: 'minecraft-console'
    }, (err: any) => {
      if (err) {
        console.error('[Executor] Failed to write to console:', err.message);
      }
    });
  });
}
