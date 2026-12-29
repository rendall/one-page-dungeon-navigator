const sharp = require("sharp")
const opentype = require("opentype.js")
const { artwork } = require("./gallery.cjs")

// Outline the game's fonts so rendering does not depend on the host font configuration.
const heading = opentype.loadSync("node_modules/@fontsource/grenze/files/grenze-latin-500-normal.woff")
const body = opentype.loadSync("node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff")
const themes = {
  "Complete conquest": ["#ffd285", "treasure", "Every corner explored."],
  Victory: ["#fff1cf", "treasure", "Victory is mine."],
  Defeat: ["#ffa194", "skull", "I fell here. Avenge me."],
  Escape: ["#bdd7ed", "helmet", "I made it out alive."],
  Invitation: ["#ffd285", "helmet", "Dare you enter?"],
}

function line(font, text, x, y, size, color, width = 620) {
  const scale = Math.min(1, width / font.getAdvanceWidth(text, size))
  return `<path fill="${color}" d="${font.getPath(text, x, y, size * scale).toPathData(1)}"/>`
}

function titleLines(title) {
  const words = title.split(/\s+/)
  if (heading.getAdvanceWidth(title, 100) <= 625 || words.length < 2) return [title]
  let best,
    narrowest = Infinity
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")]
    const width = Math.max(...pair.map((s) => heading.getAdvanceWidth(s, 1)))
    if (width < narrowest) {
      best = pair
      narrowest = width
    }
  }
  return best
}

function stats({ enemies, magic, secrets }, color) {
  const entries = [
    [enemies, enemies === 1 ? "enemy defeated" : "enemies defeated"],
    [magic, magic === 1 ? "magical find" : "magical finds"],
    [secrets, secrets === 1 ? "secret found" : "secrets found"],
  ]
  return entries
    .filter(([value]) => value)
    .map(([value, label], i) => {
      const x = 85 + 203 * i
      return line(heading, String(value), x, 490, 56, color, 185) + line(body, label, x, 524, 22, "#d1dfed", 190)
    })
    .join("")
}

module.exports = async function card({ title, boss, png }, result) {
  if (result.outcome === "Invitation" && png) return png
  const [color, icon, fallback] = themes[result.outcome]
  const icons = artwork()
  const message = result.boss && boss ? "I defeated " + boss + "." : fallback
  const lines = titleLines(title)
  const size = Math.min(
    lines.length === 1 ? 102 : 76,
    620 / Math.max(...lines.map((s) => heading.getAdvanceWidth(s, 1)))
  )
  const text = lines
    .map((s, i) => line(heading, s, 83, lines.length === 1 ? 280 : 279 + (i - 1) * size, size, "#fff1cf"))
    .join("")
  const scene = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630">
  <defs>
    <linearGradient id="veil"><stop offset=".44" stop-color="#0d1c30"/><stop offset=".55" stop-color="#0d1c30" stop-opacity=".94"/><stop offset=".73" stop-color="#0d1c30" stop-opacity="0"/></linearGradient>
    <linearGradient id="edge" x2="0" y2="1"><stop stop-color="#0d1c30" stop-opacity=".7"/><stop offset=".25" stop-color="#0d1c30" stop-opacity="0"/><stop offset=".7" stop-color="#0d1c30" stop-opacity="0"/><stop offset=".94" stop-color="#0d1c30"/></linearGradient>
    <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#90b6c8" stroke-opacity=".22"/></pattern>
  </defs>
  <rect width="100%" height="100%" fill="#0d1c30"/>
  <rect width="100%" height="100%" fill="url(#grid)"/>
  ${
    png
      ? `<image x="329" y="-25" width="1280" height="672" xlink:href="data:image/png;base64,${png.toString(
          "base64"
        )}"/>`
      : `<g transform="translate(795 212) scale(.38)">${icons.helmet}</g>`
  }
  <rect width="100%" height="100%" fill="url(#veil)"/>
  <rect width="100%" height="100%" fill="url(#edge)"/>
  <path d="M23 23H1177V607H23Z M19 19H1181V611H19Z M85 415H620" fill="none" stroke="${color}" stroke-opacity=".48"/>
  <path d="M23 16l7 7-7 7-7-7z M1177 16l7 7-7 7-7-7z M23 600l7 7-7 7-7-7z M1177 600l7 7-7 7-7-7z M85 410l5 5-5 5-5-5z" fill="${color}"/>
  <g transform="translate(76 69) scale(.136)" fill="${color}">${icons[icon]}</g>
  ${line(body, result.outcome.toUpperCase().split("").join(" "), 185, 115, 22, color)}
  ${text}
  ${line(body, message, 85, 354, 38, "#edf2fa")}
  ${stats(result, color)}
  ${line(heading, "Dungeon Explorer", 911, 569, 31, "#fff1cf", 235)}
  </svg>`
  return sharp(Buffer.from(scene)).png({ palette: true, effort: 2, dither: 0.4 }).toBuffer()
}
