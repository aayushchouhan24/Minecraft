import 'dotenv/config';
import fs from 'fs';

const rawApiUrl = process.env.API_URL || '';

const derivedWsUrl = rawApiUrl ? rawApiUrl.replace(/^http/, 'ws') + '/ws/agent' : (process.env.WS_URL || '');
const defaultWorkspaceDir = '/srv/sherycraft/server/minecraft';

export const config = {
  SERVER_ID: (process.env.SERVER_ID || '').trim(),
  CONFIG_ID: (process.env.CONFIG_ID || '').trim(),
  AGENT_SECRET: (process.env.AGENT_SECRET || '').trim(),
  API_URL: rawApiUrl.trim(),
  WS_URL: derivedWsUrl.trim(),
  INTERNAL_API_KEY: (process.env.INTERNAL_API_KEY || '').trim(),
  WORKSPACE_DIR: defaultWorkspaceDir
};

if (!fs.existsSync(config.WORKSPACE_DIR)) {
  fs.mkdirSync(config.WORKSPACE_DIR, { recursive: true });
}

// Pre-create Minecraft specific directories and files to support UI editing
import path from 'path';

const mcDirs = ['plugins', 'mods', 'config', 'world', 'logs'];
const mcFiles = [
  { name: 'server.properties', content: '# Minecraft server properties\n' },
  { name: 'whitelist.json', content: '[\n]\n' },
  { name: 'ops.json', content: '[\n]\n' },
  { name: 'paper.yml', content: '# Paper configuration\n' },
  { name: 'spigot.yml', content: '# Spigot configuration\n' },
  { name: 'bukkit.yml', content: '# Bukkit configuration\n' }
];

for (const d of mcDirs) {
  const p = path.join(config.WORKSPACE_DIR, d);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

for (const f of mcFiles) {
  const p = path.join(config.WORKSPACE_DIR, f.name);
  if (!fs.existsSync(p)) fs.writeFileSync(p, f.content);
}

if (!config.SERVER_ID) {
  console.warn('⚠️ SERVER_ID not provided.');
}
if (!config.AGENT_SECRET) {
  console.warn('⚠️ AGENT_SECRET not provided.');
}
