const assert = require("node:assert/strict")
const test = require("node:test")
require("ts-node").register({ transpileOnly: true, preferTsExts: true })
const { compileOriginal } = require("../scripts/compile-original.cjs")
const { playCompiled } = require("../lib/gameLoop")
const world = require("../adventures/short-pay/dungeon.json")
const bindings = require("../adventures/short-pay/bindings.json")
const machine = require("../adventures/short-pay/quest.xstate.json")
const { story } = require("../adventures/short-pay/quest.questline.json")

const { dungeon, svg } = compileOriginal(world, machine, bindings)
const serialized = JSON.stringify(dungeon)
const visited = new Set()

// Each colon is a click on a currently offered action. Ordinary commands pass
// through the real loop, including misses, enemy responses and potion use.
function play(route, map = dungeon) {
  const input = playCompiled(map)
  let turn = input("init")
  visited.add(turn.scene)
  const act = (command) => {
    assert.ok(!turn.end, "game ended before " + command)
    turn = input(command)
    visited.add(turn.scene)
  }
  for (const word of route.split(" ")) {
    if (word === "fight") {
      let swings = 0
      while (!turn.end && turn.agents.some((a) => a.isEnemy && !a.statuses.includes("dead"))) {
        assert.ok(++swings < 80)
        act("attack")
      }
    } else if (word.startsWith(":")) {
      const id = turn.scene + "-" + word.slice(1)
      const command = "quest " + id
      assert.ok(turn.imperatives?.some(([, key]) => key === command), id + " in room " + turn.room)
      const scene = story.scenes.find((s) => s.id === turn.scene)
      const action = scene.actions.find((a) => a.id === id)
      act(command)
      assert.equal(turn.scene, action.to)
    } else {
      const keys = { w: "west", n: "north", e: "east", s: "south", x: "search",
        len: "attack 1", mara: "attack 2", venn: "attack 3" }
      act(keys[word] ?? word)
    }
  }
  return turn
}

test("the editable source, export, compiled graph and indexed map agree", () => {
  assert.equal(machine.states[machine.initial].meta.id, story.start)
  assert.equal(Object.keys(machine.states).length, story.scenes.length)
  for (const { meta } of Object.values(machine.states)) {
    const source = story.scenes.find((s) => s.id === meta.id)
    assert.equal(meta.description, source.description)
    assert.equal(meta.summary, source.summary)
    assert.equal(meta.name, source.name)
    assert.deepEqual(dungeon.quest.scenes[meta.id].choices.map(({ id, label, to }) => ({ id, label, to })),
      source.actions.map(({ id, label, to }) => ({ id, label, to })))
  }
  assert.equal((svg.match(/<path /g) ?? []).length, dungeon.rooms.length + dungeon.doors.length)
  assert.equal(Object.keys(dungeon.map.centers).length, 17)
  assert.equal(play("n n n").room, 9)
  assert.equal(play("w n n x x n").room, 12)
})

test("evidence can precede the lie or be recovered after it, only once", () => {
  assert.equal(play("e e n x w w w s :clerk :stub").scene, "caught")
  assert.equal(play("w :clerk x").scene, "lie")
  assert.equal(play("w :clerk e e e n x").scene, "evidence")
  assert.equal(play("w :clerk e e e n x x").effects, undefined)
  assert.equal(play("w :clerk e e e n x x w w w s :stub").scene, "caught")
  const input = playCompiled(dungeon)
  input("init")
  assert.equal(input("quest strike-clerk").scene, "strike")
  input("west")
  assert.equal(input("quest strike-clerk").room, 1)
  assert.equal(input("quest lie-stub").scene, "lie")
  input("quest lie-free")
  assert.match(input("quest lie-free").message, /no longer available/)
  assert.equal(input("info").agents.length, 0)
})

