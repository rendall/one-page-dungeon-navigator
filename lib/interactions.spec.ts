import { DoorType, Enemy, JsonDungeon } from "./dungeon"
import { game, GameState } from "./gameLoop"
import { parseDungeon } from "./parseDungeon"
import { parseNote } from "./parseNote"

// Two rooms separated by a door on the east wall of the starting room.
function map(here: string[], east: string[] = [], type = DoorType.open) {
  const notes = (text: string, x: number) => ({ text, ref: "", pos: { x, y: 1 } })
  const data: JsonDungeon = {
    title: "Test vault",
    story: "A vault beneath the lake. The wolves guard it.",
    version: "1.2.7",
    columns: [],
    water: [],
    rects: [
      { x: 0, y: 0, w: 3, h: 3 },
      { x: 4, y: 0, w: 3, h: 3 },
      { x: 3, y: 1, w: 1, h: 1 },
    ],
    doors: [{ x: 3, y: 1, type, dir: { x: 1, y: 0 } }],
    notes: [...here.map((t) => notes(t, 1)), ...east.map((t) => notes(t, 5))],
  }
  return parseDungeon(data)
}

const guard: Enemy = {
  id: 8,
  name: "an orc",
  isEnemy: true,
  class: "peon",
  room: 1,
  health: 3,
  defense: 0,
  attack: 0,
  inventory: [],
  statuses: [],
}

function play(
  here: string[],
  inventory: string[] = [],
  east: string[] = [],
  agents: Enemy[] = [],
  type = DoorType.open
) {
  const initGameState: GameState = {
    id: 0,
    rooms: [],
    doors: [],
    turn: 0,
    end: false,
    message: "",
    agents,
    player: { health: 1, maxHealth: 4, attack: 2, defense: 1, inventory, statuses: [] },
  }
  return game(map(here, east, type), { initGameState })
}

const smith = "A smith, sleeping on the ground."
const lamp = "An ornate lamp, heals a person when lit."

test("the selected interaction runs once and does not change the other notes", () => {
  const input = play([smith, lamp], ["a rusty sword"])
  expect(input("init").imperatives).toEqual([
    ["Wake the smith", "use 0"],
    ["Light the lamp", "use 1"],
  ])
  expect(input("use 1")).toMatchObject({ message: expect.stringContaining("heals you"), healthMessage: "Health 4/4." })
  expect(input("info").message).toContain("health is 4")
  expect(input("use 1").imperatives).toEqual([["Wake the smith", "use 0"]])
  expect(input("use").message).toContain("a sharpened sword")
  expect(input("info").message).toContain("attack is 4")
  input("east")
  const back = input("west")
  expect(back.imperatives).toBeUndefined()
  expect(back.description).not.toContain("sleeping")
  expect(input("use 0").message).toContain("unavailable")
  expect(input("info").message).toContain("attack is 4")
})

test("an unarmed player receives one iron sword from the smith", () => {
  const input = play(["A smith is sitting in the corner."])
  input("init")
  expect(input("use").message).toContain("an iron sword")
  expect(input("use").imperatives).toBeUndefined()
  expect(input("info").message).toContain("attack is 3")
})

test("the smith leaves a named legendary blade intact", () => {
  const input = play([smith], ["Ta, a legendary blade", "a rusty sword"])
  input("init")
  expect(input("use").message).toContain("Ta, a legendary blade and a sharpened sword")
})

test("a captive smith needs rescuing first, without spending a door key or the lockpicks", () => {
  const input = play(["A smith, locked in a cage.", "A chest holds lockpicks."], ["an iron key"])
  input("init")
  expect(input("use").message).toContain("need lockpicks")
  expect(input("search").message).toContain("lockpicks")
  expect(input("use").description).not.toContain("smith")
  expect(input("info").message).toContain("an iron key and lockpicks")
})

