/* =========================================================
    MINECRAFT SEARCH ENGINE
========================================================= */

export type Provider =
  | "modrinth"
  | "curseforge"
  | "hangar"
  | "spigot"

export type ResourceType =
  | "mod"
  | "plugin"
  | "modpack"
  | "resourcepack"
  | "shader"
  | "datapack"
  | "unknown"

export type Loader =
  | "fabric"
  | "forge"
  | "neoforge"
  | "quilt"
  | "paper"
  | "spigot"
  | "bukkit"
  | "velocity"
  | "waterfall"
  | "bungeecord"

export type Side =
  | "client"
  | "server"
  | "both"

export type SortBy =
  | "downloads"
  | "updated"
  | "relevance"
  | "name"

export interface MinecraftResource {
  id: string
  provider: Provider
  name: string
  slug?: string
  description?: string
  type: ResourceType
  loaders: Loader[]
  versions: string[]
  side: Side
  downloads: number
  followers?: number
  icon?: string
  banner?: string
  author?: string
  categories?: string[]
  verified?: boolean
  featured?: boolean
  createdAt?: string
  updatedAt?: string
  url: string
}

export interface SearchFilters {
  query?: string
  providers?: Provider[]
  types?: ResourceType[]
  loaders?: Loader[]
  minecraftVersions?: string[]
  side?: Side[]
  categories?: string[]
  verifiedOnly?: boolean
  featuredOnly?: boolean
  minDownloads?: number
  sortBy?: SortBy
  limit?: number
  offset?: number
}

export interface SearchResponse {
  total: number
  results: MinecraftResource[]
  metadata: {
    tookMs: number
    providers: Provider[]
  }
}

/* =========================================================
   MAIN SEARCH
========================================================= */

export async function searchMinecraftResources(
  filters: SearchFilters
): Promise<SearchResponse> {

  const start = Date.now()

  const providers = filters.providers || [
    "modrinth",
    "curseforge",
    "hangar",
    "spigot",
  ]

  const searches: Promise<MinecraftResource[]>[] = []

  if (providers.includes("modrinth")) {
    searches.push(searchModrinth(filters))
  }

  if (providers.includes("curseforge")) {
    searches.push(searchCurseForge(filters))
  }

  if (providers.includes("hangar")) {
    searches.push(searchHangar(filters))
  }

  if (providers.includes("spigot")) {
    searches.push(searchSpigot(filters))
  }

  const settled = await Promise.allSettled(searches)

  let results: MinecraftResource[] = []

  for (const s of settled) {
    if (s.status === "fulfilled") {
      results.push(...s.value)
    }
  }

  results = dedupeResources(results)
  results = applyFilters(results, filters)
  results = sortResources(results, filters.sortBy || "downloads")

  const total = results.length
  const offset = filters.offset || 0
  const limit = filters.limit || 50

  results = results.slice(offset, offset + limit)

  return {
    total,
    results,
    metadata: {
      tookMs: Date.now() - start,
      providers,
    },
  }
}

/* =========================================================
   MODRINTH
========================================================= */

