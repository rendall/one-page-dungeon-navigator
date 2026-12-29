const { compileDungeon, dungeonEndpoint, dungeonDirectory } = require("./compiled-fixture.cjs")
const assert = require("node:assert/strict")
const { hash } = require("node:crypto")
const { readFileSync } = require("node:fs")
const test = require("node:test")
const { RedirectsHandler } = require("@netlify/redirects")
const { DomUtils, parseDocument } = require("htmlparser2")
const { chromium } = require("playwright-core")
const sharp = require("sharp")
const { formatDungeonText } = require("../lib/dungeonText.ts")
const catalog = require("../scripts/bundled-dungeons.cjs")()
const home = "http://localhost/"
const tagged = catalog.find((entry) => entry.tags)
const other = catalog.find((entry) => entry.seed !== tagged.seed)
const netlify = new RedirectsHandler({ projectDir: process.cwd(), publicDir: "dist", configPath: "netlify.toml" })

async function pagePath(url) {
  const match = await netlify.match(new Request(url))
  if (!match) return "/index.html"
  assert.equal(match.statusCode, 200)
  assert.ok(match.force, "The rewrite must take precedence over index.html")
  return match.target.pathname
}

// Inspect the initial response, just as a crawler without JavaScript would.
function metadata(path) {
  const html = readFileSync("dist" + path, "utf8")
  const doc = parseDocument(html)
  const tags = {}
  for (const { attribs } of DomUtils.getElementsByTagName("meta", doc.children)) {
    const key = attribs.property || attribs.name
    assert.ok(!(key in tags), `Duplicate ${key} in ${path}`)
    tags[key] = attribs.content
  }
  return tags
}

