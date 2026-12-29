import { magicPhase, powerOf } from "../lib/enchantments"
import { formatDungeonText } from "../lib/dungeonText"
import { aAn, deAAn } from "../lib/utilties"
import { visibleLoot } from "../lib/visibleLoot"

// Distinct expansions within each item rule of Watabou's grammar. Keep the
// vocabulary offline and out of the bundle. Both rules allow an enchanted staff.
const objects = `staff, wand, rod, orb, ball, tarot deck, stone, horn, tome, doll, coin, gem, compass, cube,
niddle, quill, flask, knife, cape, lamp, book, scroll, amulet, blade, bow, lantern, relic, tablet,
looking glass, censer, skull, carpet, spellbook, grimoire, hourglass, flute, statuette, bracelet, ring,
necklace, crown, tiara, idol, brooch, chain, figurine, mirror, box, pin, chess piece, comb, mask, egg,
dice, medallion`.split(/,\s*/)
const weapons = `sword, axe, dagger, spear, mace, hammer, flail, rapier, halberd, long sword,
katana, glaive, staff, javelin, scimitar`.split(/,\s*/)

test("every grammar combination hides its power until pickup and describes the object when activated", () => {
  const finds = new Set<string>()
  function check(nouns: string[], powers: string, prefix = false) {
    for (const noun of nouns) {
      for (const word of powers.split(/,\s*/)) {
        const item = aAn(prefix ? word + " " + noun : noun + " of " + word)
        finds.add(item)
        expect(deAAn(visibleLoot([item]).visible)).toBe(noun)
        const power = powerOf(item)
        expect(power).toBe(word === "resurection" ? "resurrection" : word)
        const player = { health: 1, maxHealth: 1, attack: 1, defense: 1, statuses: [], inventory: [item] }
        const { cast, effects } = magicPhase({ player, id: 0 })
        cast(power, "The spell takes effect.")
        const text = formatDungeonText(effects[0]).toLowerCase()
        expect(text).toContain(formatDungeonText(noun))
        expect(text).toMatch(/\. the spell takes effect\.$/)
      }
    }
  }
  check(
    objects,
    `magic missile, death wish, fear, invisibility, intellect, invocation, protection, force, health,
    illusions, charming, blasting, power, haunting, summoning, resurection, frost, binding`
  )
  check(objects, "magic, eldritch, holy, unholy, enchanted", true)
  check(weapons, "slaying, venom, lightning, smiting, life stealing, vengeance")
  check(weapons, "enchanted, cursed, vorpal", true)
  expect(finds.size).toBe(1399)
})
