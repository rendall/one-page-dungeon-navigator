import { formatDungeonText } from "../lib/dungeonText"
import type { Action } from "../lib/dungeon"
import { splitItemList } from "../lib/parseNote"

// Mark only the parts of familiar messages that answer "what did I do?" and
// "what happened?". Keep the original text, including any surrounding narration.
export function actionText(action: Action | "health", message: string, inventoryGains: string[] = []) {
  const text = formatDungeonText(message)
  type Role = "action" | "outcome"
  const parts: { start: number; end: number; role: Role }[] = []
  let cursor = 0

  function mark(phrase: string, role: Role = "outcome") {
    if (!phrase) return
    const start = text.indexOf(phrase, cursor)
    if (start < 0) return
    cursor = start + phrase.length
    parts.push({ start, end: cursor, role })
  }

  // Don't turn a long description into a block of bold type.
  function shortResult(phrase: string) {
    if (phrase.length <= 45 && phrase.split(" ").length <= 7) mark(phrase)
  }

  if (action === "health") {
    mark(text.match(/Health (\d+(?:\.\d+)?\/\d+(?:\.\d+)?)/)?.[1])
  } else if (action.startsWith("attack")) {
    const strike = text.match(/(You attack [^.!?]+) and (hit|miss)!(?: ([^.!?]+ is dead\.))?/)
    if (strike) {
      mark(strike[1], "action")
      mark(strike[2])
      mark(strike[3])
    } else {
      const blow = text.match(/You (?:land a )?(graze|hit|wound|solid blow|heavy blow) (?:on )?([^.!?]+)\./)
      if (blow) {
        cursor = blow.index
        mark(blow[1])
        mark(blow[2], "action")
      }
    }
  } else if (action === "search") {
    // Split the original list before display corrections move commas inside item names.
    const find = message.match(
      /^(You (?:search|loot|open).*?|Searching the room)(?: and| but|, you) (?:find|discover) (nothing\b|[^.!?]+)/
    )
    const result = find ?? message.match(/^(You take|You loot|You approach) (.+?)(?: from | hovering |[.!?])/)
    if (result) {
      mark(formatDungeonText(result[1]), "action")
      const loot = result[2].split(/ hidden within | tucked under | among | at the | hidden in | under |, just as /)[0]
      if (inventoryGains.length) {
        for (const item of splitItemList(loot)) mark(formatDungeonText(item))
      } else shortResult(formatDungeonText(loot))
    }
  } else if (action.startsWith("use")) {
    const depiction = text.match(/^The \w+ depicts ([^.!?]+)/)
    if (depiction) shortResult(depiction[1])
    const lead = text.match(/^(When you [^,.!?]+|You (?:read|listen to|free|calm|check|trace|share) [^.!?]+)/)
    if (lead) mark(lead[1], "action")
  } else if (text.startsWith("You attempt to go ")) {
    mark(text.split(" but ")[0], "action")
    mark(text.match(/\b(locked|does not open|bars your way)\b/)?.[0])
  }

  // Look only in the inventory sentence, never in the preceding discovery.
  const inventory = text.lastIndexOf("You now have ")
  if (inventory >= 0 && inventoryGains.length) {
    cursor = inventory + "You now have ".length
    const lower = text.toLowerCase()
    for (const label of inventoryGains) {
      const item = formatDungeonText(label).toLowerCase()
      // An existing "a sword of frost" must not match a newly found "a sword".
      let start = lower.indexOf(item, cursor)
      while (start >= 0 && !/^(?:, | and |\.)/.test(text.slice(start + item.length))) {
        start = lower.indexOf(item, start + 1)
      }
      if (start >= 0) {
        cursor = start
        mark(text.slice(start, start + item.length))
      }
    }
  }
  return { text, parts }
}
