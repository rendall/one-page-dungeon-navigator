/** This is the game engine. The Dungeon object is immutable.
 * GameState holds all of the changes or status updates. On user
 * input, the GameState is merged or compared with data from
 * Dungeon data and used to determine the result of the player action. */
import {
  Action,
  Agent,
  ArtifactDiscovery,
  BodyNote,
  ContainerNote,
  InteractiveNote,
  isInteractive,
  Door,
  Dungeon,
  Enemy,
  Exit,
  ExitDirection,
  Mortal,
  Note,
  NoteStatus,
  NoteType,
  Room,
  SecretNote,
  isCuriousNote,
  isEnemy,
  MortalStatus,
  EnemyStatus,
  TurnEffect,
  isItemNote,
  Player,
} from "./dungeon"
import { exitDirections, DoorType, isAction } from "./dungeon"
import {
  aAn,
  capitalize,
  compose,
  deCapitalize,
  doKeysMatchKeyholes,
  fmt,
  groupAgents,
  hereIs,
  inventoryMessage,
  inventorySummary,
  period,
  RandomNumberGenerator,
  replace,
  toList,
  toThe,
} from "./utilties"
import { calculateAttackBonus, calculateDefenseBonus, calculateMagicBonus } from "./balance"
import { activate, meet } from "./interactions"
import { MagicState } from "./enchantments"
import { describeOpponents } from "./opponent"
import { fieldMagic, invoke } from "./fieldMagic"
import { enemiesAttack, handleAttack, healthMessage } from "./combat"
import { itemActions, usePotion } from "./potions"
export { attackBy, enemiesAttack, handleAttack } from "./combat"
import { visibleExits } from "./roomClues"
import { MenaceManifest, createMenaceManifest } from "./agentKeeper"
import { analyzeDungeon } from "./parseDungeon"
import type { CompiledDungeon, PlayableDungeon } from "./compiledDungeon"
import { afterTurn, choose, provoke, questControls } from "./quest"
import { expeditionProgress, finalGameResult } from "./gameResult"
export type { GameResult } from "./gameResult"

export type GameState = {
  scene?: string
  id: number
  action?: Action
  doors: DoorState[]
  error?: string
  message: string
  rooms?: RoomState[]
  examinedId?: number
  healthChanged?: boolean
  potionsUsed?: number
  greaterUsed?: number
  magic?: MagicState
  effects?: TurnEffect[]
  skipResponse?: boolean
  inventoryGains?: string[]
  missStreak?: { target: number; count: number }
  player: Player
  agents: Agent[]
  turn: number
  end: boolean
}

export type GameOutput = {
  scene?: string
  questSummary?: string
  objectiveMet?: boolean
  finish?: "complete"
  artifactDiscovery?: ArtifactDiscovery
  action: Action // This is the last action of the user
  healthMessage?: string
  retreatAttacks?: Enemy[]
  effects?: TurnEffect[]
  inventoryGains?: string[]
  message: string
  agents: Agent[]
  room: number
  description: string
  exits: (Exit & { door: DoorState })[]
  end: boolean
  error?: string
  turn: number
  statuses?: RoomStatus[]
  imperatives?: [string, string][]
}

type DoorStatus = "unlocked" | "discovered" | "open"
export type DoorState = Door & { id: number; statuses?: DoorStatus[] }

const roomStatuses = ["visited", "searched"] as const
type RoomStatus = (typeof roomStatuses)[number]

export type RoomState = Partial<Room> & { id: number; statuses: RoomStatus[]; notes?: Note[] }

/** GameStateModifiers are functions that take an old game state,
 * modify it, and return the new game state. GameStateModifier is
 * how all changes to the game state should be made. */
type GameStateModifier = (gameState: GameState) => GameState

type GameStateEntry = [keyof GameState, GameState[keyof GameState]]

const clearProps: (keyof GameState)[] = [
  "error",
  "message",
  "end",
  "examinedId",
  "healthChanged",
  "potionsUsed",
  "greaterUsed",
  "effects",
  "skipResponse",
  "inventoryGains",
]

