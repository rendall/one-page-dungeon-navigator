import { readFileSync, readdirSync } from "node:fs"
import { game } from "../lib/gameLoop"
import { parseDungeon } from "../lib/parseDungeon"
import { dungeonUrl, findDungeon } from "../src/dungeonLinks"

const bundled = { seed: "42", tags: "large,secret", file: "the_abbey" }
const resolve = (query: string) => findDungeon(new URLSearchParams(query), [bundled])

test("a bare seed or matching tags select the bundled files", () => {
  expect(resolve("")).toBeUndefined()
  expect(resolve("seed=42")).toBe(bundled)
  expect(resolve("seed=042&tags=large%2Csecret")).toBe(bundled)
})

test("explicit variants and new seeds go to the generator", () => {
  expect(resolve("seed=42&tags=wet")).toEqual({ seed: "42", tags: "wet" })
  expect(resolve("seed=43")).toEqual({ seed: "43", tags: "" })
  expect(resolve("seed=42abc")).toEqual({ seed: "42abc", tags: "" })
})

test("switching dungeons removes stale tags and preserves the rest of the address", () => {
  const url = dungeonUrl("https://example.org/play?other=1&seed=2&tags=wet#here", { seed: "3", tags: "" })
  expect(url.href).toBe("https://example.org/play?other=1&seed=3#here")
})

const files = readdirSync("static/dungeons").filter((file) => file.endsWith(".json"))
test.each(files)("%s can start, search and quit", (file) => {
  const dungeon = JSON.parse(readFileSync("static/dungeons/" + file, "utf8"))
  const play = game(parseDungeon(dungeon))
  expect(play("init").room).toBe(0)
  expect(play("search").turn).toBe(2)
  expect(play("quit").end).toBe(true)
})
