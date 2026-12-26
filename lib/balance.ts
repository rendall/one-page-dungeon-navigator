import { Enemy, isPlayer, Mortal } from "./dungeon"
import { isArmor, isMagic, isWeapon } from "./utilties"

// Limit equipment only. A companion or one-shot enchantment can still help.
export const maxAttackBonus = 4
export const maxArmorBonus = 5

export const calculateMagicBonus = (mortal: Mortal): number =>
  mortal.inventory?.reduce<number>((bonus: number, item: string) => (isMagic(item) ? bonus + 1 : bonus), 0)
export const calculateAttackBonus = (mortal: Mortal) => {
  const bonus =
    mortal.inventory?.reduce(
      (bonus, item) => (isWeapon(item) ? bonus + (item.includes("sharpened ") ? 2 : 1) : bonus),
      calculateMagicBonus(mortal)
    ) ?? 0
  return isPlayer(mortal) && mortal.balanced ? Math.min(bonus, maxAttackBonus) : bonus
}
export const calculateDefenseBonus = (mortal: Mortal) => {
  const bonus =
    mortal.inventory?.reduce((bonus, item) => (isArmor(item) ? bonus + 1 : bonus), calculateMagicBonus(mortal)) ?? 0
  return isPlayer(mortal) && mortal.balanced ? Math.min(bonus, maxArmorBonus) : bonus
}

// Slots 0–5 index the last six items. Boss creation prepends the optional
// named trophy or quest artifact, which always stays with the boss.
export const bossGearCount = 6
export type Balance = { health: number; reward?: { room: number; slots: number[] } }

export function splitGear(items: string[], slots: number[]) {
  const offset = items.length - bossGearCount
  const drops: string[] = []
  const inventory = items.filter((item, i) => {
    if (i < offset || !slots.includes(i - offset)) return true
    drops.push(item)
    return false
  })
  return { inventory, drops }
}

// Called once on freshly generated enemies, before the first turn.
export function equipBoss(enemies: Enemy[], { health, reward }: Balance) {
  const boss = enemies.find((e) => e.class === "boss")
  if (!boss) return
  boss.health = health
  if (!reward || reward.room === boss.room) return

  // Default combat kills the lowest ID last. Keep these items out of the
  // guard's combat stats until the player searches the body.
  const guard = enemies.find((e) => e.room === reward.room)
  if (!guard) return
  const { inventory, drops } = splitGear(boss.inventory, reward.slots)
  guard.drops = drops
  boss.inventory = inventory
}
