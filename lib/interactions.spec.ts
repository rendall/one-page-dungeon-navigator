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

test("the room, visible features and living opponents each get a line", () => {
  const input = play(
    [],
    [],
    [
      "A fresco depicting a scene of battle.",
      "A rear entrance into the keep. A smuggler, shaking out of fear.",
      "A large pile of rubble hides a staff and some gold.",
    ],
    [guard, { ...guard, id: 9 }]
  )
  expect(input("init").description).toBe("A small square room.")
  expect(input("east").description.split("\n")).toEqual([
    "A small square room. Here is a rear entrance into the keep.",
    "A fresco adorns the wall. A smuggler, shaking out of fear.",
    "Two orcs are here.",
  ])
})

test("hidden secrets never leave a blank line, with or without opponents", () => {
  const secret = "A large pile of rubble hides a staff and some gold."
  const input = play([secret], [], [secret], [guard])
  expect(input("init").description).toBe("A small square room.")
  expect(input("east").description).toBe("A small square room.\nAn orc is here.")
})

test("searchable bodies stay with the room contents when enemies are still alive", () => {
  const input = play([], [], [smith], [guard, { ...guard, id: 9, statuses: ["dead"] }])
  input("init")
  expect(input("east").description.split("\n")).toEqual([
    "A small square room.",
    "A smith, sleeping on the ground. A corpse of an orc is here.",
    "An orc is here.",
  ])
})

test("the subtle druid's request reads as one sentence and still gives directions", () => {
  const text = "A subtle druid. Desperately needs help."
  const input = play([], [], [text])
  input("init")
  const room = input("east")
  expect(room.description).toContain("A subtle druid desperately needs help.")
  expect(room.imperatives).toEqual([["Show the subtle druid the way out", "use 0"]])
  expect(input("use").message).toContain("You show the subtle druid the way back: west.")
})

test.each([
  ["A cold human. Has a quest for you.", "A cold human has a quest for you."],
  ["A villager. Claims to have a message for you.", "A villager claims to have a message for you."],
  ["An elf. Wants to join you.", "An elf wants to join you."],
  ["A smith. Pleads to borrow a torch.", "A smith pleads to borrow a torch."],
  ["An one-armed human. Has a quest for you.", "A one-armed human has a quest for you."],
  ["An honest trader. Has a quest for you.", "An honest trader has a quest for you."],
  ["A bard. Has an axe of life stealing for trade.", "A bard has an axe of life stealing for trade."],
])("formats the request without changing the map note: %s", (text, expected) => {
  const dungeon = map([text])
  expect(dungeon.rooms[0].notes[0].text).toBe(text)
  expect(game(dungeon, { noCombat: true })("init").description).toContain(expected)
})

test("a rear entrance, a request and sentences on a sign keep their own punctuation", () => {
  const input = play([
    "A rear entrance into the keep. A noble. Has a quest for you.",
    "A sign on the wall: STOP. GO BACK.",
  ])
  expect(input("init").description).toContain("Here is a rear entrance into the keep.\nA noble has a quest for you.")
  expect(input("use 1").message).toContain("STOP. GO BACK.")
})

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

test.each([
  [
    "A monk, examining a strange, whispering ring.",
    "A monk is studying something in their hands.",
    "Look over the monk's shoulder",
  ],
  [
    "A gnome, trying to hide a strange, whispering ring behind their back.",
    "A gnome slips something behind their back.",
    "Ask what the gnome is hiding",
  ],
])("%s keeps the item hidden until the player asks", (text, visible, label) => {
  const input = play([text])
  const start = input("init")
  expect(start.description).toContain(visible)
  expect(start.description).not.toMatch(/whispering|ring/)
  expect(start.imperatives).toEqual([[label, "use 0"]])
  expect(input("search").description).not.toContain("ring")
  const result = input("use")
  expect(result.message).toContain("a strange, whispering ring")
  expect(result.imperatives).toBeUndefined()
  expect(input("info").message).toContain("You now have nothing")
})

