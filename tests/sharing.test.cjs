const assert = require("node:assert/strict")
const test = require("node:test")
const fs = require("node:fs")
const { chromium } = require("playwright-core")
const sharp = require("sharp")
const { parseDocument, DomUtils } = require("htmlparser2")
const { compileDungeon } = require("./compiled-fixture.cjs")
const { sharePath, accomplishments } = require("../lib/share.ts")
const { decode, respond } = require("../netlify/lib/sharing.cjs")
const { lookup, saveEntrance } = require("../netlify/lib/gallery.cjs")

const origin = "http://localhost"
const house = { seed: "1632393232", tags: "secret,square,compact" }
const win = {
  endResult: "victory",
  boss: "the Blood Lady",
  enemiesDefeated: ["the Blood Lady"],
  magicalFinds: ["a glowing staff"],
}
const request = (path, method = "GET") => new Request(origin + path, { method })
function tags(html) {
  return DomUtils.getElementsByTagName("meta", parseDocument(html).children).map((e) => e.attribs)
}

test("all endings and invitations round-trip independently of the preview store", async () => {
  for (const [ending, result] of [
    ["Invitation", undefined],
    ["Victory", win],
    ["Complete conquest", { ...win, completion: { rooms: 6, secrets: 1 } }],
    ["Defeat", { ...win, endResult: "defeat", defeatedBy: ["a troll", "a rat"] }],
    ["Escape", { ...win, endResult: "escape" }],
  ]) {
    const data = accomplishments(result)
    assert.equal(data.outcome, ending)
    assert.equal(data.secrets, ending === "Complete conquest" ? 1 : 0)
    const path = sharePath(house, data)
    assert.deepEqual(decode(path), { image: false, page: path, source: house, result: data })
    const response = await respond(request(path))
    const html = await response.text()
    assert.equal(response.status, 200)
    assert.match(html, /Duskstar House/)
    assert.equal(html.includes("Blood Lady"), ending === "Victory")
    assert.doesNotMatch(html, /troll|rat\b|\d+ out of/)
    const meta = tags(html)
    const images = meta.filter((m) => m.property === "og:image")
    assert.equal(images.length, 1)
    assert.equal(images[0].content, meta.find((m) => m.name === "twitter:image").content)
    const url = images[0].content
    const png = await respond(new Request(url))
    assert.equal(png.headers.get("Content-Type"), "image/png")
    assert.match(png.headers.get("Netlify-CDN-Cache-Control"), /31536000/)
    const { width, height } = await sharp(Buffer.from(await png.arrayBuffer())).metadata()
    assert.deepEqual([width, height], [1200, 630])
    assert.equal((await respond(request(path, "HEAD"))).body, null)
  }
})

test("bad versions, variants, counts and flags never reach storage", async () => {
  const token = (bytes) => Buffer.from(bytes).toString("base64url")
  for (const path of [
    "/share/v2/1/AAAAAAAAAA",
    "/share/v1/0/AAAAAAAAAA",
    "/card/v1/1/AAAAAAAAAA",
    "/share/v1/1/AAAA",
    "/share/v1/1/" + token([9, 0, 0, 0, 0, 0, 0]),
    "/share/v1/1/" + token([3, 0, 1, 0, 0, 0, 2]),
    sharePath({ seed: house.seed, tags: "<bad>" }, accomplishments()),
    sharePath({ seed: "2", tags: "t".repeat(201) }, accomplishments()),
  ]) {
    assert.equal((await respond(request(path), () => assert.fail())).status, 404)
  }
})

test("generated variants use separate entrances and remain playable if Blobs is unavailable", async () => {
  const source = { ...house, tags: "wet,secret,multi-level" }
  const raw = { ...require("../static/dungeons/duskstar_house.json"), tags: source.tags }
  const svg = fs.readFileSync("static/dungeons/duskstar_house.svg", "utf8")
  const { dungeon } = compileDungeon(raw, svg)
  const data = new Map()
  const open = () => ({
    set: async (id, blob, { metadata }) => data.set(id, { data: await blob.arrayBuffer(), metadata }),
    getWithMetadata: (id) => data.get(id),
    getMetadata: (id) => data.get(id),
  })
  await saveEntrance({}, source.seed, source.tags, dungeon, svg, raw.rects, open)
  assert.equal(data.size, 1)
  assert.ok((await lookup(source, true, open)).png.length)
  assert.equal((await lookup({ ...source, tags: "wet" }, true, open)).title, undefined)
  const fail = () => {
    throw new Error("offline")
  }
  await saveEntrance({}, source.seed, source.tags, dungeon, svg, raw.rects, fail)
  const path = sharePath(source, accomplishments(win))
  const missing = (params, image) => lookup(params, image, fail)
  const page = await respond(request(path), missing)
  const html = await page.text()
  assert.match(html, /seed=1632393232&amp;tags=wet%2Csecret%2Cmulti-level/)
  assert.doesNotMatch(html, /Duskstar|Blood Lady/)
  const png = await respond(new Request(tags(html).find((m) => m.property === "og:image").content), missing)
  assert.equal((await sharp(Buffer.from(await png.arrayBuffer())).metadata()).width, 1200)
})

test("touch share, cancellation, desktop copy, manual selection and following a challenge", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 720 },
    serviceWorkers: "block",
  })
  page.setDefaultTimeout(5000)
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname.startsWith("/share/"))
      return route.fulfill({ contentType: "text/html", body: await (await respond(new Request(url))).text() })
    return route.fulfill({ path: "dist" + (url.pathname === "/" ? "/index.html" : url.pathname) })
  })
  await page.addInitScript(() => {
    window.sent = []
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data) => {
        if (window.cancelShare) throw new DOMException("cancel", "AbortError")
        window.sent.push(data)
      },
    })
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.copy = text
        },
      },
    })
  })
  await page.goto(origin + "/?seed=" + house.seed + "&tracking=private")
  await page.waitForSelector("#avatar")
  await page.tap("#share-dungeon")
  const invite = await page.evaluate(() => window.sent[0])
  assert.equal(invite.url, origin + "/?seed=1632393232&tags=secret%2Csquare%2Ccompact")
  assert.match(invite.text, /Duskstar House/)
  await page.evaluate(() => (window.cancelShare = true))
  await page.tap("#share-dungeon")
  assert.equal(await page.evaluate(() => window.copy), undefined)
  await page.evaluate(() => delete navigator.share)
  await page.click("#share-dungeon")
  assert.match(await page.evaluate(() => window.copy), /Duskstar House\?\nhttp:/)
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }))
  await page.click("#share-dungeon")
  assert.equal(await page.locator("#share-text").inputValue(), await page.evaluate(() => window.copy))
  await page.keyboard.press("Escape")
  await page.locator("#copy-share").waitFor({ state: "hidden" })
  await page.keyboard.press("x")
  await page.keyboard.press("q")
  await page.click("#share-result")
  assert.match(await page.locator("#share-text").inputValue(), /escaped Duskstar House.*\n.*\/share\/v1\//)
  await page.goto(origin + sharePath(house, accomplishments(win)))
  await page.waitForSelector("#avatar")
  assert.equal(page.url(), invite.url)
  await page.goBack()
  await page.waitForSelector("#avatar")
  assert.match(page.url(), /tracking=private/)
})
