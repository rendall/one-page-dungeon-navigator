const { compileDungeon, dungeonDirectory, dungeonEndpoint } = require("./compiled-fixture.cjs")
const assert = require("node:assert/strict")
const test = require("node:test")
const { chromium } = require("playwright-core")

// The boss carries the artifact. A sphinx has nothing and a thug carries gold.
const dungeon = {
  seed: 1,
  title: "Abbey of the Blood General",
  story: "Word is that a legendary flask Raia is hidden here.",
  version: "1.2.7",
  rects: [
    { x: 0, y: 0, w: 3, h: 3 },
    { x: 4, y: 0, w: 3, h: 3, ending: true },
    { x: 3, y: 1, w: 1, h: 1 },
  ],
  doors: [{ x: 3, y: 1, dir: { x: 1, y: 0 }, type: 0 }],
  notes: [
    {
      text: "A chest holds an eldritch flail, a glowing scimitar, a magic knife and some gold.",
      ref: "1",
      pos: { x: 1, y: 1 },
    },
  ],
  columns: [],
  water: [],
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg"><rect width="210" height="90"/>
  <g transform="translate(0 0)"><g></g><g>
    <path d="M 0,0"/><path d="M 0,0"/>
    <path d="M 0,0 L 90,0 L 90,90 L 0,90"/>
    <path d="M 120,0 L 210,0 L 210,90 L 120,90"/>
    <path d="M 90,30 L 120,30 L 120,60 L 90,60"/>
  </g></g></svg>`

test("finishing and replaying an expedition keeps incomplete results spoiler-free", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 390, height: 750 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  })
  page.setDefaultTimeout(5000)
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== "http://localhost") return route.abort()
    if (url.pathname === dungeonEndpoint) return route.fulfill({ json: compileDungeon(dungeon, svg) })
    return route.fulfill({ path: "dist" + url.pathname })
  })
  await page.goto("http://localhost/index.html?seed=1")
  const summary = page.locator("#game-summary")
  const finish = page.locator(".finish-expedition")
  const attack = page.locator('[data-command^="attack "]')
  const search = page.locator('[data-command="x"]')
  const scene = page.locator(".boss-death")
  const boss = compileDungeon(dungeon, svg).dungeon.manifest.agents.find((a) => a.class === "boss")
  async function defeatBoss() {
    await page.locator("#avatar").waitFor()
    await page.keyboard.press("x")
    await page.keyboard.press("ArrowRight")
    await attack.first().waitFor()
    assert.equal(await scene.count(), 0)
    for (let turn = 0; turn < 20 && (await attack.count()); turn++) await page.keyboard.press("v")
    assert.equal(await attack.count(), 0)
    assert.equal(await scene.count(), 1)
    assert.deepEqual(await scene.locator("p").allTextContents(), boss.death)
    assert.ok(
      await scene.evaluate((el) => {
        const bounds = el.getBoundingClientRect()
        const log = el.closest("#message-scroll").getBoundingClientRect()
        return bounds.top >= log.top - 1 && bounds.bottom <= log.bottom + 1
      })
    )
    assert.equal(await finish.count(), 0)
  }

  await defeatBoss()
  await search.tap()
  assert.equal(await scene.count(), 1)
  assert.equal(await page.locator(".turn").last().locator(".boss-death").count(), 0)
  assert.match(await page.locator(".turn").last().innerText(), /Raia, a legendary flask/)
  assert.equal(await finish.count(), 0)
  await search.tap()
  assert.equal(await finish.count(), 0)
  await search.tap()
  assert.equal(await finish.innerText(), "Finish your expedition")
  assert.equal(await page.locator(".conquest-message").count(), 1)
  await finish.tap()
  await summary.waitFor()
  const complete = await summary.innerText()
  assert.match(complete, /Raia, a legendary flask/)
  assert.match(complete, /All 2 rooms explored/)
  assert.doesNotMatch(complete, /more to discover|0 secrets/)
  assert.match(await page.innerText("#treasures-found"), /gold/)
  assert.match(await page.innerText("#magical-finds"), /glowing scimitar/)

  await page.click("#try-again")
  await defeatBoss()
  await page.keyboard.press("q")
  await summary.waitFor()
  const early = await summary.innerText()
  assert.match(early, /Victory in the Abbey/)
  assert.match(early, /There’s more to discover here\./)
  assert.doesNotMatch(early, /Raia|artifact|secret|rooms explored|Complete conquest|\d+\s*(?:\/|out of)\s*\d+/i)
  assert.equal(await page.textContent("#expedition-totals"), "")

  await page.click("#try-again")
  await defeatBoss()
  for (let i = 0; i < 3; i++) await page.keyboard.press("x")
  await finish.press("Enter")
  await summary.waitFor()
  assert.match(await summary.innerText(), /All 2 rooms explored/)
})

test("Akta's discovery leads the loot turn on a phone, even with a long inventory", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 360, height: 720 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  })
  page.setDefaultTimeout(5000)
  const path = `/${dungeonDirectory}/forsaken_abbey_of_the_undead_priest.json`
  const abbey = structuredClone(require("../dist" + path))
  const boss = abbey.manifest.agents.find((agent) => agent.class === "boss")
  abbey.manifest.agents = [{ ...boss, room: 0, statuses: ["dead"] }]
  abbey.manifest.player.inventory.push(...Array.from({ length: 30 }, (_, i) => `a ring of rank ${i}`))
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== "http://localhost") return route.abort()
    if (url.pathname === path) return route.fulfill({ json: abbey })
    return route.fulfill({ path: "dist" + url.pathname })
  })
  await page.goto("http://localhost/index.html?seed=" + abbey.seed)
  await page.locator("#avatar").waitFor()
  const discovery = page.locator(".artifact-discovery")
  assert.equal(await discovery.count(), 0)
  await page.locator('[data-command="x"]').tap()
  assert.deepEqual(await discovery.locator("p").allTextContents(), abbey.artifactDiscovery)
  assert.ok(
    await discovery.evaluate((element) => {
      const text = element.getBoundingClientRect()
      const log = element.closest("#message-scroll").getBoundingClientRect()
      return text.top >= log.top - 1 && text.bottom <= log.bottom + 1
    })
  )
  assert.match(await page.locator(".turn").last().innerText(), /Akta, a legendary relic \(\+1 attack\)/)
  await page.keyboard.press("i")
  assert.equal(await discovery.count(), 1)
})
