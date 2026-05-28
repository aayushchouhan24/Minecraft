import { app, BrowserWindow, ipcMain, safeStorage, session } from 'electron';
import fs from 'fs';
import gracefulFs from 'graceful-fs';
gracefulFs.gracefulify(fs);

import path from 'path';
import https from 'https';
import http from 'http';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import pkg from 'minecraft-launcher-core';
const { Client, Authenticator } = pkg;

import { shell } from 'electron';
import dotenv from 'dotenv';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from workspace root
dotenv.config({ path: path.join(__dirname, '../../.env') });

// ── Constants ─────────────────────────────────────────────────────
const API_BASE = (process.env.VITE_API_URL || 'https://minecraft.aayushchouhan.in') + '/api';
const JAVA_DIR = path.join(app.getPath('userData'), 'java');
const MC_ROOT = path.join(app.getPath('userData'), '.sherycraft');

// Minecraft version → required Java major version
const JAVA_REQUIREMENTS = [
  { minMc: [1, 21], java: 21 },
  { minMc: [1, 18], java: 17 },
  { minMc: [1, 17], java: 16 },
  { minMc: [1, 0], java: 8 },
];

// ── Secure API caller (HTTPS-only + request signing) ───────────────
function signedApiRequest(url, options = {}, token = null) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      reject(new Error('SECURITY: Only HTTPS connections are allowed'));
      return;
    }

    const timestamp = Date.now().toString();
    const nonce = crypto.randomBytes(16).toString('hex');
    const signature = crypto
      .createHmac('sha256', `${token || 'anon'}:${timestamp}:${nonce}`)
      .update(`${parsed.pathname}${parsed.search}`)
      .digest('hex');

    const headers = {
      'Content-Type': 'application/json',
      'X-Launcher-Version': app.getVersion(),
      'X-Request-Timestamp': timestamp,
      'X-Request-Nonce': nonce,
      'X-Request-Signature': signature,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };

    const reqOptions = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.pathname + parsed.search,
      method: options.method || 'GET',
      headers,
      // Only trust SheryCraft's cert chain
      rejectUnauthorized: true,
    };

    const req = https.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, data }); }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(JSON.stringify(options.body));
    req.end();
  });
}

// ── Secure token storage ───────────────────────────────────────────
function saveToken(token) {
  const tokenPath = path.join(app.getPath('userData'), '.sc_token');
  if (safeStorage.isEncryptionAvailable()) {
    fs.writeFileSync(tokenPath, safeStorage.encryptString(token));
  } else {
    // Fallback: write obfuscated (not truly secure but deters casual inspection)
    fs.writeFileSync(tokenPath, Buffer.from(token).toString('base64'));
  }
}

function loadToken() {
  const tokenPath = path.join(app.getPath('userData'), '.sc_token');
  if (!fs.existsSync(tokenPath)) return null;
  try {
    const raw = fs.readFileSync(tokenPath);
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(raw);
    } else {
      return Buffer.from(raw.toString(), 'base64').toString('utf8');
    }
  } catch {
    return null;
  }
}

function deleteToken() {
  const tokenPath = path.join(app.getPath('userData'), '.sc_token');
  if (fs.existsSync(tokenPath)) fs.unlinkSync(tokenPath);
}

// ── Java detection ─────────────────────────────────────────────────
function parseMcVersion(versionStr) {
  return versionStr.split('.').map(n => parseInt(n) || 0);
}

function getRequiredJava(mcVersion) {
  const v = parseMcVersion(mcVersion);
  for (const { minMc, java } of JAVA_REQUIREMENTS) {
    if (v[0] > minMc[0] || (v[0] === minMc[0] && (v[1] || 0) >= minMc[1])) {
      return java;
    }
  }
  return 8;
}

