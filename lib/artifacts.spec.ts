import { readFileSync, readdirSync } from "node:fs"
import { createMenaceManifest } from "./agentKeeper"
import { compileArtifactDiscovery } from "./artifactDiscovery"
import { storyArtifact } from "./artifacts"
import { isEnemy, JsonDungeon } from "./dungeon"
import { analyzeDungeon, parseDungeon } from "./parseDungeon"

// Cross product of rumorsSay, the two rumorArtifact branches and the optional "still".
for (const intro of ["Rumors say that", "It is said that", "Word is that", "It is rumored that"]) {
  for (const phrase of ["Shana-Pelaia, a legendary tarot deck,", "a legendary tarot deck Shana-Pelaia"]) {
    for (const still of ["", "still "]) {
      const rumor = `${intro} ${phrase} is ${still}hidden here.`
      test(rumor, () => {
        expect(storyArtifact(`The vault is ancient. ${rumor} Beware the rats.`)).toBe(
          "Shana-Pelaia, a legendary tarot deck"
        )
      })
    }
  }
}

test("ordinary treasure rumors don't promise a specific artifact", () => {
  expect(storyArtifact("Word is that untold treasures of magical artifacts can be found here.")).toBeUndefined()
})

test("the bell rope belongs to Akta in the original abbey", () => {
  const abbey = readMap("forsaken_abbey_of_the_undead_priest.json")
  const artifact = storyArtifact(abbey.story)
  expect(compileArtifactDiscovery(abbey, artifact)).toEqual([
    "You have found Akta, a legendary relic!",
    expect.stringContaining("a short length of frayed bell rope"),
  ])
  for (const change of [{ seed: 1 }, { title: "Another Abbey" }, { tags: "wet" }]) {
    expect(compileArtifactDiscovery({ ...abbey, ...change }, artifact)).toBeUndefined()
  }
  expect(compileArtifactDiscovery(abbey, "Akta, a legendary coin")).toBeUndefined()
})

function readMap(file: string): JsonDungeon {
  return JSON.parse(readFileSync("static/dungeons/" + file, "utf8"))
}

test("every bundled legendary rumor places a single recoverable item", () => {
  const legends = readdirSync("static/dungeons")
    .filter((file) => file.endsWith(".json"))
    .map(readMap)
    .filter((dungeon) => dungeon.story.includes("legendary"))
  expect(legends.length).toBeGreaterThan(0)
  for (const data of legends) {
    const analysis = analyzeDungeon(parseDungeon(data))
    const { agents } = createMenaceManifest(analysis)
    expect(analysis.artifact).toContain("a legendary")
    const items = [...analysis.items, ...agents.flatMap((agent) => agent.inventory)]
    expect(items.filter((item) => item === analysis.artifact)).toEqual([analysis.artifact])
  }
})

const readAbbey = (): JsonDungeon =>
  JSON.parse(readFileSync("tests/dungeons/shattered_abbey_of_the_blood_general.json", "utf8"))

test("the Blood General carries Raia when the abbey does not contain it", () => {
  const { agents } = createMenaceManifest(analyzeDungeon(parseDungeon(readAbbey())))
  const boss = agents.filter(isEnemy).find((enemy) => enemy.class === "boss")
  expect(boss.inventory).toContain("Raia, a legendary flask")
})

test.each(["the legendary flask Raia", "Raia, a legendary flask"])(
  "the boss doesn't duplicate %s placed in a room",
  (item) => {
    const data = readAbbey()
    data.notes = [{ text: `A chest holds ${item} and some gold.`, ref: "1", pos: { x: 2, y: 0 } }]
    const analysis = analyzeDungeon(parseDungeon(data))
    expect(analysis.items).toEqual(["Raia, a legendary flask", "some gold"])
    const { agents } = createMenaceManifest(analysis)
    expect(agents.flatMap((agent) => agent.inventory)).not.toContain(analysis.artifact)
  }
)
