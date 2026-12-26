import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { format, resolveConfig } from "prettier"
import { JsonDungeon } from "../lib/dungeon"
import { planBalance } from "./balance/tune"

// Check these small per-map plans in with the exports so builds and local
// development never need to run the route search for the full collection.
const directory = "static/dungeons"
const files = readdirSync(directory).filter((file) => file.endsWith(".json"))
const options = resolveConfig.sync(join(directory, files[0]))
for (const file of files) {
  const path = join(directory, file)
  const original = readFileSync(path, "utf8")
  const dungeon: JsonDungeon = JSON.parse(original)
  const balance = planBalance(dungeon)
  if (!balance) throw Error(`No route to the boss in ${file}`)
  const { version, seed, ...rest } = dungeon
  delete rest.balance
  const updated = format(JSON.stringify({ version, seed, balance, ...rest }), { ...options, parser: "json" })
  if (updated !== original) writeFileSync(path, updated)
}
console.info(`Balanced ${files.length} dungeons.`)