/** Remove properties from GameState */
export const resetState: GameStateModifier = (gameState: GameState): GameState => {
  const cleanSlate = Object.entries<GameState[keyof GameState]>(gameState)
    .filter((entry: GameStateEntry) => !clearProps.includes(entry[0]))
    .reduce<Partial<GameState>>(
      (gs: GameState, kv: GameStateEntry) => ({ ...gs, [kv[0]]: kv[1] } as GameState),
      {}
    ) as GameState

  // Combat messages and hit results only describe the current turn.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const agents = cleanSlate.agents.map(({ message, attackHit, ...rest }) => rest)

  return { ...cleanSlate, agents }
}

/** Add a message to GameState */
const addMessage =
  (message: string): GameStateModifier =>
  (gameState: GameState) => {
    const oldMessage = gameState.message?.trim() || ""
    const newMessage = message.trim() === "" ? oldMessage : `${oldMessage} ${fmt(message, capitalize, period)}`
    return { ...gameState, message: newMessage.trim() }
  }

/** Insert or update a door in GameState */
const updateDoorState =
  (door: DoorState): GameStateModifier =>
  (gameState: GameState): GameState => {
    const amendDoors = gameState.doors?.filter((d) => d.id !== door.id) ?? []
    const doors = [...amendDoors, door]
    return { ...gameState, doors }
  }

const updateRoomState =
  (room: RoomState): GameStateModifier =>
  (gameState: GameState): GameState => {
    const amendRooms = gameState.rooms?.filter((d) => d.id !== room.id) ?? []
    const rooms = [...amendRooms, room]
    return { ...gameState, rooms }
  }

const removeKeys: GameStateModifier = (gameState: GameState): GameState => {
  const inventory = gameState.player.inventory.filter((item) => !item.endsWith("key"))
  const player = { ...gameState.player, inventory }
  return { ...gameState, player }
}

/** Add one or more statuses to an object such as a Door or Room or Enemy
 *  @example addStatus(door, "unlocked", "open")
 */
const addStatus = <T extends { id: number; statuses?: string[] }>(statusObj: T, ...statuses: string[]): T => {
  if (statuses.length === 0) return statusObj
  const status = statuses[0]
  if (statusObj.statuses?.includes(status)) return addStatus(statusObj, ...statuses.slice(1))
  else return addStatus({ ...statusObj, statuses: [...(statusObj.statuses ?? []), status] }, ...statuses.slice(1))
}

const addStatusToRoom =
  (status: RoomStatus, roomId?: number): GameStateModifier =>
  (gameState: GameState) => {
    const id = roomId ?? gameState.id
    const room: RoomState = gameState.rooms?.find((room) => room.id === id) ?? { id, statuses: [] }
    const newState = compose(updateRoomState(addStatus(room, status)))(gameState)
    return newState
  }

const addStatusToAgent =
  (agent: Agent | Enemy, ...statuses: (MortalStatus | EnemyStatus)[]) =>
  (gameState: GameState) => {
    const updatedAgent = addStatus(agent, ...statuses)
    const agents = replace(updatedAgent, gameState.agents)
    return { ...gameState, agents }
  }

const addStatusToNote =
  (noteId: number, ...statuses: NoteStatus[]): GameStateModifier =>
  (gameState: GameState) => {
    const id = gameState.id
    const room: RoomState = gameState.rooms?.find((room) => room.id === id)
    const note = room.notes.find((note) => note.id === noteId)
    const updatedNote = addStatus(note, ...statuses)
    const notes = replace(updatedNote, room.notes)
    const updatedRoom = { ...room, notes }
    const rooms = replace(updatedRoom, gameState.rooms)
    return { ...gameState, rooms }
  }

const addStatusToDoor = (door: DoorState, ...statuses: string[]) => updateDoorState(addStatus(door, ...statuses))

const addToInventory =
  (items: string[], boost?: Mortal["boost"]): GameStateModifier =>
  (gameState: GameState) => {
    const inventory = [...gameState.player.inventory, ...items]
    const player = { ...gameState.player, inventory }
    if (boost) player.boost = boost
    return { ...gameState, player }
  }

// Keep the item name intact for quests and trades. Only one copy carries the boost.
function showBoost(items: string[], boost?: Mortal["boost"]) {
  if (!boost) return items
  const index = items.indexOf(boost.item)
  return items.map((item, i) => (i === index ? `${item} (+${boost.attack} attack)` : item))
}

const addInventoryMessage =
  (previous?: Player): GameStateModifier =>
  (gameState: GameState) => {
    const { player } = gameState
    const { text, gains } = inventorySummary(
      showBoost(player.inventory, player.boost),
      previous && showBoost(previous.inventory, previous.boost)
    )
    const next = addMessage(`You now have ${text || "nothing"}.`)(gameState)
    return gains.length ? { ...next, inventoryGains: gains } : next
  }

