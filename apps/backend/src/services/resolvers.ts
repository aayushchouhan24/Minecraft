import axios from 'axios';

// ---------------------------------------------------------
// SERVER ENGINE RESOLVERS
// ---------------------------------------------------------

export async function resolveVanillaServer(version: string): Promise<string> {
  const manifestRes = await axios.get('https://launchermeta.mojang.com/mc/game/version_manifest.json');
  const verData = manifestRes.data.versions.find((v: any) => v.id === version);
  if (!verData) { throw new Error(`Vanilla version ${version} not found`); }

  const packageRes = await axios.get(verData.url);
  const serverJar = packageRes.data.downloads?.server?.url;
  if (!serverJar) { throw new Error(`No server jar found for vanilla ${version}`); }

  return serverJar;
}

export async function resolvePaperServer(version: string): Promise<string> {
  const buildsRes = await axios.get(`https://api.papermc.io/v2/projects/paper/versions/${version}/builds`);
  const builds = buildsRes.data.builds;
  if (!builds || builds.length === 0) { throw new Error(`No Paper builds found for ${version}`); }

  const latestBuild = builds[builds.length - 1];
  return `https://api.papermc.io/v2/projects/paper/versions/${version}/builds/${latestBuild.build}/downloads/${latestBuild.downloads.application.name}`;
}

export async function resolveNeoForgeInstaller(mcVersion: string): Promise<string> {
  const res = await axios.get('https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge');
  const shortMcVer = mcVersion.replace(/^1\./, '');
  const compatibleVersion = res.data.versions.reverse().find((v: string) => v.startsWith(shortMcVer) || v.startsWith(mcVersion));
  
  if (!compatibleVersion) { throw new Error(`No NeoForge version found for Minecraft ${mcVersion}`); }
  return `https://maven.neoforged.net/releases/net/neoforged/neoforge/${compatibleVersion}/neoforge-${compatibleVersion}-installer.jar`;
}

export async function resolveForgeInstaller(mcVersion: string): Promise<string> {
  const res = await axios.get('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json');
  const forgeVersion = res.data.promos[`${mcVersion}-recommended`] || res.data.promos[`${mcVersion}-latest`];
  
  if (!forgeVersion) { throw new Error(`No Forge version found for Minecraft ${mcVersion}`); }
  return `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${forgeVersion}/forge-${mcVersion}-${forgeVersion}-installer.jar`;
}

export async function resolveArclight(version: string): Promise<string> {
  try {
    const loadersRes = await axios.get(`https://files.hypoglycemia.icu/v1/files/arclight/minecraft/${version}/loaders`);
    const loaders = loadersRes.data.files;
    const loaderNames = loaders.map((f: any) => f.name);
    
    let selectedLoaderUrl = null;
    if (loaderNames.includes('neoforge')) selectedLoaderUrl = loaders.find((f: any) => f.name === 'neoforge').link;
    else if (loaderNames.includes('forge')) selectedLoaderUrl = loaders.find((f: any) => f.name === 'forge').link;

    if (selectedLoaderUrl) {
      try {
        const snapshotRes = await axios.get(`${selectedLoaderUrl}/versions-snapshot`);
        if (snapshotRes.data.files?.length > 0) return snapshotRes.data.files[0].permlink;
      } catch (e) {
        const stableRes = await axios.get(`${selectedLoaderUrl}/versions-stable`);
        if (stableRes.data.files?.length > 0) return stableRes.data.files[0].permlink;
      }
    }
  } catch (e) {
    console.warn('Falling back to Arclight GitHub releases...');
  }
  return `https://github.com/IzzelAliz/Arclight/releases/download/${version}/arclight-neoforge-${version}.jar`;
}

export async function resolveAdoptiumJava(version: string = '21'): Promise<string> {
  const res = await axios.get(`https://api.adoptium.net/v3/assets/latest/${version}/hotspot?os=linux&architecture=x64&image_type=jdk`);
  return res.data[0].binary.package.link;
}

// ---------------------------------------------------------
// MOD & PLUGIN RESOLVERS
// ---------------------------------------------------------

export type Provider = "modrinth" | "curseforge" | "custom";
export type Loader = "paper" | "spigot" | "purpur" | "folia" | "fabric" | "forge" | "quilt" | "neoforge" | "any";

export interface ResolveDownloadUrlInput {
  provider: Provider;
  id: string | Record<string, string>;
  version: string;
  loader: Loader;
}

