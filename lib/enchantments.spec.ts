import { DoorType, Enemy, Player } from "./dungeon"
import { equipment, powerOf } from "./enchantments"
import { RandomNumberGenerator } from "./utilties"
import { game, GameOutput, GameState } from "./gameLoop"
import { parseDungeon } from "./parseDungeon"
import abbey from "../tests/dungeons/undeground_abbey_of_the_scarlet_bat.json"

const orc: Enemy = {
  id: 0,
  name: "an orc",
  isEnemy: true,
  class: "peon",
  room: 0,
  health: 10,
  attack: 0,
  defense: 0,
  inventory: [],
  statuses: [],
}
const troll: Enemy = { ...orc, id: 1, name: "a troll" }
const hero: Player = { health: 10, maxHealth: 10, attack: 1, defense: 0, inventory: [], statuses: [] }

function start(player: Player, agents: Enemy[]): GameState {
  return { id: 0, turn: 0, rooms: [], doors: [], end: false, message: "", player, agents }
}

afterEach(() => {
  jest.restoreAllMocks()
})

// Use fixed rolls to isolate effects from the existing equipment bonuses.
function fixedRolls() {
  jest.spyOn(RandomNumberGenerator.getInstance(), "getNext").mockReturnValue(0.5)
}

function play(
  inventory: string[],
  agents: Enemy[] = [],
  notes: string[] = [],
  stats: Partial<Player> = {},
  type = DoorType.open
) {
  const dungeon = parseDungeon({
    seed: 33,
    version: "1.2.7",
    title: "Test vault",
    story: "A vault beneath the lake.",
    water: [],
    columns: [],
    rects: [
      { x: 0, y: 0, w: 3, h: 3 },
      { x: 4, y: 0, w: 3, h: 3 },
      { x: 3, y: 1, w: 1, h: 1 },
    ],
    doors: [{ x: 3, y: 1, type, dir: { x: 1, y: 0 } }],
    notes: notes.map((text) => ({ text, ref: "", pos: { x: 1, y: 1 } })),
  })
  const input = game(dungeon, { initGameState: start({ ...hero, inventory, ...stats }, agents) })
  fixedRolls()
  return { input, opening: input("init") }
}

const magic = (turn: GameOutput) => turn.effects?.join(" ") ?? ""
const dead = (turn: GameOutput) => turn.agents.filter((a) => a.statuses.includes("dead")).length
const hp = (turn: GameOutput) => turn.agents.map((a) => a.health)

test("the Scarlet Bat doll reveals its power only after pickup, fills health and raises the cap", () => {
  const dungeon = parseDungeon(abbey)
  const room = dungeon.rooms.find((room) => room.notes.some((n) => n.text.includes("doll of health")))
  const initial = { ...start({ ...hero, health: 4 }, []), id: room.id }
  const input = game(dungeon, { initGameState: initial })
  expect(input("init").description).not.toContain("of health")
  const take = input("search")
  expect(magic(take)).toContain("stitch in the doll’s side draws tight. Your wounds close.")
  expect(take.healthMessage).toBe("Health 12/12.")
  expect(input("info").message).toContain("Your attack is 2. Your defense is 1.")
  expect(input("search").healthMessage).toBeUndefined()
  expect(initial.player.health).toBe(4)
})

test.each([
  ["A box holds a scroll of health.", "search", "ink glows on the scroll"],
  ["A floor mirror, spawns an orb of health when looked in.", "use", "inside the orb"],
  ["A trader. Has a lantern of health for trade.", "use", "lantern flares"],
])("one Health rule and distinct voices for %s", (text, action, sign) => {
  const { input } = play(["some gold"], [], [text, "A box holds a ring of health."])
  const result = input(action)
  expect(magic(result)).toContain(sign)
  expect(result.healthMessage).toBe("Health 12/12.")
  expect(input("search").healthMessage).toBeUndefined()
  expect(input("info").message).toContain("Your health is 12/12.")
})

