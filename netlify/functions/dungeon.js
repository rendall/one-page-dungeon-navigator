const { readFile, stat } = require("node:fs/promises")
const { planLiveBalance } = require("../../scripts/balance/tune")
const { chromium } = require("playwright-core")

const generator = "https://watabou.github.io/one-page-dungeon/"
const cdnMaxAgeSeconds = 90 * 24 * 60 * 60

async function readExport(download, limit) {
  const file = await download.path()
  if (!file || (await stat(file)).size > limit) throw new Error("Missing or oversized dungeon export")
  return readFile(file, "utf8")
}

async function generate(seed, tags) {
  const url = new URL(generator)
  url.searchParams.set("seed", seed)
  if (tags) url.searchParams.set("tags", tags)
  url.searchParams.set("export", "svg")

  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
    timeout: 8000,
    args: ["--no-zygote", "--use-gl=angle", "--use-angle=swiftshader"],
  })
  try {
    const proxy = process.env.HTTPS_PROXY
    const context = await browser.newContext({
      acceptDownloads: true,
      serviceWorkers: "block",
      proxy: proxy ? { server: proxy } : undefined,
    })
    // Only fetch the generator's own resources, without following redirects.
    await context.route("**/*", async (route) => {
      const request = route.request()
      if (request.method() !== "GET" || !request.url().startsWith(generator)) return route.abort()
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 10000 })
        if (!response.ok()) return route.abort()
        await route.fulfill({ response })
      } catch {
        await route.abort()
      }
    })

    const page = await context.newPage()
    page.setDefaultTimeout(22000)
    const [map] = await Promise.all([page.waitForEvent("download"), page.goto(url.href)])
    // Export JSON from the same page using Watabou's keyboard shortcut.
    const [data] = await Promise.all([page.waitForEvent("download", { timeout: 3000 }), page.keyboard.press("j")])
    const filename = map.suggestedFilename()
    if (!filename.endsWith(".svg") || data.suggestedFilename() !== filename.slice(0, -4) + ".json") {
      throw new Error("Mismatched dungeon exports")
    }

    const svg = await readExport(map, 4000000)
    const dungeon = JSON.parse(await readExport(data, 500000))
    if (
      !svg.includes("<svg") ||
      typeof dungeon.title !== "string" ||
      !dungeon.title ||
      typeof dungeon.story !== "string" ||
      !["rects", "doors", "notes", "columns", "water"].every((key) => Array.isArray(dungeon[key])) ||
      !dungeon.rects.length ||
      JSON.stringify(dungeon).includes("<")
    )
      throw new Error("Unsupported dungeon export")

    return { dungeon: { ...dungeon, seed: Number(seed) }, svg }
  } finally {
    await browser.close()
  }
}

function respond(statusCode, body) {
  const headers = {
    "Content-Type": "application/json",
    "Netlify-Vary": "query=seed|tags",
    "Cache-Control": statusCode === 200 ? "public, max-age=300" : "no-store",
  }
  if (statusCode === 200) headers["Netlify-CDN-Cache-Control"] = "public, durable, s-maxage=" + cdnMaxAgeSeconds
  return { statusCode, headers, body: JSON.stringify(body) }
}

function createHandler(exportDungeon) {
  let pending
  let cached
  return async (event) => {
    const { httpMethod, queryStringParameters } = event
    if (httpMethod !== "GET") return respond(405, { error: "Use GET." })
    const { seed, tags = "" } = queryStringParameters || {}
    if (typeof seed !== "string" || !/^\d{1,10}$/.test(seed) || Number(seed) < 1 || Number(seed) > 2147483646) {
      return respond(400, { error: "Invalid dungeon seed." })
    }
    if (typeof tags !== "string" || tags.length > 200 || (tags && !/^[\w -]+(,[\w -]+)*$/.test(tags))) {
      return respond(400, { error: "Invalid dungeon tags." })
    }

    const key = seed + ":" + tags
    if (cached?.key === key && cached.expires > Date.now()) return cached.response
    if (pending) {
      return pending.key === key ? pending.result : respond(503, { error: "Generator busy. Please try again." })
    }

    const result = exportDungeon(seed, tags, event)
      .then((pair) => {
        const response = respond(200, pair)
        if (Buffer.byteLength(response.body) > 5500000) throw new Error("Oversized response")
        cached = { key, response, expires: Date.now() + 300000 }
        return response
      })
      .catch((error) => {
        console.error("Dungeon export failed", error.message)
        return respond(502, { error: "Could not generate this dungeon." })
      })
      .finally(() => {
        pending = undefined
      })
    pending = { key, result }
    return result
  }
}

exports.createHandler = createHandler
async function generatePlanned(seed, tags) {
  const pair = await generate(seed, tags)
  // Chromium is closed by now. Cache the plan with this exact export.
  pair.dungeon.balance = planLiveBalance(pair.dungeon)
  return pair
}

// Keep the original API available to older pages during the cache transition.
exports.generatePlanned = generatePlanned
exports.handler = createHandler(generatePlanned)
