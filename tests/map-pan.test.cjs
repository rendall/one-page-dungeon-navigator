const { compileDungeon, dungeonEndpoint } = require("./compiled-fixture.cjs")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const test = require("node:test")
const { chromium } = require("playwright-core")

// Measure the rendered avatar against the viewport, including after layout changes.
async function checkView(page, x = 0, y = 0) {
  const offset = await page.locator("#dungeon-svg").evaluate(async (svg) => {
    await Promise.all(svg.getAnimations().map((a) => a.finished))
    const view = document.querySelector("#map-container").getBoundingClientRect()
    const avatar = svg.querySelector("#avatar").getBoundingClientRect()
    return [avatar.x - view.x + (avatar.width - view.width) / 2, avatar.y - view.y + (avatar.height - view.height) / 2]
  })
  assert.ok(Math.hypot(offset[0] - x, offset[1] - y) < 1, `Expected ${x},${y} but got ${offset}`)
  assert.equal(await page.getByRole("button", { name: "Recenter map" }).isVisible(), !!(x || y))
}

async function drag(page, dx, dy) {
  await page.mouse.move(840, 360)
  await page.mouse.down()
  await page.mouse.move(840 + dx, 360 + dy, { steps: 3 })
  await page.mouse.up()
}

test("panning the dungeon map", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())

  // This entrance has a locked eastern door and an enemy in the western room.
  const base = "tests/dungeons/ruined_chambers_of_the_shadow_baron"
  const dungeon = JSON.parse(readFileSync(base + ".json", "utf8"))
  const svg = readFileSync(base + ".svg", "utf8")
  dungeon.notes.push({
    text: "A pool of dark water, teleports a person outside the stronghold when drank from.",
    pos: { x: -6, y: -1 },
    ref: "40",
  })

  async function enter(t, mobile = false) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 360, height: 640 } : { width: 1280, height: 720 },
      hasTouch: mobile,
      isMobile: mobile,
      serviceWorkers: "block",
    })
    const errors = []
    page.on("pageerror", (e) => errors.push(e.message))
    t.after(async () => {
      await page.close()
      assert.deepEqual(errors, [])
    })
    page.setDefaultTimeout(5000)
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== "http://localhost") return route.abort()
      if (url.pathname === dungeonEndpoint) return route.fulfill({ json: compileDungeon(dungeon, svg) })
      return route.fulfill({ path: "dist" + url.pathname })
    })
    await page.goto(`http://localhost/index.html?seed=${dungeon.seed}&tags=fixture`)
    await checkView(page)
    return page
  }

  await t.test("only changing rooms or requesting a return recenters the map", async (t) => {
    const page = await enter(t)
    await drag(page, -75, 120)
    await page.keyboard.press("ArrowRight")
    assert.match(await page.innerText(".turn:last-of-type"), /locked/)
    await checkView(page, -75, 120)
    await page.keyboard.press("x")
    await checkView(page, -75, 120)
    await page.keyboard.press("ArrowLeft")
    await checkView(page)
    await drag(page, 180, -60)
    await page.keyboard.press("v")
    assert.match(await page.innerText(".room-log:last-child .turn:last-of-type"), /You attack/)
    await checkView(page, 180, -60)
    await page.keyboard.press("u")
    assert.match(await page.innerText("#message-scroll"), /You return, and enter/)
    await checkView(page)

    await drag(page, 50, 20)
    await page.locator("#recenter-map").press("Enter")
    await checkView(page)
    assert.equal(await page.locator(".control").first().getAttribute("data-turn"), "6")
  })

  await t.test("dragging into the log and beyond the SVG reveals nothing and spends no turns", async (t) => {
    const page = await enter(t)
    const mask = page.locator("#map-mask")
    const explored = await mask.innerHTML()
    for (let i = 1; i <= 4; i++) {
      await drag(page, -720, 20)
      await page.mouse.move(900, 200)
      await checkView(page, -720 * i, 20 * i)
    }
    assert.equal(await mask.innerHTML(), explored)
    await page.locator("#recenter-map").click()
    await checkView(page)
    assert.equal(await page.locator(".control").first().getAttribute("data-turn"), "1")
  })

  await t.test("changing rooms or quitting mid-drag releases the pointer", async (t) => {
    const page = await enter(t)
    for (const key of ["ArrowLeft", "q"]) {
      await page.mouse.move(840, 360)
      await page.mouse.down()
      await page.mouse.move(750, 300)
      await checkView(page, -90, -60)
      await page.keyboard.press(key)
      await page.mouse.move(800, 450)
      await page.mouse.up()
      if (key === "q") await page.locator("#try-again").click()
      await checkView(page)
    }
    await drag(page, 80, 35)
    await checkView(page, 80, 35)
  })

  await t.test("one-finger drags, cancellation, action scrolling and rotation", async (t) => {
    const page = await enter(t, true)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, x, y) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y, id: 1 }],
      })
    await touch("touchStart", 100, 100)
    await touch("touchMove", 160, 140)
    await touch("touchCancel")
    await checkView(page, 60, 40)
    await touch("touchStart", 140, 50)
    await touch("touchMove", 200, 320)
    await touch("touchEnd")
    await checkView(page, 120, 310)
    assert.equal(await page.locator("#message-scroll").evaluate((el) => el.scrollTop), 0)
    await touch("touchStart", 150, 560)
    await touch("touchMove", 150, 380)
    await touch("touchEnd")
    await page.waitForFunction(() => document.getElementById("message-scroll").scrollTop > 0)
    await page.setViewportSize({ width: 640, height: 360 })
    await checkView(page, 120, 310)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.locator("#recenter-map").tap()
    assert.equal(await page.locator("#dungeon-svg").evaluate((el) => el.getAnimations().length), 0)
    await checkView(page)
  })
})
