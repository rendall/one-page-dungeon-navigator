import DOMPurify from "dompurify"

// Watabou's red paths define clipping regions. Stripping their clipPath
// wrappers paints those paths over the map. Only allow local Watabou clips.
const mapPurifier = DOMPurify()
mapPurifier.addHook("uponSanitizeAttribute", (node, attr) => {
  if (attr.attrName === "id") {
    attr.keepAttr = node.localName === "clipPath" && /^instance\d+$/.test(attr.attrValue)
  }
  if (attr.attrName === "clip-path") {
    attr.keepAttr = node.localName === "g" && /^url\(#instance\d+\)$/.test(attr.attrValue)
  }
  // The clipped shading layer would otherwise cover the floor and its grid.
  if (attr.attrName === "style") {
    attr.keepAttr = node.localName === "g" && attr.attrValue === "mix-blend-mode: multiply"
  }
})

export function sanitizeMap(svg: string) {
  return mapPurifier.sanitize(svg, {
    ALLOWED_TAGS: ["svg", "g", "clipPath", "path", "rect", "circle", "ellipse", "line", "polygon", "polyline"],
    ALLOWED_ATTR: [
      "id",
      "clip-path",
      "style",
      "width",
      "height",
      "x",
      "y",
      "cx",
      "cy",
      "r",
      "rx",
      "ry",
      "x1",
      "x2",
      "y1",
      "y2",
      "points",
      "transform",
      "d",
      "fill",
      "fill-rule",
      "fill-opacity",
      "stroke",
      "stroke-width",
      "stroke-opacity",
      "stroke-linejoin",
      "stroke-linecap",
      "opacity",
    ],
  })
}
