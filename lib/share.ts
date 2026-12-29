import type { GameResult } from "./gameResult"
import type { DungeonSource } from "../src/dungeonLinks"

export const outcomes = ["Invitation", "Victory", "Complete conquest", "Defeat", "Escape"] as const
export type Result = {
  outcome: (typeof outcomes)[number]
  enemies: number
  magic: number
  secrets: number
  boss: boolean
}

export function accomplishments(result?: GameResult): Result {
  const outcome = !result
    ? "Invitation"
    : result.completion
    ? "Complete conquest"
    : result.endResult === "victory"
    ? "Victory"
    : result.endResult === "defeat"
    ? "Defeat"
    : "Escape"
  return {
    outcome,
    enemies: result?.enemiesDefeated.length ?? 0,
    magic: result?.magicalFinds.length ?? 0,
    secrets: result?.completion?.secrets ?? 0,
    boss: !!result?.boss && result.endResult === "victory",
  }
}

// v1: outcome + boss flag, three unsigned 16-bit counts, then the original ASCII tags.
// Keep tags in the path so even a missing preview can start the right variant.
export function sharePath({ seed, tags }: DungeonSource, result: Result) {
  const { outcome, enemies, magic, secrets, boss } = result
  const word = (n: number) => String.fromCharCode(n >> 8, n & 255)
  const data =
    String.fromCharCode(outcomes.indexOf(outcome) + (boss ? 8 : 0)) + word(enemies) + word(magic) + word(secrets) + tags
  return "/share/v1/" + seed + "/" + btoa(data).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")
}

export function invitation(title: string, outcome: Result["outcome"], boss?: string) {
  switch (outcome) {
    case "Invitation":
      return `Dare you enter ${title}?`
    case "Escape":
      return `I escaped ${title} alive. What will you find?`
    case "Defeat":
      return `I fell in ${title}. Avenge me.`
    case "Complete conquest":
      return `I conquered ${title}. Can you?`
    case "Victory":
      return boss ? `I defeated ${boss} in ${title}. Can you?` : `I won in ${title}. Your turn.`
  }
}
