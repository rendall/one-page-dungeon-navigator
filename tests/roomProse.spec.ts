import { readFileSync } from "node:fs"
import { DoorType, isEnemy } from "../lib/dungeon"
import { game, playCompiled } from "../lib/gameLoop"
import { parseDungeon } from "../lib/parseDungeon"
import { compileDungeon } from "../scripts/compile-dungeon"
import palace from "../static/dungeons/duskcrown_palace.json"

test.each([
  ["duskstar_house", "A small square room with four columns in the center. A massive ironclad gate to the east."],
  [
    "subterranean_maze_of_the_spider_god",
    "A narrow chamber. Two columns flank the north door. Two more frame the south opening.",
  ],
  [
    "forgotten_library_of_the_silent_savant",
    "A circular chamber. The north and south doors face each other across a ring of eight columns.",
  ],
  [
    "swamp_lair_of_the_serpent_god",
    "A small square room. Water follows the west wall around the corner to the south door.",
  ],
  [
    "swamp_lair_of_the_serpent_witch",
    "A spacious square room with two rows of six columns. Water covers most of the northern half of the floor.",
  ],
])("%s describes the visible arrangement on arrival", (file, firstLine) => {
  const raw = JSON.parse(readFileSync("static/dungeons/" + file + ".json", "utf8"))
  expect(game(parseDungeon(raw))("init").description.split("\n")[0]).toBe(firstLine)
})

test("only a fresh game introduces the entrance again", () => {
  const { dungeon } = compileDungeon(palace, readFileSync("static/dungeons/duskcrown_palace.svg", "utf8"))
  dungeon.manifest.agents = []
  const input = playCompiled(dungeon)
  const intro = input("init").description
  expect(intro).toBe(
    "Beyond the entrance to Duskcrown Palace, twelve columns form a broad aisle leading to the west door."
  )
  for (const command of ["search", "info", "south"]) {
    const turn = input(command)
    expect(turn.room).toBe(0)
    expect(turn.description).not.toContain("Beyond the entrance")
  }
  expect(input("west").room).toBe(1)
  expect(input("east").description).toBe("A broad hall with two rows of six columns.")
  expect(playCompiled(dungeon)("init").description).toBe(intro)
})

test("an aisle gives no hint of a concealed door, but the door can still be found", () => {
  const doors = palace.doors.map((d) =>
    d.type === DoorType.door ? { ...d, type: DoorType.secret, dir: { x: -1, y: 0 } } : d
  )
  const input = game(parseDungeon({ ...palace, doors }), { noCombat: true })
  const start = input("init")
  expect(start.exits).toHaveLength(1)
  expect(start.description).not.toMatch(/west|door|aisle/)
  expect(input("search").exits.some((e) => e.towards === "west")).toBe(true)
})

test("a boss introduction belongs to the living opponent, never to the empty room", () => {
  const base = "static/dungeons/duskstar_house"
  const { dungeon } = compileDungeon(
    JSON.parse(readFileSync(base + ".json", "utf8")),
    readFileSync(base + ".svg", "utf8")
  )
  const boss = dungeon.manifest.agents.filter(isEnemy).find((a) => a.class === "boss")
  expect(boss.arrival).toContain(boss.name)
  dungeon.manifest.agents = [{ ...boss, room: 1, attack: 0 }]
  const input = playCompiled(dungeon)
  expect(input("init").description).not.toContain(boss.name)
  const first = input("east").description
  expect(first).toContain(boss.arrival)
  expect(first.split(boss.name)).toHaveLength(2)
  expect(input("info").description).not.toContain(boss.arrival)
  input("west")
  const back = input("east").description
  expect(back.toLowerCase()).toContain(boss.name.toLowerCase())
  expect(back).not.toContain(boss.arrival)
  dungeon.manifest.agents = [{ ...boss, room: 1, statuses: ["dead"] }]
  const replay = playCompiled(dungeon)
  replay("init")
  const cleared = replay("east").description
  expect(cleared).toContain("corpse")
  expect(cleared).not.toContain(boss.arrival)
})