test("an offered item cannot be looted and a trade spends only one payment", () => {
  const input = play(["An old dwarf. Has an axe of life stealing for trade."], ["some gold", "some gold"])
  expect(input("init").imperatives[0][0]).toContain("Trade some gold")
  expect(input("search").message).toContain("nothing")
  expect(input("use").message).toContain("You now have some gold and an axe of life stealing")
  expect(input("use").message).toContain("nothing else")
})

test.each([
  ["A child, looking sick.", "a potion of healing"],
  ["A dwarf, weak of starvation.", "rations"],
  ["A girl. Pleads to borrow a lamp.", "a lamp"],
  ["A druid. Would like to join you for a reward.", "some gold"],
])("%s requires and consumes one item", (text, cost) => {
  const input = play([text, `A box holds ${cost}.`])
  input("init")
  expect(input("use").message).toContain("need " + cost)
  expect(input("search").imperatives).toHaveLength(1)
  expect(input("use").imperatives).toBeUndefined()
  expect(input("info").message).toContain("You now have nothing")
})

test("assistance and a magical boost last for one attack against a live enemy", () => {
  const input = play(
    ["A ranger. Wants to join you.", "A floor mirror, makes a person bigger when looked in."],
    [],
    [],
    [guard]
  )
  input("init")
  input("use")
  input("use")
  input("attack")
  expect(input("info").message).toContain("assist")
  input("east")
  const attack = input("attack")
  expect(attack.agents[0].statuses).toContain("dead")
  expect(attack.message).toContain("helps you strike")
  expect(input("info").message).not.toMatch(/assist|modified/)
})

test.each([
  ["A floor mirror, turns out to be a mimic when looked in.", "a mimic"],
  ["A statue of a wolf, animates when touched.", "an animated statue"],
  ["A gnome, lying in ambush.", "a gnome"],
])("%s produces a single opponent", (text, name) => {
  const input = play([text], [], [], [guard])
  input("init")
  expect(input("use").agents).toMatchObject([{ id: 9, name, isEnemy: true }])
  expect(input("use").agents).toHaveLength(1)
})

test("an alarm brings a nearby guard into the room", () => {
  const input = play(["A floor mirror, sounds the alarm when looked in."], [], [], [guard])
  input("init")
  expect(input("use").agents).toMatchObject([{ id: 8, name: "an orc" }])
  expect(input("east").agents).toHaveLength(0)
})

test("clues follow accessible passages and stop pointing at collected treasure", () => {
  const input = play(
    ["A wizard, eager to talk.", "A wall mirror, tells where a treasure is hidden when looked in."],
    [],
    ["A box holds some gold.", "An elf, lost and confused."]
  )
  input("init")
  expect(input("use 1").message).toContain("go east")
  input("east")
  expect(input("use").message).toContain("way back: west")
  input("search")
  input("west")
  expect(input("use").message).toContain("no sign of unclaimed treasure")
})

test("read a sign and examine a mosaic independently of a rear entrance", () => {
  const input = play([
    "A rear entrance into the keep. A sign on the wall: DON'T PET THE RATS!",
    "A mosaic of an eye pattern on the floor",
  ])
  const start = input("init")
  expect(start.description).toContain("rear entrance")
  expect(start.description).not.toContain("RATS")
  expect(input("use 1").message).toContain("eye")
  expect(input("use 0").message).toContain("DON'T PET THE RATS!")
})

test("a key beside an incenerated body can unlock the gate (seed 651767673)", () => {
  const dungeon = map(
    ["A scorched double door with a keyhole to the east.", "An incenerated body of a gnome, a key nearby."],
    [],
    DoorType.double
  )
  const input = game(dungeon, { noCombat: true })
  input("init")
  expect(input("east").message).toContain("locked")
  expect(input("search").message).toContain("You take the key")
  expect(input("east").room).toBe(1)
})

test("multiple items beside a body in Darkstone Citadel remain distinct", () => {
  expect(
    parseNote({
      text: "An incenerated body of a warlock, a lamp and a rusty glaive close to it.",
      id: 0,
      ref: "",
      pos: { x: 1, y: 1 },
    })
  ).toMatchObject({ type: "corpse", items: ["a lamp", "a rusty glaive"] })
})

