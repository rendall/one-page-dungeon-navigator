const { compileDungeon, dungeonEndpoint } = require("./compiled-fixture.cjs")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const test = require("node:test")
const { chromium } = require("playwright-core")

// Keep combat fixtures stable when the public dungeon list is refreshed.
async function enter(t, browser, file, exit, width = 412, height = 750, { extraNotes = [], prepare } = {}) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  const dungeon = JSON.parse(readFileSync(`tests/dungeons/${file}.json`, "utf8"))
  dungeon.notes.push(...extraNotes)
  const svg = readFileSync(`tests/dungeons/${file}.svg`, "utf8")
  const pair = compileDungeon(dungeon, svg)
  prepare?.(pair.dungeon.manifest)
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== "http://localhost") return route.abort()
    if (url.pathname === dungeonEndpoint) return route.fulfill({ json: pair })
    return route.fulfill({ path: "dist" + url.pathname })
  })
  await page.goto(`http://localhost/index.html?seed=${dungeon.seed}&tags=fixture`)
  await page.locator("#avatar").waitFor()
  await page.keyboard.press(exit)
  await page.locator('.control[data-turn="2"]').first().waitFor()
  return page
}

// Measure before tapping. Locator.tap() would scroll an offscreen control into view.
function layout(page) {
  return page.locator("#message-scroll").evaluate((scroll) => {
    const room = scroll.lastElementChild
    const box = scroll.getBoundingClientRect()
    const description = room.querySelector(".description").getBoundingClientRect()
    const feedback = room.querySelector(".turn:last-of-type").getBoundingClientRect()
    const button = room.querySelector(".control:last-child").getBoundingClientRect()
    return {
      description: description.top - box.top,
      resultVisible: feedback.top >= box.top - 1 && feedback.bottom <= box.bottom + 1,
      gap: box.bottom - button.bottom,
      x: button.x + button.width / 2,
      y: button.y + button.height / 2,
    }
  })
}

