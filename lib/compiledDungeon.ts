import type { Quest } from "./quest"
import type { MenaceManifest } from "./agentKeeper"
import type { ArtifactDiscovery, Dungeon } from "./dungeon"

// Bump with the static and API paths when the serialized contract changes.
export const formatVersion = 1
export const dungeonDirectory = `dungeons/v${formatVersion}`
export const dungeonEndpoint = `/api/v${formatVersion}/dungeon`

export type PlayableDungeon = Pick<Dungeon, "title" | "story" | "rooms" | "doors"> & { quest?: Quest }

export type MapGeometry = {
  bounds: [number, number, number, number]
  centers: Record<number, [number, number]>
}

export type CompiledDungeon = PlayableDungeon &
  Pick<Dungeon, "version" | "seed" | "tags"> & {
    format: typeof formatVersion
    manifest: MenaceManifest
    artifact?: string
    artifactDiscovery?: ArtifactDiscovery
    combatSeed: number
    map: MapGeometry
  }

export type CompiledPair = { dungeon: CompiledDungeon; svg: string }
