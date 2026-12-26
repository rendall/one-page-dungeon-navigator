import { CuriousNote, Dungeon, EncounterNote, Enemy, InteractiveNote, isEnemy, Player, Agent } from "./dungeon"
import { equipmentAttack, maxAttackBonus } from "./balance"
import { price } from "./encounters"
import type { GameState } from "./gameLoop"
import { discoveryClue, passable, treasureHint, warning, wayOut } from "./roomClues"
import { capitalize, isWeapon, replace, toThe } from "./utilties"

// The game loop commits a successful outcome to this note before moving rooms.
// A missing prerequisite leaves both the note and inventory untouched.
export type Outcome = {
  message: string
  retry?: boolean
  after?: string
  gone?: boolean
  player?: Player
  agents?: Agent[]
  teleport?: boolean
}

const isDestroyed = (action: string) => ["bursts into flames", "turns into dust", "turns into ashes"].includes(action)
const turnsHostile = (action: string) => action === "animates" || action === "turns out to be a mimic"
const healingUnavailable = (action: string, player: Player) =>
  action === "heals a person" && player.health >= player.maxHealth

// Both the inventory and the conquest check use the items this interaction
// can give the player. Inspecting an offer must never spend its price.
export function interactionRewards(note: InteractiveNote, player: Player): string[] {
  if (note.type === "encounter") {
    if (note.kind === "disposal") return [note.detail, "some gold"]
    if (note.kind === "trade" && player.inventory.includes(price(note.detail))) return [note.detail]
    return []
  }

  const { action, object, feature } = note
  if (isDestroyed(action) || turnsHostile(action) || healingUnavailable(action, player)) return []
  const items = action.startsWith("spawns ") ? [action.slice(7)] : []
  if (object === "doll") items.push(feature)
  return items
}

function confront(state: GameState, name: string, message: string, noCombat: boolean): Outcome {
  if (noCombat) return { message, gone: true }
  const alreadyHere = state.agents.some(
    (a) => a.room === state.id && isEnemy(a) && !a.statuses.includes("dead") && toThe(a.name) === toThe(name)
  )
  if (alreadyHere) return { message, gone: true }

  const foe: Enemy = {
    id: state.agents.reduce((id, a) => Math.max(id, a.id + 1), 0),
    name,
    room: state.id,
    class: "monster",
    isEnemy: true,
    attack: 1,
    defense: 1,
    health: 1,
    statuses: [],
    inventory: [],
  }
  return { message, gone: true, agents: [...state.agents, foe] }
}

function smith(player: Player): Outcome {
  const inventory = [...player.inventory]
  const blade = inventory.findIndex(
    (item) =>
      /\b(sword|blade|dagger|knife|axe|glaive|rapier|katana|scimitar|halberd)\b/.test(item) &&
      !item.includes(", a legendary ") &&
      !item.includes("sharpened")
  )
  const after = "The smith is resting after working the steel."
  if (blade >= 0) {
    const weapon = inventory[blade]
    inventory[blade] = weapon.replace(/^(?:an? )?(?:rusty )?/, "a sharpened ")
    const effect =
      player.balanced && equipmentAttack(player) === maxAttackBonus
        ? "Your equipment already grants its full attack bonus."
        : "It grants one extra point of attack."
    const updated = { ...player, inventory }
    if (player.boost?.item === weapon) updated.boost = { ...player.boost, item: inventory[blade] }
    return {
      player: updated,
      after,
      message: `The smith hones ${toThe(weapon)} to a keen edge. ${effect}`,
    }
  }
  if (!inventory.some(isWeapon)) {
    return {
      player: { ...player, inventory: [...inventory, "an iron sword"] },
      after,
      message: "The smith notices your empty hands and gives you an iron sword.",
    }
  }
  return {
    message: "The smith checks your weapon and hands it back. “It will serve you well.”",
    after: "The smith is resting here.",
  }
}

