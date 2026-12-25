// Watabou's boss_adj and boss_noun, including their original weights.
// Keep both lists in order for seeded games with unrecognized titles.
const adjectives = [
  "serpent",
  "viper",
  "spider",
  "raven",
  "dread",
  "mad",
  "shadow",
  "dark",
  "blood",
  "cursed",
  "iron",
  "golden",
  "diamond",
  "jade",
  "storm",
  "fire",
  "ice",
  "void",
  "purple",
  "black",
  "red",
  "white",
  "vampire",
  "undead",
  "zombie",
  "silent",
  "moon",
  "immortal",
  "shadow",
  "fallen",
  "obsidian",
  "scarlet",
  "great",
  "one-eyed",
  "lich",
  "amber",
  "leper",
  "grey",
  "blind",
  "demon",
  "blasphemous",
] as const

const nouns = [
  "king",
  "queen",
  "prince",
  "emperor",
  "lord",
  "lady",
  "baron",
  "magus",
  "savant",
  "titan",
  "god",
  "dragon",
  "one",
  "master",
  "general",
  "beast",
  "knight",
  "witch",
  "lady",
  "reaper",
  "messiah",
  "priest",
  "oracle",
] as const

type BossNoun = (typeof nouns)[number]
type BossAdjective = (typeof adjectives)[number]

type Theme = {
  places: string[]
  nouns: BossNoun[]
  adjectives?: BossAdjective[]
}

// One Page Dungeon 1.2.7's dung_noun, including both expansions of fort{ress}.
// The chosen noun also determines which followers getEliteNoun supplies.
const themes: Theme[] = [
  { places: ["abbey", "monastery", "chapel", "basilica"], nouns: ["priest", "oracle", "messiah"] },
  { places: ["temple", "shrine", "sanctum"], nouns: ["priest", "oracle", "god"] },
  { places: ["library", "archive", "observatory", "asylum"], nouns: ["savant", "magus", "witch"] },
  { places: ["castle", "palace"], nouns: ["king", "queen", "prince", "emperor"] },
  { places: ["house", "manor", "mansion", "hall", "halls", "chambers"], nouns: ["lord", "lady", "baron"] },
  {
    places: ["fort", "fortress", "citadel", "stronghold", "keep", "hold", "prison"],
    nouns: ["general", "knight", "lord"],
  },
  { places: ["dungeon"], nouns: ["master", "baron", "knight"] },
  { places: ["vault"], nouns: ["dragon", "knight", "magus"] },
  { places: ["lair", "den", "maze", "labyrinth"], nouns: ["beast", "dragon", "titan"] },
  {
    places: ["catacombs", "crypt", "tomb", "mausoleum", "sepulcher", "pyramid"],
    nouns: ["reaper", "priest", "king", "knight"],
    adjectives: ["undead", "vampire", "lich", "fallen", "immortal"],
  },
]

// Called only when the title does not already name a boss. Watabou puts
// the place at the end of "Shadowmist Monastery" or before "of" in
// "Monastery of Dread Palm". Only borrow words in its boss vocabulary.
export function bossVocabulary(title: string) {
  const [place, description] = title
    .trim()
    .toLowerCase()
    .split(/\s+of\s+/, 2)
  const words = place.split(/\s+/)
  const type = words.pop()
  const theme = themes.find(({ places }) => places.includes(type))
  if (!theme) return { adjectives, nouns }

  const motif = description?.replace(/^the /, "").split(" ")[0] ?? words.pop()
  const match = adjectives.find((adj) => (description ? motif === adj : motif?.startsWith(adj)))
  return { adjectives: match ? [match] : theme.adjectives ?? adjectives, nouns: theme.nouns }
}
