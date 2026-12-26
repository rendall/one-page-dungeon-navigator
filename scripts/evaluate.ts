import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { markdownReport } from "./balance/markdown"
import { defaultWidth, evaluate } from "./balance/routes"

const args = process.argv.slice(2)
const width = args[0] === "--width" ? Number(args.splice(0, 2)[1]) : defaultWidth
if (!Number.isSafeInteger(width) || width < 1) throw Error("--width must be a positive integer")

const directory = "static/dungeons"
const files = args.length
  ? args
  : readdirSync(directory)
      .filter((name) => name.endsWith(".json"))
      .sort()
      .map((name) => join(directory, name))
if (!files.length) throw Error("No dungeon files found")

const maps = files.map((file) => {
  const result = evaluate(JSON.parse(readFileSync(file, "utf8")), width)
  const odds = !result.best
    ? "no route"
    : result.best.survival > 0.999
    ? ">99.9%"
    : (100 * result.best.survival).toPrecision(3) + "%"
  console.info(odds.padStart(12), result.title)
  return result
})
const report = JSON.stringify({ width, maps })
const template = readFileSync(join(__dirname, "balance/report.html"), "utf8")
mkdirSync("reports", { recursive: true })
writeFileSync("reports/balance.json", report + "\n")
// User-supplied dungeon text must never close the embedded JSON script.
writeFileSync(
  "reports/balance.html",
  template.replace("REPORT_DATA", () => report.replace(/</g, "\\u003c"))
)
// Only the full default run should update the checked-in collection.
if (!args.length && width === defaultWidth) {
  writeFileSync("reports/balance.md", markdownReport(maps, width))
  console.info("Updated reports/balance.md")
}
const solved = maps.filter((map) => map.best)
console.info(
  `\n${solved.length}/${maps.length} maps have a route. ${
    solved.filter((m) => m.best.survival < 0.1).length
  } below 10% modeled survival.`
)
console.info("Open reports/balance.html for route comparisons or reports/balance.json for the data.")
