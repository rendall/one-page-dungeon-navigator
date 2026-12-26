import { formatDungeonText } from "../lib/dungeonText"
import { inventoryMessage } from "../lib/utilties"
import { visibleLoot } from "../lib/visibleLoot"

// Distinct expansions of mystery_item in One Page Dungeon 1.2.7.
// https://watabou.github.io/one-page-dungeon/assets/grammar.json
// Only the tests need the vocabulary. Keep the suite offline and the browser bundle small.
const adjectives = ["a mysterious", "a strange", "an uncanny", "a weird"]
const nouns = `amulet, axe, ball, blade, book, bow, box, bracelet, breastplate, brooch, cape, carpet,
censer, chain, chainmail, chess piece, cloak, coin, comb, compass, crown, cube, dagger, dice, doll,
egg, figurine, flail, flask, flute, gem, glaive, grimoire, halberd, hammer, helm, horn, hourglass,
idol, javelin, katana, knife, lamp, lantern, leather armor, long sword, looking glass, mace, mantle,
mask, medallion, mirror, necklace, niddle, object, orb, pin, quill, rapier, relic, ring, robe, rod,
scale mail, scarf, scimitar, scroll, shield, skull, spear, spellbook, staff, statuette, stone, sword,
tablet, tarot deck, tiara, tome, wand`.split(/,\s*/)
const names: Record<string, string> = {
  niddle: "needle",
  chainmail: "suit of chainmail",
  "scale mail": "suit of scale mail",
  dice: "set of dice",
}
const markings = ["glyphs", "runes", "hieroglyphs", "carvings", "sigils"]
const sensations = ["ice-cold", "warm", "sticky"]
const modifiers = [
  ...["vibrating", "humming", "glowing", "sparkling", "translucent"].flatMap((word) => [word, "slightly " + word]),
  "unnaturally light",
  "unnaturally heavy",
  "whispering",
  "singing",
  "bleeding",
  "smoking",
  "burning",
]

test("all 8,320 mystery items read naturally in a sentence and preserve the surrounding text", () => {
  const inputs = new Set<string>()
  for (const adjective of adjectives) {
    for (const noun of nouns) {
      const name = names[noun] ?? noun
      const check = (trait: string, expected: string) => {
        const input = `${adjective}, ${trait} ${noun}`
        inputs.add(input)
        expect(formatDungeonText(`You find ${input} on a pedestal.`)).toBe(
          `You find ${adjective} ${expected} on a pedestal.`
        )
      }
      for (const symbol of markings) check("covered with " + symbol, name + " covered with " + symbol)
      check("made of an unknown material", name + " made of an unknown material")
      for (const feel of sensations) check(feel + " to touch", `${name}, ${feel} to the touch`)
      for (const modifier of modifiers) check(modifier, modifier + " " + name)
    }
  }
  expect(inputs.size).toBe(8320)
})

test("repeated items keep the noun and several items can share a sentence", () => {
  const item = "a strange, made of an unknown material long sword"
  const inventory = inventoryMessage([item, item, "an uncanny, covered with glyphs ring", "a weird, glowing niddle"])
  expect(formatDungeonText(inventory)).toBe(
    "two strange long swords made of an unknown material, an uncanny ring covered with glyphs and a weird glowing needle"
  )
})

test("touch stays hidden until pickup and unknown traits pass through", () => {
  const item = "a mysterious, sticky to touch shield"
  const loot = visibleLoot([item])
  expect(formatDungeonText(loot.visible)).toBe("a shield")
  expect(formatDungeonText(loot.taken + loot.discovery)).toBe("the shield. It feels sticky")
  expect(formatDungeonText(item)).toBe("a mysterious shield, sticky to the touch")
  const unknown = "A mysterious, etched with stars shield."
  expect(formatDungeonText(unknown)).toBe(unknown)
})
