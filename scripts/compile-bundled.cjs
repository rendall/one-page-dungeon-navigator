const { readFileSync } = require("node:fs")
const { join } = require("node:path")
const { dungeonDirectory } = require("../lib/compiledDungeon")
const { compileDungeon } = require("./compile-dungeon")
const { compileOriginal } = require("./compile-original.cjs")
const bundledDungeons = require("./bundled-dungeons.cjs")

// Emit directly into webpack's filesystem (including the in-memory dev server).
// Keep the full source exports available to the menu, previews and planner.
module.exports = function compileBundled(compiler) {
  const { Compilation, sources } = compiler.webpack
  compiler.hooks.thisCompilation.tap("CompileDungeons", (compilation) => {
    compilation.hooks.processAssets.tap(
      { name: "CompileDungeons", stage: Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL },
      () => {
        const readAdventure = (file) => {
          const path = join(__dirname, "../adventures/short-pay", file + ".json")
          compilation.fileDependencies.add(path)
          return JSON.parse(readFileSync(path, "utf8"))
        }
        // Reload the checked-in export and bindings on each dev-server rebuild.
        const original = compileOriginal(readAdventure("dungeon"), readAdventure("quest.xstate"), readAdventure("bindings"))
        const name = dungeonDirectory + "/short-pay"
        compilation.emitAsset(name + ".json", new sources.RawSource(JSON.stringify(original.dungeon)))
        compilation.emitAsset(name + ".svg", new sources.RawSource(original.svg))

        const directory = join(__dirname, "../static/dungeons")
        compilation.contextDependencies.add(directory)
        for (const { file } of bundledDungeons()) {
          const read = (suffix) => readFileSync(join(directory, file + suffix), "utf8")
          try {
            const { dungeon, svg } = compileDungeon(JSON.parse(read(".json")), read(".svg"))
            const base = dungeonDirectory + "/" + file
            compilation.emitAsset(base + ".json", new sources.RawSource(JSON.stringify(dungeon)))
            compilation.emitAsset(base + ".svg", new sources.RawSource(svg))
          } catch (error) {
            throw new Error(`Could not compile ${file}: ${error.message}`, { cause: error })
          }
        }
      }
    )
  })
}
