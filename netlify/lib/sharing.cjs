const { outcomes, sharePath, invitation } = require("../../lib/share.ts")
const { dungeonUrl } = require("../../src/dungeonLinks.ts")
const { lookup } = require("./gallery.cjs")

function decode(path) {
  const match = /^\/(share|card)\/v1\/([1-9]\d{0,9})\/([A-Za-z0-9_-]{10,276})(\.png)?$/.exec(path)
  if (!match) return
  const [, kind, seed, token, suffix] = match
  const image = kind === "card"
  if (image !== !!suffix || Number(seed) > 2147483646) return
  const data = Buffer.from(token, "base64url")
  const tags = data.toString("latin1", 7)
  const outcome = outcomes[data[0] & ~8]
  const boss = !!(data[0] & 8)
  const enemies = data.readUInt16BE(1),
    magic = data.readUInt16BE(3),
    secrets = data.readUInt16BE(5)
  if (
    !outcome ||
    (tags && !/^[\w -]+(,[\w -]+)*$/.test(tags)) ||
    (secrets && outcome !== "Complete conquest") ||
    (boss && (!enemies || !["Victory", "Complete conquest"].includes(outcome))) ||
    (outcome === "Invitation" && (magic || enemies))
  )
    return
  const source = { seed, tags }
  const result = { outcome, boss, enemies, magic, secrets }
  const page = sharePath(source, result)
  if (page.split("/").pop() !== token) return
  return { image, source, result, page }
}

const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

function preview(origin, { source, result, page }, info) {
  const url = escape(origin + page)
  const card = escape(origin + page.replace("/share/", "/card/") + ".png")
  const title = escape(result.outcome === "Invitation" ? info.title : result.outcome + " · " + info.title)
  const description = escape(invitation(info.title, result.outcome, result.boss && info.boss))
  const target = escape("/" + dungeonUrl(origin, source).search)
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><link rel="canonical" href="${url}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Dungeon Explorer">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${card}">
<meta property="og:image:alt" content="${title}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${card}">
<meta name="twitter:image:alt" content="${title}">
</head><body><a id="open" href="${target}">Enter ${escape(info.title)}</a>
<script>location.replace(document.getElementById('open').href)</script></body></html>`
}

async function respond(request, find = lookup) {
  const { origin, pathname } = new URL(request.url)
  const route = decode(pathname)
  if (!route || !["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } })
  const { image, source, result } = route
  const info = await find(source, image)
  const fallback = !info.title || (image && !info.png)
  info.title ||= "the dungeon"
  const headers = {
    "Content-Type": image ? "image/png" : "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=60",
    "Netlify-CDN-Cache-Control": "public, durable, s-maxage=" + (fallback ? 60 : image ? 31536000 : 3600),
  }
  if (request.method === "HEAD") return new Response(null, { headers })
  const body = image ? await require("./card.cjs")(info, result) : preview(origin, route, info)
  return new Response(body, { headers })
}
module.exports = { decode, respond }
