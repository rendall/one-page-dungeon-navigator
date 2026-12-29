import type { Player, TurnEffect } from "./dungeon"
import { deAAn, isArmor, isMagic, isWeapon } from "./utilties"

// The same vocabulary drives identification, visible loot and the end summary.
// Watabou spells resurrection "resurection" in some exports.
const spells = [
  "magic missile",
  "death wish",
  "fear",
  "invisibility",
  "intellect",
  "invocation",
  "protection",
  "force",
  "health",
  "illusions",
  "charming",
  "blasting",
  "power",
  "haunting",
  "summoning",
  "resurrection",
  "frost",
  "binding",
  "slaying",
  "venom",
  "lightning",
  "smiting",
  "life stealing",
  "vengeance",
] as const
const adjectives = ["magic", "eldritch", "enchanted", "holy", "unholy", "cursed", "vorpal"] as const
export type Power = (typeof spells)[number] | (typeof adjectives)[number]

export const prefix = new RegExp("^(" + adjectives.join("|") + ") ", "i")
export const suffix = new RegExp(" of (" + spells.join("|") + "|resurection)$", "i")

export function powerOf(item: string): Power | undefined {
  const name = deAAn(item).replace(/^sharpened /, "")
  if (/^(?:the |(?:unknown )?potion\b)|, a legendary /i.test(name)) return
  const power = (name.match(suffix) ?? name.match(prefix))?.[1].toLowerCase()
  return power === "resurection" ? "resurrection" : (power as Power)
}

// Keep each item's existing equipment bonuses, including the ones used
// to balance cached maps. Only the first carrier activates a given power.
function readEquipment(inventory: string[]) {
  const items: Partial<Record<Power, string>> = {}
  let magic = 0,
    attack = 0,
    defense = 0
  for (const item of inventory) {
    const power = powerOf(item)
    if (power) items[power] ??= item
    if (isMagic(item)) magic++
    if (isWeapon(item)) attack += item.includes("sharpened ") ? 2 : 1
    if (isArmor(item)) defense++
  }
  return { items, magic, attack: attack + magic, defense: defense + magic }
}

// All inventory changes replace the array. Reuse its bonuses while resolving
// a group attack, and release the cached entry when the old array goes away.
const cache = new WeakMap<string[], ReturnType<typeof readEquipment>>()
export function equipment(inventory: string[]) {
  if (!cache.has(inventory)) cache.set(inventory, readEquipment(inventory))
  return cache.get(inventory)
}

// Flavor belongs to the carrier, independently of the power it happens to hold.
const signs: Record<string, string> = {
  doll: "A loose stitch in the doll’s side draws tight.",
  scroll: "A line of ink glows on the scroll.",
  orb: "Light swirls inside the orb.",
  lantern: "The lantern flares.",
  lamp: "The lamp burns blue.",
  book: "The book opens of its own accord.",
  wand: "A spark leaps from the tip of the wand.",
  ring: "The ring tightens around your finger.",
  coin: "The coin turns over in your pocket.",
  skull: "The skull’s teeth click together.",
  "tarot deck": "A card turns over in the tarot deck.",
  hourglass: "The sand in the hourglass runs upward.",
  dice: "The dice rattle.",
  sword: "A thread of light runs along the sword’s edge.",
  dagger: "The dagger gives a low, clear note.",
  staff: "The staff trembles in your grip.",
  bow: "The bowstring sings.",
  flute: "A single note sounds from the flute.",
  horn: "The horn sounds softly.",
  quill: "The quill traces a sign in the air.",
  compass: "The compass needle spins.",
  mask: "The mask draws a breath.",
  mirror: "A ripple crosses the mirror.",
  censer: "Smoke curls from the censer.",
  cube: "The corners of the cube light up.",
  gem: "A spark flickers deep in the gem.",
  carpet: "The fringe of the carpet stirs.",
  egg: "Something taps inside the egg.",
  "chess piece": "The chess piece rocks on its base.",
}

function sign(item: string) {
  const object = deAAn(item)
    .replace(/^sharpened /, "")
    .replace(prefix, "")
    .replace(suffix, "")
  if (Object.hasOwn(signs, object)) return signs[object]
  if (isWeapon(object)) return `The ${object} hums in your hand.`
  if (isArmor(object)) return `The ${object} shimmers.`
  return `The ${object} grows warm.`
}

export type MagicState = {
  spent?: string[]
  restored?: boolean
  revived?: boolean
  vitality?: boolean
  invoked?: boolean
  empowered?: boolean
  streak?: { id: number; bonus: number }
  retaliation?: number[]
  drained?: number[]
  venom?: number
  poisonedThisTurn?: number
  chilled?: number
  staggered?: number
  charmed?: number
  ward?: boolean
  growth?: number
  escape?: "flying" | "invisibility"
  battle?: { heroism?: boolean; resistance?: boolean; poison?: boolean }
}

// A phase owns its changes. Never mutate the caller's turn, inventory or
// previously saved room state. Effects are printed even on the turn we move.
export function magicPhase(state: { player: Player; id: number; magic?: MagicState; effects?: TurnEffect[] }) {
  const { items } = equipment(state.player.inventory)
  const magic = { ...state.magic }
  const effects = [...(state.effects ?? [])]
  const key = (power: Power) => state.id + ":" + power
  const ready = (power: Power) => !!items[power] && !magic.spent?.includes(key(power))
  function cast(power: Power, effect: string, once = false) {
    if (once) magic.spent = [...(magic.spent ?? []), key(power)]
    effects.push(sign(items[power]) + " " + effect)
  }
  return { magic, effects, ready, cast, items }
}
