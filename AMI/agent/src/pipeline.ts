import fs from 'fs';
import path from 'path';
import axios from 'axios';
import AdmZip from 'adm-zip';
import { config } from './config.js';
import { sendProvisionLogs, sendStageUpdate } from './ws.js';

const SERVER_DIR = config.WORKSPACE_DIR;

async function downloadFile(url: string, dest: string) {
  const writer = fs.createWriteStream(dest);
  const response = await axios({
    url,
    method: 'GET',
    responseType: 'stream',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9'
    }
  });

  response.data.pipe(writer);

  return new Promise<void>((resolve, reject) => {
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

function serializeToToml(obj: any): string {
  let out = '';
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      out += `\n[${k}]\n`;
      for (const [sk, sv] of Object.entries(v)) {
        if (typeof sv === 'string') out += `${sk} = "${sv}"\n`;
        else out += `${sk} = ${sv}\n`;
      }
    } else {
      if (typeof v === 'string') out += `${k} = "${v}"\n`;
      else out += `${k} = ${v}\n`;
    }
  }
  return out.trim();
}

function serializeToYaml(obj: any, indent = 0): string {
  let out = '';
  const spaces = ' '.repeat(indent);
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      out += `${spaces}${k}:\n${serializeToYaml(v, indent + 2)}`;
    } else if (Array.isArray(v)) {
      out += `${spaces}${k}:\n`;
      for (const item of v) {
        out += `${spaces}  - ${item}\n`;
      }
    } else {
      if (typeof v === 'string') out += `${spaces}${k}: "${v}"\n`;
      else out += `${spaces}${k}: ${v}\n`;
    }
  }
  return out;
}


export async function executePipeline(manifest: any) {
  sendProvisionLogs(['[Pipeline] Starting execution pipeline...']);

  const { backupUrl, imageUrl, runtimeUrls, downloads, configs } = manifest;

  // 1. Image Phase
  if (imageUrl) {
    sendStageUpdate('restoring_image');
    sendProvisionLogs(['[Pipeline] Downloading Base Image...']);
    const zipPath = path.join(SERVER_DIR, 'image.zip');
    await downloadFile(imageUrl, zipPath);
    sendProvisionLogs(['[Pipeline] Extracting Base Image...']);
    const zip = new AdmZip(zipPath);
    zip.extractAllTo(SERVER_DIR, true);
    fs.unlinkSync(zipPath);
    sendProvisionLogs(['[Pipeline] Base Image extracted successfully.']);
  }

  // 2. Backup Phase
  if (backupUrl) {
    sendStageUpdate('restoring_backup');
    sendProvisionLogs(['[Pipeline] Downloading Backup...']);
    const zipPath = path.join(SERVER_DIR, 'backup.zip');
    await downloadFile(backupUrl, zipPath);
    sendProvisionLogs(['[Pipeline] Extracting Backup...']);
    const zip = new AdmZip(zipPath);
    zip.extractAllTo(SERVER_DIR, true);
    fs.unlinkSync(zipPath);
    sendProvisionLogs(['[Pipeline] Backup extracted successfully.']);
  }

  // 3. Jars & Plugins Phase
  if (runtimeUrls && runtimeUrls.length > 0) {
    sendStageUpdate('downloading_runtime');
    sendProvisionLogs(['[Pipeline] Downloading runtime components...']);
    for (const item of runtimeUrls) {
      sendProvisionLogs([`[Pipeline] Downloading ${item.name}...`]);
      await downloadFile(item.url, path.join(SERVER_DIR, item.name));
    }
  }

  if (downloads && downloads.length > 0) {
    sendStageUpdate('downloading_plugins');
    sendProvisionLogs([`[Pipeline] Downloading ${downloads.length} mod(s)/plugin(s)...`]);
    for (const item of downloads) {
      const folder = item.type === 'mod' ? 'mods' : 'plugins';
      const folderPath = path.join(SERVER_DIR, folder);
      if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true });

      sendProvisionLogs([`[Pipeline] Downloading ${item.fileName}...`]);
      await downloadFile(item.url, path.join(folderPath, item.fileName));
    }
  }

  // 4. Configs Phase
  if (configs && Object.keys(configs).length > 0) {
    sendStageUpdate('applying_config');
    sendProvisionLogs(['[Pipeline] Applying server configurations...']);
    for (const [filename, fileContent] of Object.entries(configs)) {
      const fullPath = path.join(SERVER_DIR, filename);
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      // Raw string: write verbatim (e.g. pre-formatted TOML/YAML that must not be re-serialized)
      if (typeof fileContent === 'string') {
        sendProvisionLogs([`[Pipeline] Writing raw config: ${filename}`]);
        fs.writeFileSync(fullPath, fileContent + '\n');
      } else if (filename.endsWith('.properties')) {
        let content = '';
        for (const [k, v] of Object.entries(fileContent as any)) {
          content += `${k}=${v}\n`;
        }
        fs.writeFileSync(fullPath, content);
      } else if (filename.endsWith('.json')) {
        fs.writeFileSync(fullPath, JSON.stringify(fileContent, null, 2));
      } else if (filename.endsWith('.toml')) {
        fs.writeFileSync(fullPath, serializeToToml(fileContent));
      } else if (filename.endsWith('.yml') || filename.endsWith('.yaml')) {
        fs.writeFileSync(fullPath, serializeToYaml(fileContent));
      } else {
        sendProvisionLogs([`[Pipeline] Skipping unsupported config format serialization for ${filename}`]);
      }
    }
  }

  // 5. EULA Phase
  sendStageUpdate('accepting_eula');
  sendProvisionLogs(['[Pipeline] Accepting EULA...']);
  fs.writeFileSync(path.join(SERVER_DIR, 'eula.txt'), 'eula=true\n');

  sendStageUpdate('pipeline_complete');
  sendProvisionLogs(['[Pipeline] Pipeline completed successfully.']);
}
