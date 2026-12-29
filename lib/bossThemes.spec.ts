import { readFileSync } from "node:fs"
import { createMenaceManifest } from "./agentKeeper"
import { bossVocabulary } from "./bossThemes"
import { isEnemy, JsonDungeon } from "./dungeon"
import { game } from "./gameLoop"
import { analyzeDungeon, parseDungeon } from "./parseDungeon"
import { getRandomBossName, getRandomNumber, RandomNumberGenerator } from "./utilties"

const monastery: JsonDungeon = JSON.parse(readFileSync("tests/dungeons/shadowmist_monastery.json", "utf8"))

function encounter(title: string, story = monastery.story, seed = monastery.seed) {
  const analysis = analyzeDungeon(parseDungeon({ ...monastery, title, story, seed }))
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
  ["Dungeon of the Iron Master", "the Iron Master"],
  ["Dungeon of the Blood Baron", "the Blood Baron"],
  ["Dungeon of the Fallen Knight", "the Fallen Knight"],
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

test.each([
  ["Dungeon of the Iron Titan", "an Iron Harbinger"],
  ["Dungeon of the Dread Beast", "a Dread rakshasa"],
  ["Labyrinth of the Blind Basilisk", "a Blind Harbinger"],
  ["Monastery of Karax", "a rakshasa"],
])("%s keeps its original seeded followers when the title names the boss", (title, first) => {
  expect(encounter(title).elites[0].name).toBe(first)
})

test("followers inherit the entire adjective from a generated boss", () => {
  const temple = JSON.parse(readFileSync("tests/dungeons/forbidden_temple_of_the_dreams.json", "utf8"))
  const { agents } = createMenaceManifest(analyzeDungeon(parseDungeon(temple)))
  const enemies = agents.filter(isEnemy)
  expect(enemies.find((e) => e.class === "boss").name).toBe("the One-eyed Sphinx")
  expect(enemies.find((e) => e.class === "elite").name).toMatch(/^a One-eyed (Seer|Sentinel|Arbiter|Oracle)$/)
})

// Cover both place-name formats for every expansion of Watabou's dung_noun.
test.each([
  ["Abbey Basilica Chapel Monastery", "priest oracle messiah"],
  ["Shrine Temple Sanctum", "priest oracle god sphinx titan"],
  ["Library Archive Asylum Observatory", "savant magus witch beholder"],
  ["Castle Palace", "king queen prince emperor dragon"],
  ["House Hall Halls Manor Mansion Chambers", "lord lady baron"],
  ["Fort Fortress Hold Stronghold Citadel Keep Prison", "general knight lord wyvern titan"],
  ["Dungeon", "dragon basilisk manticore beholder sphinx chimera hydra wyvern wyrm beast titan"],
  ["Vault", "dragon wyrm sphinx beholder magus"],
  ["Den Lair", "dragon hydra manticore chimera wyvern wyrm beast"],
  ["Labyrinth Maze", "beholder sphinx basilisk chimera beast titan"],
  ["Catacombs Crypt Mausoleum Sepulcher Tomb", "reaper priest king wyrm beast hydra basilisk"],
  ["Pyramid", "sphinx basilisk priest god king"],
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
  expect(roll("Shadowmist Dungeon")).toEqual({ name: "Shadow Dragon", next: original.next })
  expect(roll("Hidden Crypt of the Deep")).toEqual({ name: "Immortal Reaper", next: original.next })
})

test("pyramids and tombs keep the burial adjectives unless the title supplies one", () => {
  for (const place of ["Pyramid", "Catacombs", "Crypt", "Tomb", "Mausoleum", "Sepulcher"]) {
    expect(bossVocabulary("Lost " + place).adjectives).toEqual(["undead", "vampire", "lich", "fallen", "immortal"])
    expect(bossVocabulary(place + " of the Blood Moon").adjectives).toEqual(["blood"])
  }
})

// Neither bundled Dungeon leaves the boss unnamed. Use the same geometry
// with different seeds to exercise the full roster through the compiler.
const guard = /^an Immortal (Warden|Champion|Myrmidon|Golem)$/
const hunt = /^an Immortal (Hunter|Tracker|Wolf|Berserker)$/
const watchers = /^an Immortal (Seer|Sentinel|Arbiter|Oracle)$/
const cult = /^an Immortal (Cultist|Lamia|Invoker|Zealot)$/

test.each([
  [1, "Sphinx", "Teeth", watchers],
  [2, "Chimera", "Teeth", hunt],
  [3, "Hydra", "heads", cult],
  [4, "Wyvern", "wing", hunt],
  [5, "Wyrm", "tail", cult],
  [6, "Beast", "Teeth", hunt],
  [7, "Titan", "fist", guard],
  [8, "Dragon", "jaws", guard],
  [9, "Basilisk", "jaws", watchers],
  [10, "Manticore", "Teeth", hunt],
  [11, "Beholder", "gaze", watchers],
] as const)("seed %i gives the Immortal %s its own attacks and followers", (seed, noun, attack, group) => {
  const input = { ...monastery, seed, title: "Immortal Dungeon" }
  const { agents } = createMenaceManifest(analyzeDungeon(parseDungeon(input)))
  const enemies = agents.filter(isEnemy)
  const boss = enemies.find((e) => e.class === "boss")
  expect(boss).toMatchObject({ name: "the Immortal " + noun, health: 5, attack: 4, defense: 4 })
  expect(boss.arrival).toContain(boss.name)
  expect(boss.attacks[0][0]).toContain(attack)
  expect(boss.reactions.wounded).toBeTruthy()
  const elites = enemies.filter((e) => e.class === "elite")
  expect(elites.length).toBeGreaterThan(0)
  for (const elite of elites) expect(elite.name).toMatch(group)

  // The same layout with a priest, oracle or messiah uses the original
  // one-roll follower vocabulary. Combat must start at the same RNG state.
  const combatSeed = RandomNumberGenerator.getInstance().state
  encounter("Immortal Monastery", monastery.story, seed)
  expect(RandomNumberGenerator.getInstance().state).toBe(combatSeed)
})

test.each([
  [4, "Iron Fort", "the Iron Wyvern", "an Iron Warden"],
  [4, "Prison of the Deep", "the Cursed Wyvern", "a Cursed Warden"],
  [4, "Iron Den", "the Iron Wyvern", "an Iron Hunter"],
  [1, "Vault of the Deep", "the Cursed Wyrm", "a Cursed Golem"],
] as const)("seed %i uses the setting of %s to select followers", (seed, title, name, first) => {
  const { boss, elites } = encounter(title, monastery.story, seed)
  expect(boss.name).toBe(name)
  expect(elites[0].name).toBe(first)
})

test("a story hydra stays independent of the Immortal Hydra and its quest", () => {
  const input = {
    ...monastery,
    seed: 14,
    title: "Immortal Dungeon",
    story: "For decades the dungeon remained sealed. Lately an undead hydra has made its home here.",
  }
  const { agents } = createMenaceManifest(analyzeDungeon(parseDungeon(input)))
  const enemies = agents.filter(isEnemy)
  const boss = enemies.find((e) => e.class === "boss")
  const monster = enemies.find((e) => e.name === "an undead hydra")
  expect(boss.name).toBe("the Immortal Hydra")
  expect(boss.inventory).toContain("The Egg of the Immortal Hydra")
  expect(monster).toMatchObject({ class: "monster", health: 4, statuses: ["undead"] })
  expect(monster.room).not.toBe(boss.room)
  expect(monster.reactions.wounded).toContain("heads")
  const play = game(parseDungeon(input))
  for (const step of ["init", "south", "east", "south", "east", "search", "north"]) play(step)
  expect(play("use").message).toBe("The cold human asks you to defeat the Immortal Hydra.")
})