/** Set current room id to id */
const moveTo =
  (id: number | "outside"): GameStateModifier =>
  (gameState: GameState) =>
    id === "outside" ? { ...gameState, message: "You leave the dungeon", end: true } : { ...gameState, id }

const availableInteractions = (notes: Note[] = []): InteractiveNote[] =>
  notes.filter(isInteractive).filter((note) => !note.statuses?.includes("used"))

const handleUse =
  (dungeon: PlayableDungeon, noCombat: boolean): GameStateModifier =>
  (state: GameState) => {
    const room = getCurrentRoom(dungeon, state)
    if (state.action.startsWith("use potion ")) return usePotion(state, dungeon)
    const available = availableInteractions(room.notes)
    const target = state.action.slice(3).trim()
    const note = target
      ? available.find((n) => String(n.id) === target || (isCuriousNote(n) && n.object === target))
      : available[0]

    if (!note) {
      const more = room.notes?.some(isInteractive)
      return addMessage(
        target ? "That interaction is unavailable." : `There is nothing ${more ? "else " : ""}to use here.`
      )(state)
    }

    const result = isCuriousNote(note) ? activate(note, dungeon, state, noCombat) : meet(note, dungeon, state, noCombat)
    if (result.retry) return addMessage(result.message)(state)

    const updated = addStatus({ ...note, resolvedDescription: result.after }, "used", ...(result.gone ? ["gone"] : []))
    const player = result.player ?? state.player
    const next = {
      ...state,
      player,
      ...(note.type === NoteType.encounter && note.kind === "examine" && { examinedId: note.id }),
      agents: result.agents ?? state.agents,
      healthChanged: player.health !== state.player.health,
    }
    return compose(
      updateRoomState({ ...room, notes: replace(updated, room.notes) }),
      addMessage(result.message),
      ...(isCuriousNote(note) ? [invoke] : []),
      ...(player.inventory !== state.player.inventory ? [addInventoryMessage(state.player)] : []),
      ...(result.teleport ? [moveTo(0), addMessage("You return, and enter.")] : [])
    )(next)
  }

const handleSearch =
  (dungeon: PlayableDungeon): GameStateModifier =>
  (gameState: GameState) => {
    const currentRoom = getCurrentRoom(dungeon, gameState)

    const unsearchedDeadEnemy = gameState.agents
      .filter((agent) => agent.room === gameState.id)
      .filter((agent) => agent.isEnemy)
      .filter((agent) => agent.statuses.includes("dead"))
      .filter((agent: Enemy) => !agent.statuses.includes("searched"))
      .find((agent) => agent)
    if (unsearchedDeadEnemy) {
      const { boost } = unsearchedDeadEnemy
      const items = unsearchedDeadEnemy.inventory.concat(unsearchedDeadEnemy.drops ?? [])
      const message = items.length
        ? `You loot the corpse of ${toThe(unsearchedDeadEnemy.name)} and find ${toList(showBoost(items, boost))}!`
        : `You search the corpse of ${toThe(unsearchedDeadEnemy.name)} and find nothing.`
      const newGameState = compose(addMessage(message), addStatusToAgent(unsearchedDeadEnemy, "searched"))(gameState)

      return items.length
        ? compose(addToInventory(items, boost), addInventoryMessage(gameState.player))(newGameState)
        : newGameState
    }

    const unopenedContainer = currentRoom.notes?.find(
      (note) => note.type === NoteType.container && !note.statuses?.includes("searched")
    ) as ContainerNote

    if (unopenedContainer) {
      const newGameState = compose(
        addMessage(unopenedContainer.message),
        addStatusToNote(unopenedContainer.id, "searched"),
        addToInventory(unopenedContainer.items),
        addInventoryMessage(gameState.player)
      )(gameState)

      return newGameState
    }

    const unAcquiredItem = currentRoom.notes?.find(
      (note) => isItemNote(note) && !note.statuses?.includes("searched")
    ) as BodyNote

    if (unAcquiredItem) {
      const newGameState = compose(
        addMessage(unAcquiredItem.message),
        addStatusToNote(unAcquiredItem.id, "searched"),
        addToInventory(unAcquiredItem.items),
        addInventoryMessage(gameState.player)
      )(gameState)

      return newGameState
    }

    const undiscoveredSecret = currentRoom.notes?.find(
      (note) => note.type === NoteType.secret && !note.statuses?.includes("searched")
    ) as SecretNote

    if (undiscoveredSecret) {
      const newGameState = compose(
        addMessage(undiscoveredSecret.message),
        addStatusToNote(undiscoveredSecret.id, "searched"),
        addToInventory(undiscoveredSecret.items),
        addInventoryMessage(gameState.player)
      )(gameState)

      return newGameState
    }

    const undiscoveredSecretDoor = currentRoom.exits.find(
      (exit) =>
        exit.door?.type === DoorType.secret &&
        !gameState.doors.find((door) => door.id === exit.door.id)?.statuses.includes("discovered")
    )

    if (undiscoveredSecretDoor) {
      const doors: DoorState[] = [...gameState.doors, { ...undiscoveredSecretDoor.door, statuses: ["discovered"] }]
      return {
        ...gameState,
        doors,
        message: `You search along the ${undiscoveredSecretDoor.towards}ern wall and discover a secret door!`,
      }
    } else {
      const hadInterest =
        currentRoom.notes?.length ||
        currentRoom.exits.some((exit) => exit.door?.type === DoorType.secret && exit.isFacing)
      const newState = compose(
        addMessage(`You search but find nothing ${hadInterest ? "else " : ""}of interest.`),
        addStatusToRoom("searched")
      )(gameState)
      return newState
    }
  }