async function searchModrinth(
  filters: SearchFilters
): Promise<MinecraftResource[]> {

  const params = new URLSearchParams()
  params.set("query", filters.query || "")
  params.set("limit", "100")

  const filterParts: string[] = []

  if (filters.loaders?.length) {
    const loaderParts = filters.loaders.map(l => `categories=${l}`)
    filterParts.push(loaderParts.length === 1 ? loaderParts[0] : `(${loaderParts.join(' OR ')})`)
  }

  if (filters.minecraftVersions?.length) {
    const versionParts = filters.minecraftVersions.map(v => `game_versions=${v}`)
    filterParts.push(versionParts.length === 1 ? versionParts[0] : `(${versionParts.join(' OR ')})`)
  }

  if (filters.types?.length) {
    const typeParts: string[] = []
    for (const t of filters.types) {
      if (t === 'plugin') {
        typeParts.push('project_types=mod')
      } else if (t === 'resourcepack') {
        typeParts.push('project_types=resourcepack')
      } else {
        typeParts.push(`project_types=${t}`)
      }
    }
    filterParts.push(typeParts.length === 1 ? typeParts[0] : `(${typeParts.join(' OR ')})`)
  }

  if (filterParts.length) {
    params.set("new_filters", filterParts.join(' AND '))
  }

  try {
    const res = await fetch(`https://api.modrinth.com/v2/search?${params}`)
    const data: any = await res.json()
    return (data.hits || []).map(
      (m: any): MinecraftResource => ({
        id: m.project_id,
        provider: "modrinth",
        name: m.title,
        slug: m.slug,
        description: m.description,
        type: detectModrinthType(m.project_type, m.categories || []),
        loaders: extractModrinthLoaders(m.categories || []),
        versions: m.versions || [],
        side: detectSide(m.client_side, m.server_side),
        downloads: m.downloads || 0,
        followers: m.followers,
        icon: m.icon_url,
        author: m.author,
        categories: m.categories,
        featured: m.featured,
        verified: m.verified,
        createdAt: m.date_created,
        updatedAt: m.date_modified,
        url: `https://modrinth.com/project/${m.slug}`,
      })
    )
  } catch (err) {
    console.error("Modrinth search failed:", err)
    return []
  }
}

/* =========================================================
   CURSEFORGE
========================================================= */

async function searchCurseForge(
  filters: SearchFilters
): Promise<MinecraftResource[]> {

  const API_KEY = process.env.CURSEFORGE_API_KEY

  if (!API_KEY) {
    console.warn("CURSEFORGE_API_KEY is missing. Skipping CurseForge search.")
    return []
  }

  const params = new URLSearchParams()
  params.set("gameId", "432")
  params.set("searchFilter", filters.query || "")
  params.set("pageSize", "50")

  if (filters.types?.length === 1) {
    const type = filters.types[0];
    if (type === 'plugin') {params.set("classId", "5");}
    else if (type === 'mod') {params.set("classId", "6");}
    else if (type === 'modpack') {params.set("classId", "4471");}
    else if (type === 'resourcepack') {params.set("classId", "12");}
    else if (type === 'shader') {params.set("classId", "6552");}
  }

  if (filters.minecraftVersions?.length) {
    params.set("gameVersion", filters.minecraftVersions[0])
  }

  try {
    const res = await fetch(
      `https://api.curseforge.com/v1/mods/search?${params}`,
      {
        headers: { "x-api-key": API_KEY },
      }
    )
    const data: any = await res.json()
    return (data.data || []).map(
      (m: any): MinecraftResource => ({
        id: String(m.id),
        provider: "curseforge",
        name: m.name,
        slug: m.slug,
        description: m.summary,
        type: mapCurseForgeClass(m.classId),
        loaders: extractCurseForgeLoaders(m),
        versions: extractCurseForgeVersions(m),
        side: "both",
        downloads: m.downloadCount || 0,
        icon: m.logo?.url,
        author: m.authors?.[0]?.name,
        categories: m.categories?.map((c: any) => c.name),
        updatedAt: m.dateModified,
        url: m.links?.websiteUrl,
      })
    )
  } catch (err) {
    console.error("CurseForge search failed:", err)
    return []
  }
}

/* =========================================================
   HANGAR
========================================================= */

