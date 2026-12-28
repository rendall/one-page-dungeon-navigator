import { createMenaceManifest } from "../../lib/agentKeeper"
import {
  DoorType,
  Dungeon,
  Enemy,
  isEnemy,
  isItemNote,
  isInteractive,
  JsonDungeon,
  Player,
  Room,
} from "../../lib/dungeon"
import { formatDungeonText } from "../../lib/dungeonText"
import { interactionRewards } from "../../lib/interactions"
import { analyzeDungeon, parseDungeon } from "../../lib/parseDungeon"
import { doKeysMatchKeyholes } from "../../lib/utilties"
import { bonuses, encounter, Health, initialHealth, lineup, playerPower, power, survival } from "./combat"

const potion = "a potion of healing"
const isKey = (item: string) => item.endsWith("key")
const doses = (items: string[]) => items.filter((item) => item === potion).length

export function roomLoot(room: Room, player: Player, enemies: Enemy[]) {
  const items = enemies.flatMap((e) => e.inventory.concat(e.drops ?? []))
  for (const note of room.notes ?? []) {
    if (isItemNote(note)) items.push(...note.items)
    // Only unconditionally available rewards. Avoid spending gold, trading
    // quest items, or guessing how the player uses a one-shot interaction.
    if (
      isInteractive(note) &&
      (note.type === "curious" ? note.action.startsWith("spawns ") : note.kind === "disposal")
    ) {
      items.push(...interactionRewards(note, player))
    }
  }
  return items
}

export function prepare(dungeon: Dungeon, player: Player, enemies: Enemy[]) {
  return dungeon.rooms.map((room) => {
    const foes = enemies.filter((e) => e.room === room.id)
    const loot = roomLoot(room, player, foes)
    return {
      room,
      foes,
      defenders: lineup(foes),
      loot,
      boss: foes.some((e) => e.class === "boss"),
      keys: loot.filter(isKey),
      potions: doses(loot),
      ...bonuses(loot),
    }
  })
}

type Site = ReturnType<typeof prepare>[number]
type Entry = { site: Site; spend: boolean }
type Fight = {
  room: number
  attack: number
  defense: number
  potions: number
  swings: number
  survival: number
  risk: number
}
type Route = {
  visited: Set<number>
  keys: string[]
  gear: ReturnType<typeof bonuses>
  state: Health
  survival: number
  fights: Fight[]
}

function expectedPotions(state: Health, max: number) {
  const mass = survival(state)
  return mass ? state.reduce((sum, p, i) => sum + p * Math.floor(i / (max + 1)), 0) / mass : 0
}

function enter(route: Route, { site, spend }: Entry, player: Player) {
  const max = player.maxHealth
  const { room, foes, keys, attack, armor, potions } = site
  if (spend) route.keys = []
  route.visited.add(room.id)
  if (foes.length) {
    const hero = playerPower(player, route.gear.attack, route.gear.armor)
    const { state, swings } = encounter(route.state, max, hero, site.defenders, room.id !== 0)
    const alive = Math.min(route.survival, survival(state))
    route.fights.push({
      room: room.id,
      attack: hero.attack,
      defense: hero.defense,
      potions: expectedPotions(route.state, max),
      swings,
      survival: alive,
      risk: route.survival ? 1 - alive / route.survival : 1,
    })
    route.survival = alive
    route.state = state
  }
  // Loot in a guarded room can never improve the odds of clearing it.
  route.keys.push(...keys)
  route.gear.attack += attack
  route.gear.armor += armor
  if (potions)
    route.state = Array(potions * (max + 1))
      .fill(0)
      .concat(route.state)
}

// A cleared room is safe to revisit. Steel doors and portcullises unlock
// from the reverse side. A searched room reveals its secret exits.
function frontier(sites: Map<number, Site>, route: Route, secrets: boolean) {
  const options = new Map<number, Entry>()
  route.visited.forEach((id) => {
    for (const exit of sites.get(id).room.exits) {
      if (exit.to === "outside" || route.visited.has(exit.to)) continue
      if (!secrets && exit.type === DoorType.secret) continue
      if (exit.isFacing && (exit.type === DoorType.steel || exit.type === DoorType.portcullis)) continue
      const holes = exit.type === DoorType.double && exit.note?.keyholes
      if (holes && !doKeysMatchKeyholes(holes, route.keys)) continue
      if (!options.has(exit.to) || !holes) options.set(exit.to, { site: sites.get(exit.to), spend: !!holes })
    }
  })
  return Array.from(options.values())
}

function describe(route: Route) {
  return { survival: route.survival, rooms: Array.from(route.visited), fights: route.fights }
}

