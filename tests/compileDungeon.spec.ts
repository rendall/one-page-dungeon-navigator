import { readFileSync } from "node:fs"
import { JsonDungeon } from "../lib/dungeon"
import { formatVersion } from "../lib/compiledDungeon"
import { compileDungeon } from "../scripts/compile-dungeon"

const file = "static/dungeons/abandoned_asylum_of_the_mad_master"
const source: JsonDungeon = JSON.parse(readFileSync(file + ".json", "utf8"))
const svg = readFileSync(file + ".svg", "utf8")

test("the playable pair omits the print layout and source-only data", () => {
  const pair = compileDungeon(source, svg)
  expect(pair.dungeon.format).toBe(formatVersion)
  expect(pair.dungeon.manifest.agents.length).toBeGreaterThan(0)
  expect(pair.dungeon.map.bounds.every(Number.isFinite)).toBe(true)
  expect(pair.dungeon.map.centers[0].every(Number.isFinite)).toBe(true)
  expect(pair.svg).not.toMatch(/<text|transform=/)
  for (const key of ["rects", "notes", "columns", "water", "balance"]) {
    expect(pair.dungeon).not.toHaveProperty(key)
  }
})

test("a missing key or a key behind its own gate cannot open the asylum", () => {
  const gate = compileDungeon(source, svg)
    .dungeon.rooms.flatMap((r) => r.exits)
    .find((e) => e.note?.keyholes)
  expect(gate.note.keyholes).toBe("two keyholes")
  const notes = source.notes.filter((n) => !n.text.startsWith("A chest containing a key"))
  expect(() => compileDungeon({ ...source, notes }, svg)).toThrow(/missing keys/)
  const { x, y } = source.rects[Number(gate.to)]
  const hidden = { ...source.notes.find((n) => n.text.startsWith("A chest containing a key")), pos: { x, y } }
  expect(() => compileDungeon({ ...source, notes: notes.concat(hidden) }, svg)).toThrow(/missing keys/)
})

test("a missing floor or truncated map fails compilation", () => {
  expect(() => compileDungeon(source, "<svg/>")).toThrow(/dungeon layer/)
  expect(() => compileDungeon(source, '<svg><g transform="scale(1)"><g/><g/></g></svg>')).toThrow(/paths disagree/)
})

jest.mock("playwright-core", () => ({}))
jest.mock("../netlify/functions/dungeon", () => ({
  ...jest.requireActual("../netlify/functions/dungeon"),
  generatePlanned: jest.fn(),
}))

test("the v1 handler caches only successfully compiled exports, including their tags", async () => {
  const { generatePlanned } = jest.requireMock("../netlify/functions/dungeon")
  const { handler } = jest.requireActual("../netlify/functions/dungeon-v1")
  const request = { httpMethod: "GET", queryStringParameters: { seed: String(source.seed), tags: "wet" } }
  generatePlanned.mockResolvedValueOnce({ dungeon: source, svg: "<svg/>" }).mockResolvedValue({ dungeon: source, svg })
  const log = jest.spyOn(console, "error").mockImplementation(() => undefined)
  try {
    const failure = await handler(request)
    expect(failure.statusCode).toBe(502)
    expect(failure.headers["Cache-Control"]).toBe("no-store")
    const response = await handler(request)
    expect(response.statusCode).toBe(200)
    expect(response.headers["Netlify-CDN-Cache-Control"]).toContain("s-maxage=7776000")
    expect(response.body).toBe(JSON.stringify(compileDungeon({ ...source, tags: "wet" }, svg)))
    expect(await handler(request)).toBe(response)
    expect(generatePlanned).toHaveBeenCalledTimes(2)
  } finally {
    log.mockRestore()
  }
})
