const { DomUtils, parseDocument } = require("htmlparser2")
const sharp = require("sharp")

// Watabou draws the rooms in 30-unit squares. Keep the entrance in the middle
// third of the frame, looking a little further into the dungeon on edge starts.
function entranceMap(svg, rects, avatar, external = false) {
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
  if (external) {
    // Limit live exports to shapes and local clip paths before rasterization.
    for (const element of DomUtils.findAll(() => true, map.children)) {
      if (!/^(g|clipPath|path|circle|ellipse|line|polygon|polyline|rect)$/.test(element.name))
        throw new Error("Unsupported map element")
      for (const [key, value] of Object.entries(element.attribs)) {
        const keep =
          key === "style"
            ? value === "mix-blend-mode: multiply"
            : key === "clip-path"
            ? /^url\(#instance\d+\)$/.test(value)
            : key === "id"
            ? /^instance\d+$/.test(value)
            : /^(d|x|y|cx|cy|r|rx|ry|x1|x2|y1|y2|points|width|height|transform|fill(-rule|-opacity)?|stroke(-width|-opacity|-linejoin|-linecap)?|opacity)$/.test(
                key
              ) && !/url|[<>"&\\]/i.test(value)
        if (!keep) delete element.attribs[key]
      }
    }
  }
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

module.exports = entranceMap
