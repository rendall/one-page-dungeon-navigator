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

export function formatDungeonText(text = ""): string {
  return text
    .replace(wording, (match) => {
      const replacement = corrections[match.toLowerCase()]
      // Signs are in capitals. Titles and sentence openings capitalize the first letter.
      if (match === match.toUpperCase()) return replacement.toUpperCase()
      if (match[0] === match[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1)
      return replacement
    })
    .replace(/\b([Aa]) (?=(?:iron|hourglass|elf|ogre|orc|eagle|owl|ant|ape|octopus|alligator)\b)/g, "$1n ")
    .replace(/\b([Aa])n (?=one-(?:eyed|armed)\b)/g, "$1 ")
    .replace(/\b(a pack of [\w -]+) have made its (home|lair) here\b/g, "$1 has made its $2 here")
    .replace(/\b(catacombs|halls|chambers) has changed hands\b/g, "$1 have changed hands")
}