test("looting a corpse raises the cap used by later healing potions", () => {
  const { input } = play(
    ["a potion of healing"],
    [
      { ...orc, statuses: ["dead"], inventory: ["a ring of health"] },
      { ...troll, attack: 7 },
    ]
  )
  expect(input("search").healthMessage).toBe("Health 5/12.")
  expect(input("attack").healthMessage).toContain("Health 12/12.")
})

test("only carried enchantments count, even after sharpening or a spelling correction", () => {
  expect(powerOf("a potion of invisibility")).toBeUndefined()
  expect(powerOf("The Crown of the Holy Knight")).toBeUndefined()
  expect(powerOf("a sharpened vorpal sword")).toBe("vorpal")
  expect(powerOf("a sharpened dagger of life stealing")).toBe("life stealing")
  expect(equipment(["a magic book", "a magic staff", "a scroll of fear", "an enchanted axe"])).toMatchObject({
    magic: 4,
    attack: 6,
    defense: 4,
  })
  expect(equipment(["an enchanted cape"])).toMatchObject({ magic: 1, attack: 1, defense: 2 })
  expect(equipment(["a sharpened sword of vengeance"])).toMatchObject({ magic: 1, attack: 3, defense: 1 })
})

test("magic missile turns only the first miss in each room into damage", () => {
  const { input } = play(
    ["a tome of magic missile", "an orb of magic missile"],
    [
      { ...orc, defense: 20 },
      { ...troll, defense: 20, room: 1 },
    ]
  )
  expect(hp(input("attack"))).toEqual([9])
  expect(hp(input("attack"))).toEqual([9])
  input("east")
  expect(hp(input("attack"))).toEqual([9])
  input("west")
  expect(hp(input("attack"))).toEqual([9])
})

test("death wish requires low health and can only fire once per room", () => {
  const { input } = play(["a mask of death wish"], [orc], [], { health: 2 })
  expect(hp(input("attack"))).toEqual([6])
  expect(hp(input("attack"))).toEqual([5])
  expect(hp(play(["a mask of death wish"], [orc]).input("attack"))).toEqual([9])
})

test("fear covers the first retreat, invisibility covers the first arrival, and neither hides a locked gate", () => {
  const items = ["a ring of fear", "a ring of invisibility"]
  const agents = [
    { ...orc, attack: 2 },
    { ...troll, attack: 2, room: 1 },
  ]
  const { input } = play(items, agents)
  const first = input("east")
  expect(first.healthMessage).toBeUndefined()
  expect(magic(first)).toMatch(/shrink back.*unnoticed/)
  expect(input("west").healthMessage).toBeDefined()
  expect(magic(input("east"))).toBe("")
  const blocked = play(items, agents, [], {}, DoorType.steel).input("east")
  expect(blocked.room).toBe(0)
  expect(blocked.healthMessage).toBe("Health 8/10.")
})

test("intellect hints at a hidden wall without disclosing its direction or opening it", () => {
  const { input, opening } = play(["a wand of intellect"], [], [], {}, DoorType.secret)
  expect(magic(opening)).toContain("draft")
  expect(magic(opening)).not.toContain("east")
  expect(opening.exits).toHaveLength(0)
  expect(input("search").exits).toHaveLength(1)
})

test("eldritch senses a fixture and invocation charges only on a successful interaction", () => {
  const { input, opening } = play(
    ["an eldritch bow", "a mask of invocation"],
    [orc],
    ["An ornate lamp, heals a person when lit."],
    { health: 1 }
  )
  expect(magic(opening)).toContain("sense magic")
  expect(magic(input("use"))).toContain("next blow")
  expect(magic(input("use"))).toBe("")
  input("attack 99")
  expect(hp(input("attack"))).toEqual([5])
  expect(hp(input("attack"))).toEqual([2])
})

