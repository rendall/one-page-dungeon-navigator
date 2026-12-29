import { DoorType, Enemy } from "./dungeon"
import { game, GameResult, GameState } from "./gameLoop"
import { expeditionProgress } from "./gameResult"
import { parseDungeon } from "./parseDungeon"

const artifact = "Raia, a legendary flask"
const boss: Enemy = {
  id: 1,
  name: "the General",
  room: 0,
  class: "boss",
  isEnemy: true,
  health: 0,
  attack: 0,
  defense: 0,
  statuses: [],
  inventory: [artifact],
}
const guard: Enemy = { ...boss, id: 2, class: "peon", name: "a guard", inventory: ["some gold"] }

function vault(notes: string[] = [], type = DoorType.open) {
  return parseDungeon({
    seed: 1,
    version: "1.2.7",
    title: "Vault of the General",
    story: "Word is that a legendary flask Raia is hidden here.",
    columns: [],
    water: [],
    rects: [
      { x: 0, y: 0, w: 3, h: 3 },
      { x: 4, y: 0, w: 3, h: 3, ending: true },
      { x: 3, y: 1, w: 1, h: 1 },
    ],
    doors: [{ x: 3, y: 1, type, dir: { x: 1, y: 0 } }],
    notes: notes.map((text) => ({ text, ref: "", pos: { x: 5, y: 1 } })),
  })
}

function start(agents: Enemy[] = [boss], inventory: string[] = []): GameState {
  return {
    id: 0,
    turn: 0,
    message: "",
    end: false,
    agents,
    rooms: [],
    doors: [],
    player: { health: 10, maxHealth: 10, attack: 5, defense: 1, statuses: [], inventory },
  }
}

test("the optional ending waits for loot left behind in another room, even after recovering the artifact", () => {
  const play = game(vault(), { initGameState: start([boss, guard, { ...guard, id: 3, room: 1 }]) })
  expect(play("init").finish).toBeUndefined()
  expect(play("attack 1").finish).toBeUndefined()
  expect(play("attack 2").finish).toBeUndefined()
  expect(play("search").message).toContain(artifact)
  expect(play("east").finish).toBeUndefined()
  expect(play("attack").finish).toBeUndefined()
  expect(play("search").finish).toBeUndefined()
  expect(play("west").finish).toBeUndefined()
  expect(play("search").finish).toBe("complete")
  expect(play("east").finish).toBe("complete")
  expect(play("quit")).toMatchObject({ endResult: "victory", artifact, completion: { rooms: 2, secrets: 0 } })
})

test("equipment drops count even on an enemy with an empty inventory", () => {
  const carrier: Enemy = { ...guard, room: 1, inventory: [], drops: ["a shield"] }
  const play = game(vault(), { initGameState: start([boss, carrier]) })
  play("init")
  play("attack")
  play("search")
  play("east")
  expect(play("attack").finish).toBeUndefined()
  expect(play("search")).toMatchObject({ finish: "complete", inventoryGains: ["a shield"] })
})

test("an empty corpse never needs a search or an extra turn to finish", () => {
  const play = game(vault(), { initGameState: start([boss, { ...guard, room: 1, inventory: [] }]) })
  play("init")
  play("attack")
  play("search")
  play("east")
  expect(play("attack").finish).toBe("complete")
})

test("even with all rooms and enemies cleared, a missing artifact keeps every total hidden", () => {
  const play = game(vault(), { initGameState: start() })
  play("init")
  play("attack")
  expect(play("east").finish).toBeUndefined()
  const result = play("quit") as GameResult
  expect(result.endResult).toBe("victory")
  expect(result.completion).toBeUndefined()
  expect(result.artifact).toBeUndefined()
})

test("a boss trophy counts as treasure in a dungeon with no legendary rumor", () => {
  const dungeon = vault()
  dungeon.story = "The General guards the vault."
  const trophy = "The Crown of the Holy Knight"
  const play = game(dungeon, { initGameState: start([{ ...boss, room: 1, inventory: [trophy] }]) })
  play("init")
  play("east")
  expect(play("attack").finish).toBeUndefined()
  expect(play("search").finish).toBe("complete")
  expect(play("quit")).toMatchObject({ artifact: undefined, treasuresFound: [trophy], magicalFinds: [] })
})

test("visits, room treasure, hidden caches and magical rewards each matter", () => {
  const play = game(
    vault([
      "A chest holds some gold.",
      "A loose stone hides a key.",
      "A floor mirror, spawns an enchanted sword when looked in.",
    ]),
    { initGameState: start([boss], ["some gold"]) }
  )
  play("init")
  play("attack")
  expect(play("search").finish).toBeUndefined()
  expect(play("east").finish).toBeUndefined()
  expect(play("search").finish).toBeUndefined()
  expect(play("search").finish).toBeUndefined()
  expect(play("use").finish).toBe("complete")
  expect(play("quit")).toMatchObject({ completion: { rooms: 2, secrets: 1 }, magicalFinds: ["an enchanted sword"] })
})

