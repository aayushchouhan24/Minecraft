import axios from 'axios';
import { searchMinecraftResources } from './minecraft-search.js';

// ============================================================
// External API Resolvers
// Dynamically fetches exact URLs for Jars and Runtimes
// ============================================================

const resolutionCache = new Map<string, any>();

function getCacheKey(prefix: string, args: any[]): string {
  return `${prefix}:${JSON.stringify(args)}`;
}

export async function resolveVanillaServer(version: string): Promise<string> {
  const manifestRes = await axios.get('https://launchermeta.mojang.com/mc/game/version_manifest.json');
  const verData = manifestRes.data.versions.find((v: any) => v.id === version);
  if (!verData) {throw new Error(`Vanilla version ${version} not found`);}

  const packageRes = await axios.get(verData.url);
  const serverJar = packageRes.data.downloads?.server?.url;
  if (!serverJar) {throw new Error(`No server jar found for vanilla ${version}`);}

  return serverJar;
}

export async function resolvePaperServer(version: string): Promise<string> {
  const buildsRes = await axios.get(`https://api.papermc.io/v2/projects/paper/versions/${version}/builds`);
  const builds = buildsRes.data.builds;
  if (!builds || builds.length === 0) {throw new Error(`No Paper builds found for ${version}`);}

  // Get latest build
  const latestBuild = builds[builds.length - 1];
  const buildNum = latestBuild.build;
  const downloadName = latestBuild.downloads.application.name;

  return `https://api.papermc.io/v2/projects/paper/versions/${version}/builds/${buildNum}/downloads/${downloadName}`;
}

export async function resolveNeoForgeInstaller(mcVersion: string): Promise<string> {
  // NeoForge maven metadata for versions: https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge
  const res = await axios.get('https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge');
  const versions: string[] = res.data.versions;
  
  // Find the latest version that starts with the MC version (e.g. 1.20.1 or 20.1 for NeoForge)
  // NeoForge switched to 20.x, 21.x format
  const shortMcVer = mcVersion.replace(/^1\./, '');
  const compatibleVersion = versions.reverse().find(v => v.startsWith(shortMcVer) || v.startsWith(mcVersion));
  
  if (!compatibleVersion) {throw new Error(`No NeoForge version found for Minecraft ${mcVersion}`);}
  
  return `https://maven.neoforged.net/releases/net/neoforged/neoforge/${compatibleVersion}/neoforge-${compatibleVersion}-installer.jar`;
}

export async function resolveForgeInstaller(mcVersion: string): Promise<string> {
  const res = await axios.get('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json');
  const promos = res.data.promos;
  
  const recommended = promos[`${mcVersion}-recommended`];
  const latest = promos[`${mcVersion}-latest`];
  const forgeVersion = recommended || latest;
  
  if (!forgeVersion) {throw new Error(`No Forge version found for Minecraft ${mcVersion}`);}
  
  return `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${forgeVersion}/forge-${mcVersion}-${forgeVersion}-installer.jar`;
}

export async function resolveArclight(version: string): Promise<string> {
  try {
    const loadersRes = await axios.get(`https://files.hypoglycemia.icu/v1/files/arclight/minecraft/${version}/loaders`);
    const loaders = loadersRes.data.files;
    
    // Preference: neoforge > forge > fabric
    let selectedLoaderUrl = null;
    const loaderNames = loaders.map((f: any) => f.name);
    if (loaderNames.includes('neoforge')) {
      selectedLoaderUrl = loaders.find((f: any) => f.name === 'neoforge').link;
    } else if (loaderNames.includes('forge')) {
      selectedLoaderUrl = loaders.find((f: any) => f.name === 'forge').link;
    } else if (loaderNames.includes('fabric')) {
      selectedLoaderUrl = loaders.find((f: any) => f.name === 'fabric').link;
    }

    if (selectedLoaderUrl) {
      // Try to get versions-snapshot
      const snapshotUrl = `${selectedLoaderUrl}/versions-snapshot`;
      try {
        const snapshotRes = await axios.get(snapshotUrl);
        const files = snapshotRes.data.files;
        if (files && files.length > 0) {
          // Get the permlink of the most recent version (first item)
          return files[0].permlink;
        }
      } catch (e) {
        // Fallback to versions-stable if versions-snapshot doesn't exist
        const stableUrl = `${selectedLoaderUrl}/versions-stable`;
        const stableRes = await axios.get(stableUrl);
        const files = stableRes.data.files;
        if (files && files.length > 0) {
          return files[0].permlink;
        }
      }
    }
  } catch (e: any) {
    console.warn(`Error resolving arclight from official API, falling back... ${e.message}`);
  }

  // Fallback
  return `https://github.com/IzzelAliz/Arclight/releases/download/${version}/arclight-neoforge-${version}.jar`;
}

