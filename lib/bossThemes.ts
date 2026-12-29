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

// The order also determines the seeded roll for ordinary monsters.
export const watabouMonsters = [
  "dragon",
  "basilisk",
  "manticore",
  "beholder",
  "sphinx",
  "chimera",
  "hydra",
  "wyvern",
  "wyrm",
] as const

type BossNoun = (typeof nouns)[number] | (typeof watabouMonsters)[number]
type BossAdjective = (typeof adjectives)[number]

type Theme = {
  places: string[]
  nouns: BossNoun[]
  adjectives?: BossAdjective[]
}

// Mark the two roster extensions as pure so webpack can omit the compiler
// vocabulary from the browser even when targeting ES5.
const dungeonBosses = /* @__PURE__ */ (watabouMonsters as readonly BossNoun[]).concat("beast", "titan")
const burialAdjectives: BossAdjective[] = ["undead", "vampire", "lich", "fallen", "immortal"]
const fortifications = ["fort", "fortress", "citadel", "stronghold", "keep", "hold", "prison"]

// One Page Dungeon 1.2.7's dung_noun, including both expansions of fort{ress}.
// The chosen noun also determines which followers getEliteNoun supplies.
const themes: Theme[] = [
  { places: ["abbey", "monastery", "chapel", "basilica"], nouns: ["priest", "oracle", "messiah"] },
  { places: ["temple", "shrine", "sanctum"], nouns: ["priest", "oracle", "god", "sphinx", "titan"] },
  { places: ["library", "archive", "observatory", "asylum"], nouns: ["savant", "magus", "witch", "beholder"] },
  { places: ["castle", "palace"], nouns: ["king", "queen", "prince", "emperor", "dragon"] },
  { places: ["house", "manor", "mansion", "hall", "halls", "chambers"], nouns: ["lord", "lady", "baron"] },
  { places: fortifications, nouns: ["general", "knight", "lord", "wyvern", "titan"] },
  { places: ["dungeon"], nouns: dungeonBosses },
  { places: ["vault"], nouns: ["dragon", "wyrm", "sphinx", "beholder", "magus"] },
  { places: ["lair", "den"], nouns: ["dragon", "hydra", "manticore", "chimera", "wyvern", "wyrm", "beast"] },
  { places: ["maze", "labyrinth"], nouns: ["beholder", "sphinx", "basilisk", "chimera", "beast", "titan"] },
  {
    places: ["catacombs", "crypt", "tomb", "mausoleum", "sepulcher"],
    nouns: ["reaper", "priest", "king", "wyrm", "beast", "hydra", "basilisk"],
    adjectives: burialAdjectives,
  },
  { places: ["pyramid"], nouns: ["sphinx", "basilisk", "priest", "god", "king"], adjectives: burialAdjectives },
]

// Watabou puts the place at the end of "Shadowmist Monastery" or
// before "of" in "Monastery of Dread Palm".
function titleParts(title: string) {
  const [place, description] = title
    .trim()
    .toLowerCase()
    .split(/\s+of\s+/, 2)
  const words = place.split(/\s+/)
  const type = words.pop()
  return { type, description, prefix: words.pop() }
}

export function bossVocabulary(title: string) {
  const { type, description, prefix } = titleParts(title)
  const theme = themes.find(({ places }) => places.includes(type))
  if (!theme) return { adjectives, nouns }

  const motif = description?.replace(/^the /, "").split(" ")[0] ?? prefix
  const match = adjectives.find((adj) => (description ? motif === adj : motif?.startsWith(adj)))
  return { adjectives: match ? [match] : theme.adjectives ?? adjectives, nouns: theme.nouns }
}

const guard = ["Warden", "Champion", "Myrmidon", "Golem"]
const hunt = ["Hunter", "Tracker", "Wolf", "Berserker"]
const watchers = ["Seer", "Sentinel", "Arbiter", "Oracle"]
const cult = ["Cultist", "Lamia", "Invoker", "Zealot"]

// Selecting the group is deterministic. Only the individual follower takes a roll.
export function creatureFollowers(noun: string, title: string): readonly string[] | undefined {
  switch (noun) {
    case "dragon":
    case "titan":
      return guard
    case "beast":
    case "manticore":
    case "chimera":
      return hunt
    case "wyvern":
      return fortifications.includes(titleParts(title).type) ? guard : hunt
    case "basilisk":
    case "beholder":
    case "sphinx":
      return watchers
    case "hydra":
      return cult
    case "wyrm":
      return titleParts(title).type === "vault" ? guard : cult
  }
}