test("protection ignores misses and illusions divert the second attacker only once", () => {
  const { input } = play(["a ring of protection", "a mask of illusions"], [orc, { ...troll, attack: 2 }])
  expect(magic(input("attack"))).toContain("double")
  expect(magic(input("attack"))).toContain("shield")
  expect(input("attack").healthMessage).toBe("Health 8/10.")
})

test("force skips one counterattack and frost weakens subsequent blows", () => {
  const { input } = play(["a ring of force", "a mask of frost"], [{ ...orc, attack: 3 }])
  expect(input("attack").healthMessage).toBeUndefined()
  expect(input("attack").healthMessage).toBe("Health 8/10.")
  expect(input("search").healthMessage).toBe("Health 5/10.")
})

test("a foe wounded by a charmed ally keeps that damage when it strikes back", () => {
  const { input } = play(["a ring of charming"], [orc, { ...troll, attack: 2 }])
  const turn = input("attack 0")
  expect(magic(turn)).toContain("The orc strikes the troll.")
  expect(turn.healthMessage).toBe("Health 8/10.")
  expect(turn.agents[1]).toMatchObject({ health: 9, maxHealth: 10 })
  expect(hp(input("attack 1"))[1]).toBe(8)
})

test("charming diverts a single ordinary foe's attack and leaves a searchable corpse", () => {
  const { input } = play(
    ["a ring of charming"],
    [
      { ...orc, attack: 1 },
      { ...troll, health: 0, attack: 3, inventory: ["a key"] },
    ]
  )
  const turn = input("attack 0")
  expect(turn.healthMessage).toBeUndefined()
  expect(dead(turn)).toBe(1)
  expect(input("search").message).toContain("a key")
  const boss = play(["a ring of charming"], [{ ...orc, class: "boss", attack: 1 }, troll])
  expect(boss.input("attack 0").healthMessage).toBe("Health 9/10.")
})

test("blasting and lightning can finish a fight and cannot chain further blasts", () => {
  const { input } = play(
    ["a dagger of lightning", "a rod of blasting"],
    [
      { ...orc, health: 0 },
      { ...troll, health: 1 },
      { ...orc, id: 2, health: 0 },
    ]
  )
  const turn = input("attack 0")
  expect(dead(turn)).toBe(3)
  expect(input("quit")).toMatchObject({ endResult: "victory" })
  expect(magic(turn).match(/blast from/g)).toHaveLength(1)
  expect(magic(turn)).toContain("Lightning arcs")
})

test("power grows to a cap on one target and resets on switching", () => {
  const { input } = play(["a ring of power"], [orc, troll])
  for (const health of [9, 7, 4, 1]) expect(hp(input("attack 0"))[0]).toBe(health)
  expect(hp(input("attack 1"))[1]).toBe(9)
})

test("haunting points to actual treasure, binding allows a single safe search", () => {
  const { input } = play(
    ["a ring of haunting", "a mask of binding"],
    [
      { ...orc, statuses: ["dead"] },
      { ...troll, attack: 2 },
    ],
    ["A box holds some gold."]
  )
  const turn = input("search")
  expect(magic(turn)).toMatch(/held still.*corpse whispers.*Search this very room/)
  expect(turn.healthMessage).toBeUndefined()
  expect(input("search").healthMessage).toBe("Health 8/10.")
})

test("summoning helps once when outnumbered", () => {
  const { input } = play(["a mask of summoning"], [orc, troll])
  expect(hp(input("attack 0"))[0]).toBe(7)
  expect(hp(input("attack 0"))[0]).toBe(6)
})

test.each(["resurection", "resurrection"])("greater healing, ward, healing and finally %s", (name) => {
  const { input } = play(
    ["a potion of healing", "a potion of greater healing", "a scroll of " + name],
    [{ ...orc, attack: 20 }]
  )
  expect(input("search").healthMessage).toMatch(/greater healing.*1 healing potion left/)
  expect(magic(input("attack"))).toContain("ward takes")
  expect(input("attack").healthMessage).toMatch(/potion of healing.*No healing potions/)
  expect(input("attack").healthMessage).toBe("Health 5/10.")
  expect(input("attack").end).toBe(true)
})

