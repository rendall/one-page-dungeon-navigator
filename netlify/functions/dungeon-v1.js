const { createHandler, generatePlanned } = require("./dungeon")
const { compileDungeon } = require("../../scripts/compile-dungeon")

// A separate URL and handler isolate both the CDN and warm response caches.
const { saveEntrance } = require("../lib/gallery.cjs")
exports.handler = createHandler(async (seed, tags, event) => {
  const { dungeon, svg } = await generatePlanned(seed, tags)
  const pair = compileDungeon({ ...dungeon, tags }, svg)
  await saveEntrance(event, seed, tags, pair.dungeon, svg, dungeon.rects)
  return pair
})