const getCurrentRoom = (dungeon: PlayableDungeon, gameState: GameState) => {
  const dungeonCurrentRoom = dungeon.rooms.find((room) => room.id === gameState.id)
  if (!dungeonCurrentRoom) throw new Error(`Bad data: room ${gameState.id} not found`)

  const stateCurrentRoom = gameState.rooms?.find((room) => room.id === gameState.id)

  const notes = stateCurrentRoom?.notes ?? dungeonCurrentRoom.notes

  const currentRoom = {
    ...dungeonCurrentRoom,
    notes,
    statuses: stateCurrentRoom?.statuses ?? [],
    description: dungeonCurrentRoom.description,
  }
  return currentRoom
}

/** handleExit handles status changes when the character exits a room */
const handleExit =
  (dungeon: PlayableDungeon): GameStateModifier =>
  (gameState: GameState): GameState => {
    const currentRoom = getCurrentRoom(dungeon, gameState)
    const isByDirection = exitDirections.includes(gameState.action as ExitDirection)
    const isByNumber = /^\d$/.test(gameState.action)
    const exits = visibleExits(currentRoom, gameState)
    const exit = isByDirection
      ? exits.find((e) => e.towards === gameState.action)
      : isByNumber
      ? exits[parseInt(gameState.action) - 1]
      : false
    if (!exit) return { ...gameState, message: "You cannot go that way" }
    if (exit.to === "outside") return { ...gameState, message: "You leave the dungeon", end: true }
    const dungeonDoor = dungeon.doors.find((door) => door.id === exit.door.id)
    const door: DoorState = {
      ...dungeonDoor,
      ...gameState.doors.find((door) => door.id === exit.door.id),
    }

    const goOutFunc =
      (dungeon: PlayableDungeon) =>
      (exit: Exit): GameStateModifier =>
      (gameState: GameState) => {
        // prevent an esoteric edge case by ensuring the room exists
        const doesRoomExist = exit.to < dungeon.rooms.length || dungeon.rooms.some((room) => room.id === exit.to)

        if (doesRoomExist)
          return compose(
            (state) => enemiesAttack(state, true),
            addMessage(`You go ${exit.towards}`),
            addStatusToRoom("visited"),
            moveTo(exit.to)
          )(gameState, passIfEnd)
        else return compose(addMessage("You cannot go that way"))(gameState)
      }

    const goOut = goOutFunc(dungeon)

    switch (door.type) {
      // steel doors can only be opened from one direction
      case DoorType.steel: {
        const isSteelUnlocked = door?.statuses?.find((s) => s === "unlocked")
        if (isSteelUnlocked) return compose(goOut(exit))(gameState, passIfEnd)
        if (exit.isFacing)
          return { ...gameState, message: `You attempt to go ${exit.towards} but the steel door does not open.` }
        else {
          return compose(
            addStatusToDoor(door, "unlocked", "open"),
            addMessage("You shove against the steel door and it opens."),
            goOut(exit)
          )(gameState, passIfEnd)
        }
      }
      // portcullises can only be opened from one direction
      case DoorType.portcullis: {
        const isPortcullisUnlocked = door?.statuses?.find((s) => s === "unlocked")
        if (isPortcullisUnlocked) return compose(goOut(exit))(gameState, passIfEnd)
        if (exit.isFacing)
          return { ...gameState, message: `You attempt to go ${exit.towards} but the portcullis bars your way.` }
        else {
          return compose(
            addStatusToDoor(door, "unlocked", "open"),
            addMessage("You pull the lever. The portcullis opens."),
            goOut(exit)
          )(gameState, passIfEnd)
        }
      }
      case DoorType.double:
        // This door type falls through if there is no associated note
        if (exit.note && exit.note.keyholes) {
          if (door.statuses?.includes("open")) return compose(goOut(exit))(gameState, passIfEnd)

          const keys = gameState.player.inventory.filter((item) => item.endsWith("key")) ?? []
          const whichKeys = inventoryMessage(gameState.player.inventory).match(/^[\w\s-]+? keys?/)
          const howManyKeys = whichKeys ? `only ${whichKeys}` : "no keys"

          if (doKeysMatchKeyholes(exit.note.keyholes, keys)) {
            const count = exit.note.keyholes.split(" ")[0]
            const barrier = exit.note.door.endsWith("gate") ? "gate" : "door"
            return compose(
              addStatusToDoor(door, "unlocked", "open"),
              addMessage(
                count === "three" || count === "four"
                  ? `The last of the ${count} keys turns. The ${barrier} grinds open.`
                  : `You insert ${whichKeys} into ${toThe(exit.note.keyholes)} of ${toThe(
                      exit.note.door
                    )}. It grinds open.`
              ),
              removeKeys,
              goOut(exit)
            )(gameState, passIfEnd)
          } else
            return {
              ...gameState,
              message: `You attempt to go ${exit.towards} but ${toThe(exit.note.door)} is locked. It has ${
                exit.note.keyholes
              } but you have ${howManyKeys}.`,
            }
        }
      // eslint-disable-next-line no-fallthrough
      default:
        return compose(addStatusToDoor(door, "open"), goOut(exit))(gameState, passIfEnd)
    }
  }

