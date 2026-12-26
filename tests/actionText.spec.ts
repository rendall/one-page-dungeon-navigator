import { inventorySummary } from "../lib/utilties"
import { actionText } from "../src/actionText"

function emphasis(...args: Parameters<typeof actionText>) {
  const { text, parts } = actionText(...args)
  return parts.map(({ start, end, role }) => [role, text.slice(start, end)])
}

test("a kill emphasizes the result, leaving help and follow-up narration alone", () => {
  const message =
    "The smith helps you strike. You attack the blood-sucking sphinx and hit! The blood-sucking sphinx is dead."
  expect(emphasis("attack", message)).toEqual([
    ["action", "You attack the blood-sucking sphinx"],
    ["outcome", "hit"],
    ["outcome", "The blood-sucking sphinx is dead."],
  ])
})

test.each([
  ["You search but find nothing else of interest.", "You search", "nothing"],
  ["You search the corpse of the orc and find nothing.", "You search the corpse of the orc", "nothing"],
  ["You open the coffer and find a key.", "You open the coffer", "a key"],
  ["Searching the room, you find a key hidden within a crack.", "Searching the room", "a key"],
  ["You take the orb from the skeleton.", "You take", "the orb"],
  [
    "You search along the western wall and discover a secret door!",
    "You search along the western wall",
    "a secret door",
  ],
])("mark only the action and the short discovery in %s", (message, action, result) => {
  expect(emphasis("search", message)).toEqual([
    ["action", action],
    ["outcome", result],
  ])
})

test("highlight the new total even when the new item is already in the inventory", () => {
  const potion = "a potion of healing"
  const before = ["a sword", potion, potion, "a key"]
  const { text, gains } = inventorySummary([...before, potion], before)
  expect(gains).toEqual(["three potions of healing"])
  expect(
    emphasis("search", "You loot the corpse of the orc and find a potion of healing! You now have " + text + ".", gains)
  ).toEqual([
    ["action", "You loot the corpse of the orc"],
    ["outcome", potion],
    ["outcome", "three potions of healing"],
  ])
  expect(inventorySummary(before).gains).toEqual([])
})

test("the Dread imp's loot highlights each find and all four changed inventory entries in their own order", () => {
  const potion = "a potion of healing"
  const before = ["a wooden shield", potion, potion, potion, "a long sword", "a looking glass"]
  const drops = ["a magic sword", potion, "a magic leather armor", "a carpet"]
  const { text, gains } = inventorySummary([...before, ...drops], before)
  const message =
    "You loot the corpse of the Dread imp and find a magic sword, a potion of healing, a magic leather armor and a carpet! You now have " +
    text +
    "."
  expect(emphasis("search", message, gains)).toEqual([
    ["action", "You loot the corpse of the Dread imp"],
    ["outcome", "a magic sword"],
    ["outcome", potion],
    ["outcome", "a magic leather armor"],
    ["outcome", "a carpet"],
    ["outcome", "four potions of healing"],
    ["outcome", "a magic sword"],
    ["outcome", "a magic leather armor"],
    ["outcome", "a carpet"],
  ])
})

test("keep separators and an unchanged item with the same prefix plain", () => {
  const before = ["a sword of frost", "a helmet"]
  const { text, gains } = inventorySummary([...before, "a sword", "a shield", "an axe"], before)
  const message = "You open the chest and find a sword, a shield and an axe. You now have " + text + "."
  const { parts } = actionText("search", message, gains)
  expect(parts.map(({ start, end }) => message.slice(start, end))).toEqual([
    "You open the chest",
    "a sword",
    "a shield",
    "an axe",
    "a sword",
    "a shield",
    "an axe",
  ])
  expect(parts[4].start).toBe(message.lastIndexOf("a sword"))
})

test("keep commas inside item names and leave the hiding place plain", () => {
  const gains = ["a strange, ice-cold to touch rod", "Meheri, a legendary rod"]
  const message =
    "Searching the room, you find a strange, ice-cold to touch rod and Meheri, a legendary rod among rubble on the ground. " +
    "You now have a strange, ice-cold to touch rod and Meheri, a legendary rod."
  const items = [
    ["outcome", "a strange rod, ice-cold to the touch"],
    ["outcome", "Meheri, a legendary rod"],
  ]
  expect(emphasis("search", message, gains)).toEqual([["action", "Searching the room"], ...items, ...items])
})

test("show both copies on discovery and the combined total in the inventory", () => {
  expect(
    emphasis("search", "You take the orb and the orb from the skeleton. You now have two orbs.", ["two orbs"])
  ).toEqual([
    ["action", "You take"],
    ["outcome", "the orb"],
    ["outcome", "the orb"],
    ["outcome", "two orbs"],
  ])
})

test("apply display corrections before marking items, keeping the boost with its item", () => {
  const gains = ["a iron key", "an eldritch katana (+3 attack)"]
  expect(emphasis("use", "You now have a iron key and an eldritch katana (+3 attack).", gains)).toEqual([
    ["outcome", "an iron key"],
    ["outcome", "an eldritch katana (+3 attack)"],
  ])
})

test("emphasize health without bolding the potion sentence or a quote on a sign", () => {
  expect(emphasis("health", "You quaff a potion of healing. Health 8.5/10. 1 healing potion left.")).toEqual([
    ["outcome", "8.5/10"],
  ])
  expect(emphasis("use", "You read the sign. “You attack the orc and miss!”")).toEqual([
    ["action", "You read the sign"],
  ])
})

test("keep long descriptions plain", () => {
  expect(emphasis("use", "The mosaic depicts a wedding.")).toEqual([["outcome", "a wedding"]])
  expect(emphasis("use", "The mosaic depicts a very small bird sitting on a tree.")).toEqual([])
  expect(
    emphasis("search", "You open the chest and find the glowing crown of the last king of the northern sea.")
  ).toEqual([["action", "You open the chest"]])
})