test("treasure clues respect locked double doors", () => {
  const dungeon = map(
    ["A scorched double door with a keyhole to the east.", "A priest, eager to talk."],
    ["A chest holds some gold."],
    DoorType.double
  )
  const input = game(dungeon, { noCombat: true })
  input("init")
  expect(input("use").message).toContain("no sign of unclaimed treasure")
})

test("campfire healing reports the new total once", () => {
  const input = play(["A knight, cooking over a campfire."])
  input("init")
  expect(input("use").healthMessage).toBe("Health 2/4.")
  expect(input("search").healthMessage).toBeUndefined()
})

test("a full-health player can save a healing interaction for later", () => {
  const input = play([lamp, lamp])
  input("init")
  expect(input("use 1").message).toContain("heals you")
  const second = input("use 0")
  expect(second.message).toContain("already at full health")
  expect(second.healthMessage).toBeUndefined()
  expect(second.imperatives).toEqual([["Light the lamp", "use 0"]])
})

test("a mirror never adds an opponent to a no-combat run", () => {
  const input = game(map(["A floor mirror, turns out to be a mimic when looked in."]), { noCombat: true })
  input("init")
  const result = input("use mirror")
  expect(result.agents).toHaveLength(0)
  expect(result.message).toContain("mimic")
})

test("an ambush doesn't duplicate an existing enemy", () => {
  const input = play(["An orc, lying in ambush."], [], [], [{ ...guard, room: 0 }])
  input("init")
  expect(input("use").agents).toHaveLength(1)
})

test.each([
  ["A priest. Claims to have a message for you.", "The wolves guard it."],
  ["A soldier, shaking out of fear.", "head east"],
  ["A druid, standing over a killed dwarf.", "head east"],
  ["A knight, cooking over a campfire.", "recover one health"],
  ["An explorer, examining an uncanny, whispering idol.", "whispering idol"],
  ["An artist, trying to hide something behind their back.", "refuses"],
  ["A pilgrim, checking the content of a broken chest.", "the broken chest"],
  ["A bard. Wants to pay you to get rid of a strange, humming idol.", "a strange, humming idol and some gold"],
  ["A mosaic on the wall, totally destroyed by fire.", "damage left by fire"],
  ["A carving depicting a scene of battle.", "depicts a scene of battle"],
])("%s supports a one-time interaction", (text, reaction) => {
  const input = play([text], [], [], [guard])
  const action = input("init").imperatives[0][1]
  expect(input("use 99").message).toContain("unavailable")
  const result = input(action)
  expect(result.message).toContain(reaction)
  expect(result.imperatives).toBeUndefined()
})

test("directions use the same exit numbers as movement when two doors face east", () => {
  const dungeon = map(["A priest, eager to talk."], ["A chest holds some gold."])
  const room = dungeon.rooms[0]
  const passage = room.exits[0]
  room.exits.push({ ...passage, to: "outside", door: { ...passage.door, id: 8, y: 0 } })
  const input = game(dungeon, { noCombat: true })
  input("init")
  expect(input("use").message).toContain("east (exit 2)")
  expect(input("2").room).toBe(1)
  expect(input("search").message).toContain("some gold")
})

test.each([DoorType.secret, DoorType.steel, DoorType.portcullis, DoorType.double])(
  "an alarm cannot bring enemies through a hidden or locked door (type %s)",
  (type) => {
    const input = play(
      ["A wall mirror, sounds the alarm when looked in.", "A double door with a keyhole to the east."],
      [],
      [],
      [guard],
      type
    )
    input("init")
    const result = input("use")
    expect(result.message).toContain("No one answers.")
    expect(result.agents).toHaveLength(0)
  }
)

test("a request for a key can't cost the player a gate key", () => {
  const input = play(["An adventurer. Pleads to borrow a key."], ["a key"])
  input("init")
  expect(input("use").message).toContain("keep the key")
  expect(input("info").message).toContain("You now have a key.")
})