const passIfEnd = (gameState: GameState, f: GameStateModifier) => (gameState.end ? gameState : f(gameState))

const handleActionFunc =
  (dungeon: PlayableDungeon, noCombat: boolean): GameStateModifier =>
  (gameState: GameState): GameState => {
    if (gameState === undefined) throw Error("gameState is undefined in handleAction")
    const action = gameState.action.split(" ")[0]
    if (action !== "attack" && gameState.missStreak) gameState = { ...gameState, missStreak: undefined }
    switch (action) {
      case "east":
      case "west":
      case "north":
      case "south":
        return handleExit(dungeon)(gameState)
      case "search":
        return handleSearch(dungeon)(gameState)
      case "use":
        return handleUse(dungeon, noCombat)(gameState)
      case "quest":
        return dungeon.quest ? choose(gameState, dungeon.quest) : gameState
      case "attack":
        return handleAttack(dungeon.quest ? provoke(gameState) : gameState)
      case "noop":
        return gameState
      case "quit":
        return { ...gameState, message: "You quit.", end: true }
      case "info": {
        const { health, maxHealth, attack, defense, statuses } = gameState.player
        const { battle, invoked, empowered, growth, ward, restored } = gameState.magic ?? {}
        const heroism = battle?.heroism ? 1 : 0
        return compose(
          addMessage("You take stock of your situation."),
          addMessage(`Your health is ${health}${restored ? "/" + maxHealth : ""}.`),
          addMessage(`Your attack is ${attack + calculateAttackBonus(gameState.player) + heroism}.`),
          addMessage(`Your defense is ${defense + calculateDefenseBonus(gameState.player) + heroism}.`),
          addMessage(`Your magical power is ${calculateMagicBonus(gameState.player)}.`),
          addMessage(invoked || empowered ? "Magic strengthens your next blow." : ""),
          addMessage(ward ? "A ward protects you from the next hit." : ""),
          addMessage(growth ? `Growth strengthens your next ${growth === 1 ? "strike" : growth + " strikes"}.` : ""),
          addMessage(statuses?.length ? `You are ${toList(statuses)}` : ""),
          addMessage(
            gameState.player.assistance
              ? `${capitalize(gameState.player.assistance)} will assist your next attack (+2).`
              : ""
          ),
          addMessage(
            gameState.player.nextAttack ? `Your next attack is modified by ${gameState.player.nextAttack.bonus}.` : ""
          ),
          addInventoryMessage()
        )(gameState)
      }
      default:
        if (/^\d$/.test(action)) {
          return handleExit(dungeon)(gameState)
        } else return { ...gameState, message: "Not understood.", error: "syntax" }
    }
  }

