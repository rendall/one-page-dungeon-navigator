const { existsSync, readFileSync, readdirSync } = require("node:fs")
const { join } = require("node:path")
const { formatDungeonText } = require("../lib/dungeonText.ts")

// Only the menu metadata goes into the page. A player downloads one map at a time.
module.exports = function bundledDungeons() {
  const directory = join(__dirname, "../static/dungeons")
  const seeds = new Set()
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      const file = name.slice(0, -5)
      const { title, seed, tags = "" } = JSON.parse(readFileSync(join(directory, name), "utf8"))
      if (!Number.isInteger(seed) || seed < 1 || seed > 2147483646 || seeds.has(seed)) {
        throw new Error(`Invalid or duplicate seed in ${name}`)
      }
      if (!title || !existsSync(join(directory, file + ".svg"))) throw new Error(`Incomplete dungeon: ${file}`)
      seeds.add(seed)
      return { file, title: formatDungeonText(title), seed, tags }
    })
    .sort((a, b) => a.title.localeCompare(b.title, "en"))
}