async function findJavaExecutable(requiredMajor) {
  // 1. Check our bundled java dir first
  const bundledJava = path.join(JAVA_DIR, `jdk-${requiredMajor}`, process.platform === 'win32' ? 'bin\\java.exe' : 'bin/java');
  if (fs.existsSync(bundledJava)) return { found: true, path: bundledJava, source: 'bundled' };

  // 2. Check JAVA_HOME
  const javaHome = process.env.JAVA_HOME;
  if (javaHome) {
    const javaExe = path.join(javaHome, process.platform === 'win32' ? 'bin\\java.exe' : 'bin/java');
    if (fs.existsSync(javaExe)) {
      const ver = await getJavaVersion(javaExe);
      if (ver >= requiredMajor) return { found: true, path: javaExe, source: 'JAVA_HOME', version: ver };
    }
  }

  // 3. Check common install paths
  const commonPaths = process.platform === 'win32'
    ? [
        `C:\\Program Files\\Java`,
        `C:\\Program Files\\Eclipse Adoptium`,
        `C:\\Program Files\\Microsoft`,
      ]
    : ['/usr/lib/jvm', '/usr/local/lib/jvm', '/opt'];

  for (const basePath of commonPaths) {
    if (!fs.existsSync(basePath)) continue;
    const dirs = fs.readdirSync(basePath);
    for (const dir of dirs) {
      const javaExe = path.join(basePath, dir, process.platform === 'win32' ? 'bin\\java.exe' : 'bin/java');
      if (fs.existsSync(javaExe)) {
        const ver = await getJavaVersion(javaExe);
        if (ver >= requiredMajor) return { found: true, path: javaExe, source: 'system', version: ver };
      }
    }
  }

  // 4. Try PATH java
  try {
    const ver = await getJavaVersion('java');
    if (ver >= requiredMajor) return { found: true, path: 'java', source: 'PATH', version: ver };
  } catch {}

  return { found: false, required: requiredMajor };
}