async function searchHangar(
  filters: SearchFilters
): Promise<MinecraftResource[]> {
  // If requesting types and plugin is not one of them, skip Hangar
  if (filters.types?.length && !filters.types.includes("plugin")) {
    return []
  }

  try {
    const params = new URLSearchParams()
    params.set("query", filters.query || "")
    params.set("limit", "50")
    params.set("platform", "PAPER")

    const res = await fetch(
      `https://hangar.papermc.io/api/v1/projects?${params}`
    )
    const data: any = await res.json()
    const rawResults = data.result || []

    const results = rawResults.map(
      (m: any): MinecraftResource => ({
        id: m.namespace.slug || m.namespace.owner,
        provider: "hangar",
        name: m.name,
        description: m.description,
        type: "plugin",
        loaders: ["paper"],
        versions: [],
        side: "server",
        downloads: m.stats?.downloads || 0,
        icon: m.avatarUrl,
        verified: m.visibility === "PUBLIC",
        updatedAt: m.lastUpdated,
        url: `https://hangar.papermc.io/${m.namespace.owner}/${m.name}`,
      })
    )

    if (filters.minecraftVersions?.length && results.length > 0) {
      const compatibleResults: MinecraftResource[] = []
      // Limit to top 15 results for performance
      const checkList = results.slice(0, 15)

      await Promise.all(
        checkList.map(async (r: MinecraftResource) => {
          try {
            const project = rawResults.find((p: any) => p.name === r.name)
            if (!project) {return}
            const owner = project.namespace.owner
            const slug = project.namespace.slug

            const versionsRes = await fetch(
              `https://hangar.papermc.io/api/v1/projects/${owner}/${slug}/versions`
            )
            const versionsData: any = await versionsRes.json()

            const compatible = (versionsData.result || []).some((v: any) => {
              const deps = v.platformDependencies?.PAPER || []
              return deps.some((ver: string) =>
                filters.minecraftVersions!.some(reqVer => isVersionCompatible(reqVer, ver))
              )
            })

            if (compatible) {
              const allVersions = new Set<string>()
              for (const v of versionsData.result || []) {
                const deps = v.platformDependencies?.PAPER || []
                for (const dep of deps) {
                  allVersions.add(dep)
                }
              }
              r.versions = Array.from(allVersions)
              compatibleResults.push(r)
            }
          } catch (err) {
            console.error(`Failed to fetch Hangar versions for ${r.name}:`, err)
          }
        })
      )
      return compatibleResults
    }

    return results
  } catch (err) {
    console.error("Hangar search failed:", err)
    return []
  }
}

/* =========================================================
   SPIGOT
========================================================= */

async function searchSpigot(
  filters: SearchFilters
): Promise<MinecraftResource[]> {
  if (!filters.query) {return []} // Spigot API requires a query
  // If requesting types and plugin is not one of them, skip Spigot
  if (filters.types?.length && !filters.types.includes("plugin")) {
    return []
  }

  try {
    const res = await fetch(
      `https://api.spiget.org/v2/search/resources/${encodeURIComponent(filters.query)}?size=50`
    )
    const data: any = await res.json()
    
    // Filter out incompatible Spigot plugins (Bungee, Velocity, Folia-only)
    const filteredData = (data || []).filter(isArclightCompatibleSpigotPlugin)

    const results = filteredData.map(
      (m: any): MinecraftResource => ({
        id: String(m.id),
        provider: "spigot",
        name: m.name,
        description: m.tag,
        type: "plugin",
        loaders: ["spigot"],
        versions: [],
        side: "server",
        downloads: m.downloads || 0,
        updatedAt: new Date(m.updateDate * 1000).toISOString(),
        url: `https://spigotmc.org/resources/${m.id}`,
      })
    )

    if (filters.minecraftVersions?.length && results.length > 0) {
      const compatibleResults: MinecraftResource[] = []
      // Limit to top 15 results for performance
      const checkList = results.slice(0, 15)

      await Promise.all(
        checkList.map(async (r: MinecraftResource) => {
          try {
            const versionsRes = await fetch(
              `https://api.spiget.org/v2/resources/${r.id}/versions`
            )
            const versionsData: any = await versionsRes.json()

            const compatible = (versionsData || []).some((v: any) => {
              if (!v.name) {return false}
              return filters.minecraftVersions!.some(reqVer => isSpigotVersionCompatible(reqVer, v.name))
            })

            if (compatible) {
              r.versions = (versionsData || []).map((v: any) => v.name).filter(Boolean)
              compatibleResults.push(r)
            }
          } catch (err) {
            console.error(`Failed to fetch Spigot versions for resource ${r.id}:`, err)
          }
        })
      )
      return compatibleResults
    }

    return results
  } catch (err) {
    console.error("Spigot search failed:", err)
    return []
  }
}