test("slaying finishes a badly hurt foe and gives a boss a smaller extra hit", () => {
  const { input } = play(
    ["a staff of slaying"],
    [
      { ...orc, health: 4 },
      { ...troll, class: "boss", health: 4 },
    ]
  )
  expect(dead(input("attack 0"))).toBe(1)
  expect(hp(input("attack 1"))[1]).toBe(0)
})

test("venom ticks on the following turn, refreshes on a hit and leaves loot searchable", () => {
  const { input } = play(["a dagger of venom"], [{ ...orc, health: 7, inventory: ["some gold"] }])
  expect(hp(input("attack"))).toEqual([4])
  expect(hp(input("attack"))).toEqual([0])
  const death = input("search")
  expect(dead(death)).toBe(1)
  expect(death.statuses).not.toContain("searched")
  expect(input("search").message).toContain("some gold")
})

test("smiting and holy affect spectral enemies while life stealing and venom require living foes", () => {
  const inventory = ["a holy lamp", "a dagger of smiting", "a mace of life stealing", "a sword of venom"]
  const { input } = play(inventory, [{ ...orc, attack: 6, statuses: ["spectral"] }], [], { health: 5 })
  const hit = input("attack")
  expect(hp(hit)).toEqual([0])
  expect(magic(hit)).not.toMatch(/Venom|draw strength/)
  expect(hit.healthMessage).toBe("Health 4/10.")
  const other = play(inventory, [orc], [], { health: 5 })
  expect(other.input("attack").healthMessage).toBe("Health 6/10.")
  expect(other.input("attack").healthMessage).toBeUndefined()
})

test("vengeance remembers only enemies that actually hurt you on the preceding turn", () => {
  const { input } = play(["a halberd of vengeance"], [orc, { ...troll, attack: 2 }])
  expect(hp(input("attack 1"))).toEqual([10, 7])
  expect(hp(input("attack 0"))).toEqual([7, 7])
  expect(hp(input("attack 1"))).toEqual([7, 2])
})

test("a cursed strike is always voluntary, displays its cost, and cannot spend the last point", () => {
  const { input, opening } = play(["a cursed sword"], [orc], [], { health: 2 })
  const [label, command] = opening.imperatives[0]
  expect(label).toContain("costs 1 health")
  expect(input("attack").healthMessage).toBeUndefined()
  const strike = input(command)
  expect(strike.healthMessage).toBe("Health 1/10.")
  expect(hp(strike)).toEqual([3])
  expect(strike.imperatives).toBeUndefined()
  expect(input(command).healthMessage).toBeUndefined()
})

test("vorpal pierces the first defense and unholy empowers the next strike once", () => {
  const { input } = play(["a vorpal sword", "an unholy lamp"], [{ ...orc, defense: 10000, health: 0 }, troll])
  expect(dead(input("attack 0"))).toBe(1)
  expect(hp(input("attack 1"))[1]).toBe(5)
  const next = input("attack 1")
  expect(magic(next)).toBe("")
  expect(hp(next)[1]).toBe(1)
})

test("vitality adds permanent strength only once, without changing health", () => {
  const { input, opening } = play(["a potion of vitality", "a potion of vitality"])
  expect(opening.imperatives).toHaveLength(1)
  const turn = input(opening.imperatives[0][1])
  expect(turn.healthMessage).toBeUndefined()
  expect(turn.imperatives).toBeUndefined()
  input("east")
  expect(input("info").message).toMatch(/attack is 2.*a potion of vitality/)
})