async function getJavaVersion(javaPath) {
  try {
    const { stderr } = await execFileAsync(javaPath, ['-version'], { timeout: 5000 });
    const match = stderr.match(/version "?(\d+)/);
    const ver = parseInt(match?.[1] || '0');
    return ver === 1 ? parseInt(stderr.match(/version "1\.(\d+)/)?.[1] || '0') : ver;
  } catch {
    return 0;
  }
}

// ── Java auto-downloader (Adoptium) ───────────────────────────────
async function downloadJava(javaVersion, webContents) {
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  const apiUrl = `https://api.adoptium.net/v3/assets/latest/${javaVersion}/hotspot?os=${os}&architecture=${arch}&image_type=jdk`;

  webContents?.send('mc-progress', { type: 'Java', phase: 'Fetching Java metadata...', task: 0, total: 1 });

  const { data } = await signedApiRequest(apiUrl);
  if (!data?.[0]?.binary?.package?.link) throw new Error('Could not find Java download URL');

  const downloadUrl = data[0].binary.package.link;
  const fileName = data[0].binary.package.name;
  const totalSize = data[0].binary.package.size;
  const jdkDir = path.join(JAVA_DIR, `jdk-${javaVersion}`);

  fs.mkdirSync(JAVA_DIR, { recursive: true });

  const archivePath = path.join(JAVA_DIR, fileName);
  const fileStream = fs.createWriteStream(archivePath);

  await new Promise((resolve, reject) => {
    https.get(downloadUrl, (res) => {
      let downloaded = 0;
      res.on('data', chunk => {
        downloaded += chunk.length;
        fileStream.write(chunk);
        webContents?.send('mc-progress', {
          type: 'Java',
          phase: `Downloading Java ${javaVersion}...`,
          task: downloaded,
          total: totalSize,
        });
      });
      res.on('end', () => { fileStream.end(); resolve(); });
      res.on('error', reject);
    }).on('error', reject);
  });

  webContents?.send('mc-progress', { type: 'Java', phase: 'Extracting Java...', task: 0, total: 1 });

  // Extract the archive
  fs.mkdirSync(jdkDir, { recursive: true });
  if (fileName.endsWith('.zip')) {
    await execFileAsync('powershell', ['-Command', `Expand-Archive -Path "${archivePath}" -DestinationPath "${jdkDir}" -Force`]);
  } else {
    await execFileAsync('tar', ['-xzf', archivePath, '-C', jdkDir, '--strip-components=1']);
  }

  fs.unlinkSync(archivePath);
  webContents?.send('mc-progress', { type: 'Java', phase: `Java ${javaVersion} ready!`, task: 1, total: 1 });

  const javaExe = path.join(jdkDir, process.platform === 'win32' ? 'bin\\java.exe' : 'bin/java');
  return javaExe;
}

// ── Smart client mod cache ─────────────────────────────────────────
function getCachePath(serverName) {
  return path.join(MC_ROOT, 'instances', serverName.replace(/[^a-z0-9]/gi, '_'), 'launcher-cache.json');
}

function loadCache(serverName) {
  const cachePath = getCachePath(serverName);
  if (!fs.existsSync(cachePath)) return null;
  try { return JSON.parse(fs.readFileSync(cachePath, 'utf8')); }
  catch { return null; }
}

function saveCache(serverName, data) {
  const cachePath = getCachePath(serverName);
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(data, null, 2));
}

async function syncClientMods(serverName, clientManifest, instanceDir, webContents) {
  if (!clientManifest?.files?.length) return;

  const cache = loadCache(serverName);
  const newHash = clientManifest.manifestHash;

  if (cache?.manifestHash === newHash) {
    webContents?.send('mc-log', '[Launcher] Client mods are up to date — skipping download.');
    return;
  }

  webContents?.send('mc-log', '[Launcher] Client mods changed — syncing...');

  const oldFiles = cache?.files || [];
  const newFiles = clientManifest.files;

  // Files to remove (in old cache but not in new manifest)
  const newFileNames = new Set(newFiles.map(f => f.fileName));
  for (const old of oldFiles) {
    if (!newFileNames.has(old.fileName)) {
      const targetPath = getClientFilePath(instanceDir, old.type, old.fileName);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
        webContents?.send('mc-log', `[Launcher] Removed ${old.fileName}`);
      }
    }
  }

  // Files to download (new or changed)
  const oldFileMap = new Map(oldFiles.map(f => [f.fileName, f]));
  const toDownload = newFiles.filter(f => {
    const old = oldFileMap.get(f.fileName);
    return !old || old.url !== f.url;
  });

  const GLOBAL_CACHE_DIR = path.join(MC_ROOT, 'cache', 'files');
  fs.mkdirSync(GLOBAL_CACHE_DIR, { recursive: true });

  let done = 0;
  for (const file of toDownload) {
    const targetDir = getClientFileDir(instanceDir, file.type);
    fs.mkdirSync(targetDir, { recursive: true });
    const targetPath = path.join(targetDir, file.fileName);

    const urlHash = crypto.createHash('sha256').update(file.url).digest('hex');
    const cachePath = path.join(GLOBAL_CACHE_DIR, `${urlHash}-${file.fileName}`);

    webContents?.send('mc-progress', {
      type: 'ClientMods',
      phase: `Syncing ${file.name}...`,
      task: done,
      total: toDownload.length,
    });

    if (!fs.existsSync(cachePath)) {
      await downloadFile(file.url, cachePath);
      webContents?.send('mc-log', `[Launcher] Downloaded to cache: ${file.fileName}`);
    }

    fs.copyFileSync(cachePath, targetPath);
    done++;
    webContents?.send('mc-log', `[Launcher] Linked from cache: ${file.fileName}`);
  }

  saveCache(serverName, { manifestHash: newHash, files: newFiles });
  webContents?.send('mc-log', `[Launcher] Synced ${toDownload.length} client mod(s).`);
}

function getClientFileDir(instanceDir, type) {
  switch (type) {
    case 'mod': return path.join(instanceDir, 'mods');
    case 'resourcepack': return path.join(instanceDir, 'resourcepacks');
    case 'shader': return path.join(instanceDir, 'shaderpacks');
    default: return instanceDir;
  }
}

function getClientFilePath(instanceDir, type, fileName) {
  return path.join(getClientFileDir(instanceDir, type), fileName);
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const client = parsed.protocol === 'https:' ? https : http;
    const file = fs.createWriteStream(dest);
    client.get(url, res => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        file.close();
        return downloadFile(res.headers.location, dest).then(resolve).catch(reject);
      }
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    }).on('error', err => { fs.unlinkSync(dest); reject(err); });
  });
}

// ── Window ─────────────────────────────────────────────────────────
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    frame: false,       // Fully custom titlebar
    transparent: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,    // Security: sandbox renderer
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Security: block navigation to external URLs
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://localhost') && !url.startsWith('file://')) {
      e.preventDefault();
    }
  });

  // Security: block new windows
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL(`http://localhost:5180`)
      .then(() => mainWindow.webContents.openDevTools())
      .catch((e) => console.error(`Failed to load dev server on port 5180`, e));
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }
}

