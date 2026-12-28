// Run after webpack so Workbox doesn't precache every share image and page.
const { readFileSync, mkdirSync, writeFileSync } = require("node:fs")
const { join } = require("node:path")
const { DomUtils, parseDocument } = require("htmlparser2")
const sharp = require("sharp")
const bundledDungeons = require("./bundled-dungeons.cjs")
const { formatDungeonText } = require("../lib/dungeonText.ts")

const dist = join(__dirname, "../dist")
const previews = join(dist, "previews")

// Watabou draws the rooms in 30-unit squares. Keep the entrance in the middle
// third of the frame, looking a little further into the dungeon on edge starts.
function entranceMap(svg, rects, avatar) {
  const doc = parseDocument(svg, { xmlMode: true })
  const map = DomUtils.findOne((e) => e.name === "g" && e.attribs.transform, doc.children)
  if (!map || DomUtils.findOne((e) => e.name === "text", map.children)) {
    throw new Error("Expected an unlabelled Watabou map layer")
  }

  const { x, y, w, h } = rects[0]
  const cx = x + w / 2
  const cy = y + h / 2
  const dx = rects.reduce((sum, r) => sum + r.x + r.w / 2 - cx, 0) / rects.length
  const dy = rects.reduce((sum, r) => sum + r.y + r.h / 2 - cy, 0) / rects.length
  const left = cx * 30 + Math.max(-90, Math.min(90, dx * 10)) - 300
  const top = cy * 30 + Math.max(-50, Math.min(50, dy * 10)) - 157.5

  // Only the map group's contents are in dungeon coordinates. Its transform,
  // the title, notes and legend belong to the printable page.
  const paths = DomUtils.getInnerHTML(map, { xmlMode: true }).replaceAll('stroke-width="NaN"', "")
  const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"
      viewBox="${left} ${top} 600 315" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
        <path d="M30 0H0V30" stroke="#90b6c8" stroke-opacity=".16"/>
      </pattern>
      <radialGradient id="fog" r="68%">
        <stop offset=".22" stop-color="#0d1c30" stop-opacity="0"/>
        <stop offset=".7" stop-color="#0d1c30" stop-opacity=".35"/>
        <stop offset="1" stop-color="#0d1c30" stop-opacity=".95"/>
      </radialGradient>
    </defs>
    <rect x="${left}" y="${top}" width="600" height="315" fill="url(#grid)"/>
    ${paths}
    <rect x="${left}" y="${top}" width="600" height="315" fill="url(#fog)"/>
    <g transform="translate(${cx * 30} ${cy * 30})">
      <circle r="25" fill="#16293f" stroke="#fdcd79" stroke-width="2"/>
      <g transform="scale(.065) translate(-350 -270)">${avatar}</g>
    </g>
  </svg>`
  return sharp(Buffer.from(scene)).flatten({ background: "#0d1c30" }).png({ palette: true, effort: 2, dither: 0.4 })
}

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
  writeFileSync(join(dist, "_redirects"), rewriteRules(catalog))
  console.log(`Built link previews for ${catalog.length} bundled dungeons.`)
}

buildPreviews()
