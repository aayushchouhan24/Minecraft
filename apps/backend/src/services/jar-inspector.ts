import AdmZip from 'adm-zip';

// ============================================================
// JAR Inspector — detects mod vs plugin and parses metadata
// A .jar is just a .zip, so we read its entries.
// ============================================================

export interface JarMeta {
  type: 'mod' | 'plugin' | 'unknown';
  name: string;
  version: string;
  description: string;
  mcApiVersion?: string;
  loader?: string;
}

export function inspectJar(buffer: Buffer, originalFilename: string): JarMeta {
  const fallback: JarMeta = {
    type: 'unknown',
    name: originalFilename.replace(/\.jar$/i, ''),
    version: 'unknown',
    description: '',
  };

  try {
    const zip = new AdmZip(buffer);
    const entries = new Map<string, () => Buffer>();
    for (const entry of zip.getEntries()) {
      entries.set(entry.entryName, () => entry.getData());
    }

    // ---- Plugin detection (Bukkit/Spigot/Paper) ----
    if (entries.has('plugin.yml') || entries.has('paper-plugin.yml')) {
      const raw = (entries.get('plugin.yml') ?? entries.get('paper-plugin.yml'))!().toString('utf-8');
      return parsePluginYml(raw, 'paper', fallback);
    }

    if (entries.has('bungee.yml')) {
      const raw = entries.get('bungee.yml')!().toString('utf-8');
      return parsePluginYml(raw, 'bungeecord', fallback);
    }

    if (entries.has('velocity-plugin.json')) {
      const raw = entries.get('velocity-plugin.json')!().toString('utf-8');
      return parseVelocityJson(raw, fallback);
    }

    // ---- Mod detection (Forge / NeoForge) ----
    const modsToml = entries.get('META-INF/mods.toml') ?? entries.get('mods.toml');
    if (modsToml) {
      const raw = modsToml().toString('utf-8');
      return parseModsToml(raw, fallback);
    }

    // ---- Fabric mod ----
    if (entries.has('fabric.mod.json')) {
      const raw = entries.get('fabric.mod.json')!().toString('utf-8');
      return parseFabricJson(raw, fallback);
    }

    // ---- Quilt mod ----
    if (entries.has('quilt.mod.json')) {
      const raw = entries.get('quilt.mod.json')!().toString('utf-8');
      return parseQuiltJson(raw, fallback);
    }

    return fallback;
  } catch (err) {
    console.error('[JarInspector] Failed to inspect JAR:', err);
    return fallback;
  }
}

// --- Parsers ---

function parsePluginYml(raw: string, loader: string, fallback: JarMeta): JarMeta {
  // Simple YAML key-value parse (no full YAML parser needed)
  const get = (key: string) => {
    const m = raw.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    return m ? m[1].replace(/^['"]|['"]$/g, '').trim() : '';
  };
  return {
    type: 'plugin',
    name: get('name') || fallback.name,
    version: get('version') || fallback.version,
    description: get('description') || '',
    mcApiVersion: get('api-version') || undefined,
    loader,
  };
}

function parseVelocityJson(raw: string, fallback: JarMeta): JarMeta {
  try {
    const j = JSON.parse(raw);
    return {
      type: 'plugin',
      name: j.name || fallback.name,
      version: j.version || fallback.version,
      description: j.description || '',
      loader: 'velocity',
    };
  } catch {
    return { ...fallback, type: 'plugin', loader: 'velocity' };
  }
}

function parseModsToml(raw: string, fallback: JarMeta): JarMeta {
  const get = (key: string) => {
    const m = raw.match(new RegExp(`${key}\\s*=\\s*["']?([^"'\\n]+)["']?`));
    return m ? m[1].trim() : '';
  };
  return {
    type: 'mod',
    name: get('displayName') || get('modId') || fallback.name,
    version: get('version') || fallback.version,
    description: get('description') || '',
    loader: get('modLoader') || 'neoforge',
  };
}

function parseFabricJson(raw: string, fallback: JarMeta): JarMeta {
  try {
    const j = JSON.parse(raw);
    return {
      type: 'mod',
      name: j.name || j.id || fallback.name,
      version: j.version || fallback.version,
      description: typeof j.description === 'string' ? j.description : '',
      loader: 'fabric',
    };
  } catch {
    return { ...fallback, type: 'mod', loader: 'fabric' };
  }
}

function parseQuiltJson(raw: string, fallback: JarMeta): JarMeta {
  try {
    const j = JSON.parse(raw);
    const meta = j.quilt_loader?.metadata || {};
    return {
      type: 'mod',
      name: meta.name || j.quilt_loader?.id || fallback.name,
      version: j.quilt_loader?.version || fallback.version,
      description: meta.description || '',
      loader: 'quilt',
    };
  } catch {
    return { ...fallback, type: 'mod', loader: 'quilt' };
  }
}
