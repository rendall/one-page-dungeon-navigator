const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const test = require("node:test")
const { compileDungeon, dungeonDirectory } = require("./compiled-fixture.cjs")
const { withEnemyTokens } = require("../scripts/enemy-tokens.cjs")
const catalog = require("../scripts/bundled-dungeons.cjs")()
const { game, playCompiled } = require("../lib/gameLoop")
const { parseDungeon } = require("../lib/parseDungeon")
const { RandomNumberGenerator } = require("../lib/utilties")

// Run each game independently because the engine shares a seeded RNG. Include
// its state after every action to detect even an otherwise invisible extra roll.
function play(input, explore) {
  const turns = []
  function act(command) {
    const result = input(command)
    turns.push(JSON.stringify({ result, roll: RandomNumberGenerator.getInstance().state }))
    return result
  }

  let result = act("init")
  if (explore) {
    result = act("search")
    if (!result.end && result.imperatives?.length) result = act(result.imperatives[0][1])
  }
  for (let turn = 0; turn < 12 && !result.end; turn++) {
    if (result.agents.some((enemy) => enemy.isEnemy && !enemy.statuses.includes("dead"))) {
      result = act("attack")
    } else {
      const exit = result.exits.findIndex((e) => e.to !== "outside")
      if (exit < 0) break
      result = act(String(exit + 1))
    }
  }
  if (!result.end) act("quit")
  return turns
}

test("all built maps reproduce their source games, including replay", (t) => {
  let turns = 0
  for (const { file } of catalog) {
    const source = "static/dungeons/" + file
    const raw = JSON.parse(readFileSync(source + ".json", "utf8"))
    const expected = compileDungeon(raw, readFileSync(source + ".svg", "utf8"))
    const base = "dist/" + dungeonDirectory + "/" + file
    const json = readFileSync(base + ".json", "utf8")
    const compiled = JSON.parse(json)
    const scenes = compiled.manifest.agents.filter((enemy) => enemy.death)
    assert.equal(scenes.length, 1, file)
    assert.equal(scenes[0].class, "boss", file)
    assert.equal(scenes[0].death.length, 2, file)
    assert.ok(
      scenes[0].death.every((line) => typeof line === "string" && line.trim()),
      file
    )
    assert.equal(json, JSON.stringify(expected.dungeon), file)
    assert.equal(readFileSync(base + ".svg", "utf8"), withEnemyTokens(file, expected), file)
    assert.equal(Object.keys(compiled.map.centers).length, compiled.rooms.length)
    for (const explore of [false, true]) {
      const original = play(game(parseDungeon(raw)), explore)
      const actual = play(playCompiled(compiled), explore)
      assert.deepEqual(actual, original, file)
      turns += actual.length
    }
    assert.equal(JSON.stringify(compiled), json, file + " changed during play")
  }
  t.diagnostic(`Matched ${turns} turns across ${catalog.length} dungeons`)
})

test("legendary passages appear once on recovery, including boosted artifacts and replay", () => {
  const passages = new Set()
  const bundle = readFileSync("dist/main.js", "utf8")
  for (const { file } of catalog) {
    const map = JSON.parse(readFileSync(`dist/${dungeonDirectory}/${file}.json`, "utf8"))
    const { artifact, artifactDiscovery } = map
    if (!artifact) {
      assert.equal(artifactDiscovery, undefined, file)
      continue
    }
    const [announcement, passage] = artifactDiscovery
    assert.equal(announcement, `You have found ${artifact}!`, file)
    assert.ok(passage.trim() && !bundle.includes(passage), file)
    passages.add(passage)

    // Put the body at the entrance so this check doesn't depend on combat rolls.
    const boss = map.manifest.agents.find((enemy) => enemy.class === "boss")
    map.manifest.agents = [{ ...boss, room: 0, statuses: ["dead"] }]
    for (const game of [map, map, { ...map, artifactDiscovery: undefined }]) {
      const input = playCompiled(game)
      assert.equal(input("init").artifactDiscovery, undefined, file)
      const loot = input("search")
      assert.deepEqual(loot.artifactDiscovery, game.artifactDiscovery, file)
      assert.ok(loot.message.includes(artifact), file)
      assert.equal(input("info").artifactDiscovery, undefined, file)
      assert.equal(input("search").artifactDiscovery, undefined, file)
      const end = input("quit")
      assert.equal(end.artifact, artifact, file)
      assert.equal(end.artifactDiscovery, undefined, file)
    }
  }
  assert.equal(passages.size, 23)
})