test("different routes played from the entrance reach every scene and every ending", () => {
  visited.clear()
  const records = "e e n x w w w s :clerk :stub"
  const routes = [
    ["n :crew e :ask w w s :clerk :ask :free n n :ask :lift", "lifted"],
    ["e n :watch :bribe w :tell", "weight"],
    ["e n :watch w :ask", "weight"],
    ["w :clerk e n e :check w :tell e e x w w w s :stub :refuse e n e :report", "witness"],
    ["n :crew :blame :admit w x e :count", "counted"],
    ["n :crew :blame :swear", "riot"],
    ["e e n x w w w x e e :sell", "graft"],
    ["w :free n n :ask :ignore", "mistake"],
    ["w :clerk :threat :force n n :bell", "betrayed"],
    ["w :clerk :threat :force n n :test x :plate", "rigged"],
    ["w :clerk :threat e n :leave", "disgust"],
    ["w n x s :clerk :proof :buy n n :lift", "lifted"],
    [records + " :promise e n e :break", "exposed"],
    [records + " :refuse :mercy n n :show :trade", "cover"],
    ["w len fight n x e :pay", "paid"],
    ["n mara fight", "blood"],
  ]
  for (const [route, end] of routes) assert.equal(play(route).scene, end, route)
  assert.deepEqual(story.scenes.filter((s) => !visited.has(s.id)).map((s) => s.id), [])
})

const road = "n fight e n fight w fight w fight quit"
test("optional help, an ordinary assault, and a costly betrayal", () => {
  const paid = play("n w x e :pay n n fight quit")
  assert.equal(paid.endResult, "victory")
  assert.deepEqual(paid.enemiesDefeated, ["the toll ogre"])
  assert.doesNotMatch(play("n w x e :pay info").message, /twelve crowns/)
  const ignored = play("e n " + road)
  assert.equal(ignored.scene, "strike")
  assert.equal(ignored.endResult, "victory")
  assert.equal(ignored.enemiesDefeated.length, 5)
  const angry = play("w :clerk :threat :force n n :bell")
  assert.equal(angry.agents[0].isEnemy, true)
  const prepared = play("e x e x w w w :clerk :threat :force n n :bell fight e s e " + road)
  assert.equal(prepared.endResult, "victory")
  assert.equal(prepared.enemiesDefeated.filter((name) => name === "a hired spearman").length, 2)
  assert.equal(play("w :free n n :ask :lift e n").agents.length, 1)
  assert.equal(play("n n n").room, 9)
  assert.ok(play("w").imperatives.some(([, key]) => key === "quest strike-clerk"))
  assert.equal(play("w n x e :pay n n fight n").room, 16)
  assert.equal(JSON.stringify(dungeon), serialized)
})

test("a wound closes conversation, only death advances, even killing everyone permits victory", () => {
  const miss = JSON.parse(serialized)
  miss.manifest.player.attack = 0
  miss.manifest.player.inventory = []
  const missed = play("w len", miss)
  assert.match(missed.message, /miss/)
  assert.equal(missed.scene, "strike")
  assert.equal(missed.agents[0].isEnemy, true)
  const wounded = play("w len")
  assert.equal(wounded.scene, "strike")
  assert.ok(!wounded.imperatives?.some(([, key]) => key.startsWith("quest ")))
  const dead = play("w len fight e w")
  assert.equal(dead.scene, "dead")
  assert.ok(!dead.imperatives?.length)
  const purse = "w n x s :clerk :proof :buy n n x x x"
  assert.ok(play(purse).statuses.includes("searched"))
  assert.ok(!play(purse + " len fight").statuses.includes("searched"))
  assert.equal(play(purse + " len fight x e s :pay").scene, "paid")
  const all = play("e x e x w w w len fight e n mara fight e venn fight " + road)
  assert.equal(all.endResult, "victory")
  assert.equal(all.enemiesDefeated.length, 10)
  assert.equal(all.scene, "blood")
  assert.equal(JSON.stringify(dungeon), serialized)
})

test("bindings survive relabeling and reordering, reject unsupported machines and bad IDs", () => {
  const copy = JSON.parse(JSON.stringify(machine))
  const first = copy.states[copy.initial]
  first.meta.actions.reverse()
  for (const a of first.meta.actions) a.label = "Choose"
  const changed = compileOriginal(world, copy, bindings).dungeon
  assert.equal(play("w :clerk", changed).scene, "lie")
  first.entry = ["run"]
  assert.throws(() => compileOriginal(world, copy, bindings), /Unsupported entry/)
  delete first.entry
  first.meta.actions[0].id = "missing"
  assert.throws(() => compileOriginal(world, copy, bindings), /Invalid transition/)
})

test("an unbound dungeon still uses ordinary controls and seeded combat", () => {
  const plain = JSON.parse(serialized)
  delete plain.quest
  assert.equal(play("w", plain).imperatives, undefined)
  const a = play("e n " + road, plain)
  const b = play("e n " + road, plain)
  assert.deepEqual(a, b)
  assert.ok(!("scene" in a))
  assert.throws(() => playCompiled(plain)("quest strike-clerk"), /Unknown action/)
})