// The only remaining objective is whatever the interaction actually awards.
function lastRoom(note: string, inventory: string[] = []) {
  const play = game(vault([note]), { initGameState: start([boss], inventory) })
  play("init")
  play("attack")
  play("search")
  return play
}

test.each([
  ["A chest holds a rope.", "search"],
  ["A floor mirror, spawns a rope when looked in.", "use"],
])("ordinary supplies count as loot in %s", (note, action) => {
  const play = lastRoom(note)
  expect(play("east").finish).toBeUndefined()
  expect(play(action).finish).toBe("complete")
})

test.each([
  {
    note: "A creepy doll, makes a person forget his name when picked up.",
    magicalFinds: ["A creepy doll"],
    treasuresFound: [],
  },
  {
    note: "A pilgrim. Wants to pay you to get rid of an uncanny, covered with sigils rod.",
    magicalFinds: ["an uncanny, covered with sigils rod"],
    treasuresFound: ["some gold"],
  },
  {
    note: "A creepy doll, spawns an enchanted sword when picked up.",
    magicalFinds: ["an enchanted sword", "A creepy doll"],
    treasuresFound: [],
  },
])("totals wait for the reward from $note", ({ note, magicalFinds, treasuresFound }) => {
  const early = lastRoom(note)
  expect(early("east").finish).toBeUndefined()
  expect((early("quit") as GameResult).completion).toBeUndefined()

  const play = lastRoom(note)
  play("east")
  expect(play("use").finish).toBe("complete")
  expect(play("use").imperatives).toBeUndefined()
  expect(play("quit")).toMatchObject({ completion: { rooms: 2, secrets: 0 }, magicalFinds, treasuresFound })
})

test("a valuable trade counts when the player can pay for it", () => {
  const offer = "A smith. Has some gold for trade."
  const play = lastRoom(offer, ["rations"])
  expect(play("east").finish).toBeUndefined()
  expect(play("use").finish).toBe("complete")
  expect(play("quit")).toMatchObject({ treasuresFound: ["some gold"] })

  // Two bundled maps offer gold for rations but contain no rations.
  const broke = lastRoom(offer)
  expect(broke("east").finish).toBe("complete")
  expect(broke("use").message).toContain("You need rations")
  expect(broke("quit")).toMatchObject({ treasuresFound: [] })
})

test.each([
  "A creepy doll, turns into ashes when picked up.",
  "A creepy doll, animates when picked up.",
  "A creepy doll, turns out to be a mimic when picked up.",
  "An explorer, examining an uncanny, whispering idol.",
  "A merchant. Has a crowbar for trade.",
])("no collectible treasure remains for %s", (note) => {
  const play = lastRoom(note, ["some gold"])
  expect(play("east").finish).toBe("complete")
})

test("a secret door still counts when it has no entry in the player's state", () => {
  const dungeon = vault([], DoorType.secret)
  const state = start([{ ...boss, statuses: ["dead", "searched"] }], [artifact])
  state.rooms = dungeon.rooms.map(({ id }) => ({ id, statuses: ["visited"] }))
  const progress = () => expeditionProgress(dungeon, state, artifact)
  expect(progress().completion).toBeUndefined()
  state.doors = [{ ...dungeon.doors[0], statuses: ["discovered"] }]
  expect(progress().completion).toEqual({ rooms: 2, secrets: 1 })
  state.player.health = -1
  expect(progress()).toMatchObject({ victory: false, completion: undefined })
})

test("the summary separates the recovered legend, magical items and treasure from ordinary supplies", () => {
  const inventory = [
    "a rusty sword",
    "a wooden shield",
    "a potion of healing",
    "a flask of holy water",
    "a lamp",
    "a cape",
    "The Chess Piece of the Blood General",
    "some gold",
    "a golden ring",
    "a glowing scimitar",
    "an eldritch bow",
    "a magic knife",
    "a strange, humming ring",
    "a flask of frost",
  ]
  const play = game(vault(), { initGameState: start([boss], inventory) })
  play("init")
  play("attack")
  play("search")
  expect(play("quit")).toMatchObject({
    artifact,
    treasuresFound: ["The Chess Piece of the Blood General", "some gold", "a golden ring"],
    magicalFinds: [
      "a glowing scimitar",
      "an eldritch bow",
      "a magic knife",
      "a strange, humming ring",
      "a flask of frost",
    ],
    completion: undefined,
  })
})
