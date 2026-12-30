import { createMenaceManifest } from "../lib/agentKeeper"
import { compileReactions, creatureTraits } from "../lib/creatureTraits"
import { Enemy, isEnemy } from "../lib/dungeon"
import { attackBy, game, GameState, handleAttack, resetState } from "../lib/gameLoop"
import { describeOpponents, enemyCondition } from "../lib/opponent"
import { analyzeDungeon, parseDungeon } from "../lib/parseDungeon"
import { RandomNumberGenerator } from "../lib/utilties"
import { actionText } from "../src/actionText"
import { groupEnemies } from "../src/combat"
import house from "../static/dungeons/duskstar_house.json"
import sanctum from "../static/dungeons/veiled_sanctum_of_the_moon_oracle.json"

function foe(name = "the Blind Queen", kind: Enemy["class"] = "boss", health = 5): Enemy {
  const enemy: Enemy = {
    id: 0,
    name,
    class: kind,
    room: 0,
    isEnemy: true,
    health,
    attack: 1,
    defense: 0,
    statuses: [],
    inventory: [],
  }
  return { ...enemy, reactions: compileReactions(enemy, false) }
}

function fight(...agents: Enemy[]): GameState {
  RandomNumberGenerator.setSeed(123)
  return {
    id: 0,
    agents,
    message: "",
    rooms: [],
    doors: [],
    end: false,
    turn: 1,
    player: { health: 10, maxHealth: 10, attack: 1, defense: 0, inventory: [], statuses: [] },
  }
}

// Zero defense guarantees a hit from these seeded rolls. Zero attack forces a miss.
function strike(state: GameState, attack = 1): GameState {
  return handleAttack({ ...resetState(state), action: "attack", player: { ...state.player, attack } })
}

function target(state: Pick<GameState, "agents">) {
  return groupEnemies(state.agents)[0].target
}

test("three misses help only the next attacks on that individual, until a hit or another action", () => {
  const guard = { ...foe("a guard", "peon"), attack: 0, defense: 2 }
  const state = fight(guard, { ...guard, id: 1 })
  const play = game(parseDungeon(house), { initGameState: { ...state, turn: 0 } })
  play("init")
  // With these rolls 0.15 loses to 0.30, but 0.15 + 0.10 * 2 wins.
  const rolls = jest.spyOn(RandomNumberGenerator.getInstance(), "getNext").mockReturnValue(0.15)
  try {
    const miss = (action: string) => expect(play(action).message).toContain("miss!")
    for (let i = 0; i < 3; i++) miss("attack 0")
    for (let i = 0; i < 3; i++) miss("attack 1")
    play("search")
    for (let i = 0; i < 3; i++) miss("attack 1")
    // The default attack picks the same guard as the explicit target.
    expect(target(play("attack")).health).toBe(guard.health - 1)
    miss("attack 1")
  } finally {
    rolls.mockRestore()
  }
})

test("accuracy caps at four steps without buffing enemies, changing damage or rolling again", () => {
  const { player } = fight()
  const guard = { ...foe(), defense: 5 }
  const rolls = jest.spyOn(RandomNumberGenerator.getInstance(), "getNext").mockReturnValue(0.5)
  try {
    // At the cap, 0.5 + 2 still only ties 2.5. Ties miss.
    expect(attackBy(player, guard, false, 20).loss).toBe(0)
    rolls.mockReturnValue(0.49)
    expect(attackBy(player, guard, false, 5).loss).toBe(0)
    expect(attackBy(player, guard, false, 6).loss).toBe(1)
    expect(attackBy(guard, { ...player, defense: 5 }, false, 6).loss).toBe(0)
    expect(rolls).toHaveBeenCalledTimes(8)
  } finally {
    rolls.mockRestore()
  }
})

