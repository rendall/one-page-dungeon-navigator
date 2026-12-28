const { createHandler, generatePlanned } = require("./dungeon")
const { compileDungeon } = require("../../scripts/compile-dungeon")

// A separate URL and handler isolate both the CDN and warm response caches.
exports.handler = createHandler(async (seed, tags) => {
  const { dungeon, svg } = await generatePlanned(seed, tags)
  return compileDungeon({ ...dungeon, tags }, svg)
})