test("the player can choose to confront a suspicious figure before the ambush", () => {
  const input = play(["An old friend, lying in ambush."])
  const start = input("init")
  expect(start.description).toContain("You catch a glimpse of an old friend in the shadows.")
  expect(start.description).not.toContain("ambush")
  expect(start.imperatives).toEqual([["Confront the old friend", "use 0"]])
  expect(start.agents).toHaveLength(0)
  const result = input("use")
  expect(result.message).toContain("The old friend springs from hiding!")
  expect(result.agents).toMatchObject([{ name: "an old friend" }])
})

test("messages, visions and conversations follow exploration instead of repeating the opening", () => {
  const input = play(
    ["A villager. Claims to have a message for you.", "A smuggler, talking to an invisible friend."],
    [],
    ["A tome on a lectern, shows visions of the distant past when opened.", "A chest holds some gold."]
  )
  input("init")
  const clue = input("use 0").message
  expect(clue).toContain("Go east to reach a small square room you haven't explored.")
  expect(clue).not.toMatch(/wolves|gold/)
  input("east")
  expect(input("use").message).toContain("Search this very room for treasure.")
  input("search")
  input("west")
  expect(input("use 1").message).toContain("no sign of unclaimed treasure")
})

test("a magical story warns of live enemies without identifying them", () => {
  const input = play(["A jeweled throne, tells a story of this place when sat on."], [], [], [guard])
  input("init")
  const clue = input("use").message
  expect(clue).toContain("Go east")
  expect(clue).toContain("Beware")
  expect(clue).not.toMatch(/orc|wolves/)
})

test.each([DoorType.secret, DoorType.steel, DoorType.portcullis, DoorType.double])(
  "a clue cannot reveal a hidden or blocked route (type %s)",
  (type) => {
    const input = play(
      ["A gnome, muttering gibberish.", "A double door with a keyhole to the east."],
      [],
      ["A box holds gems."],
      [guard],
      type
    )
    input("init")
    const clue = input("use").message
    expect(clue).not.toMatch(/east|gems|orc|wolves/)
    expect(clue).toContain("no sign of unclaimed treasure")
  }
)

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
  expect(start.description).toContain("A mosaic adorns the floor.")
  expect(start.description).not.toContain("eye")
  expect(input("use 1").message).toContain("eye")
  expect(input("use 0").message).toContain("DON'T PET THE RATS!")
})

test("the archive's rear entrance is visible before the wedding mosaic is examined", () => {
  const input = play(["A rear entrance into the archive. A mosaic depicting a scene of wedding."])
  const start = input("init")
  expect(start.description).toContain("Here is a rear entrance into the archive.\nA mosaic adorns one wall.")
  expect(start.description).not.toContain("wedding")
  expect(start.imperatives).toEqual([["Examine the mosaic", "use 0"]])
  expect(input("search").description).not.toContain("wedding")
  input("east")
  expect(input("west").description).not.toContain("wedding")

  const examined = input("use 0")
  expect(examined.message).toBe("The mosaic depicts a wedding.")
  expect(examined.description).not.toContain("wedding")
  expect(examined.imperatives).toBeUndefined()
  input("east")
  const back = input("west")
  expect(back.description).toContain("A mosaic on the wall depicts a wedding.")
  expect(back.imperatives).toBeUndefined()
})

test.each([
  ["A painting", "A painting hangs on the wall."],
  ["A tapestry on the wall", "A tapestry hangs from the wall."],
  ["A mural", "A mural covers one wall."],
  ["A relief", "A relief is carved into the wall."],
  ["A carving on the wall", "A carving is set into the wall."],
  ["A fresco", "A fresco adorns the wall."],
  ["A graffiti", "Graffiti covers part of the wall."],
  ["A colorful mosaic", "A colorful mosaic adorns one wall."],
])("%s reveals the full portrait only on examination", (feature, placement) => {
  const portrait = "the White Prince with a horn in one hand and a symbol of claw in the other."
  const input = play([`${feature} depicting ${portrait}`])
  const start = input("init")
  expect(start.description).toContain(placement)
  expect(start.description).not.toMatch(/Prince|horn|claw/)
  expect(input("use").message).toContain(`depicts ${portrait}`)
})