const advanceTurn: GameStateModifier = (gameState: GameState) => ({ ...gameState, turn: gameState.turn + 1 })

export const describeNote = (note: Note, examinedId?: number) => {
  // The CLI prints both the action result and the room on this turn.
  if (note.resolvedDescription && note.id !== examinedId) return note.resolvedDescription
  switch (note.type) {
    case NoteType.encounter:
      if ("pristine" in note) return note.pristine
      if ("kind" in note && note.kind === "read") return note.text.split(":")[0] + "."
      return period(note.text)
    case "none":
      if (note.text.startsWith("The")) return note.text
      return hereIs(note.text)

    case NoteType.curious:
      if (!isCuriousNote(note)) throw new Error(`Mislabeled note ${note}`)
      return note.pristine

    case "secret":
      return ""

    case "door":
      return `There is ${deCapitalize(note.text)}`

    default:
      if (note.statuses?.includes("searched")) return (note as ContainerNote).empty
      else return (note as ContainerNote).pristine
  }
}

const describeAgent = (agent: Agent): string => {
  const agentDescription = agent.statuses.includes("dead")
    ? (agent as Enemy).statuses.includes("searched")
      ? `a looted corpse of ${agent.name}`
      : `a corpse of ${agent.name}`
    : agent.name
  return agentDescription
}

export const describeAgents = (agents: Enemy[]): string => {
  if (agents.length === 0) return ""
  return groupAgents(agents.map((agent) => describeAgent(agent)))
}

function describeRoom(room: Room, enemies: Enemy[], exits: Exit[], first: boolean, examinedId?: number): string {
  const opponents = enemies.filter((agent) => !agent.statuses.includes("dead"))
  const boss = first && opponents.find((agent) => agent.class === "boss" && agent.arrival)
  const layout = [first && !boss && room.arrival ? room.arrival : capitalize(aAn(room.description))]
  const features: string[] = []
  for (const note of room.notes ?? []) {
    if (note.statuses?.includes("gone")) continue
    if (note.type === NoteType.door) {
      const exit = exits.find((e) => e.note?.id === note.id)
      if (exit) {
        const { door, keyholes } = exit.note
        if ((exit.door as DoorState).statuses?.includes("open")) {
          layout.push(`${capitalize(toThe(door))} to the ${exit.towards} stands open.`)
        } else if (first && !boss && /^(three|four) /.test(keyholes ?? "")) {
          layout.push(`${door} bars the way ${exit.towards}. Set into its face are ${keyholes}.`)
        } else layout.push(period(note.text))
        continue
      }
    }
    const text = describeNote(note, examinedId)
    if (!text) continue
    const line = note.type === NoteType.door || note.type === NoteType.none ? layout : features
    line.push(fmt(text, period, capitalize))
  }

  // Keep searchable bodies with the room's contents so living opponents stand out.
  const bodies = enemies.filter((enemy) => enemy.statuses.includes("dead"))
  if (bodies.length) features.push(describeAgents(bodies))
  const living = boss
    ? [boss.arrival, describeOpponents(opponents.filter((a) => a !== boss))].filter(Boolean).join(" ")
    : describeOpponents(opponents)
  return [layout.join(" "), features.join(" "), living].filter(Boolean).join("\n")
}