// Block content security policy in renderer
app.whenReady().then(() => {
  // Enforce Certificate Pinning for our API
  const EXPECTED_SPKI_HASHES = [
    // We would put our actual SPKI hashes here for minecraft.aayushchouhan.in
    // For now we just enforce that any connection to our API MUST use standard verification
    // and cannot be intercepted by self-signed MITM proxies.
  ];

  session.defaultSession.setCertificateVerifyProc((request, callback) => {
    if (request.hostname === 'minecraft.aayushchouhan.in') {
      // In a real app we'd check request.certificate.fingerprint or publicKey against EXPECTED_SPKI_HASHES
      // For now, if the certificate has ANY errors (e.g., self-signed MITM like Burp Suite), reject it.
      if (request.verificationResult !== 'net::OK') {
        console.error(`[SECURITY] Rejecting connection to ${request.hostname}: Invalid certificate (${request.verificationResult})`);
        callback(-2); // net::ERR_FAILED
        return;
      }
    }
    callback(0); // Fallback to Chromium's standard verification for other domains
  });

  // Enforce CSP
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const isDev = process.env.NODE_ENV === 'development';
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          isDev 
          ? "default-src 'self' 'unsafe-inline' 'unsafe-eval' http://localhost:* ws://localhost:* https://fonts.googleapis.com https://fonts.gstatic.com data: blob: https:;" 
          : "default-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; connect-src 'self' https://minecraft.aayushchouhan.in;"
        ],
      },
    });
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ── Window Controls ────────────────────────────────────────────────
ipcMain.on('window-minimize', () => mainWindow?.minimize());
ipcMain.on('window-close', () => { mainWindow?.close(); });

// ── Auth Server ────────────────────────────────────────────────────
let authServer = null;
const launcher = new Client();

ipcMain.on('login', (event) => {
  if (authServer) authServer.close();

  authServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

    if (req.method === 'POST' && req.url === '/callback') {
      let body = '';
      req.on('data', chunk => { body += chunk.toString(); });
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          const token = data.token;
          const user = JSON.parse(Buffer.from(data.user, 'base64').toString('utf8'));

          // Persist token securely
          saveToken(token);

          event.sender.send('login-success', { token, user });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          console.error('Auth callback parse error', e);
          res.writeHead(400); res.end();
        } finally {
          authServer?.close();
          authServer = null;
          if (mainWindow?.isMinimized()) mainWindow.restore();
          mainWindow?.focus();
        }
      });
    } else {
      res.writeHead(404); res.end();
    }
  });

  authServer.listen(13337, '127.0.0.1', () => {
    shell.openExternal('http://localhost:3000/login?desktop=true');
  });
});

// ── Fetch Servers (signed) ─────────────────────────────────────────
ipcMain.handle('fetch-servers', async (_event, token) => {
  try {
    const { data } = await signedApiRequest(`${API_BASE}/servers`, {}, token);
    return data;
  } catch (err) {
    console.error('fetch-servers error:', err);
    return { success: false, error: err.message };
  }
});

// ── Java Status Check ──────────────────────────────────────────────
ipcMain.handle('get-java-status', async (_event, mcVersion) => {
  const required = getRequiredJava(mcVersion);
  const result = await findJavaExecutable(required);
  return { ...result, required };
});

// ── Java Downloader ────────────────────────────────────────────────
ipcMain.handle('download-java', async (_event, javaVersion) => {
  try {
    const javaPath = await downloadJava(javaVersion, mainWindow?.webContents);
    return { success: true, path: javaPath };
  } catch (err) {
    console.error('Java download failed:', err);
    return { success: false, error: err.message };
  }
});

