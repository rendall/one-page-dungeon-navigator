const assert = require("node:assert/strict")
const test = require("node:test")
const { chromium } = require("playwright-core")

// Check before clicking because Playwright can scroll offscreen buttons into view.
async function assertReachable(page, selector) {
  const reachable = await page.locator(selector).evaluate((element) => {
    const { left, top, right, bottom, width, height } = element.getBoundingClientRect()
    const hit = document.elementFromPoint(left + width / 2, top + height / 2)
    return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight && element.contains(hit)
  })
  assert.ok(reachable, selector + " should be visible and clickable")
}

test("dungeon selection and replay stay reachable on short screens", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())

  for (const [width, height, isMobile] of [
    [1280, 720, false],
    [320, 568, true],
    [667, 375, true],
  ]) {
    await t.test(width + "x" + height, async (t) => {
      const page = await browser.newPage({
        viewport: { width, height },
        isMobile,
        hasTouch: isMobile,
        serviceWorkers: "block",
      })
      t.after(() => page.close())
      page.setDefaultTimeout(5000)
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== "http://localhost") return route.abort()
        return route.fulfill({ path: "dist" + url.pathname })
      })
      await page.goto("http://localhost/index.html")
      assert.equal(await page.evaluate(() => innerWidth), width)
      await page.waitForSelector("#avatar")
      const panel = page.locator("#message-scroll")
      const keyboardGuide = panel.getByText("To search for secrets")
      const touchTip = panel.getByText("Tap the circle to recenter.")
      assert.equal(await keyboardGuide.isVisible(), !isMobile)
      assert.equal(await touchTip.isVisible(), isMobile)
      await page.keyboard.press("q")

      const list = page.locator("#dungeon-select")
      await list.press("End")
      assert.equal(await list.inputValue(), await list.locator("option").last().getAttribute("value"))
      await assertReachable(page, "#dungeon-select")
      await assertReachable(page, "#start-button")
      if (isMobile) await page.tap("#start-button")
      else await page.click("#start-button")
      await page.waitForSelector("#avatar")
      await assertReachable(page, "#map-container")
      await assertReachable(page, "#message-scroll")

      await page.keyboard.press("?")
      await panel.locator(".turn .instructions").waitFor()
      assert.ok(await keyboardGuide.last().isVisible())
      await page.keyboard.press("x")
      await page.keyboard.press("q")
      await page.waitForSelector("#game-summary")
      await page.locator("#treasures-found").evaluate((list) => {
        list.innerText = "Gold coin\n".repeat(100)
      })
      const results = page.locator(".game-summary-content")
      for (const atBottom of [false, true]) {
        if (atBottom) await results.evaluate((el) => (el.scrollTop = el.scrollHeight))
        assert.equal(await results.evaluate((el) => el.scrollTop > 0), atBottom)
        for (const selector of ["#game-summary-close-button", "#try-again", "#try-random"]) {
          await assertReachable(page, selector)
        }
      }
      await page.click("#try-again")
      await page.waitForSelector("#game:not(.hide) #avatar")
      assert.equal(await keyboardGuide.isVisible(), !isMobile)
      assert.equal(await touchTip.isVisible(), isMobile)
      await page.keyboard.press("x")
      await page.keyboard.press("q")
      await page.waitForSelector("#game-summary")
      assert.equal(await results.evaluate((el) => el.scrollTop), 0)
      await page.click("#game-summary-close-button")
      await assertReachable(page, "#start-button")
    })
  }
})
