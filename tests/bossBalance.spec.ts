import { readdirSync, readFileSync } from "node:fs"
import { createMenaceManifest } from "../lib/agentKeeper"
import { splitGear } from "../lib/balance"
import { Enemy, isEnemy, JsonDungeon, Player } from "../lib/dungeon"
import { attackBy, game, GameState, handleAttack } from "../lib/gameLoop"
import { analyzeDungeon, parseDungeon } from "../lib/parseDungeon"
import { RandomNumberGenerator } from "../lib/utilties"
import { planBalance, planLiveBalance } from "../scripts/balance/tune"
import asylum from "../static/dungeons/abandoned_asylum_of_the_mad_master.json"
import house from "../static/dungeons/duskstar_house.json"

function manifest(input: JsonDungeon) {
  const dungeon = parseDungeon(input)
  return createMenaceManifest(analyzeDungeon(dungeon), input.balance)
}

test("replanning starts with the original inventory and keeps a short, fair fight intact", () => {
  expect(planBalance(house)).toEqual({ health: 5 })
  const expected = { health: 2, reward: { room: 8, slots: [1, 4] } }
  expect(planBalance(asylum)).toEqual(expected)
  expect(planLiveBalance({ ...asylum, balance: undefined })).toEqual(expected)
  expect(planBalance({ ...asylum, balance: { health: 1 } })).toEqual(expected)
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
    expect(boss.health).toBeGreaterThan(0)
    expect(boss.health).toBeLessThanOrEqual(old.health)
    if (old.inventory.length === 7) expect(boss.inventory[0]).toBe(old.inventory[0])
    const drops = agents.flatMap((e) => e.drops ?? [])
    expect(drops).toHaveLength(input.balance.reward?.slots.length ?? 0)
    expect(drops.length).toBeLessThanOrEqual(3)
    expect(boss.inventory.concat(drops).sort()).toEqual(old.inventory.slice().sort())
    for (const enemy of agents.filter(isEnemy)) {
      if (enemy.class !== "boss") expect(enemy.inventory).toEqual(original[enemy.id].inventory)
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
  const { player, agents } = manifest(asylum)
  const guard = agents.filter(isEnemy).find((e) => e.drops)
  const state = start(player, { ...guard, statuses: ["dead"] })
  const play = game(parseDungeon(asylum), { initGameState: state })
  play("init")
  const loot = play("search").message
  expect(loot).toContain("a breastplate")
  expect(loot).toContain("a hammer")
  expect(play("search").message).not.toContain("loot the corpse")
  expect(play("info").message).toContain("Your attack is 4. Your defense is 4.")
})

test("equipment caps apply to players only and leave one-shot bonuses intact", () => {
  const { player, agents } = manifest(house)
  player.inventory = Array(8).fill("a magic sword")
  const guard = { ...agents.filter(isEnemy)[0], health: 20, inventory: [], attack: 8 }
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
