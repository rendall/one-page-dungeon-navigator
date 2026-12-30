const { readFileSync } = require("node:fs")
const { join } = require("node:path")
const { dungeonDirectory } = require("../lib/compiledDungeon")
const { compileDungeon } = require("./compile-dungeon")
const { withEnemyTokens } = require("./enemy-tokens.cjs")
const bundledDungeons = require("./bundled-dungeons.cjs")

// Emit directly into webpack's filesystem (including the in-memory dev server).
// Keep the full source exports available to the menu, previews and planner.
module.exports = function compileBundled(compiler) {
  const { Compilation, sources } = compiler.webpack
  compiler.hooks.thisCompilation.tap("CompileDungeons", (compilation) => {
    compilation.hooks.processAssets.tap(
      { name: "CompileDungeons", stage: Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL },
      () => {
        const directory = join(__dirname, "../static/dungeons")
        compilation.contextDependencies.add(directory)
        for (const { file } of bundledDungeons()) {
          const read = (suffix) => readFileSync(join(directory, file + suffix), "utf8")
          try {
            const pair = compileDungeon(JSON.parse(read(".json")), read(".svg"))
            const svg = withEnemyTokens(file, pair)
            const base = dungeonDirectory + "/" + file
            compilation.emitAsset(base + ".json", new sources.RawSource(JSON.stringify(pair.dungeon)))
            compilation.emitAsset(base + ".svg", new sources.RawSource(svg))
          } catch (error) {
            throw new Error(`Could not compile ${file}: ${error.message}`, { cause: error })
          }
        }
      }
    )
  })
}
