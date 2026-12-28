import { Agent, Enemy, isEnemy } from "../lib/dungeon"
import { deAAn, pluralize } from "../lib/utilties"

// Keep the log in attack order. Like the V shortcut, each button attacks the
// highest living ID in its group, so repeated taps focus on the same enemy.
export function groupEnemies(agents: Agent[]) {
  const groups = new Map<string, Enemy[]>()
  for (const agent of agents) {
    if (!isEnemy(agent) || agent.statuses.includes("dead")) continue
    const group = groups.get(agent.name)
    if (group) group.push(agent)
    else groups.set(agent.name, [agent])
  }
  return Array.from(groups.values(), (members) => ({
    members,
    target: members.reduce((a, b) => (a.id > b.id ? a : b)),
  }))
}

export function attackSummary(attackers: Enemy[], fleeing = false): string {
  const count = attackers.length
  const hits = attackers.filter((enemy) => enemy.attackHit).length
  const misses = count - hits
  const intro = fleeing
    ? `${count} enemies attack as you flee.`
    : `${count} ${pluralize(deAAn(attackers[0].name))} attack.`
  if (!hits) return intro + " All miss."
  if (!misses) return intro + " All hit."
  return `${intro} ${hits} ${hits === 1 ? "hits" : "hit"}, ${misses} ${misses === 1 ? "misses" : "miss"}.`
}
