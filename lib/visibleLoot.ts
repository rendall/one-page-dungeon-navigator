import { prefix, suffix } from "./enchantments"
import { aAn, deAAn, toList } from "./utilties"

// Watabou's mysterious_trait, magic_adj, spell and weapon_spell. Keep the
// actual items intact for inventory, combat, trades and the expedition summary.
const touch =
  /^(?:weird|strange|uncanny|mysterious), (unnaturally (?:light|heavy)|(?:ice-cold|warm|sticky) to touch) (.+)$/i
function appearance(item: string) {
  const name = deAAn(item)
  const tactile = name.match(touch)
  const plain = (tactile?.[2] ?? name).replace(prefix, "").replace(suffix, "")
  if (plain === name) return item
  if (plain === "scale mail") return "a suit of scale mail"
  if (plain === "hourglass") return "an hourglass"
  return aAn(plain)
}

export function visibleLoot(items: string[]) {
  const visible = toList(items.map(appearance))
  const feel = items.length === 1 && deAAn(items[0]).match(touch)?.[1]
  const identified = feel ? visible : toList(items)
  return {
    visible,
    // Only change articles at the start of an item, e.g. keep "made of an unknown material".
    taken: identified.replace(/(^|, | and )an? /g, "$1the "),
    discovery: feel ? ". It feels " + feel.replace(" to touch", "") : "",
  }
}