test("an unknown potion is identified without drinking it", () => {
  const { input, opening } = play(["an unknown potion"])
  const identify = opening.imperatives[0][1]
  expect(input(identify).message).toContain("It is a potion of ")
  expect(input(identify).message).toContain("unavailable")
  expect(input("info").message).toContain("a potion of ")
})

test.each(["invisibility", "flying"])("%s protects departure and only invisibility protects arrival", (name) => {
  const { input, opening } = play(
    ["a potion of " + name],
    [
      { ...orc, attack: 1 },
      { ...troll, room: 1, attack: 1 },
    ]
  )
  const use = input(opening.imperatives[0][1])
  expect(use.healthMessage).toBeUndefined()
  expect(use.imperatives).toBeUndefined()
  expect(!!input("east").healthMessage).toBe(name === "flying")
  expect(input("attack").healthMessage).toBeDefined()
})

test.each(["resistence", "resistance"])("a potion of %s is consumed once and lasts only this fight", (word) => {
  const { input, opening } = play(["a potion of " + word], [{ ...orc, attack: 3 }])
  const command = opening.imperatives[0][1]
  expect(input(command).healthMessage).toBe("Health 8/10.")
  expect(input(command).message).toContain("unavailable")
  expect(input("attack").healthMessage).toBe("Health 4/10.")
  input("east")
  expect(input("west").end).toBe(true)
})

test("growth lasts three strikes while speed grants the next action before any response", () => {
  const { input } = play(["a potion of speed", "a potion of growth"], [{ ...orc, attack: 1 }])
  expect(input("use potion speed").healthMessage).toBeUndefined()
  expect(input("use potion growth").healthMessage).toBe("Health 9/10.")
  for (const health of [7, 4, 1, 0]) expect(hp(input("attack"))).toEqual([health])
})

test("heroism affects the fight and fire breath damages all enemies", () => {
  const { input } = play(["a potion of heroism", "a potion of fire breath"], [orc, { ...troll, health: 2 }])
  input("use potion heroism")
  expect(hp(input("attack 0"))).toEqual([8, 2])
  const fire = input("use potion fire breath")
  expect(hp(fire)).toEqual([5, -1])
  expect(dead(fire)).toBe(1)
  input("east")
  input("west")
  expect(hp(input("attack 0"))[0]).toBe(4)
})

test("poison coats the weapon, mind reading only points down open passages", () => {
  const { input } = play(["a potion of poison", "a potion of mind reading"], [orc, { ...troll, room: 1 }])
  expect(input("use potion poison").message).toContain("coat")
  expect(hp(input("attack"))[0]).toBe(9)
  const clue = input("use potion mind reading")
  expect(hp(clue)[0]).toBe(8)
  expect(magic(clue)).toContain("east")
  const hidden = play(["a potion of mind reading"], [{ ...troll, room: 1 }], [], {}, DoorType.secret)
  expect(magic(hidden.input("use potion mind reading"))).not.toContain("east")
})

test("a fatal hit on arrival still describes the destination", () => {
  const { input } = play([], [{ ...orc, room: 1, attack: 20 }])
  expect(input("east")).toMatchObject({ end: true, room: 1, description: expect.stringContaining("A small square room.") })
})

test.each([
  ["a vorpal sword", 10, 3],
  ["a tablet of death wish", 2, 0],
])("%s gets past the boss's guard while its armor still absorbs damage", (item, health, remaining) => {
  const boss: Enemy = { ...orc, class: "boss", health: 5, defense: 100, inventory: ["a shield", "a cloak", "a helm"] }
  const { input } = play([item, "a magic sword", "a magic dagger"], [boss], [], { health, balanced: true })
  const hit = input("attack")
  expect(hp(hit)).toEqual([remaining])
  expect(hit.message).toMatch(/blow/)
  expect(dead(hit)).toBe(0)
  expect(input("attack").message).toContain("miss!")
})

