import axios from 'axios';
import { config } from './config.js';
import FormData from 'form-data';
import fs from 'fs';

let cachedToken: string | null = null;

export async function authenticate(): Promise<string> {
  try {
    const res = await axios.post(`${config.API_URL}/api/agent/auth`, {
      serverId: config.SERVER_ID,
      agentSecret: config.AGENT_SECRET,
      agentVersion: '1.0.0'
    });

    if (res.data.success) {
      cachedToken = res.data.token;
      return res.data.token;
    } else {
      throw new Error(res.data.error || 'Failed to authenticate');
    }
  } catch (err: any) {
    console.error('[API] Auth error:', err.response?.data || err.message);
    throw err;
  }
}

export async function getManifest() {
  try {
    const res = await axios.get(`${config.API_URL}/api/servers/manifest/${config.SERVER_ID}`, {
      headers: {
        'x-api-key': config.INTERNAL_API_KEY
      }
    });

    if (res.data.success) {
      return res.data.data;
    } else {
      throw new Error(res.data.error || 'Failed to fetch manifest');
    }
  } catch (err: any) {
    console.error('[API] Manifest error:', err.response?.data || err.message);
    throw err;
  }
}

export async function uploadBackup(zipFilePath: string, token: string = cachedToken!) {
  try {
    const formData = new FormData();
    formData.append('file', fs.createReadStream(zipFilePath));

    const res = await axios.post(`${config.API_URL}/api/agent/upload/backup`, formData, {
      headers: {
        Authorization: `Bearer ${token}`,
        ...formData.getHeaders()
      }
    });

    return res.data;
  } catch (err: any) {
    console.error('[API] Backup upload error:', err.response?.data || err.message);
    throw err;
  }
}

export async function uploadImage(zipFilePath: string, loader: string, gameVersion: string, token: string = cachedToken!) {
  try {
    const formData = new FormData();
    formData.append('file', fs.createReadStream(zipFilePath));
    formData.append('loader', loader);
    formData.append('gameVersion', gameVersion);

    const res = await axios.post(`${config.API_URL}/api/agent/upload/image`, formData, {
      headers: {
        Authorization: `Bearer ${token}`,
        ...formData.getHeaders()
      }
    });

    return res.data;
  } catch (err: any) {
    console.error('[API] Image upload error:', err.response?.data || err.message);
    throw err;
  }
}

export async function terminateSelf(token: string = cachedToken!) {
  try {
    const res = await axios.post(`${config.API_URL}/api/agent/terminate`, {}, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
    return res.data;
  } catch (err: any) {
    console.error('[API] Terminate error:', err.response?.data || err.message);
    throw err;
  }
}
