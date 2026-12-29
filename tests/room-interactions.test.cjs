const { compileDungeon, dungeonEndpoint } = require("./compiled-fixture.cjs")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const test = require("node:test")
const { chromium } = require("playwright-core")

test("a player can choose a specific interaction in a crowded room", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())

  // Serve a local seed response with three interactions at the entrance.
  const base = "tests/dungeons/abandoned_halls_of_the_white_king"
  const dungeon = JSON.parse(readFileSync(base + ".json", "utf8"))
  const svg = readFileSync(base + ".svg", "utf8")
  const notes = [
    "A smith, sleeping on the ground.",
    "A floor mirror, spawns an enchanted sword when looked in.",
    "A sign on the wall: BEWARE OF RATS",
    "A box holds a doll of health, a potion of vitality and a potion of mind reading.",
  ]
  dungeon.notes.unshift(...notes.map((text, i) => ({ text, ref: String(i + 40), pos: { x: 0, y: -1 } })))

  for (const isMobile of [false, true]) {
    await t.test(isMobile ? "touch" : "keyboard and mouse", async (t) => {
      const page = await browser.newPage({
        viewport: isMobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
        hasTouch: isMobile,
        isMobile,
        serviceWorkers: "block",
      })
      t.after(() => page.close())
      page.setDefaultTimeout(5000)
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== "http://localhost") return route.abort()
        if (url.pathname === dungeonEndpoint) return route.fulfill({ json: compileDungeon(dungeon, svg) })
        return route.fulfill({ path: "dist" + url.pathname })
      })
      await page.goto("http://localhost/index.html?seed=15")
      const actions = page.locator('[data-command^="use "]')
      await actions.first().waitFor()
      assert.deepEqual(await actions.allTextContents(), ["Wake the smith", "Look in the mirror", "Read the sign"])

      if (isMobile) await actions.nth(1).tap()
      else {
        await page.keyboard.press("Tab")
        await page.keyboard.press("Tab")
        await page.keyboard.press("Enter")
      }
      await page.getByText("When you look in the mirror").first().waitFor()
      assert.deepEqual(await actions.allTextContents(), ["Wake the smith", "Read the sign"])
      await actions.first().click()
      await page.getByText("The smith hones").first().waitFor()
      await page.keyboard.press("u")
      await page.getByText("You read the sign").first().waitFor()
      assert.equal(await actions.count(), 0)
      assert.match(await page.innerText("#message-scroll"), /a sharpened sword.*an enchanted sword/)

      const search = page.locator('[data-command="x"]')
      if (isMobile) await search.tap()
      else await page.keyboard.press("x")
      const items = page.getByText("Use an item (2)")
      await items.waitFor()
      assert.match(await page.innerText("#message-scroll"), /stitch in the doll.*Health 12\/12/)
      if (isMobile) await items.tap()
      else await items.press("Enter")
      const vitality = page.locator('[data-command="use potion vitality"]')
      assert.equal(await vitality.getAttribute("data-turn"), "5")
      if (isMobile) await vitality.tap()
      else await vitality.press("Enter")
      await page.getByText(/Your attack rises by one/).waitFor()
      assert.equal(await vitality.count(), 0)
      assert.equal(await page.locator('[data-command="use potion mind reading"]').getAttribute("data-turn"), "6")
    })
  }
})
