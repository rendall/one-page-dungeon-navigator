import { compileAttacks } from "../lib/creatureAttacks"
import { Enemy } from "../lib/dungeon"
import { attackBy, enemiesAttack, game, GameState, resetState } from "../lib/gameLoop"
import { parseDungeon } from "../lib/parseDungeon"
import { RandomNumberGenerator } from "../lib/utilties"
import { attackSummary, groupEnemies } from "../src/combat"
import vault from "../static/dungeons/hidden_vault_of_the_diamond_dragon.json"

function foe(name: string, extra: Partial<Enemy> = {}): Enemy {
  return {
    id: 1,
    name,
    class: "monster",
    room: 0,
    isEnemy: true,
    health: 4,
    attack: 1,
    defense: 0,
    statuses: [],
    inventory: [],
    ...extra,
  }
}

function fight(...agents: Enemy[]): GameState {
  RandomNumberGenerator.setSeed(17)
  return {
    id: 0,
    agents,
    message: "",
    turn: 1,
    end: false,
    doors: [],
    rooms: [],
    player: { health: 10, maxHealth: 10, attack: 1, defense: 0, statuses: [], inventory: [] },
  }
}

test("fire needs an explicit trait and shares the repertoire with the creature's own attacks", () => {
  for (const name of ["a dragon", "the Fire Priest", "the ghost of the Fire God", "the Diamond Dragon"]) {
    expect(compileAttacks(foe(name), true).flat().join(" ")).not.toMatch(/flame|burn|scorch/i)
  }
  const hydra = foe("an undead hydra", { statuses: ["fire-breathing"] })
  const pairs = compileAttacks(hydra, true)
  expect(pairs).toHaveLength(3)
  expect(pairs[0]).toEqual(["A burst of flame engulfs you.", "You duck beneath a jet of flame."])
  expect(pairs[1][0]).toMatch(/heads/)
  expect(pairs[1][1]).toMatch(/jaws/i)
  expect(pairs[2][0]).toMatch(/tail/)
})

test("perception overrides anatomy and equipment", () => {
  const hidden = compileAttacks(foe("an invisible spider"), true).flat().join(" ")
  expect(hidden).toMatch(/from nowhere/)
  expect(hidden).not.toMatch(/leg|fang|spider/)
  const ghost = compileAttacks(
    foe("the ghost of the Iron Knight", {
      class: "boss",
      inventory: ["a magic sword"],
    }),
    false
  )
    .flat()
    .join(" ")
  expect(ghost).toMatch(/icy touch/)
  expect(ghost).not.toMatch(/sword|swing|fist|fingers/)
  const both = compileAttacks(foe("an invisible spectral dragon"), true).flat().join(" ")
  expect(both).toMatch(/chill/)
  expect(both).not.toMatch(/apparition|claws|tail|jaws/)
})

test.each([
  ["an undead knight", "Cold fingers"],
  ["an undead rat", "Teeth"],
  ["an undead hydra", "heads"],
  ["a skeleton", "Bony fingers"],
  ["a giant spider", "fangs"],
  ["a huge scorpion", "sting"],
  ["a mammoth", "tusk"],
  ["an iron golem", "fist"],
  ["a giant serpent", "tail"],
])("%s uses its own anatomy", (name, detail) => {
  expect(compileAttacks(foe(name), false)[0][0]).toContain(detail)
})

test("a boss uses carried weapons, never redistributed loot or the animal in its title", () => {
  const queen = foe("the Spider Queen", { class: "boss", inventory: ["an axe"], drops: ["a bow"] })
  const pairs = compileAttacks(queen, false)
  expect(pairs).toHaveLength(3)
  expect(pairs[0]).toEqual(["An axe strikes your arm.", "You dodge the axe."])
  expect(pairs.flat().join(" ")).not.toMatch(/fangs|arrow|bow/)
  expect(compileAttacks({ ...queen, inventory: ["a glowing bow"] }, false)[0][0]).toMatch(/arrow/)
})

test("a real fire-breathing dragon alternates flame and jaws on hits and misses, including replay", () => {
  for (let run = 0; run < 2; run++) {
    const play = game(parseDungeon(vault))
    play("init")
    play("south")
    play("2")
    const rounds = [play("south"), play("attack"), play("attack"), play("attack")]
    expect(rounds[0].agents[0].name).toBe("a fire-breathing dragon")
    expect(rounds[2].message).toContain("Smoke curls from its mouth.")
    expect(rounds.map((r) => r.agents[0].attackHit)).toEqual([false, false, true, true])
    expect(rounds.map((r) => r.agents[0].message)).toEqual([
      "You duck beneath a jet of flame.",
      "Jaws snap shut beside you.",
      "A burst of flame engulfs you.",
      "Powerful jaws close on your arm.",
    ])
    expect(rounds.map((r) => r.healthMessage)).toEqual([undefined, undefined, "Health 9/10.", "Health 8/10."])
  }
})

test("a later arrival makes the attacker explicit and leaves collapsed groups accurate", () => {
  const hidden = foe("an invisible stalker")
  hidden.attacks = compileAttacks(hidden, false)
  const first = enemiesAttack(fight(hidden))
  expect(first.agents[0].message).toBe("A blow from nowhere strikes you.")
  const group = [foe("a kobold", { id: 2, class: "peon" }), foe("a kobold", { id: 3, class: "peon", attack: 0 })]
  const mixed = enemiesAttack(resetState({ ...first, agents: [...first.agents, ...group] }))
  expect(mixed.agents.map((a) => a.message)).toEqual([
    "The invisible stalker — Something hits you from behind.",
    "The kobold hits you.",
    "The kobold misses.",
  ])
  expect(attackSummary(groupEnemies(mixed.agents)[1].members)).toBe("2 kobolds attack. 1 hits, 1 misses.")
  expect(mixed.player.health).toBe(7)
  expect(enemiesAttack(resetState(mixed)).agents[0].message).toMatch(/stalker — A blow from nowhere/)
})

test("an older cached opponent and a newly compiled one have identical rolls, healing and lethal damage", () => {
  const enemy = foe("a fire-breathing dragon", { attack: 11 })
  function run(armed: Enemy) {
    const state = fight(armed)
    state.player.inventory = ["a potion of healing"]
    const round = enemiesAttack(state)
    const end = enemiesAttack(resetState(round))
    return { round, end, seed: RandomNumberGenerator.getInstance().state }
  }
  const old = run(enemy)
  const fresh = run({ ...enemy, attacks: compileAttacks(enemy, false) })
  expect(fresh.seed).toBe(old.seed)
  expect(fresh.round.player).toEqual(old.round.player)
  expect(fresh.round.potionsUsed).toBe(1)
  expect(fresh.round.player.inventory).toEqual([])
  expect(fresh.end.player).toEqual(old.end.player)
  expect(fresh.end.end).toBe(true)
  expect(fresh.end.message).toMatch(/die/)
  expect(fresh.end.agents[0].message).toMatch(/jaws/)
  expect(old.end.agents[0].message).toBe("The fire-breathing dragon hits you.")
  expect(attackBy(foe("a stranger", { attack: 0 }), old.end.player).result).toBe("The stranger misses.")
})