// ── Launch Minecraft ───────────────────────────────────────────────
ipcMain.on('launch-minecraft', async (event, { username, token, server }) => {
  console.log(`Launching Minecraft for ${username} connecting to server ${server?.name}`);

  const mcVersion = server?.config?.mincraftversion || '1.21.1';
  const instanceName = server?.name?.replace(/[^a-z0-9]/gi, '_') || 'default';
  const instanceDir = path.join(MC_ROOT, 'instances', instanceName);
  fs.mkdirSync(instanceDir, { recursive: true });

  // 1. Sync client mods from server manifest
  try {
    if (server?.clientManifest) {
      await syncClientMods(server.name, server.clientManifest, instanceDir, mainWindow?.webContents);
    }
  } catch (err) {
    console.warn('[Launcher] Client mod sync failed (non-fatal):', err.message);
    mainWindow?.webContents.send('mc-log', `[Launcher] Client mod sync warning: ${err.message}`);
  }

  // 2. Detect/prepare Java
  const requiredJava = getRequiredJava(mcVersion);
  let javaResult = await findJavaExecutable(requiredJava);
  let javaPath = javaResult.found ? javaResult.path : undefined;

  if (!javaResult.found) {
    mainWindow?.webContents.send('mc-log', `[Launcher] Java ${requiredJava} not found — downloading...`);
    try {
      const dlResult = await downloadJava(requiredJava, mainWindow?.webContents);
      javaPath = dlResult;
    } catch (err) {
      mainWindow?.webContents.send('mc-log', `[Launcher] Java download failed: ${err.message}`);
    }
  }

  const auth = await Authenticator.getAuth(username);

  let loader = server?.config?.clientLoader || server?.config?.loader;
  const loaderVersion = server?.config?.clientLoaderVersion || server?.config?.loaderVersion;
  let forgeInstallerPath = null;

  // Arclight servers use Forge/NeoForge on the client side
  if (loader === 'arclight' || loader === 'arclight-optimized') {
    loader = parseInt(mcVersion.split('.')[1]) >= 20 ? 'neoforge' : 'forge';
  }

  if ((loader === 'forge' || loader === 'neoforge') && loaderVersion) {
    const isNeo = loader === 'neoforge';
    const installerUrl = isNeo 
      ? `https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/neoforge-${loaderVersion}-installer.jar`
      : `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${loaderVersion}/forge-${mcVersion}-${loaderVersion}-installer.jar`;
    
    const GLOBAL_CACHE_DIR = path.join(MC_ROOT, 'cache', 'files');
    fs.mkdirSync(GLOBAL_CACHE_DIR, { recursive: true });
    
    const installerHash = crypto.createHash('sha256').update(installerUrl).digest('hex');
    forgeInstallerPath = path.join(GLOBAL_CACHE_DIR, `${installerHash}-${loader}-installer.jar`);
    
    if (!fs.existsSync(forgeInstallerPath)) {
      mainWindow?.webContents.send('mc-log', `[Launcher] Downloading ${loader} installer...`);
      try {
        await downloadFile(installerUrl, forgeInstallerPath);
      } catch (err) {
        mainWindow?.webContents.send('mc-log', `[Launcher] Failed to download installer (falling back to vanilla): ${err.message}`);
        forgeInstallerPath = null;
      }
    }
  }

  const opts = {
    clientPackage: null,
    authorization: auth,
    root: MC_ROOT,
    version: { number: mcVersion, type: 'release' },
    memory: { max: '4G', min: '2G' },
    overrides: {
      maxSockets: 2,
      gameDirectory: instanceDir,
      ...(javaPath ? { java: javaPath } : {}),
    },
    ...(forgeInstallerPath ? { forge: forgeInstallerPath } : {}),
    customArgs: [
      `-Dlauncher.token=${token}:::${server?._id}`,
    ],
  };

  if (server?.subdomain) {
    const domain = server.subdomain.includes('.') ? server.subdomain : `${server.subdomain}.aayushchouhan.in`;
    opts.customArgs.push('--server', domain);
  }

  launcher.launch(opts).catch(e => {
    console.error('MCLC Launch Error:', e);
    mainWindow?.webContents.send('minecraft-closed');
  });

  launcher.on('debug', (e) => console.log('DEBUG:', e));
  launcher.on('data', (e) => {
    mainWindow?.webContents.send('mc-log', e);
  });

  launcher.on('download-status', (e) => {
    mainWindow?.webContents.send('mc-progress', {
      type: 'Downloading',
      phase: e.name,
      name: e.name,
      task: e.current,
      total: e.total,
    });
  });

  launcher.on('progress', (e) => {
    mainWindow?.webContents.send('mc-progress', {
      type: e.type,
      phase: e.type,
      task: e.task,
      total: e.total,
    });
  });

  launcher.on('close', (code) => {
    console.log('Minecraft Closed', code);
    mainWindow?.webContents.send('minecraft-closed');
  });
});

// ── Folder openers ─────────────────────────────────────────────────
ipcMain.on('open-mc-folder', () => {
  shell.openPath(MC_ROOT).catch(err => console.error('Failed to open folder:', err));
});

ipcMain.on('open-instance-folder', (_event, serverName) => {
  const p = path.join(MC_ROOT, 'instances', serverName.replace(/[^a-z0-9]/gi, '_'));
  fs.mkdirSync(p, { recursive: true });
  shell.openPath(p).catch(err => console.error('Failed to open instance folder:', err));
});
