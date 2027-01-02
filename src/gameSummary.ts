import type { GameResult } from "../lib/gameResult"
import { formatDungeonText } from "../lib/dungeonText"
import { addCount, tallyArray, toThe } from "../lib/utilties"

function showList(id: string, items: string[]) {
  const list = document.getElementById(id)
  list.previousElementSibling.toggleAttribute("hidden", items.length === 0)
  list.replaceChildren(
    ...tallyArray(items).map(([count, item]) => {
      const row = document.createElement("li")
      row.textContent = formatDungeonText(addCount(count, item))
      return row
    })
  )
}

function showProgress({ completion, enemiesDefeated }: GameResult) {
  const hint = document.getElementById("discovery-hint")
  const conquest = document.getElementById("conquest")
  hint.hidden = !!completion
  conquest.hidden = !completion
  const totals = document.getElementById("expedition-totals")
  totals.replaceChildren()
  if (!completion) return

  const { rooms, secrets } = completion
  const enemies = enemiesDefeated.length
  function achievement(count: number, singular: string, plural: string, action: string) {
    if (!count) return
    const row = document.createElement("li")
    row.textContent = count === 1 ? `1 ${singular} ${action}` : `All ${count} ${plural} ${action}`
    totals.append(row)
  }
  achievement(rooms, "room", "rooms", "explored")
  achievement(secrets, "secret", "secrets", "discovered")
  achievement(enemies, "enemy", "enemies", "defeated")
}

export function showGameSummary(dialog: HTMLDialogElement, result: GameResult, mapUrl: URL | null) {
  const { title, endResult, boss, defeatedBy, artifact, treasuresFound, magicalFinds, enemiesDefeated } = result
  const heading = { victory: "Victory in", defeat: "Defeat in", escape: "Escape from" }
  document.getElementById("game-result").textContent = `${heading[endResult]} the ${formatDungeonText(title)}`
  for (const ending of Object.keys(heading)) {
    document.getElementById(ending + "-graphic").classList.toggle("hide", ending !== endResult)
  }
  document.getElementById("share-result").textContent = mapUrl ? "Share your adventure" : "Share this dungeon"
  const link = dialog.querySelector<HTMLAnchorElement>("#watabou-link")
  link.style.display = mapUrl ? "" : "none"
  if (mapUrl) link.href = mapUrl.href
  const quest = document.getElementById("quest-result")
  quest.hidden = !result.questSummary
  quest.textContent = result.questSummary ?? ""

  const bossResult = document.getElementById("boss-result")
  bossResult.textContent = boss ? `You defeated ${formatDungeonText(toThe(boss))}!` : ""
  document.getElementById("artifact-recovered").hidden = !artifact
  document.getElementById("artifact-name").textContent = formatDungeonText(artifact ?? "")
  showProgress(result)
  showList("defeated-by-list", endResult === "defeat" ? defeatedBy : [])
  showList("treasures-found", treasuresFound)
  showList("magical-finds", magicalFinds)
  showList("enemies-defeated", enemiesDefeated)

  dialog.showModal()
  dialog.querySelector(".game-summary-content").scrollTop = 0
}