/* =========================================================
   FILTERS
========================================================= */

function applyFilters(
  resources: MinecraftResource[],
  filters: SearchFilters
) {
  return resources.filter(r => {
    if (filters.types?.length && !filters.types.includes(r.type)) {return false}
    if (filters.providers?.length && !filters.providers.includes(r.provider)) {return false}
    if (filters.loaders?.length && !r.loaders.some(l => filters.loaders!.includes(l))) {return false}
    if (filters.minecraftVersions?.length && !r.versions.some(v => filters.minecraftVersions!.includes(v))) {return false}
    if (filters.side?.length && !filters.side.includes(r.side)) {return false}
    if (filters.categories?.length && !r.categories?.some(c => filters.categories!.includes(c))) {return false}
    if (filters.verifiedOnly && !r.verified) {return false}
    if (filters.featuredOnly && !r.featured) {return false}
    if (filters.minDownloads && r.downloads < filters.minDownloads) {return false}
    return true
  })
}

/* =========================================================
   SORTING
========================================================= */

function sortResources(
  resources: MinecraftResource[],
  sortBy: SortBy
) {
  return resources.sort((a, b) => {
    switch (sortBy) {
      case "downloads":
        return b.downloads - a.downloads
      case "updated":
        return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      case "name":
        return a.name.localeCompare(b.name)
      case "relevance":
      default:
        return semanticScore(b) - semanticScore(a)
    }
  })
}

/* =========================================================
   HELPERS
========================================================= */

function semanticScore(r: MinecraftResource) {
  let score = 0
  score += r.downloads / 1000
  if (r.verified) {score += 500}
  if (r.featured) {score += 300}
  if (r.provider === "modrinth") {score += 100}
  return score
}

function dedupeResources(resources: MinecraftResource[]) {
  const map = new Map<string, MinecraftResource>()
  for (const r of resources) {
    const key = r.name.toLowerCase()
    if (!map.has(key)) {
      map.set(key, r)
      continue
    }
    const existing = map.get(key)!
    if (r.downloads > existing.downloads) {
      map.set(key, r)
    }
  }
  return [...map.values()]
}

function detectModrinthType(type: string, loaders: string[]): ResourceType {
  if (type === "modpack") {return "modpack"}
  if (type === "shader") {return "shader"}
  if (type === "resourcepack") {return "resourcepack"}
  if (type === "plugin") {return "plugin"}
  
  const pluginLoaders = ["paper", "spigot", "bukkit", "velocity", "waterfall", "bungeecord", "folia"]
  if (loaders.some(l => pluginLoaders.includes(l.toLowerCase()))) {return "plugin"}
  
  return "mod"
}

function detectSide(client: string, server: string): Side {
  if (client === "required" && server === "unsupported") {return "client"}
  if (server === "required" && client === "unsupported") {return "server"}
  return "both"
}

function mapCurseForgeClass(classId: number): ResourceType {
  switch (classId) {
    case 5: return "plugin"
    case 6: return "mod"
    case 4471: return "modpack"
    case 12: return "resourcepack"
    case 6552: return "shader"
    default: return "unknown"
  }
}

function extractCurseForgeLoaders(mod: any): Loader[] {
  const loaders = new Set<Loader>()
  
  if (mod.classId === 5) {
    loaders.add("bukkit")
    loaders.add("spigot")
    loaders.add("paper")
  }
  
  for (const f of mod.latestFilesIndexes || []) {
    const l = f.modLoader;
    if (typeof l === 'string') {
      const lower = l.toLowerCase();
      if (lower === "fabric") {loaders.add("fabric")}
      if (lower === "forge") {loaders.add("forge")}
      if (lower === "neoforge") {loaders.add("neoforge")}
    } else if (typeof l === 'number') {
      if (l === 4) {loaders.add("fabric")}
      if (l === 1) {loaders.add("forge")}
      if (l === 6) {loaders.add("neoforge")}
    }
  }
  return [...loaders]
}

