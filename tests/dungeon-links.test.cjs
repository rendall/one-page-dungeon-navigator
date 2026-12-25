const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const test = require("node:test")
const { chromium } = require("playwright-core")
const catalog = require("../scripts/bundled-dungeons.cjs")()
const home = "http://localhost/index.html"
const tagged = catalog.find((entry) => entry.tags)
const plain = catalog.find((entry) => !entry.tags)

async function checkDungeon(page, { title, seed, tags }) {
  await page.getByRole("heading", { name: title, exact: true }).waitFor()
  const url = new URL(page.url())
  assert.equal(url.searchParams.get("seed"), String(seed))
  assert.equal(url.searchParams.get("tags") ?? "", tags)
  assert.equal(await page.locator("#avatar").count(), 1)
}

async function checkMapLink(page, { seed, tags }) {
  const link = page.locator("#watabou-link")
  await link.waitFor()
  const url = new URL(await link.getAttribute("href"))
  assert.equal(url.origin + url.pathname, "https://watabou.github.io/one-page-dungeon/")
  assert.deepEqual(Object.fromEntries(url.searchParams), { seed: String(seed), ...(tags && { tags }) })
  assert.equal(await link.getAttribute("target"), "_blank")
}

test("dungeon links and browser history", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())

  async function visit(t, query, backend) {
    const page = await browser.newPage({ viewport: { width: 360, height: 640 }, serviceWorkers: "block" })
    t.after(() => page.close())
    page.setDefaultTimeout(5000)
    const requests = []
    const errors = []
    page.on("pageerror", (e) => errors.push(e.message))
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== "http://localhost") return route.abort()
      if (url.pathname === "/api/dungeon") {
        requests.push(Object.fromEntries(url.searchParams))
        return backend ? backend(route, requests.length) : route.abort()
      }
      return route.fulfill({ path: "dist" + url.pathname })
    })
    await page.goto(home + query)
    t.after(() => assert.deepEqual(errors, []))
    return { page, requests }
  }

  await t.test("random landing, selection, replay, Back and Forward use the local library", async (t) => {
    const { page, requests } = await visit(t, "?ref=friend#map")
    await page.locator("#avatar").waitFor()
    const first = catalog.find((item) => String(item.seed) === new URL(page.url()).searchParams.get("seed"))
    await checkDungeon(page, first)
    const length = await page.evaluate(() => history.length)
    await page.reload()
    await checkDungeon(page, first)
    await page.keyboard.press("q")
    const second = first === tagged ? plain : tagged
    await page.selectOption("#dungeon-select", second.file)
    await page.click("#start-button")
    await checkDungeon(page, second)
    assert.equal(new URL(page.url()).searchParams.get("ref"), "friend")
    assert.equal(new URL(page.url()).hash, "#map")
    assert.equal(await page.evaluate(() => history.length), length + 1)

    await page.keyboard.press("x")
    await page.keyboard.press("q")
    await checkMapLink(page, second)
    await page.click("#try-again")
    await checkDungeon(page, second)
    assert.equal(await page.evaluate(() => history.length), length + 1)
    await page.goBack()
    await checkDungeon(page, first)
    await page.goForward()
    await checkDungeon(page, second)
    await page.keyboard.press("x")
    assert.equal(await page.locator(".turn").count(), 2)
    await page.keyboard.press("q")
    await page.click("#try-random")
    await page.locator("#avatar").waitFor()
    assert.notEqual(new URL(page.url()).searchParams.get("seed"), String(second.seed))
    await page.goBack()
    await checkDungeon(page, second)
    assert.deepEqual(requests, [])
  })

  await t.test("a bare bundled seed restores the correct tags and opens its Watabou map", async (t) => {
    const { page, requests } = await visit(t, "?seed=" + tagged.seed)
    await checkDungeon(page, tagged)
    await page.keyboard.press("x")
    await page.keyboard.press("q")
    await checkMapLink(page, tagged)
    assert.deepEqual(requests, [])
  })

  await t.test("a tagged variant uses the backend and Forward cancels a pending history load", async (t) => {
    const variant = { seed: tagged.seed, tags: "small,wet", title: "Test dungeon" }
    const base = "dist/dungeons/" + tagged.file
    const dungeon = { ...JSON.parse(readFileSync(base + ".json", "utf8")), ...variant }
    const svg = readFileSync(base + ".svg", "utf8")
    const { page, requests } = await visit(t, `?seed=${variant.seed}&tags=small,wet`, (route, count) => {
      if (count === 1) return route.fulfill({ json: { dungeon, svg } })
      // Keep the second request in flight until the player navigates away.
    })
    await checkDungeon(page, variant)
    await page.keyboard.press("x")
    await page.keyboard.press("q")
    await checkMapLink(page, variant)
    await page.click("#game-summary-close-button")
    await page.selectOption("#dungeon-select", plain.file)
    await page.click("#start-button")
    await checkDungeon(page, plain)
    await page.goBack()
    await page.locator("#expedition").waitFor()
    await page.goForward()
    await checkDungeon(page, plain)
    assert.equal(await page.locator("#expedition").isVisible(), false)
    assert.deepEqual(requests, Array(2).fill({ seed: String(tagged.seed), tags: "small,wet" }))
  })

  await t.test("an unknown seed goes to the backend and can be canceled", async (t) => {
    const { page, requests } = await visit(t, "?seed=15", () => {})
    await page.click("#expedition-back")
    await page.locator("#menu").waitFor()
    assert.equal(page.url(), home)
    assert.deepEqual(requests, [{ seed: "15" }])
  })
})
