import { readdirSync, readFileSync } from "node:fs"
import { createMenaceManifest } from "../lib/agentKeeper"
import { calculateAttackBonus, calculateDefenseBonus, splitGear } from "../lib/balance"
import { Enemy, isEnemy, JsonDungeon, Player } from "../lib/dungeon"
import { attackBy, game, GameState, handleAttack } from "../lib/gameLoop"
import { analyzeDungeon, parseDungeon } from "../lib/parseDungeon"
import { RandomNumberGenerator } from "../lib/utilties"
import { hitsToDefeat } from "../scripts/balance/combat"
import { evaluate } from "../scripts/balance/routes"
import { encounterCost, planBalance, planLiveBalance } from "../scripts/balance/tune"
import asylum from "../static/dungeons/abandoned_asylum_of_the_mad_master.json"
import archive from "../static/dungeons/archive_of_embers.json"
import bloodscar from "../static/dungeons/bloodscar_house.json"
import house from "../static/dungeons/duskstar_house.json"

function manifest(input: JsonDungeon) {
  const dungeon = parseDungeon(input)
  return createMenaceManifest(analyzeDungeon(dungeon), input.balance)
}

test("a boss at zero health still needs one more hit", () => {
  expect(hitsToDefeat(5, 5)).toBe(2)
  expect(hitsToDefeat(5, 2)).toBe(3)
  expect(hitsToDefeat(5, 6)).toBe(1)
})

test("favor three landed hits over two for similar odds, but protect overall survival first", () => {
  const twoHits = encounterCost(0.8, 1, 2, 5, 8)
  expect(encounterCost(0.8, 1, 3, 8, 11)).toBeLessThan(twoHits)
  expect(encounterCost(0.62, 1, 3, 8, 11)).toBeGreaterThan(twoHits)
  expect(encounterCost(0.98, 1, 3, 8, 11)).toBeGreaterThan(twoHits)
})

test("discourage near-certain final rooms only after a manageable approach", () => {
  // Both routes win 80% overall. Only the first gives over 95% odds after arrival.
  expect(encounterCost(0.8, 0.81, 3, 8, 8)).toBeGreaterThan(encounterCost(0.8, 0.9, 3, 8, 8))
  expect(encounterCost(0.7, 0.71, 3, 8, 8)).toBe(encounterCost(0.7, 0.9, 3, 8, 8))
  expect(Number.isFinite(encounterCost(0, 0, 3, 8, 8))).toBe(true)
})

test("replanning always starts with the original inventory and makes one seeded choice", () => {
  const expected = { boost: { item: "a magic glaive", attack: 1 }, reward: { room: 13, slots: [2, 5] } }
  expect(asylum.balance).toEqual(expected)
  expect(planBalance(asylum)).toEqual(expected)
  expect(planLiveBalance({ ...asylum, balance: undefined })).toEqual(expected)
  expect(planBalance({ ...asylum, balance: archive.balance })).toEqual(expected)
  expect(planBalance(house)).toEqual(house.balance)
  expect(planBalance(archive)).toEqual(archive.balance)
})

test("the evaluator includes the boost, post-fight drops and equipment caps", () => {
  const { best, encounters } = evaluate(asylum)
  expect(encounters.find((room) => room.room === 13).loot).toContain("an eldritch shield")
  expect(best.fights.at(-1)).toMatchObject({ attack: 5, defense: 6 })
  expect(best.survival).toBeCloseTo(0.8284425, 5)
  expect(best.fights.at(-1).risk).toBeGreaterThan(0.05)
})

test("all bundled plans preserve prizes, the loot supply, guard strength and seeded rolls", () => {
  for (const file of readdirSync("static/dungeons").filter((f) => f.endsWith(".json"))) {
    const input: JsonDungeon = JSON.parse(readFileSync("static/dungeons/" + file, "utf8"))
    const original = manifest({ ...input, balance: undefined }).agents.filter(isEnemy)
    const roll = RandomNumberGenerator.getInstance().getNext()
    const { player, agents } = manifest(input)
    expect(RandomNumberGenerator.getInstance().getNext()).toBe(roll)
    expect(player.balanced).toBe(true)
    const boss = agents.filter(isEnemy).find((e) => e.class === "boss")
    const old = original.find((e) => e.class === "boss")
    expect(boss.health).toBe(5)
    expect(boss.attack).toBe(old.attack)
    expect(boss.boost ?? null).toEqual(input.balance.boost)
    if (boss.boost) {
      expect(boss.inventory).toContain(boss.boost.item)
      expect([1, 2, 3]).toContain(boss.boost.attack)
    }
    if (old.inventory.length === 7) expect(boss.inventory[0]).toBe(old.inventory[0])
    const drops = agents.flatMap((e) => e.drops ?? [])
    expect(drops).toHaveLength(input.balance.reward?.slots.length ?? 0)
    expect(drops.length).toBeLessThanOrEqual(4)
    expect(boss.inventory.concat(drops).sort()).toEqual(old.inventory.slice().sort())
    for (const enemy of agents.filter(isEnemy)) {
      if (enemy.class !== "boss") {
        expect(enemy.inventory).toEqual(original[enemy.id].inventory)
        expect(enemy.boost).toBeUndefined()
      }
      if (enemy.drops) expect(enemy.room).not.toBe(boss.room)
    }
  }
})

test("slots disambiguate duplicate gear with or without a prepended artifact", () => {
  const items = ["a sword", "a bow", "a bow", "a shield", "an axe", "a sword"]
  for (const prize of [[], ["The Sword of the General"]]) {
    expect(splitGear([...prize, ...items], [1, 5])).toEqual({
      inventory: [...prize, "a sword", "a bow", "a shield", "an axe"],
      drops: ["a bow", "a sword"],
    })
  }
})

