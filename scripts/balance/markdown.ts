import type { evaluate } from "./routes"
import { formatDungeonText } from "../../lib/dungeonText"

type Result = ReturnType<typeof evaluate>

function percent(value: number | null) {
  if (value == null) return "—"
  if (value < 0.001) return "&lt;0.1%"
  if (value > 0.999) return "&gt;99.9%"
  return (value * 100).toFixed(1) + "%"
}

function median(values: number[]) {
  if (!values.length) return null
  values.sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
}

function cell(value: string) {
  return formatDungeonText(value)
    .replace(/[\r\n]+/g, " ")
    .replace(/\|/g, "\\|")
    .replace(/</g, "&lt;")
}

function bossDamage(map: Result) {
  if (!map.best) return null
  const final = map.best.fights.at(-1)
  const boss = map.encounters.find((room) => room.room === final.room).enemies.find((e) => e.kind === "boss")
  return Math.max(1, final.attack - boss.armor)
}

function details(map: Result) {
  const params = new URLSearchParams({ seed: String(map.seed) })
  if (map.tags) params.set("tags", map.tags)
  const lines = [
    "### " + cell(map.title),
    "",
    `[Play seed ${map.seed}](https://one-map.netlify.app/?${params}) · [Watabou map](https://watabou.github.io/one-page-dungeon/?${params}) · [Back to results](#dungeon-results)`,
    "",
  ]
  if (map.pruned) lines.push("The route search reached its limit on this map.", "")
  if (!map.best) return [...lines, "No route found.", ""]
  lines.push(
    "| Room | Enemies | Attack | Defense | Potions | Swings | Survival |",
    "| ---: | --- | ---: | ---: | ---: | ---: | ---: |"
  )
  for (const fight of map.best.fights) {
    const room = map.encounters.find((r) => r.room === fight.room)
    const counts = new Map<string, number>()
    for (const enemy of room.enemies) counts.set(enemy.name, (counts.get(enemy.name) ?? 0) + 1)
    const names = Array.from(counts, ([name, n]) => (n === 1 ? name : n + " × " + name.replace(/^an? /, ""))).join(", ")
    lines.push(
      `| ${fight.room} | ${cell(names)} | ${fight.attack} | ${fight.defense} | ${fight.potions.toFixed(
        1
      )} | ${fight.swings.toFixed(1)} | ${percent(fight.survival)} |`
    )
  }
  return [...lines, ""]
}

export function markdownReport(maps: Result[], width: number) {
  const groups = [
    { name: "Small", range: "1–15", maps: maps.filter((m) => m.rooms <= 15) },
    { name: "Medium", range: "16–30", maps: maps.filter((m) => m.rooms > 15 && m.rooms <= 30) },
    { name: "Large", range: "31+", maps: maps.filter((m) => m.rooms > 30) },
  ]
  const solved = maps.filter((m) => m.best)
  const low = solved.filter((m) => m.best.survival < 0.1)
  const gains = solved.filter((m) => m.best.survival - m.direct.survival >= 0.25)
  const lines = [
    "# Dungeon balance report",
    "",
    `The evaluator found a route through the boss room on **${solved.length} of ${maps.length} maps**. The estimates show how often a route would succeed if combat rolls varied. In the game, repeating the same choices on the same seed can reproduce a win even on a difficult map.`,
    "",
    "| Size | Rooms | Maps | Median prepared survival | Below 10% | Above 90% |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
  ]
  for (const group of groups) {
    const scores = group.maps.filter((m) => m.best).map((m) => m.best.survival)
    lines.push(
      `| [${group.name}](#${group.name.toLowerCase()}-dungeons) | ${group.range} | ${group.maps.length} | ${percent(
        median(scores)
      )} | ${scores.filter((s) => s < 0.1).length} | ${scores.filter((s) => s > 0.9).length} |`
    )
  }
  lines.push(
    "",
    `- On **${gains.length} maps**, detours improved modeled survival by at least 25 percentage points.`,
    `- On **${low.filter((m) => bossDamage(m) === 1).length} of the ${
      low.length
    } maps** below 10%, each successful hit against the boss dealt only one point of damage on the best route found.`,
    "",
    "## Dungeon results",
    "",
    "Select a title for its fight breakdown and links to play or view the map. Each group starts with the lowest prepared survival. Room counts include passages.",
    "",
    "- **Direct** takes the fewest fights found, including safe detours for supplies.",
    "- **Prepared** takes the route with the highest survival found.",
    "- **No secrets** repeats the search without secret doors.",
    "- **Damage** is the damage per successful hit against the boss on the prepared route.",
    "",
    `The search retained up to ${width} unfinished routes per step. It reached that limit on ${
      maps.filter((m) => m.pruned).length
    } maps, where better routes may exist. A dash means no route was found. Medians exclude missing routes.`,
    ""
  )
  for (const group of groups) {
    lines.push(
      "### " + group.name + " dungeons",
      "",
      "| Dungeon | Rooms | Direct | Prepared | No secrets | Damage |",
      "| --- | ---: | ---: | ---: | ---: | ---: |"
    )
    for (const map of group.maps.sort((a, b) => (a.best?.survival ?? -1) - (b.best?.survival ?? -1))) {
      const anchor = map.title
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, "")
        .replace(/ /g, "-")
      lines.push(
        `| [${cell(map.title)}](#${anchor}) | ${map.rooms} | ${percent(map.direct?.survival)} | **${percent(
          map.best?.survival
        )}** | ${percent(map.withoutSecrets)} | ${bossDamage(map) ?? "—"} |`
      )
    }
    lines.push("")
  }
  lines.push(
    "## Prepared routes",
    "",
    "The tables follow each fight in order. Attack and defense include player equipment on entry. Potions are the average carried by survivors. Swings estimate how many attacks it takes to clear the room if the player lives long enough. Survival is cumulative from the entrance through that fight.",
    "",
    "The model uses the default attack order, searches after combat and accounts for guaranteed item spawns, passive equipment bonuses and automatic healing. It skips fleeing, mid-fight searches, voluntary trades, allies and temporary effects.",
    "",
    "Run `npm run evaluate` to refresh this file. See [the evaluator guide](../README.md#evaluate-difficulty-offline) for the interactive report and search settings.",
    ""
  )
  for (const map of maps) lines.push(...details(map))
  return lines.join("\n")
}
