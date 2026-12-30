import type { Enemy, EnemyCondition } from "./dungeon"
import { addCount, capitalize, groupAgents, tallyArray, toThe, toWords } from "./utilties"

// The room and attack button share the same assessment. A living opponent
// at zero still takes one successful hit to defeat.
export function enemyCondition(enemy: Enemy): EnemyCondition | undefined {
  if (enemy.health < 0 || enemy.statuses.includes("dead")) return
  const max = enemy.maxHealth ?? enemy.health
  if (enemy.health <= max / 4) return "near defeat"
  if (enemy.health <= max / 2) return "badly wounded"
  if (enemy.health < max) return "wounded"
}

// Keep the room description and the attack controls grouped by the same names.
export function enemiesByName(enemies: Enemy[]) {
  const groups = new Map<string, Enemy[]>()
  for (const enemy of enemies) {
    const group = groups.get(enemy.name)
    if (group) group.push(enemy)
    else groups.set(enemy.name, [enemy])
  }
  return groups
}

export function describeOpponents(enemies: Enemy[]): string {
  const healthy: string[] = []
  const lines: string[] = []
  enemiesByName(enemies).forEach((members, name) => {
    const injuries = tallyArray(members.map(enemyCondition).filter(Boolean))
    if (!injuries.length) {
      for (const member of members) healthy.push(member.name)
      return
    }

    const [hurt, condition] = injuries[0]
    if (members.length === 1) lines.push(`${capitalize(toThe(name))} is ${condition}.`)
    else if (hurt === members.length) lines.push(`${capitalize(addCount(hurt, name))} are ${condition}.`)
    else {
      // Keep the total clear even when only one member of a group is hurt.
      lines.push(`${capitalize(addCount(members.length, name))} are here.`)
      for (const [count, injury] of injuries) {
        lines.push(`${capitalize(toWords(count))} ${count === 1 ? "is" : "are"} ${injury}.`)
      }
    }
  })
  if (healthy.length) lines.push(groupAgents(healthy))
  return lines.join(" ")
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