const CURSEFORGE_LOADERS: Record<string, number> = {
  forge: 1,
  fabric: 4,
  quilt: 5,
  neoforge: 6
};

export async function resolveDownloadUrl(input: ResolveDownloadUrlInput) {
  switch (input.provider) {
    case "modrinth":
      return resolveModrinthUrl(input);
    case "curseforge":
      return resolveCurseForgeUrl(input);
    case "custom":
      return resolveCustomUrl(input);
    default:
      throw new Error(`Unsupported provider: ${input.provider}`);
  }
}

function parseMcVersion(v: string): number[] {
  // Replace hyphens with dots to parse build numbers correctly (e.g. 1.21.9-11 -> 1.21.9.11)
  return v.trim().replace(/-/g, '.').split('.').map(n => parseInt(n) || 0);
}

function compareMcVersion(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const na = a[i] || 0;
    const nb = b[i] || 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

function isVersionInRange(ver: string, range: string): boolean {
  const parts = range.split(' through ');
  const v = parseMcVersion(ver);

  if (parts.length === 1) {
    // Single version = min bound only (e.g. "1.20" means >=1.20)
    return compareMcVersion(v, parseMcVersion(parts[0])) >= 0;
  }

  const min = parseMcVersion(parts[0]);
  const max = parseMcVersion(parts[1]);
  return compareMcVersion(v, min) >= 0 && compareMcVersion(v, max) <= 0;
}

async function resolveCustomUrl(input: ResolveDownloadUrlInput) {
  const mapping = input.id;
  if (typeof mapping !== 'object') {
    throw new Error('Custom provider requires an object mapping versions to URLs in the source field');
  }

  let resolvedUrl = null;
  for (const [range, url] of Object.entries(mapping)) {
    if (isVersionInRange(input.version, range)) {
      resolvedUrl = url;
      break;
    }
  }

  if (resolvedUrl === null) {
    throw new Error(`No compatible custom URL found for version ${input.version}`);
  }

  const fileName = resolvedUrl.split('/').pop() || 'custom-plugin.jar';

  return {
    provider: "custom",
    version: input.version,
    fileName: fileName.includes('?') ? fileName.split('?')[0] : fileName,
    url: resolvedUrl as string
  };
}

async function resolveModrinthUrl(input: ResolveDownloadUrlInput) {
  const loader = normalizeModrinthLoader(input.loader);
  const url = `https://api.modrinth.com/v2/project/${input.id}/version?loaders=["${loader}"]&game_versions=["${input.version}"]`;
  
  let versions;
  try {
    const response = await axios.get(url);
    versions = response.data;
  } catch (error) {
    throw new Error(`Failed to fetch Modrinth project: ${input.id}`);
  }
  const version = versions?.[0];
  if (!version) throw new Error(`No compatible Modrinth version found for ${input.id} on ${input.version} (${loader})`);

  const file = version.files?.find((f: any) => f.primary) || version.files?.[0];
  if (!file) throw new Error(`No downloadable file found for ${input.id}`);

  return {
    provider: "modrinth",
    version: version.version_number,
    fileName: file.filename,
    url: file.url
  };
}

async function resolveCurseForgeUrl(input: ResolveDownloadUrlInput) {
  const loaderType = CURSEFORGE_LOADERS[input.loader];
  if (!loaderType) throw new Error(`Unsupported CurseForge loader: ${input.loader}`);

  const url = `https://api.curseforge.com/v1/mods/${input.id}/files?gameVersion=${input.version}&modLoaderType=${loaderType}`;
  let json;
  try {
    const response = await axios.get(url, {
      headers: {
        "x-api-key": process.env.CURSEFORGE_API_KEY || "",
        Accept: "application/json"
      }
    });
    json = response.data;
  } catch (error) {
    throw new Error(`Failed to fetch CurseForge project: ${input.id}`);
  }
  const file = json.data?.[0];
  if (!file) throw new Error(`No compatible CurseForge file found for ${input.id} on ${input.version}`);

  return {
    provider: "curseforge",
    version: file.displayName,
    fileName: file.fileName,
    url: file.downloadUrl
  };
}

function normalizeModrinthLoader(loader: Loader) {
  switch (loader) {
    case "paper":
    case "spigot":
    case "purpur":
    case "folia":
      return "paper";
    default:
      return loader;
  }
}