export async function resolveModrinth(projectId: string, versionId?: string, mcVersion?: string, loader?: string): Promise<{ url: string; filename: string }> {
  const cacheKey = getCacheKey('modrinth', [projectId, versionId, mcVersion, loader]);
  if (resolutionCache.has(cacheKey)) {return resolutionCache.get(cacheKey);}

  let apiUrl = `https://api.modrinth.com/v2/project/${projectId}/version`;
  if (versionId) {
    apiUrl = `https://api.modrinth.com/v2/version/${versionId}`;
  } else if (mcVersion && loader) {
    apiUrl += `?game_versions=["${mcVersion}"]&loaders=["${loader}"]`;
  }
  
  let res;
  try {
    res = await axios.get(apiUrl);
  } catch (err: any) {
    res = { data: [] }; // trigger fallback below
  }
  
  let versionData = res.data;
  
  // If we got an empty array and we searched with mcVersion, try again without mcVersion
  if (Array.isArray(versionData) && versionData.length === 0 && mcVersion) {
    try {
      const fallbackUrl = `https://api.modrinth.com/v2/project/${projectId}/version` + (loader ? `?loaders=["${loader}"]` : '');
      res = await axios.get(fallbackUrl);
      versionData = res.data;
    } catch (e) {
      versionData = [];
    }
  }

  // If STILL empty array, drop the loader as well
  if (Array.isArray(versionData) && versionData.length === 0) {
    try {
      const bareUrl = `https://api.modrinth.com/v2/project/${projectId}/version`;
      res = await axios.get(bareUrl);
      versionData = res.data;
    } catch (e) {
      versionData = [];
    }
  }

  if (Array.isArray(versionData)) {
    if (versionData.length === 0) {
      throw new Error(`No compatible Modrinth version found for ${projectId}`);
    }
    versionData = versionData[0];
  }

  const file = versionData.files.find((f: any) => f.primary) || versionData.files[0];
  const result = {
    url: file.url,
    filename: file.filename,
  };
  resolutionCache.set(cacheKey, result);
  return result;
}

export async function resolveCurseForge(
  projectId: string,
  mcVersion?: string,
  loader?: string
): Promise<{ url: string; filename: string }> {
  const cacheKey = getCacheKey('curseforge', [projectId, mcVersion, loader]);
  if (resolutionCache.has(cacheKey)) {return resolutionCache.get(cacheKey);}

  const API_KEY = process.env.CURSEFORGE_API_KEY;
  if (!API_KEY) {
    throw new Error('Missing CurseForge API key');
  }

  const url = `https://api.curseforge.com/v1/mods/${projectId}/files`;
  const res = await axios.get(url, {
    headers: { 'x-api-key': API_KEY }
  });

  const files = res.data.data || [];
  if (files.length === 0) {
    throw new Error(`No files found for CurseForge mod ${projectId}`);
  }

  let filtered = files;

  if (mcVersion) {
    filtered = filtered.filter((f: any) => {
      const gvs = f.gameVersions || [];
      return gvs.some((gv: string) => {
        const cleanGv = gv.trim().toLowerCase();
        const cleanMc = mcVersion.trim().toLowerCase();
        if (cleanGv === cleanMc) {return true;}
        return cleanGv.includes(cleanMc) || cleanMc.includes(cleanGv);
      });
    });
  }

  if (loader && filtered.length > 0) {
    const targetLoader = loader.toLowerCase();
    const loaderFiltered = filtered.filter((f: any) => {
      const gvs = (f.gameVersions || []).map((v: string) => v.toLowerCase());
      if (targetLoader === 'neoforge') {
        return gvs.includes('neoforge') || gvs.includes('neo-forge') || gvs.includes('neoforged');
      }
      return gvs.includes(targetLoader);
    });
    if (loaderFiltered.length > 0) {
      filtered = loaderFiltered;
    }
  }

  if (filtered.length === 0) {
    filtered = files;
  }

  filtered.sort((a: any, b: any) => b.id - a.id);
  const latestFile = filtered[0];

  const result = {
    url: latestFile.downloadUrl,
    filename: latestFile.fileName
  };
  resolutionCache.set(cacheKey, result);
  return result;
}

