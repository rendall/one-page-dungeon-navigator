export type DungeonSource = { seed: string; tags: string; file?: string }

// A bare seed selects its bundled settings. An explicit variant needs its own export.
export function findDungeon(params: URLSearchParams, catalog: DungeonSource[]): DungeonSource | undefined {
  if (!params.has("seed")) return
  const raw = params.get("seed")
  const seed = /^\d{1,10}$/.test(raw) ? String(Number(raw)) : raw
  const tags = params.get("tags") ?? ""
  return catalog.find((entry) => entry.seed === seed && (!tags || entry.tags === tags)) ?? { seed, tags }
}

export function dungeonUrl(base: string, source: DungeonSource): URL {
  const url = new URL(base)
  url.searchParams.set("seed", source.seed)
  if (source.tags) url.searchParams.set("tags", source.tags)
  else url.searchParams.delete("tags")
  return url
}
