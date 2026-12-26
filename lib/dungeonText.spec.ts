import { formatDungeonText } from "./dungeonText"
import { parseNote } from "./parseNote"

test.each([
  ["Undeground Abbey of the Scarlet Bat", "Underground Abbey of the Scarlet Bat"],
  ["IT'S NOT UNDEGROUND IF IT'S NOT LOST", "IT'S NOT UNDERGROUND IF IT'S NOT LOST"],
  ["For a millenium a terryfying beast slept.", "For a millennium a terrifying beast slept."],
  ["A rare specie of fungi.", "A rare species of fungi."],
  ["An incenerated body, a key nearby.", "An incinerated body, a key nearby."],
  ["A crystalized body and a jellyfied body.", "A crystallized body and a jellified body."],
  ["A tattoed dwarf, weak of starvation.", "A tattooed dwarf, weak from starvation."],
  ["A niddle of resurection and two niddles.", "A needle of resurrection and two needles."],
  ["Trade for a potion of resistence", "Trade for a potion of resistance"],
  ["An one-armed elf needs help to get out from the abbey.", "A one-armed elf needs help to get out of the abbey."],
  ["A iron throne, a hourglass and a statue of a elf.", "An iron throne, an hourglass and a statue of an elf."],
  ["Recently a pack of werewolfs have made its lair here.", "Recently a pack of werewolves has made its lair here."],
  ["The halls has changed hands many times.", "The halls have changed hands many times."],
  ["The elfs made this their center of operation.", "The elves made this their center of operations."],
  ["A thief, checking the content of a chest.", "A thief, checking the contents of a chest."],
  ["A scale mail and a chainmail.", "A suit of scale mail and a suit of chainmail."],
])("formats %s without changing it again on a second pass", (source, expected) => {
  expect(formatDungeonText(source)).toBe(expected)
  expect(formatDungeonText(expected)).toBe(expected)
})

test("leaves other words, proper names and valid regional spellings alone", () => {
  const text = "The Grey Baron, a travelling merchant, pays in specie. Niddleton breathes in the vapour."
  expect(formatDungeonText(text)).toBe(text)
})

test("original notes still match the key, safe and water interaction rules", () => {
  const parse = (text: string) => parseNote({ text, id: 0, pos: { x: 0, y: 0 }, ref: "1" })
  expect(parse("An incenerated body of a gnome, a key nearby.")).toMatchObject({
    items: ["a key"],
    empty: "Here is an incenerated body of a gnome",
  })
  expect(parse("An eldritch doll locked in a  safe.")).toMatchObject({
    pristine: "There is a closed coffer here",
    items: ["an eldritch doll"],
  })
  expect(parse("A pool of water, allows a person to breath under water when drank from.")).toMatchObject({
    imperative: "Drink from the water",
    message: "When you drink from the water, it allows you to breathe underwater.",
  })
})
