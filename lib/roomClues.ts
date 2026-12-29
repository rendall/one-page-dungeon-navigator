import { powerOf } from "./enchantments"
import type { PlayableDungeon } from "./compiledDungeon"
import { DoorType, Exit, Room, isItemNote, isEnemy } from "./dungeon"
import type { GameState } from "./gameLoop"
import { aAn, isMagic, isTreasure, sortExitsClockwise } from "./utilties"

// Navigation, controls and clues must agree on which exit each number selects.
export function visibleExits(room: Room, state: GameState): Exit[] {
  return room.exits
    .filter((exit) => exit.type !== DoorType.secret || passable(exit, state))
    .sort(sortExitsClockwise(room))
}

// Give directions only through passages that are usable now. Don't send a
// player through an undiscovered wall or assume they'll spend a gate key.
export function passable(exit: Exit, state: GameState): boolean {
  if (!exit.isFacing) return true
  const door = state.doors.find((door) => door.id === exit.door?.id)
  if (exit.type === DoorType.secret) return door?.statuses?.includes("discovered") ?? false
  if (exit.type === DoorType.steel || exit.type === DoorType.portcullis || exit.note?.keyholes) {
    return door?.statuses?.includes("open") ?? false
  }
  return true
}

function route(dungeon: PlayableDungeon, state: GameState, target: (room: Room) => boolean, visitedOnly = false) {
  const rooms = new Map(dungeon.rooms.map((room) => [room.id, room]))
  const seen = new Set([state.id])
  const visited = new Set(state.rooms?.map((room) => room.id))
  const queue = [{ room: rooms.get(state.id), steps: [] as string[] }]
  for (const { room, steps } of queue) {
    if (target(room)) return { room, steps }
    const exits = visibleExits(room, state)
    for (const exit of exits) {
      if (exit.to === "outside" || seen.has(exit.to) || !passable(exit, state)) continue
      const next = rooms.get(exit.to)
      if (!next || (visitedOnly && !visited.has(next.id))) continue
      seen.add(next.id)
      const ambiguous = exits.some((other) => other !== exit && other.towards === exit.towards)
      const step = ambiguous ? `${exit.towards} (exit ${exits.indexOf(exit) + 1})` : exit.towards
      queue.push({ room: next, steps: [...steps, step] })
    }
  }
}

export function wayOut(dungeon: PlayableDungeon, state: GameState) {
  return route(dungeon, state, (room) => room.id === 0, true)?.steps
}

export function treasureHint(dungeon: PlayableDungeon, state: GameState): string {
  return treasureClue(dungeon, state) ?? "There is no sign of unclaimed treasure along the open passages."
}

export function treasureClue(dungeon: PlayableDungeon, state: GameState) {
  const steps = route(dungeon, state, (room) => {
    const notes = state.rooms.find((r) => r.id === room.id)?.notes ?? room.notes
    return notes?.some(
      (note) =>
        isItemNote(note) &&
        !note.statuses?.includes("searched") &&
        note.items.some((item) => isTreasure(item) || isMagic(item) || powerOf(item))
    )
  })?.steps
  if (!steps) return
  if (!steps.length) return "Search this very room for treasure."
  return `For treasure, go ${steps.join(", then ")} and search there.`
}

export function dangerHint(dungeon: PlayableDungeon, state: GameState, beyondRoom = false) {
  const threats = state.agents.filter(isEnemy).filter((a) => !a.statuses.includes("dead"))
  const steps = route(
    dungeon,
    state,
    (room) => (!beyondRoom || room.id !== state.id) && threats.some((a) => a.room === room.id)
  )?.steps
  if (!steps) return
  if (!steps.length) return "Look out, you're not alone in here!"
  return `Watch your back if you head ${steps[0]}. There's danger that way.`
}

export function warning(dungeon: PlayableDungeon, state: GameState): string {
  return dangerHint(dungeon, state) ?? "The corridors are quiet for now."
}

// The player already knows the introduction. Let stories and messages point
// to something they can still discover along a passable route.
export function discoveryClue(dungeon: PlayableDungeon, state: GameState): string {
  const visited = new Set(state.rooms.map((room) => room.id))
  const next = route(dungeon, state, (room) => room.id !== state.id && !visited.has(room.id))
  if (next) {
    const { room, steps } = next
    const landmark = aAn(room.description.split(".")[0])
    const path = steps.length <= 3 ? `Go ${steps.join(", then ")}` : `Start by heading ${steps[0]}`
    const danger = state.agents.some((a) => isEnemy(a) && a.room === room.id && !a.statuses.includes("dead"))
    return `${path} to reach ${landmark} you haven't explored.${danger ? " Beware of an enemy there." : ""}`
  }
  return dangerHint(dungeon, state) ?? treasureHint(dungeon, state)
}
