import { accomplishments, sharePath } from "../lib/share"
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

export async function share(source: DungeonSource, signal: AbortSignal, result?: GameResult) {
  const url =
    source.adventure || (source.file && !result)
      ? dungeonUrl(location.origin, source).href
      : location.origin + sharePath(source, accomplishments(result))
  if (navigator.share) {
    try {
      await navigator.share({ url })
      return
    } catch (error) {
      if (error?.name === "AbortError" || signal.aborted) return
    }
  }

  try {
    await navigator.clipboard.writeText(url)
    if (signal.aborted) return
    const parent = document.querySelector("#game-summary[open]") || document.body
    parent.append(notice)
    notice.hidden = false
    window.clearTimeout(timer)
    timer = window.setTimeout(() => (notice.hidden = true), 2500)
  } catch {
    if (signal.aborted) return
    const field = manual.querySelector("textarea")
    field.value = url
    manual.showModal()
    field.select()
  }
}

manual.addEventListener("keydown", (event) => event.stopPropagation())