export async function resolveHangar(
  projectId: string,
  mcVersion?: string
): Promise<{ url: string; filename: string }> {
  const cacheKey = getCacheKey('hangar', [projectId, mcVersion]);
  if (resolutionCache.has(cacheKey)) {return resolutionCache.get(cacheKey);}

  let owner = '';
  let slug = '';

  if (projectId.includes('/')) {
    const parts = projectId.split('/');
    owner = parts[0];
    slug = parts[1];
  } else {
    const searchRes = await axios.get(`https://hangar.papermc.io/api/v1/projects?query=${encodeURIComponent(projectId)}&limit=1`);
    const project = searchRes.data.result?.[0];
    if (!project) {
      throw new Error(`Hangar project ${projectId} not found`);
    }
    owner = project.namespace.owner;
    slug = project.namespace.slug;
  }

  const versionsRes = await axios.get(`https://hangar.papermc.io/api/v1/projects/${owner}/${slug}/versions`);
  const versions = versionsRes.data.result || [];
  if (versions.length === 0) {
    throw new Error(`No versions found for Hangar project ${owner}/${slug}`);
  }

  let filtered = versions;
  if (mcVersion) {
    filtered = versions.filter((v: any) => {
      const deps = v.platformDependencies?.PAPER || [];
      return deps.some((dep: string) => {
        const req = mcVersion.trim().toLowerCase();
        const d = dep.trim().toLowerCase();
        if (d === req) {return true;}
        if (d.endsWith('.x') || d.endsWith('.*')) {
          const prefix = d.slice(0, -2);
          return req === prefix || req.startsWith(prefix + '.');
        }
        return d.includes(req) || req.includes(d);
      });
    });
  }

  if (filtered.length === 0) {
    filtered = versions;
  }

  const latestVer = filtered[0];
  const paperDl = latestVer.downloads?.PAPER;
  if (!paperDl) {
    throw new Error(`No Paper download info found for Hangar version ${latestVer.name}`);
  }

  let downloadUrl = '';
  let filename = '';

  if (paperDl.downloadUrl) {
    downloadUrl = paperDl.downloadUrl;
    if (downloadUrl.startsWith('/')) {
      downloadUrl = `https://hangar.papermc.io${downloadUrl}`;
    }
    filename = paperDl.fileInfo?.name || `${slug}-${latestVer.name}.jar`;
  } else if (paperDl.externalUrl) {
    downloadUrl = paperDl.externalUrl;
    filename = `${slug}-${latestVer.name}.jar`;
  } else {
    downloadUrl = `https://hangar.papermc.io/api/v1/projects/${owner}/${slug}/versions/${latestVer.name}/platforms/PAPER/download`;
    filename = `${slug}-${latestVer.name}.jar`;
  }

  const result = {
    url: downloadUrl,
    filename: filename
  };
  resolutionCache.set(cacheKey, result);
  return result;
}

export async function resolveSpigot(
  projectId: string
): Promise<{ url: string; filename: string }> {
  const cacheKey = getCacheKey('spigot', [projectId]);
  if (resolutionCache.has(cacheKey)) {return resolutionCache.get(cacheKey);}

  try {
    const res = await axios.get(`https://api.spiget.org/v2/resources/${projectId}`);
    const name = res.data.name || 'plugin';
    const filename = `${name.replace(/[^a-zA-Z0-9]/g, '_')}.jar`;
    const result = {
      url: `https://api.spiget.org/v2/resources/${projectId}/download`,
      filename
    };
    resolutionCache.set(cacheKey, result);
    return result;
  } catch (e) {
    const fallback = {
      url: `https://api.spiget.org/v2/resources/${projectId}/download`,
      filename: `spigot-${projectId}.jar`
    };
    resolutionCache.set(cacheKey, fallback);
    return fallback;
  }
}

