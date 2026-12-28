import { Enemy, isPlayer, Mortal } from "./dungeon"
import { isArmor, isMagic, isWeapon } from "./utilties"

// Limit equipment only. A companion or one-shot enchantment can still help.
export const maxAttackBonus = 4
export const maxArmorBonus = 5

// Fraction of the target's defense power added to the player's roll starting
// on the fourth swing against the same target.
export const maxMissStreak = 6
export const accuracyBonus = (misses: number) => 0.1 * Math.max(0, Math.min(misses, maxMissStreak) - 2)

export const calculateMagicBonus = (mortal: Mortal): number =>
  mortal.inventory?.reduce<number>((bonus: number, item: string) => (isMagic(item) ? bonus + 1 : bonus), 0)
export const itemBoost = ({ inventory, boost }: Mortal) => (boost && inventory.includes(boost.item) ? boost.attack : 0)
export const equipmentAttack = (mortal: Mortal) => {
  const bonus =
    mortal.inventory?.reduce(
      (bonus, item) => (isWeapon(item) ? bonus + (item.includes("sharpened ") ? 2 : 1) : bonus),
      calculateMagicBonus(mortal)
    ) ?? 0
  return isPlayer(mortal) && mortal.balanced ? Math.min(bonus, maxAttackBonus) : bonus
}
export const calculateAttackBonus = (mortal: Mortal) => equipmentAttack(mortal) + itemBoost(mortal)
export const calculateDefenseBonus = (mortal: Mortal) => {
  const bonus =
    mortal.inventory?.reduce((bonus, item) => (isArmor(item) ? bonus + 1 : bonus), calculateMagicBonus(mortal)) ?? 0
  return isPlayer(mortal) && mortal.balanced ? Math.min(bonus, maxArmorBonus) : bonus
}

// Slots 0–5 index the last six items. Boss creation prepends the optional
// named trophy or quest artifact, which always stays with the boss.
export const bossGearCount = 6
export type Balance = { boost: Mortal["boost"] | null; reward?: { room: number; slots: number[] } }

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
export function equipBoss(enemies: Enemy[], { boost, reward }: Balance) {
  const boss = enemies.find((e) => e.class === "boss")
  if (!boss) return
  // Default combat kills the lowest ID last. Keep these items out of the
  // guard's combat stats until the player searches the body.
  if (reward && reward.room !== boss.room) {
    const guard = enemies.find((e) => e.room === reward.room)
    if (guard) {
      const { inventory, drops } = splitGear(boss.inventory, reward.slots)
      guard.drops = drops
      boss.inventory = inventory
    }
  }
  if (boost && boss.inventory.includes(boost.item)) boss.boost = boost
}
