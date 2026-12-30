const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const test = require("node:test")
const { chromium } = require("playwright-core")
const { dungeonDirectory } = require("./compiled-fixture.cjs")
const catalog = require("../scripts/bundled-dungeons.cjs")()
const file = "upper_halls_of_the_golden_god"
const seed = 2144505318

test("only the bundled Upper Halls map carries the six silhouettes and all its enemy groups", () => {
  for (const entry of catalog) {
    const base = "dist/" + dungeonDirectory + "/" + entry.file
    const svg = readFileSync(base + ".svg", "utf8")
    if (entry.file !== file) {
      assert.doesNotMatch(svg, /enemy-tokens|data-enemies|id="token-/)
      continue
    }
    const { manifest } = JSON.parse(readFileSync(base + ".json", "utf8"))
    const ids = [...svg.matchAll(/data-enemies="([\d ]+)"/g)].flatMap(([, group]) => group.split(" ").map(Number))
    assert.deepEqual(
      ids.sort(),
      manifest.agents
        .filter((a) => a.isEnemy)
        .map((a) => a.id)
        .sort()
    )
    assert.equal(svg.match(/<symbol id="token-/g).length, 6)
    assert.equal(svg.match(/href="#token-goblin-head"/g).length, 2)
  }
  assert.doesNotMatch(readFileSync("dist/main.js", "utf8"), /goblin-head|sun-priest|barbed-sun/)
})

test("tokens follow living targets through retreat, combat, and replay", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 375, height: 720 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
    reducedMotion: "reduce",
  })
  page.setDefaultTimeout(5000)
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== "http://localhost") return route.abort()
    return route.fulfill({ path: "dist" + url.pathname })
  })
  await page.goto("http://localhost/index.html?seed=" + seed)
  const tokens = page.locator("#enemy-tokens [data-enemies]:visible")
  const attacks = page.locator('.control[data-command^="attack "]')
  const go = async (keys) => {
    for (const key of keys) await page.keyboard.press(key)
  }
  async function check() {
    const counts = await tokens.evaluateAll((groups) =>
      groups.map((group) => {
        const discs = [...group.querySelectorAll("circle")].filter((c) => c.getBoundingClientRect().width)
        return [Number(group.dataset.count), discs.length]
      })
    )
    const targets = await attacks.evaluateAll((controls) =>
      controls.map((c) => Number(c.querySelector(".enemy-count")?.textContent.match(/\d+/)[0] || 1))
    )
    assert.deepEqual(counts.sort(), targets.map((n) => [n, Math.min(3, n)]).sort())
  }
  async function fight() {
    for (let turn = 0; turn < 50 && (await attacks.count()); turn++) {
      await check()
      await page.keyboard.press("v")
    }
    assert.equal(await attacks.count(), 0)
    await check()
  }

  await page.locator("#enemy-tokens").waitFor({ state: "attached" })
  await check()
  await go("sa")
  assert.equal(await tokens.count(), 1)
  await go("d")
  assert.equal(await tokens.count(), 0)
  await go("a")
  await check()
  await go("q")
  await page.locator("#try-again").tap()
  await page.locator("#game-summary").waitFor({ state: "hidden" })
  await page.locator(".control").first().waitFor()
  await check()

  // Retrieve the flail, then follow the actual map through the key room to the boss.
  await go("axwdxasdsa")
  for (const move of ["xs", "xs", "xa"]) {
    await fight()
    await go(move)
  }
  assert.equal(await tokens.getAttribute("data-count"), "9")
  await fight()
  await go("x".repeat(10) + "dwwdddd")
  await fight()
  await go("xdsdxds")
  await fight()
  await go("xa")
  assert.equal(await tokens.count(), 3)
  assert.equal(await tokens.locator("use").first().getAttribute("href"), "#token-sun-priest")
  await fight()
})
