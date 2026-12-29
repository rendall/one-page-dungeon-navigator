// Run after webpack so Workbox doesn't precache every share image and page.
const { readFileSync, mkdirSync, writeFileSync } = require("node:fs")
const { join } = require("node:path")
const { DomUtils, parseDocument } = require("htmlparser2")
const entranceMap = require("./entrance-map.cjs")
const { metadata } = require("../netlify/lib/gallery.cjs")
const bundledDungeons = require("./bundled-dungeons.cjs")
const { formatDungeonText } = require("../lib/dungeonText.ts")

const { dungeonDirectory } = require("../lib/compiledDungeon.ts")
const dist = join(__dirname, "../dist")
const previews = join(dist, "previews")

function rewriteRules(catalog) {
  // Netlify matches a seed-only rule even when extra parameters are present.
  // Handle matching tags (including an empty value), then other variants first.
  const tagged = []
  const bare = []
  for (const { seed, tags } of catalog) {
    if (!/^[\w,-]*$/.test(tags)) throw new Error(`Invalid Netlify query value for seed ${seed}`)
    const target = `/previews/${seed}.html 200!`
    // findDungeon also accepts leading zeroes on seeds up to ten digits.
    for (let id = String(seed); id.length <= 10; id = "0" + id) {
      if (tags) tagged.push(`/ seed=${id} tags=${tags} ${target}`)
      tagged.push(`/ seed=${id} tags= ${target}`)
      bare.push(`/ seed=${id} ${target}`)
    }
  }
  return [...tagged, "/ seed=:seed tags=:tags /index.html 200!", ...bare, ""].join("\n")
}

async function buildPreviews() {
  const catalog = bundledDungeons()
  const gallery = {}
  mkdirSync(previews, { recursive: true })
  const html = readFileSync(join(dist, "index.html"), "utf8")
  const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true })
  const avatar = DomUtils.getInnerHTML(DomUtils.getElementById("avatar-icon", doc.children), { xmlMode: true })
  const [head] = DomUtils.getElementsByTagName("head", doc.children)
  const [titleTag] = DomUtils.getElementsByTagName("title", head.children)
  const meta = Object.fromEntries(
    DomUtils.getElementsByTagName("meta", head.children).map(({ attribs }) => [
      attribs.property || attribs.name,
      attribs,
    ])
  )
  const home = meta["og:url"].content

  for (const { seed, file, tags, title } of catalog) {
    const game = JSON.parse(readFileSync(join(dist, dungeonDirectory, file + ".json"), "utf8"))
    gallery[seed] = { tags, ...metadata(game) }
    const base = join(__dirname, "../static/dungeons", file)
    const { story, rects } = JSON.parse(readFileSync(base + ".json", "utf8"))
    await entranceMap(readFileSync(base + ".svg", "utf8"), rects, avatar).toFile(join(previews, seed + ".png"))

    const description = formatDungeonText(story)
      .trim()
      .split(/(?<=[.!?])\s+/, 2)
      .join(" ")
    const image = new URL(`/previews/${seed}.png`, home)
    const url = new URL(home)
    url.searchParams.set("seed", seed)
    if (tags) url.searchParams.set("tags", tags)
    titleTag.children[0].data = title + " · One Page Dungeon Explorer"
    meta["og:url"].content = url.href
    for (const prefix of ["og", "twitter"]) {
      meta[prefix + ":title"].content = title
      meta[prefix + ":description"].content = description
      meta[prefix + ":image"].content = image.href
      meta[prefix + ":image:alt"].content = `The entrance to ${title}, marked with a helmet`
    }

    // Serialize only the head to escape metadata and preserve the original game markup.
    const page = html.slice(0, head.startIndex) + DomUtils.getOuterHTML(head) + html.slice(head.endIndex + 1)
    writeFileSync(join(previews, seed + ".html"), page)
  }
  // Keep the boss index out of the public directory and the browser bundle.
  writeFileSync(join(__dirname, "../netlify/gallery.json"), JSON.stringify(gallery))
  writeFileSync(join(dist, "_redirects"), rewriteRules(catalog))
  console.log(`Built link previews for ${catalog.length} bundled dungeons.`)
}

buildPreviews()
