import type { PlayableDungeon } from "./compiledDungeon"
import { DoorType, isCuriousNote, isEnemy } from "./dungeon"
import { equipment, magicPhase } from "./enchantments"
import type { GameState } from "./gameLoop"
import { passable, treasureClue } from "./roomClues"
import { calculateAttackBonus, calculateDefenseBonus } from "./balance"

// Compare actual inventories after an action. This covers loose items, chests,
// trades, spawned objects and corpse loot without hooking each source.
export function fieldMagic(dungeon: PlayableDungeon, state: GameState, before?: GameState): GameState {
  const arrived = before?.id !== state.id
  const acquired = before?.player.inventory !== state.player.inventory
  if (!arrived && !acquired && state.action !== "search") return state

  const { magic, effects, ready, cast, items } = magicPhase(state)
  let { player, healthChanged, skipResponse } = state

  if (acquired) {
    const old = before && equipment(before.player.inventory).items
    if (items.health && !magic.restored) {
      const healing = player.health < player.maxHealth ? "Your wounds close." : "You feel a surge of strength."
      const maxHealth = player.maxHealth + 2
      player = { ...player, maxHealth, health: maxHealth }
      magic.restored = healthChanged = true
      cast("health", healing + " Your maximum health rises by two.")
    }
    for (const power of ["magic", "enchanted"] as const) {
      if (!items[power] || old?.[power]) continue
      const previous = before?.player ?? { ...player, inventory: [] }
      const attack = calculateAttackBonus(player) > calculateAttackBonus(previous)
      const defense = calculateDefenseBonus(player) > calculateDefenseBonus(previous)
      cast(
        power,
        attack && defense
          ? "Your attack and defense grow stronger."
          : attack
          ? "Your blows grow stronger."
          : defense
          ? "Your defense improves."
          : "Your equipment already grants its full bonus."
      )
    }
  }

  const room = dungeon.rooms.find((room) => room.id === state.id)
  if (arrived || acquired) {
    if (ready("intellect") && room.exits.some((exit) => exit.type === DoorType.secret && !passable(exit, state))) {
      cast("intellect", "You notice a faint draft from a seemingly solid wall.", true)
    }
    const notes = state.rooms?.find((r) => r.id === room.id)?.notes ?? room.notes
    if (ready("eldritch") && notes?.some((note) => isCuriousNote(note) && !note.statuses?.includes("used"))) {
      cast("eldritch", "You sense magic at work in this room.", true)
    }
  }

  const hostile = state.agents.some((a) => isEnemy(a) && a.room === state.id && !a.statuses.includes("dead"))
  if (arrived && before) {
    magic.battle = magic.streak = undefined
    if (magic.escape === "invisibility") {
      skipResponse = true
      effects.push("You slip into the room unseen. Your outline returns.")
    } else if (items.invisibility && hostile && !before.rooms?.some((r) => r.id === state.id)) {
      cast("invisibility", "You slip inside unnoticed.")
      skipResponse = true
    }
    magic.escape = undefined
  }

  if (state.action === "search" && before) {
    if (hostile && ready("binding")) {
      cast("binding", "Your enemies are held still while you search.", true)
      skipResponse = true
    }
    if (
      ready("haunting") &&
      before.agents.some(
        (a) => a.room === state.id && isEnemy(a) && a.statuses.includes("dead") && !a.statuses.includes("searched")
      )
    ) {
      const clue = treasureClue(dungeon, state)
      if (clue) cast("haunting", `The corpse whispers, “${clue}”`, true)
    }
  }

  return { ...state, player, effects, magic, healthChanged, skipResponse }
}

export function invoke(state: GameState): GameState {
  const { magic, effects, items, cast } = magicPhase(state)
  if (!items.invocation || magic.invoked) return state
  magic.invoked = true
  cast("invocation", "The magic gathers around your striking hand. Your next blow will be stronger.")
  return { ...state, magic, effects }
}
