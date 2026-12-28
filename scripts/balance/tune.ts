import { createMenaceManifest } from "../../lib/agentKeeper"
import { Balance, bossGearCount, splitGear } from "../../lib/balance"
import { DoorType, Enemy, isEnemy, JsonDungeon, Player } from "../../lib/dungeon"
import { analyzeDungeon, parseDungeon } from "../../lib/parseDungeon"
import { getRandomElementOf, isMagic } from "../../lib/utilties"
import {
  bonuses,
  encounter,
  hitsToDefeat,
  initialHealth,
  lineup,
  playerAccuracy,
  playerPower,
  power,
  strike,
  survival,
} from "./combat"
import { defaultWidth, plan, prepare } from "./routes"

type Site = ReturnType<typeof prepare>[number]

// Items with equal bonuses are interchangeable for combat. Prefer moving
// fewer items and break ties in inventory order, without drawing random numbers.
function choices(boss: Enemy) {
  const items = boss.inventory.slice(-bossGearCount)
  const byBonus = new Map<string, number[]>()
  for (let mask = 0; mask < 1 << items.length; mask++) {
    const slots = items.map((_, i) => i).filter((i) => mask & (1 << i))
    if (slots.length > 4) continue
    const { attack, armor } = bonuses(slots.map((i) => items[i]))
    const key = attack + "," + armor
    if (!byBonus.has(key) || byBonus.get(key).length > slots.length) byBonus.set(key, slots)
  }
  return Array.from(byBonus.values()).sort((a, b) => a.length - b.length)
}

const targetSurvival = 0.8
// The planner scores one route. Moving loot opens better routes worth about
// two percentage points on average when we reevaluate the collection.
const routeTarget = targetSurvival - 0.02

export function encounterCost(win: number, reach: number, hits: number, bossSwings: number, roomSwings: number) {
  // Only ask for more danger when the approach itself meets the victory
  // target. Given arrival, the chance of clearing the final room is win / reach.
  const easyFinal = reach >= targetSurvival && win / reach > 0.95
  // Costs are in probability units. A short boss fight counts as eight
  // percentage points of error, a near-certain final room as four.
  return (
    Math.abs(win - routeTarget) +
    (win < 0.6 ? 1 : win > 0.95 ? 0.1 : 0) +
    (hits < 3 ? 0.08 : 0) +
    (easyFinal ? 0.04 : 0) +
    0.008 * Math.max(0, bossSwings - 12) +
    0.004 * Math.max(0, roomSwings - 16) +
    0.0005 * roomSwings
  )
}

// Replay a fixed route with each possible reward. Items are available
// after clearing their room, never during the encounter that grants them.
function tune(route: Site[], player: Player, boss: Enemy): Balance {
  const max = player.maxHealth
  const doses = player.inventory.filter((item) => item === "a potion of healing").length
  const start = initialHealth(max, player.health, doses)
  const initial = bonuses(player.inventory)
  const final = route[route.length - 1]
  const earlier = route.slice(0, -1)
  // Check the original inventory before removing gear. Some story artifacts
  // already appear in the dungeon, leaving the boss without a prize.
  const hasPrize = boss.inventory.length > bossGearCount

  function approach(target: Site, reward: ReturnType<typeof bonuses>) {
    let state = start
    let { attack, armor } = initial
    const hero = () => playerPower(player, attack, armor)
    for (const site of earlier) {
      if (site.foes.length) state = encounter(state, max, hero(), site.defenders, site.room.id !== 0).state
      attack += site.attack + (site === target ? reward.attack : 0)
      armor += site.armor + (site === target ? reward.armor : 0)
      if (site.potions)
        state = Array(site.potions * (max + 1))
          .fill(0)
          .concat(state)
    }
    return { state, hero: hero() }
  }

  let best: { items: string[]; attack: number; reward?: Balance["reward"] }
  let lowest = Infinity
  for (const slots of choices(boss)) {
    const { inventory, drops } = splitGear(boss.inventory, slots)
    const items = inventory.filter((item, i) => (hasPrize && i === 0) || isMagic(item) || item.startsWith("a glowing "))
    const reward = bonuses(drops)
    const adjusted = { ...boss, inventory }
    const stats = power(adjusted)
    const variants = Array.from({ length: items.length ? 4 : 1 }, (_, attack) =>
      lineup(final.foes.map((e) => (e === boss ? { ...adjusted, attack: boss.attack + attack } : e)))
    )
    // An empty selection always competes, even if the boss is the first fight.
    const targets = slots.length ? earlier.filter((site) => site.foes.length) : [undefined]
    for (const target of targets) {
      const { state, hero } = approach(target, reward)
      const reach = survival(state)
      const { chance, damage } = strike(hero, stats)
      // Boosting the boss's attack changes neither its armor nor its health.
      const hits = hitsToDefeat(boss.health, damage)
      const swings = hits * playerAccuracy(chance).swings
      for (let attack = 0; attack < variants.length; attack++) {
        const fight = encounter(state, max, hero, variants[attack], final.room.id !== 0)
        const gearCost = 0.002 * (slots.length + attack)
        const score = encounterCost(survival(fight.state), reach, hits, swings, fight.swings) + gearCost
        if (score < lowest) {
          lowest = score
          best = { items, attack }
          if (target) best.reward = { room: target.room.id, slots }
        }
      }
    }
  }
  // Draw once from the seeded generator during planning. Playing the saved
  // dungeon consumes no additional random rolls, even for duplicate gear.
  const { items, attack, reward } = best
  const boost = attack ? { item: getRandomElementOf(items), attack } : null
  return reward ? { boost, reward } : { boost }
}

// Runs offline for the collection and once per uncached Watabou export.
// Always start from the original manifest, even when refreshing a saved plan.
export function planBalance(input: JsonDungeon, width = defaultWidth): Balance | undefined {
  const dungeon = parseDungeon(input)
  const { player, agents } = createMenaceManifest(analyzeDungeon(dungeon))
  const enemies = agents.filter(isEnemy)
  const boss = enemies.find((e) => e.class === "boss")
  if (!boss) return
  const sites = prepare(dungeon, player, enemies)
  let route = plan(sites, player, true, width).best
  if (sites.some((s) => s.room.exits.some((e) => e.type === DoorType.secret))) {
    const ordinary = plan(sites, player, false, width).best
    if (ordinary && (!route || ordinary.survival > route.survival)) route = ordinary
  }
  if (!route) return
  const byId = new Map(sites.map((s) => [s.room.id, s]))
  return tune(
    route.rooms.map((id) => byId.get(id)),
    { ...player, balanced: true },
    boss
  )
}

// The generator shares a request deadline with Chromium. Limit the number
// of unfinished paths on live requests, especially on sprawling maps.
export function planLiveBalance(input: JsonDungeon) {
  const rooms = input.rects.length - input.doors.length
  return planBalance(input, rooms > 50 ? 8 : 32)
}