test("a delayed kill while retreating leaves the original room searchable", () => {
  const { input } = play(["a dagger of venom"], [{ ...orc, health: 3, drops: ["a key"] }])
  expect(hp(input("attack"))).toEqual([0])
  const escape = input("east")
  expect(escape.retreatAttacks).toBeUndefined()
  expect(magic(escape)).toContain("The orc is dead.")
  expect(dead(input("west"))).toBe(1)
  expect(input("search").inventoryGains).toEqual(["a key"])
})

test("a ward blocks a blow without resetting a creature's compiled attack sequence", () => {
  const enemy: Enemy = {
    ...orc,
    attack: 3,
    attacks: [
      ["Claws rake your arm.", "You duck."],
      ["A tail strikes you.", "You dodge."],
    ],
  }
  const { input } = play(["a ring of protection"], [enemy])
  const first = input("attack")
  expect(first.healthMessage).toBeUndefined()
  expect(magic(first)).toContain("shield")
  expect(input("attack").agents[0].message).toBe("A tail strikes you.")
})

test("looting magic at the equipment cap never promises an unavailable increase", () => {
  const inventory = [...Array(5).fill("a book")]
  const { input } = play(inventory, [], ["A box holds a magic sword."], { balanced: true })
  expect(magic(input("search"))).toContain("already grants its full bonus")
  expect(input("info").message).toContain("Your attack is 5. Your defense is 5.")
})

test.each(["a skeleton", "the Zombie Priest", "a ghost"])("magic recognizes %s even without status flags", (name) => {
  const { input, opening } = play(
    ["a potion of poison", "a dagger of life stealing", "a mace of smiting"],
    [{ ...orc, name }],
    [],
    { health: 4 }
  )
  expect(opening.imperatives).toBeUndefined()
  const turn = input("attack")
  expect(magic(turn)).toContain("sears")
  expect(turn.healthMessage).toBeUndefined()
})

describe("a boss's last moments", () => {
  const boss: Enemy = {
    ...troll,
    class: "boss",
    health: 0,
    death: ["The troll falls.", "The ground shakes."],
    inventory: ["a key"],
  }

  test("a direct kill keeps the hit, replaces the short death notice and leaves the loot", () => {
    const { input } = play([], [boss])
    const strike = input("attack")
    expect(strike.message).toBe("You attack the troll and hit!")
    expect(strike.effects).toEqual([boss.death])
    expect(dead(strike)).toBe(1)
    expect(input("attack 1").effects).toBeUndefined()
    const loot = input("search")
    expect(loot.effects).toBeUndefined()
    expect(loot.inventoryGains).toEqual(["a key"])
    expect(play([], [{ ...boss, death: undefined }]).input("attack").message).toContain("The troll is dead.")
  })

  test("poison can deliver the final point on retreat without repeating on return", () => {
    const { input } = play(["a dagger of venom"], [{ ...boss, health: 3 }])
    const wound = input("attack")
    expect(hp(wound)).toEqual([0])
    expect(wound.effects).not.toContainEqual(boss.death)
    expect(input("east").effects).toEqual(["The poison weakens the troll.", boss.death])
    expect(input("west").effects).toBeUndefined()
    expect(input("search").inventoryGains).toEqual(["a key"])
  })

  test("a charmed attack and a chain of blasts each show the scene once, in order", () => {
    const charmed = play(["a ring of charming"], [orc, boss]).input("attack 0")
    expect(charmed.effects.slice(-2)).toEqual(["The orc strikes the troll.", boss.death])
    const blast = play(["a rod of blasting", "a potion of fire breath"], [{ ...orc, health: 0 }, boss])
    const fire = blast.input("use potion fire breath")
    expect(dead(fire)).toBe(2)
    expect(fire.effects.filter(Array.isArray)).toEqual([boss.death])
    expect(fire.effects.slice(-2)).toEqual([expect.stringContaining("A blast from the orc"), boss.death])
  })
})
