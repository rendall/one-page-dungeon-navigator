const { readFileSync } = require("node:fs")
const { readFile } = require("node:fs/promises")
const { DomUtils, parseDocument } = require("htmlparser2")
const { formatDungeonText } = require("../../lib/dungeonText.ts")

// Use the very same icons as the game, including the helmet in the map.
let icons
function artwork() {
  if (!icons) {
    const doc = parseDocument(readFileSync("src/index.html", "utf8"))
    function svg(id) {
      const holder = DomUtils.getElementById(id, doc.children)
      return holder.name === "svg" ? holder : DomUtils.getElementsByTagName("svg", holder.children)[0]
    }
    const icon = (id) => DomUtils.getInnerHTML(svg(id), { xmlMode: true })
    icons = {
      helmet: icon("avatar-icon"),
      treasure: icon("victory-graphic"),
      skull: icon("defeat-graphic"),
      compass: DomUtils.getOuterHTML(svg("expedition")),
    }
  }
  return icons
}

function metadata({ title, manifest }) {
  const boss = manifest.agents.find((a) => a.class === "boss")
  return { title: formatDungeonText(title), boss: boss && formatDungeonText(boss.name) }
}

function store() {
  const { getStore } = require("@netlify/blobs")
  return getStore({
    name: process.env.DUNGEON_PREVIEW_STORE || "dungeon-entrances-v1",
    fetch: (url, opts) => fetch(url, { ...opts, signal: AbortSignal.timeout(1600) }),
  })
}

function key(seed, tags) {
  return seed + "/" + (Buffer.from(tags).toString("base64url") || "default")
}

async function saveEntrance(event, seed, tags, game, svg, rects, open = store) {
  try {
    if (event.blobs) require("@netlify/blobs").connectLambda(event)
    const target = open()
    const entranceMap = require("../../scripts/entrance-map.cjs")
    const png = await entranceMap(svg, rects, artwork().helmet, true).toBuffer()
    await target.set(key(seed, tags), new Blob([png], { type: "image/png" }), { metadata: metadata(game) })
  } catch {
    // Webpack and test runs have no Blobs credentials. Never block a game on a missing preview.
    if (event.blobs) console.warn("Could not save dungeon entrance", seed)
  }
}

let gallery
async function lookup({ seed, tags }, image, open = store) {
  // A development checkout can serve playable links before its first preview build.
  gallery ??= await readFile("netlify/gallery.json", "utf8").then(JSON.parse, () => ({}))
  const local = gallery[seed]
  if (local?.tags === tags) {
    const png = image ? await readFile("dist/previews/" + seed + ".png").catch(() => null) : null
    return { ...local, png }
  }
  try {
    const target = open()
    const id = key(seed, tags)
    const record = image ? await target.getWithMetadata(id, { type: "arrayBuffer" }) : await target.getMetadata(id)
    return { ...record?.metadata, png: record?.data && Buffer.from(record.data) }
  } catch {
    return {}
  }
}

module.exports = { metadata, artwork, saveEntrance, lookup }