// Compare the chance of retaining at least each possible amount of
// health and potions. Having more remaining is never worse in this model.
function dominates(a: Health, b: Health) {
  let difference = 0
  for (let i = b.length - 1; i >= 0; i--) {
    difference += a[i] - b[i]
    if (difference < -1e-13 * b[i]) return false
  }
  return true
}

// Keep several orders of exploration alive. A wider search can find better
// detours. This is a lower bound on the best route under the combat model.
export const defaultWidth = 256
export function plan(sites: Site[], player: Player, secrets = true, width = defaultWidth) {
  const index = new Map(sites.map((s) => [s.room.id, s]))
  const max = player.maxHealth
  const start: Route = {
    visited: new Set(),
    keys: player.inventory.filter(isKey),
    gear: bonuses(player.inventory),
    state: initialHealth(max, player.health, doses(player.inventory)),
    survival: 1,
    fights: [],
  }
  const entrance = index.get(0)
  enter(start, { site: entrance, spend: false }, player)
  let direct: Route
  let best: Route
  let pruned = false
  let routes = [start]
  while (routes.length) {
    const next = new Map<string, Route[]>()
    for (const route of routes) {
      if (route.fights.some((f) => index.get(f.room).boss)) {
        if (
          !direct ||
          route.fights.length < direct.fights.length ||
          (route.fights.length === direct.fights.length && route.survival > direct.survival)
        )
          direct = route
        if (!best || route.survival > best.survival) best = route
        continue
      }
      if (best && route.survival <= best.survival && route.fights.length >= direct.fights.length) continue

      // Sweep unguarded branches for free. Recheck the exits each time
      // since a new key can open a gate in a room visited much earlier.
      let choices = frontier(index, route, secrets)
      let free = choices.find((e) => !e.site.foes.length && !e.spend)
      while (free) {
        enter(route, free, player)
        choices = frontier(index, route, secrets)
        free = choices.find((e) => !e.site.foes.length && !e.spend)
      }
      for (const entry of choices) {
        const candidate: Route = {
          ...route,
          visited: new Set(route.visited),
          keys: route.keys.slice(),
          gear: { ...route.gear },
          fights: route.fights.slice(),
        }
        enter(candidate, entry, player)
        // Different fight orders can reach the same rooms with different
        // remaining health. Keep distinct trade-offs until the width limit.
        const key =
          Array.from(candidate.visited)
            .sort((a, b) => a - b)
            .join(",") +
          "|" +
          candidate.keys.length
        const peers = next.get(key) ?? []
        if (!peers.some((r) => dominates(r.state, candidate.state))) {
          next.set(key, [...peers.filter((r) => !dominates(candidate.state, r.state)), candidate])
        }
      }
    }
    routes = Array.from(next.values())
      .flat()
      .sort((a, b) => b.survival - a.survival)
    // Always assess finished routes even if safer side rooms fill the beam.
    let pending = 0
    routes = routes.filter((r) => r.fights.some((f) => index.get(f.room).boss) || ++pending <= width)
    if (pending > width) pruned = true
  }
  return { direct: direct ? describe(direct) : null, best: best ? describe(best) : null, pruned }
}

export function evaluate(input: JsonDungeon, width = defaultWidth) {
  const dungeon = parseDungeon(input)
  const { player, agents } = createMenaceManifest(analyzeDungeon(dungeon), input.balance)
  const sites = prepare(dungeon, player, agents.filter(isEnemy))
  const result = plan(sites, player, true, width)
  const ordinary = sites.some((s) => s.room.exits.some((e) => e.type === DoorType.secret))
    ? plan(sites, player, false, width)
    : result
  // A no-secret route is also valid with secrets enabled. Width limits can
  // otherwise hide such a route among extra branches in the larger search.
  const routes = [result, ordinary]
  const best =
    routes
      .map((r) => r.best)
      .filter(Boolean)
      .sort((a, b) => b.survival - a.survival)[0] ?? null
  const direct =
    routes
      .map((r) => r.direct)
      .filter(Boolean)
      .sort((a, b) => a.fights.length - b.fights.length || b.survival - a.survival)[0] ?? null
  return {
    title: formatDungeonText(input.title),
    seed: input.seed,
    tags: input.tags ?? "",
    rooms: sites.length,
    boss: agents.filter(isEnemy).find((e) => e.class === "boss")?.name,
    direct,
    best,
    pruned: result.pruned || ordinary.pruned,
    withoutSecrets: ordinary.best?.survival ?? null,
    encounters: sites.map(({ room, foes, loot, boss }) => ({
      room: room.id,
      boss,
      enemies: foes.map((e) => ({
        name: e.name,
        kind: e.class,
        inventory: e.inventory,
        health: e.health,
        ...power(e),
      })),
      loot,
    })),
  }
}
