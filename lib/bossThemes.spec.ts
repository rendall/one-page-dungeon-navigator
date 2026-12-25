import { readFileSync } from "node:fs"
import { createMenaceManifest } from "./agentKeeper"
import { bossVocabulary } from "./bossThemes"
import { isEnemy, JsonDungeon } from "./dungeon"
import { game } from "./gameLoop"
import { analyzeDungeon, parseDungeon } from "./parseDungeon"
import { getRandomBossName, getRandomNumber, RandomNumberGenerator } from "./utilties"

const monastery: JsonDungeon = JSON.parse(readFileSync("static/dungeons/shadowmist_monastery.json", "utf8"))

function encounter(title: string, story = monastery.story) {
  const analysis = analyzeDungeon(parseDungeon({ ...monastery, title, story }))
  const enemies = createMenaceManifest(analysis).agents.filter(isEnemy)
  return {
    named: analysis.bossName,
    boss: enemies.find((e) => e.class === "boss"),
    elites: enemies.filter((e) => e.class === "elite"),
  }
}

test.each([
  ["Monastery of the Blind Queen", "the Blind Queen"],
  ["Abbey of the Red General", "the Red General"],
  ["Library of the One-eyed King", "the One-eyed King"],
  ["Pyramid of the Queen", "the Queen"],
  ["Monastery of Karax", "Karax"],
  ["Abbey of Archimeh-Bardrash", "Archimeh-Bardrash"],
  ["Shrine of Ashara", "Ashara"],
  ["Fort of the Shadow Abbot", "the Shadow Abbot"],
])("%s keeps its named boss", (title, name) => {
  const { named, boss } = encounter(title)
  expect(named).toBe(name)
  expect(boss.name).toBe(name)
})

test("a named boss stays the same when the story makes them a ghost", () => {
  const { boss } = encounter(
    "Monastery of the Immortal Magus",
    "The Immortal Magus is long dead, but people are still afraid to come close to the monastery."
  )
  expect(boss.name).toBe("the ghost of the Immortal Magus")
})

test.each([
  ["Monastery of Dread Palm", "the Dread Priest"],
  ["Abbey of the Shadow Leaf", "the Shadow Priest"],
  ["Lost Abbey of the Secrets", "the Blind Priest"],
  ["Archive of Ash", "the Blind Savant"],
  ["Shadowmist Monastery", "the Shadow Priest"],
])("%s uses the place when the title has no boss", (title, expected) => {
  const { named, boss } = encounter(title)
  expect(named).toBeUndefined()
  expect(boss.name).toBe(expected)
})

test("the Shadowmist quest, boss, followers and trophy agree", () => {
  const { boss, elites } = encounter(monastery.title)
  expect(boss.inventory).toContain("The Necklace of the Shadow Priest")
  expect(elites.length).toBeGreaterThan(0)
  for (const elite of elites) {
    expect(elite.name).toMatch(/^a Shadow (Acolyte|Novitiate|Cleric|Monk|Paladin|Preacher|Prophet|Templar|Zealot)$/)
  }
  const play = game(parseDungeon(monastery))
  for (const step of ["init", "south", "east", "south", "east", "search", "north"]) play(step)
  expect(play("use").message).toBe(`The cold human asks you to defeat ${boss.name}.`)
})

test("followers inherit the entire adjective from a generated boss", () => {
  const temple = JSON.parse(readFileSync("static/dungeons/forbidden_temple_of_the_dreams.json", "utf8"))
  const { agents } = createMenaceManifest(analyzeDungeon(parseDungeon(temple)))
  const enemies = agents.filter(isEnemy)
  expect(enemies.find((e) => e.class === "boss").name).toBe("the One-eyed God")
  expect(enemies.find((e) => e.class === "elite").name).toMatch(/^a One-eyed /)
})

// Cover both place-name formats for every expansion of Watabou's dung_noun.
test.each([
  ["Abbey Basilica Chapel Monastery", "priest oracle messiah"],
  ["Shrine Temple Sanctum", "priest oracle god"],
  ["Library Archive Asylum Observatory", "savant magus witch"],
  ["Castle Palace", "king queen prince emperor"],
  ["House Hall Halls Manor Mansion Chambers", "lord lady baron"],
  ["Fort Fortress Hold Stronghold Citadel Keep Prison", "general knight lord"],
  ["Dungeon", "master baron knight"],
  ["Vault", "dragon knight magus"],
  ["Den Lair Labyrinth Maze", "beast dragon titan"],
  ["Catacombs Crypt Mausoleum Pyramid Sepulcher Tomb", "reaper priest king knight"],
])("bosses fit the dungeon type for %s", (places, allowed) => {
  for (const place of places.split(" ")) {
    for (const title of [`Proudrock ${place}`, `Forbidden ${place} of the Deep`]) {
      expect(bossVocabulary(title).nouns).toEqual(allowed.split(" "))
    }
  }
})

test("an unknown place keeps the original fallback and all choices use the same two seeded rolls", () => {
  function roll(title: string) {
    RandomNumberGenerator.setSeed(monastery.seed)
    const name = getRandomBossName(title)
    return { name, next: getRandomNumber() }
  }
  const original = roll("")
  expect(original.name).toBe("Blind Queen")
  expect(roll("Shadowmist Outpost")).toEqual(original)
  expect(roll("Shadowmist Monastery")).toEqual({ name: "Shadow Priest", next: original.next })
  expect(roll("Hidden Crypt of the Deep")).toEqual({ name: "Immortal Reaper", next: original.next })
})
