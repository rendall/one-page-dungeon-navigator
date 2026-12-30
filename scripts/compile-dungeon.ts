import { createMenaceManifest, MenaceManifest } from "../lib/agentKeeper"
import { CompiledPair, formatVersion, PlayableDungeon } from "../lib/compiledDungeon"
import { DoorType, isEnemy, JsonDungeon } from "../lib/dungeon"
import { analyzeDungeon, parseDungeon } from "../lib/parseDungeon"
import { doKeysMatchKeyholes, RandomNumberGenerator } from "../lib/utilties"
import { roomLoot } from "./balance/routes"
import { prepareMap } from "./prepare-map"

// A structural check, independent of combat odds. Assume success in fights
// and searches. A key behind its own gate cannot help open that gate.
function checkProgression({ rooms, doors }: PlayableDungeon, { player, agents }: MenaceManifest) {
  const byId = new Map(rooms.map((room) => [room.id, room]))
  const doorIds = new Set(doors.map((door) => door.id))
  if (!byId.has(0)) throw new Error("Missing entrance")
  for (const room of rooms) {
    for (const exit of room.exits) {
      if (!doorIds.has(exit.door?.id) || (exit.to !== "outside" && !byId.has(exit.to))) {
        throw new Error(`Invalid exit in room ${room.id}`)
      }
    }
  }

  const enemies = agents.filter(isEnemy)
  if (enemies.some((a) => !byId.has(a.room))) throw new Error("Enemy outside the dungeon")
  const reached = new Set([0])
  const isKey = (item: string) => item.endsWith("key")
  const keys = player.inventory.filter(isKey)
  const pending = [byId.get(0)]
  const gates: { to: number; holes: string }[] = []
  while (pending.length) {
    const room = pending.pop()
    const loot = roomLoot(
      room,
      player,
      enemies.filter((e) => e.room === room.id)
    )
    keys.push(...loot.filter(isKey))
    for (const exit of room.exits) {
      if (exit.to === "outside" || reached.has(exit.to)) continue
      if (exit.isFacing && (exit.type === DoorType.steel || exit.type === DoorType.portcullis)) continue
      if (exit.note?.keyholes) {
        gates.push({ to: exit.to, holes: exit.note.keyholes })
        continue
      }
      reached.add(exit.to)
      pending.push(byId.get(exit.to))
    }
    if (!pending.length) {
      // Optimistically allow any collection order. Spending keys here would
      // reject maps that require opening two gates in a different order.
      const gate = gates.find(
        ({ to, holes }) => !reached.has(to) && keys.some((_, i) => doKeysMatchKeyholes(holes, keys.slice(0, i + 1)))
      )
      if (gate) {
        reached.add(gate.to)
        pending.push(byId.get(gate.to))
      }
    }
  }
  if (reached.size !== rooms.length) throw new Error("Unreachable rooms or missing keys")
}

// Both the build and Netlify supply an already planned source. Parsing resets
// the game seed even when the live balance search just used the same generator.
export function compileDungeon(input: JsonDungeon, rawSvg: string): CompiledPair {
  const source = parseDungeon(input)
  const { svg, map } = prepareMap(rawSvg, source)
  const analysis = analyzeDungeon(source)
  const manifest = createMenaceManifest(analysis, source.balance)
  const combatSeed = RandomNumberGenerator.getInstance().state
  checkProgression(source, manifest)
  const { version, seed, tags, title, story, rooms, doors } = source
  return {
    svg,
    dungeon: {
      format: formatVersion,
      version,
      seed,
      tags,
      title,
      story,
      rooms,
      doors,
      map,
      manifest,
      artifact: analysis.artifact,
      artifactDiscovery: analysis.artifactDiscovery,
      combatSeed,
    },
  }
}