test("shared links serve each bundled dungeon's story and entrance image before JavaScript runs", async () => {
  const origin = new URL(metadata("/index.html")["og:url"]).origin
  const images = new Set()
  for (const { seed, tags, title, file } of catalog) {
    const path = await pagePath(home + "?seed=" + seed)
    const meta = metadata(path)
    const params = new URLSearchParams({ seed })
    if (tags) params.set("tags", tags)
    assert.equal(meta["og:url"], origin + "/?" + params)
    assert.equal(await pagePath(meta["og:url"]), path)
    assert.equal(await pagePath(home + `?tags=${tags}&seed=${seed}`), path)
    assert.equal(await pagePath(home + "?seed=" + String(seed).padStart(10, "0")), path)
    assert.equal(meta["og:title"], title)
    const { story, title: original } = JSON.parse(readFileSync(`static/dungeons/${file}.json`, "utf8"))
    assert.equal(title, original.replace(/^Undeground /, "Underground "))
    assert.ok(meta["og:description"] && formatDungeonText(story).startsWith(meta["og:description"]))
    assert.equal(meta["og:type"], "website")
    assert.equal(meta["twitter:card"], "summary_large_image")
    for (const key of ["title", "description", "image", "image:alt"]) {
      assert.equal(meta["twitter:" + key], meta["og:" + key])
    }

    const image = new URL(meta["og:image"])
    assert.equal(image.origin, origin)
    assert.ok(meta["og:image:alt"].includes(title))
    const png = readFileSync("dist" + image.pathname)
    const { width, height, format } = await sharp(png).metadata()
    assert.deepEqual([width, height, format], [1200, 630, "png"])
    images.add(hash("sha256", png))
  }
  assert.equal(images.size, catalog.length)
  assert.doesNotMatch(readFileSync("dist/service-worker.js", "utf8"), /previews\/|sanitize-map|dungeons\//)
})

test("other seeds and variants keep the generic preview and API route", async () => {
  for (const query of [
    "",
    "?seed=15",
    "?seed=15&tags=large",
    `?seed=${tagged.seed}&tags=wet`,
    `?seed=${other.seed}&tags=wet`,
  ]) {
    assert.equal(await pagePath(home + query), "/index.html")
  }
  assert.equal(metadata("/index.html")["og:title"], "Dungeon Explorer")
  const api = await netlify.match(new Request(home + "api/dungeon?seed=15"))
  assert.equal(api.target.pathname, "/.netlify/functions/dungeon")
  const compiled = await netlify.match(new Request(new URL(dungeonEndpoint + "?seed=15", home)))
  assert.equal(compiled.target.pathname, "/.netlify/functions/dungeon-v1")
})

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
    const sanitizers = []
    page.on("pageerror", (e) => errors.push(e.message))
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== "http://localhost") return route.abort()
      if (url.pathname.includes("sanitize-map.")) sanitizers.push(url.pathname)
      if (url.pathname === dungeonEndpoint) {
        requests.push(Object.fromEntries(url.searchParams))
        return backend ? backend(route, requests.length) : route.abort()
      }
      return route.fulfill({ path: "dist" + (url.pathname === "/" ? await pagePath(url) : url.pathname) })
    })
    await page.goto(home + query)
    t.after(() => assert.deepEqual(errors, []))
    return { page, requests, sanitizers }
  }

  await t.test("a shared dungeon stays navy until the map and light text panel are ready", async (t) => {
    const page = await browser.newPage({ serviceWorkers: "block" })
    t.after(() => page.close())
    page.setDefaultTimeout(5000)
    const script = Promise.withResolvers()
    const files = Promise.withResolvers()
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== "http://localhost") return route.abort()
      if (url.pathname === "/main.js") await script.promise
      if (url.pathname.startsWith("/" + dungeonDirectory + "/")) await files.promise
      return route.fulfill({ path: "dist" + (url.pathname === "/" ? await pagePath(url) : url.pathname) })
    })
    const background = (selector) => page.locator(selector).evaluate((el) => getComputedStyle(el).backgroundColor)
    async function checkLoading() {
      assert.equal(await background("html"), "rgb(13, 28, 48)")
      assert.equal(await background("body"), "rgba(0, 0, 0, 0)")
      assert.ok(await page.locator("#game").isHidden())
    }
    try {
      await page.goto(home + "?seed=" + tagged.seed, { waitUntil: "commit" })
      await page.waitForFunction(
        () => document.readyState === "interactive" && document.querySelector("link[href='./dungeon.css']").sheet
      )
      await checkLoading()
      const loading = page.waitForRequest("**/" + dungeonDirectory + "/*")
      script.resolve()
      await loading
      await checkLoading()
    } finally {
      script.resolve()
      files.resolve()
    }
    await checkDungeon(page, tagged)
    assert.equal(await background("#map-container"), "rgb(13, 28, 48)")
    assert.equal(await background("#message-container"), "rgb(235, 241, 250)")
  })

  await t.test("random landing, selection, replay, Back and Forward use the local library", async (t) => {
    const { page, requests, sanitizers } = await visit(t, "?ref=friend#map")
    await page.locator("#avatar").waitFor()
    const first = catalog.find((item) => String(item.seed) === new URL(page.url()).searchParams.get("seed"))
    await checkDungeon(page, first)
    const length = await page.evaluate(() => history.length)
    await page.reload()
    await checkDungeon(page, first)
    await page.keyboard.press("q")
    const second = first?.seed === tagged.seed ? other : tagged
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
    assert.deepEqual(sanitizers, [])
  })

  await t.test("a bare bundled seed restores the correct tags and opens its Watabou map", async (t) => {
    const { page, requests } = await visit(t, "?seed=" + tagged.seed)
    await checkDungeon(page, tagged)
    assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), tagged.title)
    await page.keyboard.press("x")
    await page.keyboard.press("q")
    await checkMapLink(page, tagged)
    assert.deepEqual(requests, [])
  })

  await t.test("the corrected menu and preview still load the original Dread Beast files", async (t) => {
    const dread = catalog.find((item) => item.seed === 1839829297)
    const { page, requests } = await visit(t, "?seed=" + dread.seed)
    const title = "Underground Dungeon of the Dread Beast"
    await checkDungeon(page, { ...dread, title })
    assert.equal(await page.title(), title + " · One Page Dungeon Explorer")
    assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), title)
    assert.equal(
      (await page.locator('option[value="undeground_dungeon_of_the_dread_beast"]').textContent()).trim(),
      title
    )
    assert.deepEqual(requests, [])
  })

  await t.test("generated encounters and magical finds keep working with their original spellings", async (t) => {
    const base = "tests/dungeons/abandoned_halls_of_the_white_king"
    const dungeon = JSON.parse(readFileSync(base + ".json", "utf8"))
    const svg = readFileSync(base + ".svg", "utf8")
    dungeon.title = "Undeground Abbey"
    dungeon.story = "For a millenium the abbey remained sealed."
    dungeon.notes = [
      "A niddle of resurection hovering in the middle of the room.",
      "A tattoed dwarf, weak of starvation.",
      "A floor mirror, spawns a mysterious, covered with glyphs shield when looked in.",
    ].map((text, i) => ({ text, ref: String(i + 1), pos: { x: 0, y: -1 } }))
    const { page } = await visit(t, "?seed=15", (route) => route.fulfill({ json: compileDungeon(dungeon, svg) }))
    await page.locator("#avatar").waitFor()
    assert.equal(await page.title(), "Underground Abbey · One Page Dungeon Explorer")
    assert.match(await page.innerText(".story"), /a millennium/)
    assert.match(await page.innerText(".description"), /a needle\b/)
    assert.doesNotMatch(await page.innerText(".description"), /resurrection/)
    const offer = page.getByText("Give rations to the tattooed dwarf")
    assert.equal(await offer.getAttribute("data-command"), "use 1")
    await page.keyboard.press("x")
    assert.match(await page.innerText("#message-scroll"), /a needle of resurrection/)
    await page.getByText("Look in the mirror").click()
    assert.match(await page.innerText("#message-scroll"), /spawns a mysterious shield covered with glyphs/)
    await page.keyboard.press("i")
    assert.match(await page.locator(".message").last().innerText(), /a mysterious shield covered with glyphs/)
    await page.keyboard.press("q")
    await page.locator("#game-summary").waitFor()
    assert.match(await page.innerText("#game-result"), /Underground Abbey/)
    assert.deepEqual(await page.locator("#magical-finds li").allTextContents(), [
      "a needle of resurrection",
      "a mysterious shield covered with glyphs",
    ])
  })

  await t.test("a stale format fails before loading the sanitizer and leaves the menu usable", async (t) => {
    const { page, sanitizers } = await visit(t, "?seed=15", (route) =>
      route.fulfill({ json: { dungeon: { format: 0 }, svg: "<svg/>" } })
    )
    await page.locator("#load-error").waitFor()
    assert.equal(await page.locator("#avatar").count(), 0)
    await page.selectOption("#dungeon-select", tagged.file)
    await page.click("#start-button")
    await checkDungeon(page, tagged)
    assert.deepEqual(sanitizers, [])
  })

  await t.test("generated maps keep local clips and render like bundled maps", async (t) => {
    const base = "dist/" + dungeonDirectory + "/" + tagged.file
    const dungeon = JSON.parse(readFileSync(base + ".json", "utf8"))
    const svg = readFileSync(base + ".svg", "utf8").replace(
      "<g>",
      '<g id="unexpected-id" onclick="void 0" clip-path="url(/other.svg#instance15)" style="display: none">'
    )
    const { page, sanitizers } = await visit(t, "?seed=15", (route) => route.fulfill({ json: { dungeon, svg } }))
    await page.locator("#avatar").waitFor()
    assert.equal(sanitizers.length, 1)
    const map = page.locator("#dungeon-svg")
    const red = map.locator('path[fill="#FF0000"]')
    assert.ok((await red.count()) > 0)
    assert.ok(await red.evaluateAll((paths) => paths.every((path) => path.closest("clipPath"))))
    const clips = map.locator("clipPath")
    assert.equal(await clips.count(), 2)
    for (const clip of await clips.all()) {
      const id = await clip.getAttribute("id")
      assert.equal(await map.locator(`g[clip-path="url(#${id})"]`).count(), 1)
    }
    assert.equal(
      await map.locator('[id="unexpected-id"], [onclick], [clip-path*="other.svg"], g[style*="display"]').count(),
      0
    )
    assert.equal(await map.locator('g[style="mix-blend-mode: multiply"]').count(), 1)

    const generated = await page.locator("#map-container").screenshot()
    await page.goto(home + "?seed=" + tagged.seed)
    await checkDungeon(page, tagged)
    const bundled = await page.locator("#map-container").screenshot()
    assert.ok(generated.equals(bundled), "The same map should render identically through either loading path")
  })

  await t.test("a tagged variant uses the backend and Forward cancels a pending history load", async (t) => {
    const variant = { seed: tagged.seed, tags: "small,wet", title: "Test dungeon" }
    const base = "dist/" + dungeonDirectory + "/" + tagged.file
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
    await page.selectOption("#dungeon-select", other.file)
    await page.click("#start-button")
    await checkDungeon(page, other)
    await page.goBack()
    await page.locator("#expedition").waitFor()
    await page.goForward()
    await checkDungeon(page, other)
    assert.equal(await page.locator("#expedition").isVisible(), false)
    assert.deepEqual(requests, Array(2).fill({ seed: String(tagged.seed), tags: "small,wet" }))
  })

  await t.test("an unknown seed goes to the backend and can be canceled", async (t) => {
    const { page, requests, sanitizers } = await visit(t, "?seed=15", () => {})
    assert.deepEqual(sanitizers, [])
    await page.click("#expedition-back")
    await page.locator("#menu").waitFor()
    assert.equal(page.url(), home)
    assert.deepEqual(requests, [{ seed: "15" }])
  })
})
