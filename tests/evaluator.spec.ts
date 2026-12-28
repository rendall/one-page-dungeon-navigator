import { DoorType, Dungeon, Enemy, Exit, Player, Room } from "../lib/dungeon"
import { attackBy } from "../lib/gameLoop"
import { RandomNumberGenerator } from "../lib/utilties"
import {
  encounter,
  hitChance,
  initialHealth,
  landHit,
  lineup,
  playerAccuracy,
  power,
  strike,
  survival,
} from "../scripts/balance/combat"
import { evaluate, plan, prepare } from "../scripts/balance/routes"
import house from "../static/dungeons/duskstar_house.json"

const player: Player = { attack: 2, defense: 2, health: 2, maxHealth: 2, statuses: [], inventory: [] }

function foe(room: number, id = room): Enemy {
  return { ...player, id, room, class: "peon", name: "a guard", isEnemy: true, health: 0 }
}

test.each([
  [1, 4, 0.125],
  [4, 1, 0.875],
  [1, 1, 0.5],
  [1, 0, 1],
  [0, 0, 0],
])("hit odds for attack %i and defense %i", (a, d, p) => {
  expect(hitChance(a, d)).toBe(p)
})

test("gear and damage agree with the engine for magic weapons, armor and sharpening", () => {
  const attacker = { ...player, inventory: ["a sharpened sword", "a magic dagger", "a tablet"] }
  const defender = { ...foe(1), inventory: ["a cape", "a shield"] }
  const result = strike(power(attacker), power(defender))
  expect(result).toEqual({ chance: 1 - 5 / 14, damage: 4 })
  RandomNumberGenerator.setSeed(10)
  const rolls = jest.spyOn(RandomNumberGenerator.getInstance(), "getNext")
  try {
    for (const a of [0.1, 0.4, 0.7, 0.9]) {
      rolls.mockReturnValueOnce(a).mockReturnValueOnce(0.8)
      expect(attackBy(attacker, defender).loss).toBe(7 * a > 5 * 0.8 ? result.damage : 0)
    }
  } finally {
    rolls.mockRestore()
  }
})

test("at zero health, repeated mutual misses form a geometric series", () => {
  // Both hit half the time. The side that attacks first wins two thirds.
  expect(survival(landHit([1], 0, [0.5, 0.5], 0.5))).toBeCloseTo(1 / 3, 12)
  expect(survival(landHit([1], 0, [0.5, 0.5], 0.5, false))).toBeCloseTo(2 / 3, 12)
})

test("the armored basilisk starts at 20% and reaches 60% after six misses", () => {
  const { chances, swings } = playerAccuracy(hitChance(2, 5))
  expect(chances.map((p) => Math.round(100 * p))).toEqual([20, 20, 20, 30, 40, 50, 60])
  expect(5 * swings).toBeCloseTo(18.52, 2)
  // When the player's roll can already exceed defense, only some rolls benefit.
  expect(playerAccuracy(hitChance(2, 1)).chances[3]).toBeCloseTo(0.7975)
  expect(playerAccuracy(hitChance(0, 1)).chances.every((p) => p === 0)).toBe(true)
})

test("only survivors of each counterattack get the next accuracy bonus", () => {
  // Every counterattack deals one damage. At three health we get four
  // swings if we go first, but only three if the enemy strikes on entry.
  const start = initialHealth(3, 3, 0)
  const hero = { attack: 2, defense: 0, armor: 0 }
  const enemy = [{ attack: 1, defense: 5, armor: 0, health: 0 }]
  const first = encounter(start, 3, hero, enemy, false)
  const second = encounter(start, 3, hero, enemy)
  expect(survival(first.state)).toBeCloseTo(1 - 0.8 ** 3 * 0.7, 12)
  expect(survival(second.state)).toBeCloseTo(1 - 0.8 ** 3, 12)
  expect(start).toEqual([0, 0, 0, 1])
})

test("a volley can spend only one potion, and defeated foes stop attacking", () => {
  const attackers = lineup([foe(1, 1), foe(1, 2)].map((e) => ({ ...e, attack: 10, defense: 0 })))
  const hero = { attack: 1, defense: 0, armor: 0 }
  const start = initialHealth(2, 2, 2)
  expect(encounter(start, 2, hero, attackers).state).toEqual(initialHealth(2, 2, 0).concat([0, 0, 0, 0, 0, 0]))
  expect(survival(encounter(initialHealth(2, 2, 1), 2, hero, attackers).state)).toBe(0)
  expect(survival(encounter(initialHealth(2, 2, 1), 2, hero, attackers, false).state)).toBe(1)
})

function room(id: number, exits: Partial<Exit>[]): Room {
  return {
    id,
    x: id,
    y: 0,
    w: 2,
    h: 2,
    description: "",
    area: "",
    notes: [],
    exits: exits.map((e) => ({ type: DoorType.open, isFacing: true, ...e } as Exit)),
  }
}
function route(rooms: Room[], guards: Enemy[] = [], secrets = true) {
  const dungeon = { rooms } as Dungeon
  const boss: Enemy = { ...foe(2), class: "boss", inventory: ["a magic sword"] }
  return plan(prepare(dungeon, player, [...guards, boss]), player, secrets)
}

test("a key behind its own gate cannot open it, but a searched guard can supply it", () => {
  const gate = { to: 2, type: DoorType.double, note: { keyholes: "a keyhole" } as Exit["note"] }
  const guard = { ...foe(1), inventory: ["a brass key", "an axe"] }
  const halls = [room(0, [gate, { to: 1, type: DoorType.secret }]), room(1, [{ to: 0 }]), room(2, [])]
  expect(route(halls, [guard], false).best).toBeNull()
  expect(route(halls).best).toBeNull()
  const path = route(halls, [guard]).best
  expect(path.rooms).toEqual([0, 1, 2])
  expect(path.fights.map((f) => f.attack)).toEqual([2, 3])
})

test("unlocking a gate spends all keys, including on safe side trips", () => {
  const gate = { type: DoorType.double, note: { keyholes: "a keyhole" } as Exit["note"] }
  const rooms = [room(0, [{ ...gate, to: 1 }]), room(1, [{ ...gate, to: 2 }]), room(2, [])]
  expect(route(rooms, [{ ...foe(0), inventory: ["a brass key", "an iron key"] }]).best).toBeNull()
})

test.each([DoorType.steel, DoorType.portcullis])("one-way door %i must be approached from the lever side", (type) => {
  expect(route([room(0, [{ to: 2, type }]), room(2, [])]).best).toBeNull()
  expect(route([room(0, [{ to: 2, type, isFacing: false }]), room(2, [])]).best).toBeTruthy()
})

test("Duskstar House offers a potion detour without an early weapon upgrade", () => {
  const original = { ...house, balance: undefined }
  const result = evaluate(original)
  expect(result).toEqual(evaluate(original))
  expect(result.direct.fights.map((f) => f.room)).toEqual([1, 5])
  expect(result.best.fights.map((f) => f.room)).toEqual([2, 1, 5])
  const hydra = result.best.fights[1]
  expect(hydra).toMatchObject({ attack: 2, defense: 2 })
  expect(hydra.swings).toBeCloseTo(20.263, 3)
  expect(hydra.potions).toBeCloseTo(4, 2)
  expect(result.direct.survival).toBeCloseTo(0.17193, 4)
  expect(result.best.survival).toBeCloseTo(0.61081, 4)
  expect(result.withoutSecrets).toBe(result.best.survival)
})
