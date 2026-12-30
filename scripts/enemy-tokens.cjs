const { readFileSync } = require("node:fs")
const { join } = require("node:path")
const { DomUtils, parseDocument } = require("htmlparser2")

// Hand-placed relative to the helmet in Watabou's map units. In the two
// narrow passages the sphinx sits beside the helmet, clear of the exits.
const upperHalls = [
  // Room, encounter, artwork, dx, dy, diameter
  [3, "a sphinx", "egyptian-sphinx", -31, 0, 22],
  [6, "a sphinx", "egyptian-sphinx", -31, 0, 22],
  [9, "a goblin", "goblin-head", 0, 43, 26],
  [12, "a goblin", "goblin-head", -2, -33, 22],
  [15, "a sphinx", "egyptian-sphinx", 0, -41, 26],
  [20, "a huge wyrm", "spiked-dragon-head", 0, -46, 30],
  [21, "the Golden God", "sun-priest", 0, -43, 32],
  [21, "a Golden Seraph", "angel-outfit", -23, 34, 26],
  [21, "a Golden Ophan", "barbed-sun", 36, 34, 26],
]

// Only local, credited art enters the bundled SVG. Keep the original white
// silhouette and give it a little space inside its circular frame.
function symbol(icon) {
  const raw = readFileSync(join(__dirname, "tokens", icon + ".svg"), "utf8")
  const doc = parseDocument(raw, { xmlMode: true })
  const path = DomUtils.findOne((e) => e.name === "path" && e.attribs.fill === "#fff", doc.children)
  if (!path) throw new Error("Missing token silhouette for " + icon)
  return `<symbol id="token-${icon}" viewBox="-52 -52 616 616" fill-rule="nonzero">${DomUtils.getOuterHTML(path, {
    xmlMode: true,
  })}</symbol>`
}

function withEnemyTokens(file, { svg, dungeon }) {
  if (file !== "upper_halls_of_the_golden_god") return svg

  const icons = new Set()
  const tokens = upperHalls.map(([room, name, icon, dx, dy, size]) => {
    const ids = dungeon.manifest.agents.filter((a) => a.isEnemy && a.room === room && a.name === name).map((a) => a.id)
    if (!ids.length) throw new Error(`Missing ${name} in room ${room}`)
    icons.add(icon)
    const [x, y] = dungeon.map.centers[room]
    const r = size / 2
    const disc = (offset) => `<circle cx="${offset}" cy="${offset}" r="${r}" fill="black" stroke="white"/>`
    return (
      `<g transform="translate(${x + dx} ${y + dy})" data-enemies="${ids.join(" ")}" data-count="0">` +
      (ids.length > 1 ? `<g class="stack">${disc(4)}${disc(2)}</g>` : "") +
      disc(0) +
      `<use href="#token-${icon}" x="${-r}" y="${-r}" width="${size}" height="${size}"/></g>`
    )
  })
  const defs = Array.from(icons, symbol).join("")
  const overlay = `<g id="enemy-tokens" aria-hidden="true" pointer-events="none">${tokens.join("")}</g>`
  return svg.replace("</svg>", () => `<defs>${defs}</defs>${overlay}</svg>`)
}

module.exports = { withEnemyTokens }
