// Correct Watabou's wording only at display time. Original strings identify
// items, encounters and story patterns, and the original filenames are URLs.
const corrections: Record<string, string> = {
  undeground: "underground",
  millenium: "millennium",
  terryfying: "terrifying",
  "specie of": "species of",
  incenerated: "incinerated",
  crystalized: "crystallized",
  jellyfied: "jellified",
  tattoed: "tattooed",
  resistence: "resistance",
  resurection: "resurrection",
  niddle: "needle",
  niddles: "needles",
  elfs: "elves",
  wolfs: "wolves",
  werewolfs: "werewolves",
  "weak of starvation": "weak from starvation",
  "needs help to get out from": "needs help to get out of",
  "checking the content of": "checking the contents of",
  "their center of operation": "their center of operations",
  "a scale mail": "a suit of scale mail",
  "a chainmail": "a suit of chainmail",
}

const wording = new RegExp(`\\b(?:${Object.keys(corrections).join("|")})\\b`, "gi")

// Watabou's mystery_item puts every trait before the noun. Match only known
// traits and keep compound nouns together without taking in surrounding prose.
const mysteryItem = new RegExp(
  "\\b(mysterious|strange|uncanny|weird), (?:" +
    "(covered with (?:glyphs|runes|hieroglyphs|carvings|sigils)|made of an unknown material)|" +
    "(ice-cold|warm|sticky) to touch|" +
    "((?:slightly )?(?:vibrating|humming|glowing|sparkling|translucent)|unnaturally (?:light|heavy)|whispering|singing|bleeding|smoking|burning)" +
    ") ((?:(?:tarot|looking|chess|long|leather|scale) )?[a-z-]+)\\b",
  "gi"
)

export function formatDungeonText(text = ""): string {
  return text
    .replace(wording, (match) => {
      const replacement = corrections[match.toLowerCase()]
      // Signs are in capitals. Titles and sentence openings capitalize the first letter.
      if (match === match.toUpperCase()) return replacement.toUpperCase()
      if (match[0] === match[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1)
      return replacement
    })
    .replace(mysteryItem, (_, adjective, after, feel, before, noun: string) => {
      const item = noun.replace(/^(chainmail|scale mail)(s?)$/, "suit$2 of $1").replace(/^dice(s?)$/, "set$1 of dice")
      if (after) return `${adjective} ${item} ${after}`
      if (feel) return `${adjective} ${item}, ${feel} to the touch`
      return `${adjective} ${before} ${item}`
    })
    .replace(/\b([Aa]) (?=(?:iron|hourglass|elf|ogre|orc|eagle|owl|ant|ape|octopus|alligator)\b)/g, "$1n ")
    .replace(/\b([Aa])n (?=one-(?:eyed|armed)\b)/g, "$1 ")
    .replace(/\b(a pack of [\w -]+) have made its (home|lair) here\b/g, "$1 has made its $2 here")
    .replace(/\b(catacombs|halls|chambers) has changed hands\b/g, "$1 have changed hands")
}