function extractCurseForgeVersions(mod: any): string[] {
  const versions = new Set<string>()
  for (const f of mod.latestFilesIndexes || []) {
    if (f.gameVersion) {versions.add(f.gameVersion)}
  }
  return [...versions]
}

/* =========================================================
   COMPATIBILITY HELPERS
========================================================= */

function isVersionCompatible(reqVersion: string, depVersion: string): boolean {
  const req = reqVersion.trim()
  const dep = depVersion.trim().toLowerCase()

  if (dep === req.toLowerCase()) {return true}

  // Handle wildcard e.g., 1.21.x or 1.21.*
  if (dep.endsWith(".x") || dep.endsWith(".*")) {
    const prefix = dep.slice(0, -2) // e.g. "1.21"
    return req === prefix || req.startsWith(prefix + ".")
  }

  // Handle simple range/comparison operators like >=1.20 or <=1.21 or >1.20 etc.
  const match = dep.match(/^([><]=?)\s*([0-9.]+)/)
  if (match) {
    const op = match[1]
    const depVerStr = match[2]
    return compareVersions(req, depVerStr, op)
  }

  // General fallback
  return dep.includes(req.toLowerCase()) || req.toLowerCase().includes(dep)
}

function compareVersions(v1: string, v2: string, op: string): boolean {
  const parse = (v: string) => v.split(".").map(x => parseInt(x, 10) || 0)
  const p1 = parse(v1)
  const p2 = parse(v2)

  const len = Math.max(p1.length, p2.length)
  for (let i = 0; i < len; i++) {
    const n1 = p1[i] || 0
    const n2 = p2[i] || 0
    if (n1 !== n2) {
      if (op === ">=" || op === ">") {return n1 > n2}
      if (op === "<=" || op === "<") {return n1 < n2}
    }
  }
  return op.includes("=") // equal
}

function isSpigotVersionCompatible(mcVersion: string, versionObjName: string): boolean {
  const cleanMc = mcVersion.trim().toLowerCase()
  const cleanSpigot = versionObjName.trim().toLowerCase()

  if (cleanSpigot.includes(cleanMc)) {return true}

  // e.g. if cleanMc is "1.21.1", check "1.21"
  const majorMinor = cleanMc.split(".").slice(0, 2).join(".") // "1.21"
  if (cleanSpigot.includes(majorMinor)) {return true}

  return false
}

function isArclightCompatibleSpigotPlugin(m: any): boolean {
  // Avoid Bungee categories (2: Bungee - Spigot, 3: Bungee - Proxy)
  if (m.category?.id === 2 || m.category?.id === 3) {return false}

  const name = (m.name || "").toLowerCase()
  const tag = (m.tag || "").toLowerCase()

  // Exclude Bungee plugins
  if (name.includes("bungee") && !name.includes("spigot") && !name.includes("bukkit") && !name.includes("paper")) {
    return false
  }
  if (tag.includes("bungee") && !tag.includes("spigot") && !tag.includes("bukkit") && !tag.includes("paper")) {
    return false
  }
  
  // Exclude Velocity/Folia-only plugins
  if (name.includes("velocity plugin") || tag.includes("velocity plugin") || name.includes("velocity only") || tag.includes("velocity only")) {
    return false
  }
  if (name.includes("folia only") || tag.includes("folia only")) {
    return false
  }

  return true
}

function extractModrinthLoaders(categories: string[]): Loader[] {
  const validLoaders = ["fabric", "forge", "neoforge", "quilt", "paper", "spigot", "bukkit", "velocity", "waterfall", "bungeecord", "folia"]
  const loaders = new Set<Loader>()
  for (const c of categories) {
    const lower = c.toLowerCase()
    if (validLoaders.includes(lower)) {
      loaders.add(lower as Loader)
    }
  }
  return Array.from(loaders)
}