const getExitDescription = (exit: Exit, i: number, all: Exit[]) => {
  const exitNumber = (doShow: boolean, index: number) => (doShow ? ` - ${index + 1}` : "")
  // areExitsSame is true if there are at least 2 exits toward the same direction,
  const areExitsSame = all.some((exit, i, all) =>
    [...all.slice(0, i), ...all.slice(i + 1)].find((e) => e.towards === exit.towards)
  )

  if (exit.note) {
    const isOpen = (exit.door as DoorState).statuses?.includes("open")
    const keyholes = exit.note.keyholes ? ` with ${exit.note.keyholes}` : ""
    if (isOpen) return `To the ${exit.towards}, ${deCapitalize(exit.note.door)} stands open.`
    else return `To the ${exit.towards} is ${deCapitalize(exit.note.door)}${keyholes}.`
  }

  const isA = (exit: Exit) => {
    const door = exit.door as DoorState
    switch (door.type) {
      case DoorType.door:
      case DoorType.portcullis:
      case DoorType.secret:
      case DoorType.steel:
        return door.statuses?.includes("open") ? "is an open" : "is a"
      case DoorType.double:
        return door.statuses?.includes("open") ? "are open" : "are"
      default:
        return /(doors|stairs)/.test(exit.description) ? "are" : "is a"
    }
  }

  return `To the ${exit.towards} ${isA(exit)} ${exit.description}${exitNumber(areExitsSame, i)}`
}
const describeRoomFunc =
  (dungeon: PlayableDungeon, previous?: GameState): GameStateModifier =>
  (gameState: GameState): GameState => {
    if (gameState === undefined) throw Error("gameState is undefined!")

    const currentRoom = getCurrentRoom(dungeon, gameState)
    const getDoorStatuses = ((gs: GameState) => (id: number) => {
      return gs.doors.find((door) => door.id === id)?.statuses
    })(gameState)

    const exits = visibleExits(currentRoom, gameState)
      .map((exit) => [exit, getDoorStatuses(exit.door.id)])
      .map(([exit, statuses]: [Exit, DoorStatus[]]) => ({
        ...exit,
        door: {
          ...exit.door,
          // update exit door with statuses if it exists
          ...(statuses && { statuses }),
        },
      }))
      .map((exit, i, all) => ({
        ...exit,
        description: getExitDescription(exit, i, all),
      }))

    const enemies = gameState.agents.filter(isEnemy).filter((agent) => agent.room === gameState.id)
    // Every entered room has a state entry, including teleports. Inspect the
    // previous turn before this description is saved or the room marked visited.
    const first = !previous || (previous.id !== gameState.id && !previous.rooms?.some((r) => r.id === gameState.id))
    let description = describeRoom(currentRoom, enemies, exits, first, gameState.examinedId)
    if (dungeon.quest) {
      for (const agent of gameState.agents) {
        if (agent.room === gameState.id && !agent.isEnemy && !agent.statuses.includes("dead")) {
          const role = agent.responses?.[gameState.scene] ?? agent.rolesByRoom?.[gameState.id] ?? agent.role
          description += "\n" + (role ?? agent.name)
        }
      }
    }
    const room: RoomState = { ...currentRoom, exits, description }

    return updateRoomState(room)(gameState)
  }

/** inputFunc is a higher order function that accepts a Dungeon and
 * returns a function that accepts a GameState and returns a new
 * GameState.
 *
 * `message` should make no assumptions about how it will be presented.
 * Ideally, in future, all text descriptions will be constructed by the
 * client from output data.
 * @param dungeon
 * @returns (gameState) => gameState
 */
export const inputFunc =
  (dungeon: PlayableDungeon, noCombat = false): GameStateModifier =>
  (oldGameState: GameState): GameState =>
    compose(
      resetState,
      advanceTurn,
      handleActionFunc(dungeon, noCombat),
      (state) => fieldMagic(dungeon, state, oldGameState),
      (state) => {
        const fought = enemiesAttack(state)
        const result = dungeon.quest ? afterTurn(oldGameState, fought, dungeon.quest) : fought
        return describeRoomFunc(dungeon, oldGameState)(result)
      }
    )(oldGameState, passIfEnd)