function start(player: Player, enemy: Enemy): GameState {
  return { id: enemy.room, agents: [enemy], player, doors: [], rooms: [], message: "", turn: 0, end: false }
}

test("the guard drops both moved items on the first corpse search only", () => {
  const { player, agents } = manifest({ ...asylum, balance: { boost: null, reward: { room: 8, slots: [1, 2] } } })
  const guard = agents.filter(isEnemy).find((e) => e.drops)
  const state = start(player, { ...guard, statuses: ["dead"] })
  const play = game(parseDungeon(asylum), { initGameState: state })
  play("init")
  const loot = play("search").message
  expect(loot).toContain("a breastplate")
  expect(loot).toContain("a magic scarf")
  expect(play("search").message).not.toContain("loot the corpse")
  expect(play("info").message).toContain("Your attack is 4. Your defense is 6.")
})

test("only looting the boss transfers the boost, once, even with a matching item at the cap", () => {
  const { player, agents } = manifest({ ...house, balance: { boost: { item: "an eldritch katana", attack: 3 } } })
  const boss = agents.filter(isEnemy).find((e) => e.class === "boss")
  const ordinary = { ...boss, boost: undefined }
  expect(calculateAttackBonus(boss)).toBe(calculateAttackBonus(ordinary) + 3)
  expect(calculateDefenseBonus(boss)).toBe(calculateDefenseBonus(ordinary))
  player.inventory.push(boss.boost.item, boss.boost.item)
  const play = game(parseDungeon(house), { initGameState: start(player, { ...boss, statuses: ["dead"] }) })
  play("init")
  expect(play("info").message).toContain("Your attack is 5.")
  expect(play("search").message).toContain("an eldritch katana (+3 attack)")
  expect(play("search").message).not.toContain("loot the corpse")
  const info = play("info").message
  expect(info).toContain("Your attack is 8. Your defense is 6.")
  expect(info.match(/\(\+3 attack\)/g)).toHaveLength(1)
  expect(play("quit")).toMatchObject({ magicalFinds: expect.arrayContaining(["an eldritch katana"]) })
})

test("a boosted legendary artifact still counts as recovered under its original name", () => {
  const boost = { item: "Shedrakaz, a legendary tarot deck", attack: 3 }
  const { player, agents } = manifest({ ...bloodscar, balance: { ...bloodscar.balance, boost } })
  const boss = agents.filter(isEnemy).find((e) => e.class === "boss")
  const play = game(parseDungeon(bloodscar), { initGameState: start(player, { ...boss, statuses: ["dead"] }) })
  play("init")
  expect(play("search").message).toContain("Shedrakaz, a legendary tarot deck (+3 attack)")
  expect(play("quit")).toMatchObject({ artifact: "Shedrakaz, a legendary tarot deck" })
})

test("a smith preserves the boost and handing over the item gives it up", () => {
  const { player, agents } = manifest(house)
  player.inventory = ["a magic sword"]
  player.boost = { item: "a magic sword", attack: 2 }
  const state = start(player, { ...agents.filter(isEnemy)[0], room: 1 })
  state.id = 0
  const { x, y } = house.rects[0]
  const notes = ["A smith, sleeping on the ground.", "A bard. Pleads to borrow a sharpened magic sword."].map(
    (text, id) => ({ text, ref: String(id), pos: { x, y } })
  )
  const play = game(parseDungeon({ ...house, notes }), { initGameState: state })
  play("init")
  expect(play("use 0").message).toContain("a sharpened magic sword (+2 attack)")
  expect(play("info").message).toContain("Your attack is 6.")
  expect(play("use 1").message).toContain("You hand over a sharpened magic sword")
  expect(play("info").message).toContain("Your attack is 1.")
})

test("equipment caps apply to players only and leave one-shot bonuses intact", () => {
  const { player, agents } = manifest(house)
  player.inventory = Array(8).fill("a magic sword")
  const guard = { ...agents.filter(isEnemy).find((e) => e.class !== "boss"), health: 20, inventory: [], attack: 8 }
  const state = start(player, guard)
  const play = game(parseDungeon(house), { initGameState: state })
  play("init")
  expect(play("info").message).toContain("Your attack is 5. Your defense is 6.")
  const rolls = jest.spyOn(RandomNumberGenerator.getInstance(), "getNext").mockReturnValue(0.9)
  try {
    expect(attackBy(guard, player).loss).toBe(3)
    expect(attackBy(player, guard).loss).toBe(5)
    const hero = { ...player, assistance: "a smith", nextAttack: { reason: "orb", bonus: 1 } }
    const result = handleAttack({ ...state, player: hero, action: "attack" })
    expect(result.agents[0].health).toBe(12)
    expect(result.player).toEqual(player)
  } finally {
    rolls.mockRestore()
  }
})

test("a smith can still sharpen a weapon at the limit without promising more attack", () => {
  const { player, agents } = manifest(house)
  player.inventory = ["a rusty sword", "a magic bow", "a dagger"]
  const state = start(player, { ...agents.filter(isEnemy)[0], room: 1 })
  state.id = 0
  const room = house.rects[0]
  const notes = [{ text: "A smith, sleeping on the ground.", ref: "1", pos: { x: room.x, y: room.y } }]
  const play = game(parseDungeon({ ...house, notes }), { initGameState: state })
  play("init")
  expect(play("use").message).toContain("already grants its full attack bonus")
  expect(play("info").message).toContain("Your attack is 5.")
})