export function meet(note: EncounterNote, dungeon: Dungeon, state: GameState, noCombat: boolean): Outcome {
  const { kind, subject, detail } = note
  const who = capitalize(subject)
  const { player } = state
  const inventory = [...player.inventory]
  const assist = ["hire", "recruit", "borrow"].includes(kind)
  if (assist && player.assistance) {
    return { retry: true, message: `${capitalize(player.assistance)} is already helping with your next attack.` }
  }

  const costs: Partial<Record<EncounterNote["kind"], string>> = {
    hunger: "rations",
    sick: "a potion of healing",
    hire: "some gold",
    trade: price(detail),
    borrow: detail,
  }
  const cost = costs[kind]
  if (cost) {
    const index = inventory.indexOf(cost)
    if (cost.endsWith("key")) return { message: "You keep the key for the dungeon gates.", retry: true }
    if (index < 0) return { message: `You need ${cost} to do that.`, retry: true }
    inventory.splice(index, 1)
  }

  const after = `${who} nods in recognition.`
  switch (kind) {
    case "smith":
      return smith(player)
    case "hunger":
    case "sick":
      return {
        player: { ...player, inventory },
        message: `You give ${cost} to ${subject}. Their strength returns.`,
        after: `${who} is recovering here.`,
      }
    case "chains":
    case "cage":
    case "tied": {
      const tool = kind === "chains" ? "a crowbar" : kind === "cage" ? "lockpicks" : undefined
      if (tool && !inventory.includes(tool)) return { message: `You need ${tool} to free ${subject}.`, retry: true }
      return {
        message: `You free ${subject}. Before leaving, they whisper, “${treasureHint(dungeon, state)}”`,
        gone: true,
      }
    }
    case "recruit":
    case "hire":
    case "borrow": {
      const assisted = { ...player, inventory: cost ? inventory : player.inventory, assistance: subject }
      if (cost && player.boost?.item === cost && !inventory.includes(cost)) delete assisted.boost
      return {
        player: assisted,
        gone: true,
        message: `${
          cost ? `You hand over ${cost}. ` : ""
        }${who} will help you strike once. Your next attack gains two points.`,
      }
    }
    case "trade":
    case "disposal":
      return {
        player: { ...player, inventory: [...inventory, ...interactionRewards(note, player)] },
        after,
        message:
          kind === "trade"
            ? `You give ${subject} ${cost} in exchange for ${detail}.`
            : `${who} hands you ${detail} and pays you some gold to take it away.`,
      }
    case "ambush":
      return confront(state, detail, `${who} springs from hiding!`, noCombat)
    case "cook": {
      const health = Math.min(player.maxHealth, player.health + 1)
      return {
        player: { ...player, health },
        after: `${who} tends the fire.`,
        message: `You share a meal with ${subject} by the fire.${
          health > player.health ? " You recover one health point." : ""
        }`,
      }
    }
    case "directions": {
      const steps = wayOut(dungeon, state)
      if (!steps) return { retry: true, message: "You cannot trace an open route back to the entrance yet." }
      return {
        message: steps.length
          ? `You show ${subject} the way back: ${steps.join(", then ")}. They set off.`
          : `You point out the entrance. ${who} slips outside.`,
        gone: true,
      }
    }
    case "mission": {
      const boss = state.agents.filter(isEnemy).find((a) => a.class === "boss" && !a.statuses.includes("dead"))
      return {
        message: boss
          ? `${who} asks you to defeat ${toThe(boss.name)}.`
          : `${who} asks you to recover lost valuables. “${treasureHint(dungeon, state)}”`,
        after,
      }
    }
    case "hiding":
    case "examining":
      return {
        message:
          detail === "something"
            ? `${who} refuses to show you what they are holding.`
            : `${who} lets you inspect ${detail}, then takes it back.`,
        after,
      }
    case "checking":
      return {
        message: `You check ${toThe(detail)} together. ${who} points out a trail. “${treasureHint(dungeon, state)}”`,
        after,
      }
    case "fallen":
      return { message: `${who} steps around the dead ${detail}. “${warning(dungeon, state)}”`, after }
    case "message":
    case "listen":
      return { message: `You listen to ${subject}. “${discoveryClue(dungeon, state)}”`, after }
    case "frightened":
      return { message: `You calm ${subject}. “${warning(dungeon, state)}”`, after }
    case "idle":
    case "talk":
      return { message: `${who} draws a rough map in the dust. “${treasureHint(dungeon, state)}”`, after }
    case "read":
      return { message: `You read the ${subject}. “${detail}”`, after: note.text }
    case "examine": {
      const { symbol } = note
      const repeated =
        symbol && dungeon.notes.some((n) => n.text !== note.text && n.text.toLowerCase().split(/\W+/).includes(symbol))
      return {
        message: repeated ? `The ${symbol} appears elsewhere in ${dungeon.title}.` : detail,
        after: note.after,
      }
    }
  }
}