test("room descriptions, latest results and grouped attacks", async (t) => {
  const { default: serverChromium } = await import("@sparticuz/chromium")
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (await serverChromium.executablePath()),
  })
  t.after(() => browser.close())

  for (const [width, height] of [
    [412, 750],
    [320, 568],
  ]) {
    await t.test(`five controls stay reachable at ${width}×${height}`, async (t) => {
      const page = await enter(t, browser, "ruined_chambers_of_the_shadow_baron", "4", width, height)
      assert.equal(await page.locator(".control").count(), 5)
      const entry = await layout(page)
      assert.ok(entry.description >= 0 && entry.description <= 12)
      assert.ok(entry.resultVisible)
      assert.ok(entry.gap >= 0 && entry.gap <= 12)
      for (let turn = 3; turn <= 5; turn++) {
        await page.touchscreen.tap(entry.x, entry.y)
        await page.locator(`[data-turn="${turn}"]`).first().waitFor()
        const round = await layout(page)
        assert.ok(round.resultVisible)
        assert.ok(Math.abs(round.y - entry.y) <= 1)
        assert.match(await page.locator(".turn .message").last().innerText(), /You attack/)
      }
      // The next strike wounds the eagle. Its long name can wrap on a phone.
      await page.touchscreen.tap(entry.x, entry.y)
      const attack = page.locator('[data-command^="attack "]')
      await attack.locator(".enemy-condition").waitFor()
      assert.equal(await attack.innerText(), "Attack the terrifying, spectral eagle · Wounded")
      assert.match(await page.locator(".description").last().innerText(), /The terrifying, spectral eagle is wounded\./)
      assert.equal(await page.locator(".turn .message .outcome").last().innerText(), "hit")
      const hit = await layout(page)
      assert.ok(hit.resultVisible)
      assert.ok(hit.gap >= 0 && hit.gap <= 12)
      await page.touchscreen.tap(entry.x, entry.y)
      await page.locator('.control[data-turn="7"]').first().waitFor()
      assert.match(await page.locator(".turn .message").last().innerText(), /miss/)
      assert.equal(await attack.locator(".enemy-condition").innerText(), "Wounded")
    })
  }

  await t.test("only the wounded cultist is marked until the group switches targets", async (t) => {
    const page = await enter(t, browser, "hidden_abbey_of_the_black_prince", "2", 320, 568, {
      // Make each strike deal one point so even the weakest cultist survives a hit.
      prepare({ player, agents }) {
        player.inventory = []
        for (const foe of agents) {
          foe.attack = foe.defense = 0
          foe.inventory = []
        }
      },
    })
    const attack = page.locator('[data-command^="attack "]')
    const target = await attack.getAttribute("data-command")
    await attack.tap()
    assert.equal(await attack.innerText(), "Attack a cultist (6 here) · Target near defeat")
    const occupants = page.locator(".room-log:last-child .description > p").last()
    assert.equal(await occupants.innerText(), "Six cultists are here. One is near defeat.")
    const details = page.locator("details").last()
    await details.locator("summary").tap()
    assert.deepEqual(await details.locator(".enemy-condition").allInnerTexts(), ["Target near defeat"])
    await page.keyboard.press("v")
    await page.locator('.control[data-turn="4"]').first().waitFor()
    assert.notEqual(await attack.getAttribute("data-command"), target)
    assert.equal(await attack.innerText(), "Attack a cultist (5 here)")
    assert.equal(await occupants.innerText(), "Five cultists are here.")
  })

  await t.test("the goblin dies and is looted in the same room heading, without rewriting history", async (t) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    t.after(() => page.close())
    page.setDefaultTimeout(5000)
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== "http://localhost") return route.abort()
      return route.fulfill({ path: "dist" + url.pathname })
    })
    await page.goto("http://localhost/index.html?seed=2144505318")
    await page.locator("#avatar").waitFor()
    const rooms = page.locator(".room-log")
    const heading = rooms.last().locator(".description")
    const attack = page.locator('.control[data-command^="attack "]')
    // Pick up the flail and fight both sphinxes on the way to the sign.
    for (const key of "axwdxasdsa!xs!xs") {
      if (key !== "!") await page.keyboard.press(key)
      else for (let n = 0; n < 20 && (await attack.count()); n++) await page.keyboard.press("v")
    }
    const opening = "A square room. Eight columns form an aisle leading to the north door."
    const lines = heading.locator("p")
    assert.deepEqual(await lines.allInnerTexts(), [opening, "A sign on the wall.", "A goblin is here."])
    await attack.tap()
    assert.deepEqual(await lines.allInnerTexts(), [opening, "A sign on the wall. A corpse of a goblin is here."])
    await page.keyboard.press("x")
    const looted = "A looted corpse of a goblin is here."
    assert.deepEqual(await lines.allInnerTexts(), [opening, "A sign on the wall. " + looted])
    assert.equal(await heading.count(), 1)
    assert.match(await rooms.last().innerText(), /The goblin is dead\./)
    const previous = await heading.elementHandle()
    await page.keyboard.press("u")
    await page.keyboard.press("w")
    await page.keyboard.press("s")
    assert.match(await heading.innerText(), /THE ROAD OF EVIL/)
    assert.ok((await heading.innerText()).endsWith(looted))
    assert.ok((await previous.innerText()).startsWith(opening))
    assert.doesNotMatch(await previous.innerText(), /THE ROAD OF EVIL/)
  })

  await t.test("room details, features and enemies appear on separate lines above combat", async (t) => {
    const page = await enter(t, browser, "hidden_abbey_of_the_black_prince", "2", 320, 568, {
      extraNotes: [{ text: "A fresco depicting a scene of battle.", ref: "60", pos: { x: -7, y: 0 } }],
    })
    const room = page.locator(".room-log:last-child")
    const lines = room.locator(".description > p")
    assert.deepEqual(await lines.allInnerTexts(), [
      "A narrow chamber.",
      "A fresco adorns the wall.",
      "Six cultists are here.",
    ])
    const boxes = await lines.evaluateAll((lines) => lines.map((line) => line.getBoundingClientRect()))
    assert.ok(boxes[0].bottom < boxes[1].top && boxes[1].bottom < boxes[2].top)
    assert.ok(boxes[2].bottom < (await room.locator("summary").first().boundingBox()).y)
    const entry = await layout(page)
    assert.ok(entry.description >= 0 && entry.description <= 12)
    assert.ok(entry.resultVisible)
  })

  await t.test("moving starts a fresh room, and resizing respects manual scrollback", async (t) => {
    const page = await enter(t, browser, "abandoned_halls_of_the_white_king", "1")
    await page.keyboard.press("1")
    await page.locator('.control[data-turn="3"]').first().waitFor()
    const entry = await layout(page)
    assert.ok(entry.description >= 0 && entry.description <= 12)
    await page.keyboard.press("u")
    const message = page.locator(".turn .message").last()
    assert.match(await message.innerText(), /explorer will help/)
    for (const height of [844, 640]) {
      await page.setViewportSize({ width: 390, height })
      await page.waitForFunction(() => {
        const panel = document.getElementById("message-scroll")
        return panel.scrollHeight - panel.clientHeight - panel.scrollTop <= 1
      })
      assert.ok((await layout(page)).resultVisible)
    }
    const panel = page.locator("#message-scroll")
    await panel.evaluate((el) => {
      el.scrollTop = 0
    })
    await page.setViewportSize({ width: 360, height: 610 })
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await panel.evaluate((el) => el.scrollTop), 0)
    await page.keyboard.press("x")
    assert.ok((await layout(page)).resultVisible)
  })

  await t.test("only the latest turn emphasizes player actions, outcomes and changed counts", async (t) => {
    const page = await enter(t, browser, "hidden_abbey_of_the_black_prince", "2", 390, 844)
    const turns = page.locator(".room-log:last-child > .turn")
    const latest = turns.last()
    const styles = (turn) =>
      turn.locator(".action, .outcome").evaluateAll((spans) =>
        spans.map((span) => {
          const style = getComputedStyle(span)
          return [span.textContent, style.fontStyle, style.fontWeight]
        })
      )
    await page.keyboard.press("v")
    await page.locator('.control[data-turn="3"]').first().waitFor()
    assert.deepEqual(await styles(latest), [
      ["You attack the cultist", "italic", "400"],
      ["miss", "normal", "700"],
      ["4/10", "normal", "700"],
    ])
    await page.keyboard.press("v")
    await page.locator('.control[data-turn="4"]').first().waitFor()
    assert.deepEqual(await styles(turns.nth(1)), [
      ["You attack the cultist", "normal", "400"],
      ["miss", "normal", "400"],
      ["4/10", "normal", "400"],
    ])
    assert.deepEqual(await latest.locator(".message .outcome").allTextContents(), ["hit", "The cultist is dead."])
    assert.equal(await latest.locator("details .outcome, details .action").count(), 0)
    await page.keyboard.press("v")
    await page.keyboard.press("v")
    await page.keyboard.press("x")
    await page.locator('.control[data-turn="7"]').first().waitFor()
    assert.deepEqual(await latest.locator(".message .outcome").allTextContents(), [
      "a potion of healing",
      "two potions of healing",
    ])
    assert.ok((await layout(page)).resultVisible)
  })

  await t.test("six enemies share a target button and expandable results without spending a turn", async (t) => {
    const page = await enter(t, browser, "hidden_abbey_of_the_black_prince", "2")
    const attack = page.locator('[data-command^="attack "]')
    const summaries = page.locator("summary")
    assert.equal(await summaries.first().innerText(), "3 enemies attack as you flee. 1 hits, 2 miss.")
    const summary = summaries.nth(1)
    assert.equal(await attack.innerText(), "Attack a cultist (6 here)")
    assert.equal(await summary.innerText(), "6 cultists attack. 4 hit, 2 miss.")
    const health = page.locator(".room-log:last-child .turn:last-of-type .health-message")
    assert.equal(await health.isVisible(), true)
    assert.match(await health.innerText(), /^Health [\d.]+\/10\.$/)
    const target = await attack.getAttribute("data-command")
    await summary.tap()
    assert.equal(await page.locator("details[open] .agent-message:visible").count(), 6)
    await summary.press("Enter")
    assert.equal(await page.locator("details[open]").count(), 0)
    assert.equal(await attack.getAttribute("data-turn"), "2")
    await attack.tap()
    assert.equal(await attack.getAttribute("data-command"), target)
    await attack.tap()
    assert.equal(await attack.innerText(), "Attack a cultist (5 here)")
    assert.equal(await health.innerText(), "Health 0/10.")
    assert.notEqual(await attack.getAttribute("data-command"), target)
    await attack.tap()
    assert.equal(await health.innerText(), "You quaff a potion of healing. Health 10/10. 1 healing potion left.")
    assert.ok((await layout(page)).resultVisible)
    assert.equal(await summaries.filter({ hasText: "as you flee" }).count(), 1)
    assert.equal(await summaries.filter({ hasText: "cultists attack" }).count(), 4)
    await page.locator("#message-scroll").evaluate((el) => {
      el.scrollTop = 0
    })
    assert.ok(await page.locator("h1.title").evaluate((el) => el.getBoundingClientRect().top >= 0))
    assert.equal(await page.locator(".controls").count(), 1)
  })

  await t.test("leaving the Dawnstone Basilica gate explains the potion in the new room", async (t) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    t.after(() => page.close())
    page.setDefaultTimeout(5000)
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== "http://localhost") return route.abort()
      return route.fulfill({ path: "dist" + url.pathname })
    })
    await page.goto("http://localhost/index.html?seed=1199569388")
    await page.locator("#avatar").waitFor()
    let turn = 1
    const move = async (key) => {
      await page.keyboard.press(key)
      await page.locator(`.control[data-turn="${++turn}"]`).first().waitFor()
    }
    for (const key of ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowLeft", "u", "ArrowDown"]) await move(key)
    const room = page.locator(".room-log:last-child")
    assert.equal(await room.locator(".health-message").innerText(), "Health 7/10.")
    await move("ArrowUp")
    assert.match(await room.locator(".description").innerText(), /THIS BASILICA IS THE BEST/)
    const summary = room.locator("summary")
    assert.equal(await summary.innerText(), "5 enemies attack as you flee. 3 hit, 2 miss.")
    assert.equal(
      await room.locator(".health-message").innerText(),
      "You quaff a potion of healing. Health 10/10. 1 healing potion left."
    )
    assert.ok((await layout(page)).resultVisible)
    assert.equal(await room.locator('[data-command^="attack "]').count(), 0)
    await summary.tap()
    assert.deepEqual(await room.locator("details[open] .agent-message").allInnerTexts(), [
      "The sphinx — A lunge knocks the wind out of you.",
      "The Iron Prophet hits you.",
      "The Iron Templar hits you.",
      "The thug misses.",
      "The thug misses.",
    ])
    await summary.tap()
    await move("x")
    assert.equal(await room.locator("summary").count(), 1)
    assert.equal(await room.locator(".health-message").count(), 1)
  })

  await t.test("different enemies keep separate controls and an overflowing turn starts with the result", async (t) => {
    const page = await enter(t, browser, "chambers_of_the_red_master", "1", 320, 480)
    const attack = page.locator('[data-command^="attack "]')
    assert.equal(await attack.count(), 2)
    const room = page.locator(".room-log:last-child")
    const messages = await room.locator(".turn > .agent-message").allInnerTexts()
    assert.equal(messages[0], "As you flee, the orc misses.")
    assert.match(messages[1], /^The dragon — /)
    assert.match(await room.locator("summary").innerText(), /^7 orcs attack/)
    const entry = await layout(page)
    assert.ok(entry.description >= 0 && entry.description <= 12)
    await attack.filter({ hasText: "orc" }).tap()
    const after = await layout(page)
    assert.ok(after.resultVisible)
    assert.ok(after.gap < 0)
    assert.match(await attack.filter({ hasText: "orc" }).innerText(), /6 here/)
    await page.locator("#message-scroll").evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    assert.ok((await layout(page)).gap >= 0)
  })
})
