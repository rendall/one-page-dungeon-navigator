import type { Enemy, EnemyCondition } from "./dungeon"
import { toThe } from "./utilties"

// The button describes the opponent's overall condition. A living opponent
// at zero still takes one successful hit to defeat.
export function enemyCondition(enemy: Enemy): EnemyCondition | undefined {
  if (enemy.health < 0 || enemy.statuses.includes("dead")) return
  const max = enemy.maxHealth ?? enemy.health
  if (enemy.health <= max / 4) return "near defeat"
  if (enemy.health <= max / 2) return "badly wounded"
  if (enemy.health < max) return "wounded"
}

// The log describes the blow relative to what remained just before it.
// Only a change of condition earns a reaction, even if several bands are crossed.
export function describeHit(before: Enemy, after: Enemy): string {
  const name = toThe(before.name)
  // Only surviving hits get here. A hit from zero goes straight to defeat.
  const fraction = (before.health - after.health) / before.health
  const impact =
    before.class === "peon"
      ? `You wound ${name}.`
      : fraction <= 0.2
      ? `You graze ${name}.`
      : fraction < 1 / 3
      ? `You hit ${name}.`
      : fraction < 0.5
      ? `You land a solid blow on ${name}.`
      : `You land a heavy blow on ${name}.`
  const condition = enemyCondition(after)
  const reaction = condition && condition !== enemyCondition(before) && before.reactions?.[condition]
  return reaction ? impact + " " + reaction : impact
}