function alarm(state: GameState, dungeon: Dungeon, message: string): Outcome {
  // A guard shouldn't come through a hidden wall or a gate the player can't open.
  const room = dungeon.rooms.find((room) => room.id === state.id)
  const openDoors = room.exits.filter((exit) => passable(exit, state)).map((exit) => exit.door?.id)
  const adjacent = dungeon.rooms.filter((other) =>
    other.exits.some((exit) => exit.to === state.id && openDoors.includes(exit.door?.id) && passable(exit, state))
  )
  const enemy = state.agents
    .filter(isEnemy)
    .find((a) => a.class !== "boss" && !a.statuses.includes("dead") && adjacent.some((room) => room.id === a.room))
  if (!enemy) return { message: message + " No one answers." }
  const agents = replace({ ...enemy, room: state.id }, state.agents)
  return { message: `${message} ${capitalize(enemy.name)} rushes in!`, agents }
}

export function activate(note: CuriousNote, dungeon: Dungeon, state: GameState, noCombat: boolean): Outcome {
  const { action, message, object, trigger } = note
  const { player } = state
  if (turnsHostile(action)) {
    const name = action === "animates" ? `an animated ${object}` : "a mimic"
    return confront(state, name, message, noCombat)
  }
  if (healingUnavailable(action, player)) return { message: "You are already at full health.", retry: true }
  const outcome: Outcome = { message, gone: isDestroyed(action) || trigger === "picked up" }
  const items = interactionRewards(note, player)
  if (items.length) outcome.player = { ...player, inventory: [...player.inventory, ...items] }

  if (action === "heals a person") {
    outcome.player = { ...(outcome.player ?? player), health: player.maxHealth }
  } else if (action === "ages a person") {
    outcome.player = {
      ...(outcome.player ?? player),
      statuses: player.statuses.includes("aged") ? player.statuses : [...player.statuses, "aged"],
    }
  } else if (action.startsWith("teleports")) {
    outcome.teleport = true
  } else if (!noCombat && (action === "sounds the alarm" || action === "wails loudly")) {
    return { ...outcome, ...alarm(state, dungeon, message) }
  } else if (/^(tells where|answers|allows a person to see|shows visions of the distant future)/.test(action)) {
    outcome.message += " " + treasureHint(dungeon, state)
  } else if (action === "tells an unwanted truth") {
    outcome.message += " " + warning(dungeon, state)
  } else if (/^(tells a story|shows visions|allows a person to speak)/.test(action)) {
    outcome.message += " " + discoveryClue(dungeon, state)
  } else if (
    /^(makes a person (?:slightly )?(?:bigger|smaller|hallucinate)|transforms |turns a person to stone|puts a person to sleep|blinds |drives a person mad)/.test(
      action
    )
  ) {
    const bonus = /bigger|transforms/.test(action) ? 1 : -1
    outcome.player = { ...(outcome.player ?? player), nextAttack: { reason: object, bonus } }
    outcome.message += ` Your next attack ${bonus > 0 ? "gains" : "loses"} one point.`
  }
  return outcome
}