test("the armored basilisk in the Moon Oracle's sanctum falls on swing twelve", () => {
  const play = game(parseDungeon(sanctum))
  for (const command of ["init", "north", "west", "west", "attack", "attack", "search", "north"]) play(command)
  // Clear the six kobolds before the basilisk, as the default attack does.
  for (let i = 0; i < 7; i++) expect(play("attack").message).toContain("kobold")
  const swings = Array.from({ length: 12 }, () => play("attack"))
  expect(swings.flatMap((s, i) => (s.message.includes("miss!") ? [] : [i + 1]))).toEqual([2, 4, 6, 8, 12])
  expect(swings[11].message).toContain("The basilisk is dead.")
  expect(swings.filter((s) => s.healthMessage?.includes("quaff"))).toHaveLength(1)
})

test("the same hit grows more serious as remaining health falls, independent of overall condition", () => {
  let round = fight(foe("the Blind Queen", "boss", 10))
  expect(enemyCondition(target(round))).toBeUndefined()
  const messages = []
  for (let i = 0; i < 10; i++) {
    round = strike(round)
    messages.push(round.message)
  }
  expect(messages[0]).toBe("You graze the Blind Queen. She flinches.")
  expect(messages[5]).toBe("You graze the Blind Queen.")
  expect(messages[6]).toBe("You hit the Blind Queen.")
  expect(messages[7]).toBe("You land a solid blow on the Blind Queen. She can barely stand.")
  expect(messages[8]).toBe("You land a heavy blow on the Blind Queen.")
  expect(messages.filter((m) => m.includes("She reels."))).toHaveLength(1)
  expect(messages.join(" ")).not.toMatch(/\d|dead|NaN|Infinity/)
  const heavy = strike(fight(foe("the Blind Queen", "boss", 10)), 5)
  expect(heavy.message).toMatch(/heavy blow.*She reels/)
  expect(enemyCondition(target(heavy))).toBe("badly wounded")
})

test("skipping thresholds gives one reaction, a miss preserves it, and zero is still alive", () => {
  const first = strike(fight(foe()), 4)
  expect(first.message).toBe("You land a heavy blow on the Blind Queen. She can barely stand.")
  expect(enemyCondition(target(first))).toBe("near defeat")
  const miss = strike(first, 0)
  expect(miss.message).toBe("You attack the Blind Queen and miss!")
  expect(target(miss)).toEqual(target(first))
  const zero = strike(miss)
  expect(target(zero).health).toBe(0)
  expect(enemyCondition(target(zero))).toBe("near defeat")
  expect(zero.message).not.toMatch(/dead|barely/)
  const defeated = strike(zero)
  expect(defeated.message).toContain("The Blind Queen is dead.")
  expect(defeated.agents[0].statuses).toContain("dead")
  expect(groupEnemies(defeated.agents)).toHaveLength(0)
  const overkill = strike(fight(foe()), 10)
  expect(overkill.message).toEqual(defeated.message)
})

test("wounds follow the targeted individual in a group and never transfer on defeat", () => {
  const kobold = foe("a kobold", "peon", 1)
  expect(kobold.reactions).toBeUndefined()
  const hit = strike(fight({ ...kobold, id: 4 }, kobold))
  expect(hit.message).toBe("You wound the kobold.")
  expect(target(hit).id).toBe(4)
  expect(enemyCondition(target(hit))).toBe("near defeat")
  const next = target(strike(hit))
  expect(next.id).toBe(0)
  expect(enemyCondition(next)).toBeUndefined()
})

test("old cached and newly spawned enemies still get condition and impact cues", () => {
  const enemy = { ...foe("a stranger", "monster", 4), reactions: undefined }
  const hit = strike(fight(enemy))
  expect(hit.message).toBe("You hit the stranger.")
  expect(enemyCondition(target(hit))).toBe("wounded")
  expect(enemyCondition(target(strike(hit)))).toBe("badly wounded")
})

