import type { PlayableDungeon } from "./compiledDungeon"
import { DoorType, Enemy, isInteractive, isEnemy, isItemNote, NoteType } from "./dungeon"
import type { GameOutput, GameState } from "./gameLoop"
import { interactionRewards } from "./interactions"
import { isMagic, isTreasure } from "./utilties"

// In dungeons without a legend the boss carries a named trophy, such as
// "The Chess Piece of the Blood General". A magical boss name can be misleading.
const isBossTrophy = (item: string) => item.startsWith("The ") && isTreasure(item)

// Rewards and combat bonuses serve different purposes. For instance, a glowing
// scimitar is worth mentioning even though the glow doesn't add attack power.
function isMagicalFind(item: string): boolean {
  const name = item.toLowerCase()
  if (/^(?:an? )?(?:lamp|cape|flask of holy water|(?:unknown )?potion(?: of .+)?)$/.test(name)) return false
  // The generator spells "niddle" and "resurection" this way in its grammar.
  return (
    isMagic(name) ||
    /\b(?:glowing|cursed|niddle)\b/.test(name) ||
    / of (?:death wish|fear|invisibility|intellect|invocation|protection|force|health|illusions|charming|blasting|power|haunting|summoning|resurection|frost|binding)$/.test(
      name
    )
  )
}

function isValuable(item: string) {
  return isTreasure(item) || isMagicalFind(item)
}

// Only reveal totals when every objective is complete. Check the original
// dungeon too, since an undiscovered door has no entry in the player's state.
function completion(dungeon: PlayableDungeon, state: GameState, enemies: Enemy[]) {
  // Search transfers both carried gear and drops. Empty bodies need no search.
  for (const enemy of enemies) {
    if (!enemy.statuses.includes("searched") && (enemy.inventory.length || enemy.drops?.length)) return
  }

  const visited = new Map(state.rooms?.map((room) => [room.id, room]))
  let secrets = 0
  for (const room of dungeon.rooms) {
    const current = visited.get(room.id)
    if (!current) return
    for (const note of current.notes ?? room.notes ?? []) {
      if (note.type === NoteType.secret) {
        if (!note.statuses?.includes("searched")) return
        secrets++
      } else if (isItemNote(note) && !note.statuses?.includes("searched") && note.items.length) {
        return
      } else if (isInteractive(note) && !note.statuses?.includes("used")) {
        const rewards = interactionRewards(note, state.player)
        // Ordinary purchases remain optional. All freely collectible loot counts.
        const trade = note.type === NoteType.encounter && note.kind === "trade"
        if (trade ? rewards.some(isValuable) : rewards.length) return
      }
    }
  }

  for (const door of dungeon.doors) {
    if (door.type !== DoorType.secret) continue
    const known = state.doors.find((entry) => entry.id === door.id)
    if (!known?.statuses?.some((status) => status === "open" || status === "discovered")) return
    secrets++
  }
  return { rooms: dungeon.rooms.length, secrets }
}

export function expeditionProgress(dungeon: PlayableDungeon, state: GameState, artifact?: string) {
  const enemies = state.agents.filter(isEnemy)
  const cleared = enemies.length > 0 && enemies.every((enemy) => enemy.statuses.includes("dead"))
  const boss = enemies.find((enemy) => enemy.class === "boss" && enemy.statuses.includes("dead"))
  const victory = state.player.health >= 0 && (!!boss || cleared)
  const prize = artifact ?? boss?.inventory?.find(isBossTrophy)
  const hasPrize = !prize || state.player.inventory.includes(prize)
  return {
    victory,
    boss: boss?.name,
    recovered: hasPrize ? artifact : undefined,
    completion: victory && cleared && hasPrize ? completion(dungeon, state, enemies) : undefined,
  }
}

export function finalGameResult(
  output: GameOutput,
  state: GameState,
  title: string,
  progress: ReturnType<typeof expeditionProgress>
) {
  const { victory, boss, recovered, completion } = progress
  const enemies = state.agents.filter(isEnemy)
  const defeatedBy = enemies
    .filter((enemy) => enemy.room === state.id && !enemy.statuses.includes("dead"))
    .map((enemy) => enemy.name)
  const enemiesDefeated = enemies.filter((enemy) => enemy.statuses.includes("dead")).map((enemy) => enemy.name)
  const treasuresFound: string[] = []
  const magicalFinds: string[] = []
  for (const item of state.player.inventory) {
    if (item === recovered) continue
    if (!isBossTrophy(item) && isMagicalFind(item)) magicalFinds.push(item)
    else if (isTreasure(item)) treasuresFound.push(item)
  }

  const endResult: "victory" | "defeat" | "escape" = victory ? "victory" : state.player.health < 0 ? "defeat" : "escape"
  return {
    ...output,
    title,
    endResult,
    boss,
    defeatedBy,
    enemiesDefeated,
    artifact: recovered,
    treasuresFound,
    magicalFinds,
    completion,
  }
}

export type GameResult = ReturnType<typeof finalGameResult>
