import { createMenaceManifest } from "../../lib/agentKeeper"
import { Balance, bossGearCount, maxArmorBonus, maxAttackBonus, splitGear } from "../../lib/balance"
import { DoorType, Enemy, isEnemy, JsonDungeon, Player } from "../../lib/dungeon"
import { analyzeDungeon, parseDungeon } from "../../lib/parseDungeon"
import { bonuses, encounter, initialHealth, power, strike, survival } from "./combat"
import { defaultWidth, plan, prepare } from "./routes"

type Site = ReturnType<typeof prepare>[number]

// Items with equal bonuses are interchangeable for combat. Prefer moving
// fewer items and break ties in inventory order, without drawing random numbers.
function choices(boss: Enemy) {
  const items = boss.inventory.slice(-bossGearCount)
  const byBonus = new Map<string, number[]>()
  for (let mask = 0; mask < 1 << items.length; mask++) {
    const slots = items.map((_, i) => i).filter((i) => mask & (1 << i))
    if (slots.length > 3) continue
    const { attack, armor } = bonuses(slots.map((i) => items[i]))
    const key = attack + "," + armor
    if (!byBonus.has(key) || byBonus.get(key).length > slots.length) byBonus.set(key, slots)
  }
  return Array.from(byBonus.values())
}

// A successful hit has to take health *below* zero. Try progressively
// longer fights when the short one would be too easy. Never raise health.
function healthOptions(health: number, damage: number, chance: number) {
  const required = Math.floor(health / damage) + 1
  if (required / chance <= 12) return [health]
  const options = new Set<number>()
  for (let swings = 10; swings <= 32; swings += 2) {
    const hits = Math.max(2, Math.floor(swings * chance + 1e-10))
    options.add(Math.min(health, hits * damage - 1))
  }
  return Array.from(options)
}

// Prefer the 15–70% band. Aim a little below 30% on the original route,
// since moving loot can open up a better route. Pacing targets are soft.
function cost(win: number, reach: number, items: number, bossSwings: number, roomSwings: number) {
  return (
    Math.abs(win - 0.22) +
    (win < 0.15 ? 3 : win > 0.7 ? 1 : 0) +
    0.01 * items +
    0.1 * Math.abs(reach - 0.62) +
    0.012 * Math.max(0, bossSwings - 12) +
    0.006 * Math.max(0, roomSwings - 16) +
    0.001 * roomSwings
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

  function approach(target: Site, reward: ReturnType<typeof bonuses>) {
    let state = start
    let { attack, armor } = initial
    const hero = () => ({
      attack: player.attack + Math.min(attack, maxAttackBonus),
      defense: player.defense + Math.min(armor, maxArmorBonus),
      armor: Math.min(armor, maxArmorBonus),
    })
    for (const site of earlier) {
      if (site.foes.length) state = encounter(state, max, hero(), site.foes, site.room.id !== 0).state
      attack += site.attack + (site === target ? reward.attack : 0)
      armor += site.armor + (site === target ? reward.armor : 0)
      if (site.potions)
        state = Array(site.potions * (max + 1))
          .fill(0)
          .concat(state)
    }
    return { state, hero: hero() }
  }

  let best: Balance
  let lowest = Infinity
  for (const slots of choices(boss)) {
    const { inventory, drops } = splitGear(boss.inventory, slots)
    const reward = bonuses(drops)
    const adjusted = { ...boss, inventory }
    const stats = power(adjusted)
    // An empty selection always competes, even if the boss is the first fight.
    const targets = slots.length ? earlier.filter((site) => site.foes.length) : [undefined]
    for (const target of targets) {
      const { state, hero } = approach(target, reward)
      const reach = survival(state)
      const { damage, chance } = strike(hero, stats)
      for (const health of healthOptions(boss.health, damage, chance)) {
        const foes = final.foes.map((e) => (e === boss ? { ...adjusted, health } : e))
        const fight = encounter(state, max, hero, foes, final.room.id !== 0)
        const swings = (Math.floor(health / damage) + 1) / chance
        const score = cost(survival(fight.state), reach, slots.length, swings, fight.swings)
        if (score < lowest) {
          lowest = score
          best = target ? { health, reward: { room: target.room.id, slots } } : { health }
        }
      }
    }
  }
  return best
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
    player,
    boss
  )
}

// The generator shares a request deadline with Chromium. Limit the number
// of unfinished paths on live requests, especially on sprawling maps.
export function planLiveBalance(input: JsonDungeon) {
  const rooms = input.rects.length - input.doors.length
  return planBalance(input, rooms > 50 ? 8 : 32)
}