test("examining one artwork leaves the others undiscovered", () => {
  const landscape = "the landscape around the abbey as it looked in the distant past."
  const input = play([
    `A fresco depicting ${landscape}`,
    "A mosaic of a moon pattern on the ceiling",
    "A carving, totally destroyed by fire.",
  ])
  const start = input("init")
  expect(start.description).toContain("A mosaic adorns the ceiling.")
  expect(start.description).toContain("Only traces of a carving on the wall remain.")
  expect(start.description).not.toMatch(/abbey|moon|fire/)
  expect(input("use 1").message).toContain("moon")
  input("east")
  const back = input("west")
  expect(back.description).toContain("A mosaic on the ceiling shows a repeating moon pattern.")
  expect(back.description).not.toMatch(/abbey|fire/)
  expect(input("use 0").message).toBe(`The fresco depicts ${landscape}`)
  expect(input("use 2").message).toContain("damage left by fire")
})

test("a mosaic on the walls keeps its clue about a recurring symbol", () => {
  const input = play(["A mosaic of a crown pattern on the walls"], [], ["A box holds a crown."])
  const start = input("init")
  expect(start.description).toContain("A mosaic adorns the walls.")
  expect(start.description).not.toContain("crown")
  expect(input("use").message).toBe("The crown appears elsewhere in Test vault.")
})