function splitPascalCase(str: string): string {
  return str
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim();
}

export async function getLink(name: string, type: 'mod' | 'plugin', mcVersion: string, platform: string): Promise<{ url: string, filename: string, projectId: string, provider: string }> {
  const cacheKey = getCacheKey('getLink', [name, type, mcVersion, platform]);
  if (resolutionCache.has(cacheKey)) {return resolutionCache.get(cacheKey);}

  let loadersToTry: string[] = [];
  
  if (type === 'plugin' && platform.startsWith('arclight')) {
    loadersToTry = ['paper', 'spigot', 'bukkit', 'purpur', 'folia'];
  } else if (type === 'plugin') {
    loadersToTry = ['paper', 'spigot', 'bukkit'];
  } else {
    loadersToTry = [platform === 'vanilla' || platform === 'paper' ? 'vanilla' : platform.startsWith('arclight') ? 'neoforge' : platform];
  }

  let modRes = null;
  let activeLoader = '';

  const queriesToTry = [name];
  const splitName = splitPascalCase(name);
  if (splitName !== name) {
    queriesToTry.push(splitName);
  }

  for (const query of queriesToTry) {
    for (const loader of loadersToTry) {
      let searchRes = await searchMinecraftResources({
        query,
        limit: 3,
        minecraftVersions: [mcVersion],
        loaders: [loader as any]
      });

      if (searchRes.results.length === 0) {
        searchRes = await searchMinecraftResources({
          query,
          limit: 3,
          loaders: [loader as any]
        });
      }

      if (searchRes.results.length === 0) {
        searchRes = await searchMinecraftResources({
          query,
          limit: 3
        });
      }

      if (searchRes.results.length > 0) {
        modRes = searchRes.results[0];
        activeLoader = loader;
        break;
      }
    }
    if (modRes) {break;}
  }

  if (!modRes) {
    throw new Error(`Could not find project ${name} across requested loaders`);
  }

  if (modRes.provider === 'modrinth') {
    const resolved = await resolveModrinth(modRes.id, undefined, mcVersion, activeLoader);
    const result = {
      url: resolved.url,
      filename: resolved.filename,
      projectId: modRes.id,
      provider: modRes.provider
    };
    resolutionCache.set(cacheKey, result);
    return result;
  } else if (modRes.provider === 'curseforge') {
    const resolved = await resolveCurseForge(modRes.id, mcVersion, activeLoader);
    const result = {
      url: resolved.url,
      filename: resolved.filename,
      projectId: modRes.id,
      provider: modRes.provider
    };
    resolutionCache.set(cacheKey, result);
    return result;
  } else if (modRes.provider === 'hangar') {
    const resolved = await resolveHangar(modRes.id, mcVersion);
    const result = {
      url: resolved.url,
      filename: resolved.filename,
      projectId: modRes.id,
      provider: modRes.provider
    };
    resolutionCache.set(cacheKey, result);
    return result;
  } else if (modRes.provider === 'spigot') {
    const resolved = await resolveSpigot(modRes.id);
    const result = {
      url: resolved.url,
      filename: resolved.filename,
      projectId: modRes.id,
      provider: modRes.provider
    };
    resolutionCache.set(cacheKey, result);
    return result;
  }

  throw new Error(`Unsupported provider: ${modRes.provider}`);
}


export async function resolveAdoptiumJava(version: string = '21'): Promise<string> {
  // Gets the latest JDK archive for Linux x64
  const res = await axios.get(`https://api.adoptium.net/v3/assets/latest/${version}/hotspot?os=linux&architecture=x64&image_type=jdk`);
  const asset = res.data[0];
  return asset.binary.package.link;
}
