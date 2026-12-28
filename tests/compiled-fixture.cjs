require("ts-node").register({ transpileOnly: true, preferTsExts: true })

// Browser fixtures stand in for the versioned API without changing their gear.
const { dungeonEndpoint, dungeonDirectory } = require("../lib/compiledDungeon")
const { compileDungeon } = require("../scripts/compile-dungeon")
module.exports = { compileDungeon, dungeonDirectory, dungeonEndpoint }