test("magical art keeps its surface, trigger and effect", () => {
  const input = play([
    "A fresco on the ceiling, heals a person when looked at.",
    "A mural on the wall, turns out to be a mimic when examined.",
  ])
  const start = input("init")
  expect(start.description).toContain("A fresco adorns the ceiling. A mural covers one wall.")
  expect(start.description).not.toMatch(/heals|mimic/)
  expect(start.imperatives).toEqual([
    ["Look at the fresco", "use 0"],
    ["Examine the mural", "use 1"],
  ])
  expect(input("use 0").healthMessage).toBe("Health 4/4.")
  expect(input("use 1").agents).toMatchObject([{ name: "a mimic" }])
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

test("the golden key on an altar can be collected once and opens a gate with a second key", () => {
  const input = play(
    ["A round iron door with two keyholes on the eastern wall.", "A golden key on an altar."],
    ["a golden key"],
    [],
    [],
    DoorType.double
  )
  expect(input("init").description).toContain("a golden key on an altar")
  expect(input("east").message).toContain("locked")
  const search = input("search")
  expect(search.message).toContain("two golden keys")
  expect(search.description).toContain("The altar is empty.")
  expect(input("search").message).toContain("nothing")
  expect(input("east").room).toBe(1)
  expect(input("west").description).toContain("The altar is empty.")
})

test("the Abbey of the Evil vapour hides its effect and awards the whole shield once", () => {
  const shield = "a mysterious, sticky to touch shield"
  const input = play([`The large room is filled with swirly vapour. It spawns ${shield} when breathed in.`])
  const start = input("init")
  expect(start.description).toContain("The large room is filled with swirly vapour.")
  expect(start.description).not.toMatch(/spawns|mysterious|shield/)
  expect(start.imperatives).toEqual([["Breathe in the swirly vapour", "use 0"]])
  const breathed = input("use")
  expect(breathed.message).toContain(`You now have ${shield}.`)
  expect(breathed.imperatives).toBeUndefined()
  expect(input("use").message).toContain("nothing else")
  expect(input("info").message).toContain(`You now have ${shield}.`)
})

test.each([
  ["A weird, ice-cold to touch object in a trophy case.", "an object in a trophy case", "ice-cold"],
  [
    "An uncanny, unnaturally heavy flute in the middle of a pentagram on the ground.",
    "a flute in the middle of a pentagram",
    "unnaturally heavy",
  ],
  ["A strange, unnaturally light object hovering in the middle of the hall.", "an object", "unnaturally light"],
  ["A mysterious, warm to touch robe on an altar.", "a robe on an altar", "warm"],
  [
    "A corpse of an elf, a strange, unnaturally light scale mail close by.",
    "a suit of scale mail close by",
    "unnaturally light",
  ],
  [
    "A stuffed elf cleric with a weird, sticky to touch censer in their hands.",
    "A stuffed elf cleric holds a censer.",
    "sticky",
  ],
  ["A statue of a gnome, an uncanny, warm to touch orb in its hands.", "an orb in its hands", "warm"],
])("%s leaves the sensation for pickup", (text, visible, sensation) => {
  const input = play([text])
  const start = input("init")
  expect(start.description).toContain(visible)
  expect(start.description).not.toContain(sensation)
  const pickup = input("search")
  expect(pickup.message).toContain(`It feels ${sensation}.`)
  expect(pickup.description).not.toContain(sensation)
  expect(input("info").message).toContain(sensation)
})

test.each([
  ["A coin of charming on a pedestal table.", "a coin on a pedestal table", "a coin of charming"],
  ["A tome of magic missile hovering in the middle of the room.", "a tome", "a tome of magic missile"],
  ["An enchanted tablet in a glass display case.", "a tablet in a glass display case", "an enchanted tablet"],
  [
    "A corpse of a gnome, some gold and a dagger of smiting nearby.",
    "some gold and a dagger nearby",
    "a dagger of smiting",
  ],
  ["Remains of a thief, a cursed axe in his hands.", "an axe in his hands", "a cursed axe"],
  ["A statue of an elf, a magic scroll in its hands.", "a scroll in its hands", "a magic scroll"],
  ["A stuffed human with an eldritch bow in their hands.", "A stuffed human holds a bow.", "an eldritch bow"],
])("%s keeps enchantments intact but hidden until search", (text, visible, fullName) => {
  const input = play([text])
  const start = input("init")
  expect(start.description).toContain(visible)
  expect(start.description).not.toMatch(/charming|magic|enchanted|smiting|cursed|eldritch/i)
  expect(input("search").message).toContain(fullName)
  expect(input("info").message).toContain(fullName)
  expect(input("search").message).toContain("nothing")
})

test("a visible glow, a shaped key and an offered enchantment remain visible", () => {
  const input = play([
    "A mysterious, glowing ring on a pedestal.",
    "A stuffed human bard with a snail-shaped key in their hands.",
    "A dwarf. Has a sword of life stealing for trade.",
  ])
  const start = input("init")
  expect(start.description).toContain("glowing ring")
  expect(start.description).toContain("snail-shaped key")
  expect(start.imperatives).toEqual([["Trade some gold for a sword of life stealing with the dwarf", "use 2"]])
})

test("a trait containing 'with' stays part of the item in a stuffed figure's hands", () => {
  const input = play(["A stuffed human barbarian with an uncanny, covered with runes object in their hands."])
  input("init")
  expect(input("search").message).toContain("You now have an uncanny, covered with runes object.")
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
  ["A priest. Claims to have a message for you.", "Go east"],
  ["A soldier, shaking out of fear.", "head east"],
  ["A druid, standing over a killed dwarf.", "head east"],
  ["A knight, cooking over a campfire.", "recover one health"],
  ["An explorer, examining an uncanny, whispering idol.", "whispering idol"],
  ["An artist, trying to hide something behind their back.", "refuses"],
  ["A pilgrim, checking the content of a broken chest.", "the broken chest"],
  ["A bard. Wants to pay you to get rid of a strange, humming idol.", "a strange, humming idol and some gold"],
  ["A mosaic on the wall, totally destroyed by fire.", "damage left by fire"],
  ["A carving depicting a scene of battle.", "depicts a battle"],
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

test.each([
  [3, "three"],
  [4, "four"],
] as const)("a %i-key gate opens once and stays open from both sides", (n, count) => {
  const notes = [`A massive ironclad gate with ${count} keyholes to the east.`]
  const locked = play(notes, [], [], [], DoorType.double)
  expect(locked("init").description).toContain(
    `A massive ironclad gate bars the way east. Set into its face are ${count} keyholes.`
  )
  const failed = locked("east")
  expect(failed.room).toBe(0)
  expect(failed.message).toContain("locked")
  expect(failed.description).not.toContain("bars the way")
  const input = play(notes, Array(n).fill("a key"), [], [], DoorType.double)
  input("init")
  const opened = input("east")
  expect(opened.message).toContain(`The last of the ${count} keys turns. The gate grinds open.`)
  expect(opened.exits[0].description).toContain("open double doors")
  const back = input("west")
  expect(back.description).toContain("The massive ironclad gate to the east stands open.")
  expect(back.description).not.toMatch(/bars|keyholes/)
  expect(input("east").message).not.toContain("grinds open")
})
