import { markdownReport } from "../scripts/balance/markdown"
import { defaultWidth, evaluate } from "../scripts/balance/routes"
import house from "../static/dungeons/duskstar_house.json"

const example = evaluate(house)

test("the Markdown report links each title to its fights and preserves the seed and tags", () => {
  const report = markdownReport([example], defaultWidth)
  expect(report).toContain("[Duskstar House](#duskstar-house) | 6 | 8.0% | **34.0%** | 34.0% | 2 |")
  expect(report).toContain("### Duskstar House")
  expect(report).toContain("4 × gnoll")
  expect(report).toContain("| 1 | an undead hydra | 2 | 2 | 4.0 | 30.0 | 82.4% |")
  const query = "?seed=1632393232&tags=secret%2Csquare%2Ccompact"
  expect(report).toContain("https://one-map.netlify.app/" + query)
  expect(report).toContain("https://watabou.github.io/one-page-dungeon/" + query)
})

test("missing routes are distinct from low survival and excluded from the median", () => {
  const blocked = { ...example, title: "Blocked", best: null, direct: null, withoutSecrets: null }
  const low = { ...example, title: "Low", best: { ...example.best, survival: 0.00001 }, pruned: true }
  const report = markdownReport([blocked, example, low], defaultWidth)
  expect(report).toContain("[Small](#small-dungeons) | 1–15 | 3 | 17.0% | 1 | 0 |")
  expect(report).toContain("[Blocked](#blocked) | 6 | — | **—** | — | — |")
  expect(report).toContain("**&lt;0.1%**")
  expect(report).toContain("The route search reached its limit on this map.")
})
