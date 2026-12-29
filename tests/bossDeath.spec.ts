import { createMenaceManifest } from "../lib/agentKeeper"
import { compileBossDeath } from "../lib/bossDeath"
import { watabouMonsters } from "../lib/bossThemes"
import { Enemy, isEnemy } from "../lib/dungeon"
import { analyzeDungeon, parseDungeon } from "../lib/parseDungeon"
import { RandomNumberGenerator } from "../lib/utilties"
import temple from "../static/dungeons/sunken_temple_of_the_jade_god.json"

function encounter() {
  const setting = analyzeDungeon(parseDungeon(temple))
  const { agents } = createMenaceManifest(setting, temple.balance)
  const boss = agents.filter(isEnemy).find((enemy) => enemy.class === "boss")
  const room = setting.rooms.find((room) => room.id === boss.room)
  return { boss, room, setting }
}

test("a written scene belongs to its boss, map and actual room", () => {
  const { boss, room, setting } = encounter()
  expect(boss.death[1]).toContain("twelve columns")
  const dry = { ...setting, roomFeatures: () => ({ water: [], columns: [] }) }
  const different = { ...boss, name: "the Jade God", statuses: [] }
  expect(compileBossDeath(boss, room, dry).join(" ")).not.toMatch(/water|columns/)
  expect(compileBossDeath(different, room, setting)).not.toEqual(boss.death)
  expect(compileBossDeath(boss, room, { ...setting, seed: 1 })).not.toEqual(boss.death)
  expect(compileBossDeath(boss, room, { ...setting, title: "Hidden Vault" })).not.toEqual(boss.death)
})

test("all creature bosses get repeatable scenes without spending a gameplay roll", () => {
  const { boss, room, setting } = encounter()
  const rng = RandomNumberGenerator.getInstance()
  const before = rng.state
  for (const noun of watabouMonsters) {
    const enemy: Enemy = { ...boss, name: "the Storm " + noun, statuses: [] }
    const death = compileBossDeath(enemy, room, setting)
    expect(death).toEqual(compileBossDeath(enemy, room, setting))
    expect(death[0]).toContain(noun)
    expect(death[1]).toMatch(/lightning|thunder/)
  }
  expect(rng.state).toBe(before)
})

test("a title does not confer anatomy, and perception takes precedence over anatomy", () => {
  const { boss, room, setting } = encounter()
  const scene = (name: string, statuses: Enemy["statuses"] = []) =>
    compileBossDeath({ ...boss, name, statuses }, room, setting).join(" ")
  expect(scene("the Serpent Queen")).not.toMatch(/coils|tail/)
  expect(scene("the Ice Hydra")).toMatch(/heads.*meltwater/i)
  expect(scene("the Ice Hydra", ["spectral"])).not.toMatch(/heads|snap|bite/i)
  expect(scene("the Ice Hydra", ["invisible"])).not.toMatch(/heads|meltwater|reflection/i)
  expect(scene("the Diamond Dragon")).not.toMatch(/flame|sparks/i)
  expect(scene("the Diamond Dragon", ["fire-breathing"])).toMatch(/sparks/i)
})
