import type { Agent, Enemy } from "./dungeon"
import type { DoorState, GameState } from "./gameLoop"

type Choice = {
  id: string
  label: string
  to: string
  actor?: number
  defeat?: number[]
  recover?: string
  room?: number
  item?: string
  spend?: string
  carry?: boolean
  move?: number
  moveAgent?: number
  destination?: number
  hostile?: boolean
  open?: boolean
  alarm?: boolean
}

export type Quest = {
  initial: string
  scenes: Record<string, { summary: string; description: string; choices: Choice[] }>
  gate: DoorState
  reinforcements: Enemy[]
}

const peaceful = (agent: Agent) => !agent.isEnemy && !agent.statuses.includes("dead")

function available(state: GameState, quest: Quest) {
  const willing = (id: number) => state.agents.find((agent) => agent.id === id && peaceful(agent))
  const held = (item?: string) => !item || state.player.inventory.includes(item)
  return quest.scenes[state.scene].choices.filter((choice) =>
    !choice.defeat && !choice.recover && willing(choice.actor)?.room === state.id &&
    (choice.moveAgent === undefined || willing(choice.moveAgent)) &&
    held(choice.item) && held(choice.spend)
  )
}

export function questControls(state: GameState, quest: Quest): [string, string][] {
  const controls: [string, string][] = available(state, quest).map((a) => [a.label, "quest " + a.id])
  for (const agent of state.agents) {
    if (agent.room === state.id && peaceful(agent)) controls.push(["Attack " + agent.name, "attack " + agent.id])
  }
  return controls
}

// A deliberate, targeted attack starts a fight even on a miss. The ordinary
// attack shortcut never picks an unprovoked bystander.
export function provoke(state: GameState): GameState {
  const target = state.action.split(" ")[1]
  if (!target) return state
  const agents = state.agents.map((a) =>
    a.room === state.id && String(a.id) === target && peaceful(a) ? { ...a, isEnemy: true } : a
  )
  return { ...state, agents }
}

function advance(state: GameState, quest: Quest, choice: Choice): GameState {
  const next = { ...state, scene: choice.to }
  if (choice.spend) {
    const inventory = state.player.inventory.slice()
    inventory.splice(inventory.indexOf(choice.spend), 1)
    next.player = { ...state.player, inventory }
  }
  if (choice.open) {
    const gate = quest.gate
    next.doors = [...state.doors.filter((d) => d.id !== gate.id), { ...gate, statuses: ["unlocked", "open"] }]
  }
  if (choice.alarm) next.agents = [...state.agents, ...quest.reinforcements]
  if (choice.move !== undefined || choice.hostile || choice.carry || choice.moveAgent !== undefined) {
    next.agents = next.agents.map((agent) => {
      if (agent.id === choice.moveAgent) return { ...agent, room: choice.destination }
      if (agent.id !== choice.actor) return agent
      return {
        ...agent,
        room: choice.move ?? agent.room,
        inventory: choice.carry ? [...agent.inventory, choice.spend] : agent.inventory,
        isEnemy: choice.hostile || agent.isEnemy,
      }
    })
  }
  const description = quest.scenes[next.scene].description
  if (choice.defeat || choice.recover) next.effects = [...(state.effects ?? []), description]
  else next.message = description
  return next
}

export function choose(state: GameState, quest: Quest): GameState {
  const action = available(state, quest).find((a) => state.action === "quest " + a.id)
  return action ? advance(state, quest, action) : { ...state, message: "That choice is no longer available." }
}

// Compare resolved events. Already-held evidence and old corpses never retrigger a choice.
export function afterTurn(before: GameState, state: GameState, quest: Quest): GameState {
  const died = (id: number) =>
    state.agents.some((a) => a.id === id && a.statuses.includes("dead")) &&
    before.agents.some((a) => a.id === id && !a.statuses.includes("dead"))
  const event = quest.scenes[state.scene].choices.find((a) =>
    a.defeat?.some(died) ||
    (a.recover && state.action === "search" && state.id === a.room &&
      !before.player.inventory.includes(a.recover) && state.player.inventory.includes(a.recover))
  )
  return event ? advance(state, quest, event) : state
}