test("Duskstar House gives its story monster an extra reaction without advancing the combat stream", () => {
  const { agents } = createMenaceManifest(analyzeDungeon(parseDungeon(house)), house.balance)
  const hydra = agents.filter(isEnemy).find((e) => e.class === "monster")
  expect(hydra.name).toBe("an undead hydra")
  expect(hydra.reactions.wounded).toMatch(/heads/)
  expect(hydra.attacks).toHaveLength(3)
  expect(hydra.attacks[0][0]).toMatch(/heads/)
  const rng = RandomNumberGenerator.getInstance()
  const state = rng.state
  expect(compileReactions(hydra, false).wounded).toBeUndefined()
  expect(compileReactions(hydra, true)).toEqual(hydra.reactions)
  expect(rng.state).toBe(state)
})

test("the room describes wounds without marking the whole group or disclosing health", () => {
  const orc = { ...foe("an orc", "peon", 8), maxHealth: 8 }
  const hurt = { ...orc, health: 4 }
  expect(describeOpponents([orc, orc])).toBe("Two orcs are here.")
  expect(describeOpponents([hurt])).toBe("The orc is badly wounded.")
  expect(describeOpponents([hurt, hurt])).toBe("Two orcs are badly wounded.")
  expect(describeOpponents([hurt, hurt, { ...orc, health: 0 }, orc, foe("a goblin", "peon")])).toBe(
    "Four orcs are here. Two are badly wounded. One is near defeat. A goblin is here."
  )
  expect(describeOpponents([{ ...foe(), maxHealth: 8, health: 1 }])).toBe("The Blind Queen is near defeat.")
})

test("the hydra stays hurt after a retreat and starts fresh on replay", () => {
  const start = () => {
    const play = game(parseDungeon(house))
    play("init")
    expect(enemyCondition(target(play("east")))).toBeUndefined()
    return play
  }
  const play = start()
  let result = play("attack")
  while (!result.end && result.turn < 15 && !enemyCondition(target(result))) result = play("attack")
  expect(result.message).toMatch(/heads jerk back/)
  expect(enemyCondition(target(result))).toBe("wounded")
  play("west")
  const back = play("east")
  expect(enemyCondition(target(back))).toBe("wounded")
  expect(back.description).toContain("The undead hydra is wounded.")
  play("quit")
  start()
})

test("modifiers respect perception, anatomy and the identity of the creature", () => {
  const flame = foe("a fire-breathing undead hydra", "monster")
  expect(creatureTraits(flame)).toMatchObject({ body: "hydra", fireBreathing: true, undead: true })
  expect(flame.reactions["badly wounded"]).toMatch(/smoke/i)
  expect(flame.reactions["near defeat"]).toMatch(/heads/)
  expect(foe("the Spider Queen").reactions["near defeat"]).toMatch(/She/)
  expect(foe("a giant spider").reactions["near defeat"]).toMatch(/legs/)
  expect(foe("an iron golem").reactions.wounded).toMatch(/crack/)
  expect(foe("the ghost of the Spider Queen").reactions["near defeat"]).toMatch(/outline/)
  expect(foe("a skeleton").reactions.wounded).toMatch(/bones/)
  expect(foe("a Blood Templar", "elite").reactions).toEqual({ "near defeat": "They stagger." })
  const unseen = compileReactions({ ...flame, statuses: ["invisible", "spectral"] }, true)
  expect(Object.values(unseen).join(" ")).not.toMatch(/outline|flame|heads|legs|blood/)
  expect(unseen["near defeat"]).toMatch(/hear/)
})

test("only the short outcome and target receive emphasis, even with assistance", () => {
  const state = fight(foe())
  state.player.assistance = "a smith"
  const { message } = strike(state)
  const { text, parts } = actionText("attack", message)
  expect(text).toContain("A smith helps you strike.")
  expect(parts.map((p) => [p.role, text.slice(p.start, p.end)])).toEqual([
    ["outcome", "heavy blow"],
    ["action", "the Blind Queen"],
  ])
})
