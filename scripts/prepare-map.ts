import { DomUtils, parseDocument } from "htmlparser2"
import type { MapGeometry } from "../lib/compiledDungeon"
import type { Dungeon } from "../lib/dungeon"

// Keep Watabou's path IDs and the same vertex averaging used by the avatar.
// The first two paths in the floor group are drawing helpers.
function center(path: string): [number, number] {
  const vertices = Array.from(new Set(path.split(/\s+/).filter((point) => point.includes(","))))
  let x = 0,
    y = 0
  for (const point of vertices) {
    const [left, top] = point.split(",")
    x += parseInt(left, 10)
    y += parseInt(top, 10)
  }
  if (!vertices.length || !Number.isFinite(x + y)) throw new Error("Invalid room outline")
  return [x / vertices.length, y / vertices.length]
}

export function prepareMap(raw: string, dungeon: Dungeon): { svg: string; map: MapGeometry } {
  const document = parseDocument(raw, { xmlMode: true })
  const svg = DomUtils.findOne((e) => e.name === "svg", document.children)
  const layer = svg && DomUtils.findOne((e) => e.name === "g" && !!e.attribs.transform, svg.children)
  const floor = layer && DomUtils.findAll((e) => e.name === "g" && e.parent === layer, layer.children)[1]
  if (!floor || DomUtils.findOne((e) => e.name === "text", layer.children)) throw new Error("Missing dungeon layer")
  const outlines = DomUtils.findAll((e) => e.name === "path", floor.children).slice(2)
  if (dungeon.rects.some(({ id }) => !outlines[id]?.attribs.d)) throw new Error("Map and dungeon paths disagree")

  // Measure before removing the print layout, just as the browser did.
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const path of DomUtils.findAll((e) => e.name === "path", svg.children)) {
    for (const point of path.attribs.d?.match(/[-.\d]+,[-.\d]+/g) ?? []) {
      const [x, y] = point.split(",").map(Number)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (![left, top, right, bottom].every(Number.isFinite) || right <= left || bottom <= top)
    throw new Error("Invalid dungeon bounds")
  const centers: MapGeometry["centers"] = {}
  for (const { id } of dungeon.rooms) centers[id] = center(outlines[id].attribs.d)

  // The printable title, notes and legend are siblings of this group.
  // Keep clip paths and shading. External SVGs still require DOMPurify before display.
  delete layer.attribs.transform
  for (const element of DomUtils.findAll((e) => !!e.attribs.transform, layer.children)) delete element.attribs.transform
  const content = DomUtils.getOuterHTML(layer, { xmlMode: true })
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round" fill-rule="evenodd">${content}</svg>`,
    map: { bounds: [left, top, right - left, bottom - top], centers },
  }
}
