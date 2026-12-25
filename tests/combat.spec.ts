import { Agent, Enemy } from "../lib/dungeon"
import { enemiesAttack, GameState, resetState } from "../lib/gameLoop"
import { RandomNumberGenerator } from "../lib/utilties"
import { attackSummary, groupEnemies } from "../src/combat"

function foe(id: number, name = "a cultist"): Enemy {
  return {
    id,
    name,
    room: 0,
    class: "peon",
    isEnemy: true,
    health: 1,
    attack: 1,
    defense: 1,
    statuses: [],
    inventory: [],
  }
}

test("group only living enemies with identical names and target one at a time", () => {
  const friend: Agent = { ...foe(13), isEnemy: false }
  const dead: Enemy = { ...foe(12), statuses: ["dead"] }
  const agents = [foe(4), foe(10, "a giant cultist"), foe(8), foe(2), friend, dead]
  const groups = groupEnemies(agents)
  expect(groups.map((g) => [g.target.id, g.members.length])).toEqual([
    [8, 3],
    [10, 1],
  ])
  expect(groupEnemies(agents.filter((a) => a.id !== 8))[0].target.id).toBe(4)
})

test.each([
  [0, "All miss."],
  [1, "1 hits, 2 miss."],
  [2, "2 hit, 1 misses."],
  [3, "All hit."],
] as const)("summarize %i hits without reading the attack text", (hits, expected) => {
  const attackers = [0, 1, 2].map((id) => ({ ...foe(id, "a sphinx"), attackHit: id < hits }))
  expect(attackSummary(attackers)).toBe("3 sphinxes attack. " + expected)
})

test("hit flags match damage and expire along with the attack messages", () => {
  RandomNumberGenerator.setSeed(17)
  const state: GameState = {
    id: 0,
    message: "",
    turn: 1,
    end: false,
    doors: [],
    player: { health: 10, maxHealth: 10, defense: 0, attack: 1, statuses: [], inventory: [] },
    agents: [foe(1), { ...foe(2), attack: 0 }],
  }
  const round = enemiesAttack(state)
  expect(round.player.health).toBe(9)
  expect(round.agents.map((a) => a.attackHit)).toEqual([true, false])
  expect(resetState(round).agents).toEqual(state.agents)
})
