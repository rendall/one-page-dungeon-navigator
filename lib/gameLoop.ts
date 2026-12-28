/** This is the game engine. The Dungeon object is immutable.
 * GameState holds all of the changes or status updates. On user
 * input, the GameState is merged or compared with data from
 * Dungeon data and used to determine the result of the player action. */
import {
  Action,
  Agent,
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
  isAgent,
  isCuriousNote,
  isEnemy,
  isPlayer,
  MortalStatus,
  EnemyStatus,
  isItemNote,
  Player,
} from "./dungeon"
import { exitDirections, DoorType, isAction } from "./dungeon"
import {
  capitalize,
  compose,
  deCapitalize,
  doKeysMatchKeyholes,
  fmt,
  getRandomNumber,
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
import { accuracyBonus, calculateAttackBonus, calculateDefenseBonus, calculateMagicBonus } from "./balance"
import { activate, meet } from "./interactions"
import { describeHit } from "./opponent"
import { visibleExits } from "./roomClues"
import { MenaceManifest, createMenaceManifest } from "./agentKeeper"
import { analyzeDungeon } from "./parseDungeon"
import type { CompiledDungeon, PlayableDungeon } from "./compiledDungeon"
import { expeditionProgress, finalGameResult } from "./gameResult"
export type { GameResult } from "./gameResult"

export type GameState = {
  id: number
  action?: Action
  doors: DoorState[]
  error?: string
  message: string
  rooms?: RoomState[]
  examinedId?: number
  healthChanged?: boolean
  potionsUsed?: number
  inventoryGains?: string[]
  missStreak?: { target: number; count: number }
  player: Player
  agents: Agent[]
  turn: number
  end: boolean
}

export type GameOutput = {
  finish?: "victory" | "complete"
  action: Action // This is the last action of the user
  healthMessage?: string
  retreatAttacks?: Enemy[]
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

const removeStatusFromRoom =
  (statusToRemove: RoomStatus, roomId?: number): GameStateModifier =>
  (gameState: GameState) => {
    const id = roomId ?? gameState.id
    const room: RoomState = gameState.rooms?.find((room) => room.id === id) ?? { id, statuses: [] }
    const updatedStatuses = room.statuses.filter((status) => status !== statusToRemove)
    const updatedRoom = { ...room, statuses: updatedStatuses }
    const newState = compose(updateRoomState(updatedRoom))(gameState)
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

// Only another miss against the same living enemy carries the streak forward.
export const handleAttack = ({ missStreak, ...gameState }: GameState) => {
  const [, toAttackId] = gameState.action.split(" ").map((x) => parseInt(x))
  const agentsHere = gameState.agents.filter((agent) => agent.room === gameState.id)
  const enemiesHere = agentsHere.filter(isEnemy)

  if (enemiesHere.length === 0) return compose(addMessage(`There is nothing here to attack.`))(gameState)

  const liveEnemies = enemiesHere.filter((enemy) => !enemy.statuses.includes("dead")).sort((a, b) => b.id - a.id)

  if (liveEnemies.length === 0 && toAttackId === undefined)
    return compose(addMessage(`There is nothing here to attack.`))(gameState)

  const enemyId = toAttackId ?? liveEnemies[0].id

  const enemy = enemiesHere.find((enemy) => enemy.id === enemyId)

  if (!enemy) return compose(addMessage("That enemy is unknown"))(gameState)
  if (enemy.statuses.includes("dead"))
    return compose(addMessage(`${capitalize(toThe(enemy.name))} is dead.`))(gameState)

  // Consume one-shot modifiers only when a living target is actually attacked.
  const { assistance, nextAttack, ...player } = gameState.player
  const bonus = (assistance ? 2 : 0) + (nextAttack?.bonus ?? 0)
  const misses = missStreak?.target === enemy.id ? missStreak.count : 0
  const { loss, result } = attackBy({ ...player, attack: player.attack + bonus }, enemy, false, misses)
  gameState = { ...gameState, player }
  if (assistance) gameState = addMessage(`${capitalize(assistance)} helps you strike.`)(gameState)
  if (nextAttack) gameState = addMessage(`The effect of the ${nextAttack.reason} fades as you strike.`)(gameState)

  if (loss < 0) throw new Error(`Bad attack result with loss of ${loss}`)

  if (!loss) return addMessage(result)({ ...gameState, missStreak: { target: enemy.id, count: misses + 1 } })
  const health = enemy.health - loss

  if (health < 0) {
    if (!isAgent(enemy)) throw new Error("Mortal is not of type Agent in 'handleAttack'")
    const deadEnemy = addStatus(enemy, "dead")
    const agents = replace(deadEnemy, gameState.agents)
    return compose(
      addMessage(result),
      addMessage(`${capitalize(toThe(enemy.name))} is dead.`),
      removeStatusFromRoom("searched") // The room is no longer thoroughly searched because now there is an unsearched dead enemy here.
    )({ ...gameState, agents })
  }

  // Remember the original health on first injury, including for opponents
  // from older cached maps or created by interactions during play.
  const hurt = { ...enemy, health, maxHealth: enemy.maxHealth ?? enemy.health }
  const agents = replace(hurt, gameState.agents)
  return addMessage(describeHit(enemy, hurt))({ ...gameState, agents })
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
            enemiesAttack, // Each living enemy gets one normal attack before you leave.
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
            return compose(
              addStatusToDoor(door, "unlocked", "open"),
              addMessage(
                `You insert ${whichKeys} into ${toThe(exit.note.keyholes)} of ${toThe(exit.note.door)}. It grinds open.`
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
      case "attack":
        return handleAttack(gameState)
      case "noop":
        return gameState
      case "quit":
        return { ...gameState, message: "You quit.", end: true }
      case "info": {
        const { health, attack, defense, statuses } = gameState.player
        return compose(
          addMessage("You take stock of your situation."),
          addMessage(`Your health is ${health}.`),
          addMessage(`Your attack is ${attack + calculateAttackBonus(gameState.player)}.`),
          addMessage(`Your defense is ${defense + calculateDefenseBonus(gameState.player)}.`),
          addMessage(`Your magical power is ${calculateMagicBonus(gameState.player)}.`),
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

type AttackResult = {
  loss: number
  result: string
}

export const attackBy = (attacker: Mortal, defender: Mortal, inGroup = false, misses = 0): AttackResult => {
  const attackBonus = calculateAttackBonus(attacker)
  const defenseBonus = calculateDefenseBonus(defender)

  const attackPower = Math.max(0, attacker.attack + attackBonus)
  const defensePower = defender.defense + defenseBonus

  const attack = getRandomNumber() * attackPower
  const defense = getRandomNumber() * defensePower

  // Use the same two rolls. Accuracy never increases damage or enemy attacks.
  const accuracy = isPlayer(attacker) ? accuracyBonus(misses) : 0
  const isSuccess = attackPower > 0 && attack + accuracy * defensePower > defense
  const damage = attackPower - defenseBonus < 1 ? 1 : attackPower - defenseBonus
  const loss = isSuccess ? damage : 0

  if (!isAgent(attacker)) {
    if (!isAgent(defender)) throw new Error("Defender is unknown agent")
    const successResult = `You attack ${toThe(defender.name)} and hit!`
    const failResult = `You attack ${toThe(defender.name)} and miss!`
    return { loss, result: isSuccess ? successResult : failResult }
  }

  // The roll picks the outcome. Narration never consumes another roll.
  const who = capitalize(toThe(attacker.name))
  if (isEnemy(attacker) && isPlayer(defender)) {
    const pair = attacker.attacks?.[attacker.attackIndex ?? 0]
    if (pair) {
      const line = pair[isSuccess ? 0 : 1]
      return { loss, result: inGroup ? `${who} — ${line}` : line }
    }
  }
  const target = isAgent(defender) ? toThe(defender.name) : "you"
  return { loss, result: isSuccess ? `${who} hits ${target}.` : `${who} misses.` }
}

const healingPotion = "a potion of healing"

// Report the final health once, even if the player heals and takes damage in
// the same turn, or is attacked both while fleeing and on arrival.
function healthMessage({ player, potionsUsed }: GameState): string {
  const health = `Health ${player.health}/${player.maxHealth}.`
  if (!potionsUsed) return health

  const remaining = player.inventory.filter((item) => item === healingPotion).length
  const dose = potionsUsed === 1 ? healingPotion : `${potionsUsed} potions of healing`
  const left = remaining === 1 ? "1 healing potion" : `${remaining || "No"} healing potions`
  return `You quaff ${dose}. ${health} ${left} left.`
}

export const enemiesAttack: GameStateModifier = (gameState: GameState) => {
  const { player, agents } = gameState
  const enemiesHere = agents
    .filter(isEnemy)
    .filter((agent) => agent.room === gameState.id)
    .filter((enemy) => !enemy.statuses.includes("dead"))

  if (enemiesHere.length === 0) return gameState

  const attacksResults = enemiesHere.map((enemy) => ({ enemy, ...attackBy(enemy, player, enemiesHere.length > 1) }))
  const enemies = attacksResults.map(({ enemy, result, loss }) => {
    const next = { ...enemy, message: result, attackHit: loss > 0 }
    // Count this opponent's attacks, so retreating and returning continues the sequence.
    if (enemy.attacks?.length) next.attackIndex = ((enemy.attackIndex ?? 0) + 1) % enemy.attacks.length
    return next
  })
  const health = attacksResults.reduce((health, { loss }) => health - loss, player.health)

  const updatedAgents = enemies.reduce((all, attacker) => replace(attacker, all), agents)
  const newGameState = {
    ...gameState,
    player: { ...player, health },
    agents: updatedAgents,
    healthChanged: gameState.healthChanged || health !== player.health,
  }

  if (health < 0) {
    const healthPotionIndex = player.inventory.indexOf(healingPotion)
    if (healthPotionIndex >= 0) {
      const inventory = player.inventory
        .slice(0, healthPotionIndex)
        .concat(player.inventory.slice(healthPotionIndex + 1))

      const healedPlayer = { ...player, inventory, health: player.maxHealth }
      return { ...newGameState, player: healedPlayer, potionsUsed: (gameState.potionsUsed ?? 0) + 1 }
    }
    return compose(addMessage("You succumb to the attack and die."))({ ...newGameState, end: true })
  } else return newGameState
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

function describeRoom(room: Room, enemies: Enemy[], examinedId?: number): string {
  const setting = room.rotunda ? room.description.replace(".", `, ${room.area}.`) : `${room.area} ${room.description}`

  const layout = [period(`You are in a ${setting}`)]
  const features: string[] = []
  for (const note of room.notes ?? []) {
    if (note.statuses?.includes("gone")) continue
    const text = describeNote(note, examinedId)
    if (!text) continue
    const line = note.type === NoteType.door || note.type === NoteType.none ? layout : features
    line.push(fmt(text, period, capitalize))
  }

  // Keep searchable bodies with the room's contents so living opponents stand out.
  const bodies = enemies.filter((enemy) => enemy.statuses.includes("dead"))
  const opponents = enemies.filter((enemy) => !enemy.statuses.includes("dead"))
  if (bodies.length) features.push(describeAgents(bodies))
  return [layout.join(" "), features.join(" "), describeAgents(opponents)].filter(Boolean).join("\n")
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
  (dungeon: PlayableDungeon): GameStateModifier =>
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
    const description = describeRoom(currentRoom, enemies, gameState.examinedId)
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
      describeRoomFunc(dungeon),
      enemiesAttack
    )(oldGameState, passIfEnd)

const toOutput = (gameState: GameState): GameOutput => {
  const room = gameState.rooms.find((room) => room.id === gameState.id)
  const imperatives: [string, string][] = availableInteractions(room.notes).map((note) => [
    note.imperative,
    `use ${note.id}`,
  ])
  // Only this turn's attacks have a hit flag. Keep attacks from the room
  // we left separate from the occupants and targets of the new room.
  const agents: Agent[] = []
  const retreatAttacks: Enemy[] = []
  for (const agent of gameState.agents) {
    if (agent.room === gameState.id) agents.push(agent)
    else if (isEnemy(agent) && agent.attackHit !== undefined) retreatAttacks.push(agent)
  }
  const output = {
    message: gameState.message,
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
    statuses: room.statuses,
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
  return begin(dungeon, state, dungeonAnalysis.artifact, options?.noCombat)
}

export function playCompiled(dungeon: CompiledDungeon): GameInterface {
  RandomNumberGenerator.setSeed(dungeon.combatSeed)
  return begin(dungeon, freshState(dungeon, dungeon.manifest), dungeon.artifact)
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
  }
}

function begin(dungeon: PlayableDungeon, gameState: GameState, artifact?: string, noCombat = false): GameInterface {
  const interpretInput = inputFunc(dungeon, noCombat)
  const gameInterface = (action: Action | string) => {
    if (!isAction(action)) {
      throw new Error(`Unknown action ${action}`)
    }

    if (gameState.turn > 0) {
      gameState = interpretInput({ ...gameState, action })
      const output = toOutput(gameState)
      const progress = expeditionProgress(dungeon, gameState, artifact)
      if (output.end) return finalGameResult(output, gameState, dungeon.title, progress)
      if (progress.canFinish) output.finish = progress.completion ? "complete" : "victory"
      return output
    } else {
      if (action !== "init") throw new Error("The first call to the game must be 'init'")
      gameState = compose(advanceTurn, describeRoomFunc(dungeon), addStatusToRoom("visited"))(gameState)
      return toOutput(gameState)
    }
  }

  return gameInterface
}
