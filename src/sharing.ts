import { accomplishments, invitation, sharePath } from "../lib/share"
import { formatDungeonText } from "../lib/dungeonText"
import type { GameResult } from "../lib/gameResult"
import { dungeonUrl, DungeonSource } from "./dungeonLinks"

const manual = document.querySelector<HTMLDialogElement>("#copy-share")
const notice = document.getElementById("share-notice")
let timer: number

export function resetSharing() {
  manual.close()
  notice.hidden = true
  window.clearTimeout(timer)
}

export async function share(source: DungeonSource, title: string, signal: AbortSignal, result?: GameResult) {
  const summary = accomplishments(result)
  const url =
    source.file && !result ? dungeonUrl(location.origin, source).href : location.origin + sharePath(source, summary)
  const text = invitation(title, summary.outcome, result?.boss && formatDungeonText(result.boss))
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url })
      return
    } catch (error) {
      if (error?.name === "AbortError" || signal.aborted) return
    }
  }

  const message = text + "\n" + url
  try {
    await navigator.clipboard.writeText(message)
    if (signal.aborted) return
    const parent = document.querySelector("#game-summary[open]") || document.body
    parent.append(notice)
    notice.hidden = false
    window.clearTimeout(timer)
    timer = window.setTimeout(() => (notice.hidden = true), 2500)
  } catch {
    if (signal.aborted) return
    const field = manual.querySelector("textarea")
    field.value = message
    manual.showModal()
    field.select()
  }
}

manual.addEventListener("keydown", (event) => event.stopPropagation())
