import { itemBoost, maxArmorBonus, maxAttackBonus } from "../../lib/balance"
import { Enemy, Mortal, Player } from "../../lib/dungeon"
import { isArmor, isMagic, isWeapon } from "../../lib/utilties"

export type Power = { attack: number; defense: number; armor: number }

// Mirror attackBy in lib/gameLoop. Defense affects the roll, but only
// equipment absorbs damage. Magic items can also be weapons or armor.
export function bonuses(items: string[]) {
  let attack = 0,
    armor = 0
  for (const item of items) {
    if (isMagic(item)) {
      attack++
      armor++
    }
    if (isWeapon(item)) attack += item.includes("sharpened ") ? 2 : 1
    if (isArmor(item)) armor++
  }
  return { attack, armor }
}

export function power(mortal: Mortal): Power {
  const { attack, armor } = bonuses(mortal.inventory)
  return { attack: mortal.attack + attack + itemBoost(mortal), defense: mortal.defense + armor, armor }
}

export function playerPower(player: Player, attack: number, armor: number): Power {
  if (player.balanced) {
    attack = Math.min(attack, maxAttackBonus)
    armor = Math.min(armor, maxArmorBonus)
  }
  return { attack: player.attack + attack + itemBoost(player), defense: player.defense + armor, armor }
}

// Area where A * U > D * V for independent uniform U and V.
export function hitChance(attack: number, defense: number) {
  if (attack <= 0) return 0
  return attack < defense ? attack / (2 * defense) : 1 - defense / (2 * attack)
}

export function strike(attacker: Power, defender: Power) {
  return {
    chance: hitChance(attacker.attack, defender.defense),
    damage: Math.max(1, attacker.attack - defender.armor),
  }
}

// Zero health is still alive. Count landed hits, excluding misses.
export function hitsToDefeat(health: number, damage: number) {
  return Math.floor(health / damage) + 1
}

// Index = health + potions * (maxHealth + 1). Zero health is alive. Each
// positive loss moves down, even when automatic healing consumes a potion.
// Missing probability mass represents death on this or an earlier encounter.
export type Health = number[]
export const survival = (state: Health) => state.reduce((sum, p) => sum + p, 0)
export function initialHealth(max: number, current: number, potions: number): Health {
  const state = Array((max + 1) * (potions + 1)).fill(0)
  state[current + potions * (max + 1)] = 1
  return state
}

// Every living enemy attacks before the game checks for a lethal volley.
// Convolving the attacks keeps overkill from consuming multiple potions.
function volley(foes: Power[], player: Power) {
  let losses = [1]
  for (const foe of foes) {
    const { chance, damage } = strike(foe, player)
    const next = Array(losses.length + damage).fill(0)
    losses.forEach((p, i) => {
      next[i] += p * (1 - chance)
      next[i + damage] += p * chance
    })
    losses = next
  }
  return losses
}

function wounded(index: number, damage: number, width: number) {
  return index - Math.min(damage, (index % width) + 1)
}

// After each enemy volley the player attempts one hit. A miss restarts
// the same problem with fewer resources, except when everyone missed.
// Sum that self-loop geometrically and propagate downward in one pass.
export function landHit(state: Health, max: number, losses: number[], chance: number, enemiesFirst = true): Health {
  const pending = state.map(() => 0)
  const hit = state.map(() => 0)
  if (chance === 0) return hit
  const miss = 1 - chance
  for (let i = state.length - 1; i >= 0; i--) {
    const incoming = pending[i] + state[i] * (enemiesFirst ? 1 : miss)
    const attempts = incoming / (1 - losses[0] * miss)
    hit[i] += chance * ((enemiesFirst ? 0 : state[i]) + attempts * losses[0])
    for (let damage = 1; damage < losses.length; damage++) {
      if (!losses[damage]) continue
      const next = wounded(i, damage, max + 1)
      if (next < 0) break
      const p = attempts * losses[damage]
      hit[next] += p * chance
      pending[next] += p * miss
    }
  }
  return hit
}

// Compute equipment once per lineup. Every route attacks the highest living
// ID first, like the default Attack command.
export function lineup(enemies: Enemy[]) {
  return [...enemies].sort((a, b) => b.id - a.id).map((enemy) => ({ ...power(enemy), health: enemy.health }))
}

export function encounter(
  state: Health,
  max: number,
  player: Power,
  defenders: ReturnType<typeof lineup>,
  arrival = true
) {
  let swings = 0
  for (let i = 0; i < defenders.length; i++) {
    const { chance, damage } = strike(player, defenders[i])
    const hits = hitsToDefeat(defenders[i].health, damage)
    const losses = volley(defenders.slice(i), player)
    swings += hits / chance
    for (let n = 0; n < hits; n++) {
      state = landHit(state, max, losses, chance, arrival)
      // Killed enemies never retaliate. Remaining foes attack before
      // the next player swing, including the first swing at a new target.
      arrival = true
    }
  }
  return { state, swings }
}