const toOutput = (gameState: GameState, dungeon: PlayableDungeon): GameOutput => {
  const room = gameState.rooms.find((room) => room.id === gameState.id)
  const imperatives: [string, string][] = availableInteractions(room.notes).map((note) => [
    note.imperative,
    `use ${note.id}`,
  ])
  if (dungeon.quest) imperatives.push(...questControls(gameState, dungeon.quest))
  imperatives.push(...itemActions(gameState))
  // Only this turn's attacks have a hit flag. Keep attacks from the room
  // we left separate from the occupants and targets of the new room.
  const agents: Agent[] = []
  const retreatAttacks: Enemy[] = []
  for (const agent of gameState.agents) {
    if (agent.room === gameState.id) agents.push(agent)
    else if (isEnemy(agent) && agent.attackHit !== undefined) retreatAttacks.push(agent)
  }
  const output = {
    ...(dungeon.quest && {
      scene: gameState.scene,
      questSummary: dungeon.quest.scenes[gameState.scene].summary,
    }),
    message: gameState.message,
    ...(gameState.effects?.length && { effects: gameState.effects }),
    ...(retreatAttacks.length && { retreatAttacks }),
    ...(gameState.inventoryGains && { inventoryGains: gameState.inventoryGains }),
    ...(gameState.healthChanged && !gameState.end && { healthMessage: healthMessage(gameState) }),
    room: gameState.id,
    end: gameState.end,
    error: gameState.error,
    turn: gameState.turn,
    description: room.description,
    action: gameState.action,
    exits: room.exits,
    // A fight can leave new loot in a room that was previously searched.
    statuses: dungeon.quest && agents.filter(isEnemy).some((a) =>
      a.statuses.includes("dead") && !a.statuses.includes("searched")
    ) ? room.statuses.filter((s) => s !== "searched") : room.statuses,
    agents,
    ...(imperatives && imperatives.length > 0 && { imperatives }),
  }
  return output
}

type GameInterface = (input: string) => GameOutput

type GameOptions = {
  initGameState?: GameState
  noCombat?: boolean
}
// The CLI and raw-map tests can still start from an uncompiled dungeon.
export const game = (dungeon: Dungeon, options?: GameOptions): GameInterface => {
  const minManifest: MenaceManifest = {
    player: {
      health: 0,
      maxHealth: 0,
      attack: 0,
      defense: 0,
      statuses: [],
      inventory: [],
    },
    agents: [],
  }
  if (!dungeon.rooms || dungeon.rooms.length === 0) throw "Bad data: no rooms found"

  const dungeonAnalysis = analyzeDungeon(dungeon)
  const state =
    options?.initGameState ??
    freshState(dungeon, options?.noCombat ? minManifest : createMenaceManifest(dungeonAnalysis, dungeon.balance))
  return begin(dungeon, state, dungeonAnalysis, options?.noCombat)
}

export function playCompiled(dungeon: CompiledDungeon): GameInterface {
  RandomNumberGenerator.setSeed(dungeon.combatSeed)
  return begin(dungeon, freshState(dungeon, dungeon.manifest), dungeon)
}

function freshState(dungeon: PlayableDungeon, manifest: MenaceManifest): GameState {
  return {
    id: 0,
    turn: 0,
    end: false,
    rooms: [],
    doors: [],
    message: dungeon.title + "\n" + dungeon.story,
    action: "init",
    ...manifest,
    ...(dungeon.quest && { scene: dungeon.quest.initial }),
  }
}

const isQuestCommand = (input: string): input is `quest ${string}` => input.startsWith("quest ")

function begin(
  dungeon: PlayableDungeon,
  gameState: GameState,
  { artifact, artifactDiscovery }: Pick<CompiledDungeon, "artifact" | "artifactDiscovery">,
  noCombat = false
): GameInterface {
  const interpretInput = inputFunc(dungeon, noCombat)
  // Work with the actual item name. The loot display may include an attack bonus.
  let discovery = gameState.player.inventory.includes(artifact) ? undefined : artifactDiscovery
  const gameInterface = (action: Action | string) => {
    if (!isAction(action) && !(dungeon.quest && isQuestCommand(action))) {
      throw new Error(`Unknown action ${action}`)
    }

    if (gameState.turn > 0) {
      gameState = interpretInput({ ...gameState, action })
      const output = toOutput(gameState, dungeon)
      const progress = expeditionProgress(dungeon, gameState, artifact)
      if (dungeon.quest && progress.victory) output.objectiveMet = true
      if (discovery && progress.recovered) {
        output.artifactDiscovery = discovery
        discovery = undefined
      }
      if (output.end) return finalGameResult(output, gameState, dungeon.title, progress)
      if (progress.completion) output.finish = "complete"
      return output
    } else {
      if (action !== "init") throw new Error("The first call to the game must be 'init'")
      gameState = compose(
        advanceTurn,
        describeRoomFunc(dungeon),
        addStatusToRoom("visited")
      )(fieldMagic(dungeon, gameState))
      return toOutput(gameState, dungeon)
    }
  }

  return gameInterface
}
