import { creatureTraits } from "./creatureTraits"
import type { BossDeath, Enemy, Room } from "./dungeon"
import type { DungeonAnalysis } from "./parseDungeon"
import { capitalize, RandomNumberGenerator, toThe } from "./utilties"

type Setting = Pick<DungeonAnalysis, "seed" | "title" | "story" | "roomFeatures">

// A seed can be regenerated with different tags. Check the actual cast and
// setting before using a line written for a particular encounter.
function writtenEnding(
  { seed, title, story }: Setting,
  name: string,
  wet: boolean,
  columns: number
): BossDeath | undefined {
  switch (seed) {
    case 8422044:
      if (title === "Frozen Castle of the Ice Dragon" && name === "The ghost of the Ice Dragon")
        return [
          "The ghost of the Ice Dragon spreads its wings.",
          "For a moment their whole span is traced in frost on the walls. Then the frost begins to melt.",
        ]
      break
    case 626853196:
      if (title === "Forgotten Library of the Silent Savant" && name === "The Silent Savant")
        return [
          "The Silent Savant raises a trembling finger to his lips and dies.",
          "Somewhere in the library, a page turns.",
        ]
      break
    case 1778191351:
      if (title === "Mountain Stronghold of the Storm Titan" && name === "The Storm Titan")
        return [
          "The Storm Titan falls to one knee. Then the other.",
          "A moment later, thunder rolls through the mountain.",
        ]
      break
    case 1525384719:
      if (title === "Sunken Temple of the Jade God" && name === "The ghost of the Jade God" && wet && columns === 12)
        return [
          "The ghost of the Jade God fades.",
          "Its reflection remains in the water a moment longer, kneeling among the twelve columns.",
        ]
      break
    case 1632393232:
      if (title === "Duskstar House" && name === "The Blood Lady" && /devastating fire/.test(story))
        return ["The Blood Lady falls.", "For a moment you smell smoke and hear the old house burning."]
      break
    case 772330904:
      if (title === "Forbidden Observatory of the Moon Magus" && name === "The Moon Magus" && wet)
        return ["The Moon Magus falls into the water.", "A hundred broken moons slowly become one."]
      break
    case 1008358264:
      if (title === "Labyrinth of the Shadows" && name === "The Blind Basilisk")
        return [
          "The Blind Basilisk thrashes once and lies still.",
          "Its last hiss winds through the labyrinth and reaches you again from behind.",
        ]
      break
    case 172278011:
      if (title === "Frozen Castle of the Ice Queen" && name === "The Ice Queen")
        return [
          "The Ice Queen lifts a hand as if to command you to stop.",
          "A fine crack runs from her fingertips to her heart.",
        ]
      break
    case 800881816:
      if (title === "Shattered Fortress of the Obsidian Titan" && name === "The Obsidian Titan")
        return [
          "A single crack appears across the Obsidian Titan’s chest. Then a thousand.",
          "The fortress trembles as the Titan comes apart.",
        ]
      break
    case 77571087:
      if (title === "Lost Labyrinth of the Blind Oracle" && name === "The ghost of the Blind Oracle")
        return [
          "“Ah,” whispers the ghost of the Blind Oracle. “Here we are.”",
          "For the first time, the Oracle looks you straight in the eye. Then the ghost is gone.",
        ]
      break
    case 696970859:
      if (title === "Ancient Pyramid of the Immortal Queen" && name === "The Immortal Queen")
        return [
          "The Immortal Queen looks down at her hands.",
          "In the time it takes her to fall, a thousand years catch up with her.",
        ]
      break
    case 176123081:
      if (title === "Ironcrest Fort" && name === "The Iron Titan")
        return [
          "The Iron Titan topples with the sound of a great bell.",
          "Long after the echoes die away, you can feel it ringing in your teeth.",
        ]
      break
    case 805340500:
      if (title === "Twilight Keep of the Shadow King" && name === "The ghost of the Shadow King")
        return [
          "The ghost of the Shadow King bows to you and fades.",
          "For a moment, the shadow you cast on the floor wears a crown.",
        ]
      break
    case 1573224432:
      if (title === "Ebonwing Mansion" && name === "The Dark Baron" && /sparrows/.test(story))
        return [
          "The Dark Baron falls with a crash.",
          "All the sparrows in the mansion take wing at once. For a breath the house itself seems ready to fly.",
        ]
      break
    case 1312551429:
      if (title === "Sepulcher of the Lich Reaper" && name === "The Lich Reaper" && wet && columns === 10)
        return [
          "The Lich Reaper crumples into the shallows.",
          "A procession of pale figures files past the ten columns, leaving no ripples in the water.",
        ]
      break
    case 738888258:
      if (title === "Deathcrown Mausoleum" && name === "The Undead King")
        return [
          "The Undead King lies down with great care.",
          "He folds his hands across his breast. This time they stay folded.",
        ]
      break
    case 1790616402:
      if (title === "Forgotten Library of the Blind Savant" && name === "The Blind Savant" && /fire/.test(story))
        return [
          "The Blind Savant dies reciting a passage from memory.",
          "You find yourself repeating the last few words, as if to save them from the fire.",
        ]
      break
    case 1082759455:
      if (title === "Forbidden Observatory of the Void Magus" && name === "The Void Magus")
        return [
          "The Void Magus falls away into the dark.",
          "For one sickening instant you see how far apart the stars are. Then you feel stone underfoot again.",
        ]
  }
}

// Give the body the first line. A title like "Serpent Queen" only lends
// its serpent imagery to the second. Ghosts never perform physical actions.
function lastAct(name: string, traits: ReturnType<typeof creatureTraits>, pick: (...lines: string[]) => string) {
  const subject = name.replace(/^The /, "the ")
  const noun = name.split(" ").pop().toLowerCase()
  if (traits.spectral) {
    if (noun === "beast") return `${name} springs at you and scatters like mist upon your skin.`
    if (noun === "knight") return `${name} kneels, growing fainter with every heartbeat.`
    if (noun === "dragon") return `${name} folds its vast wings and fades from sight.`
    return pick(
      `${name} grows thin as smoke and comes apart.`,
      `You can see the wall through ${subject}. Then only the wall.`,
      `${name} flickers once and vanishes.`
    )
  }
  if (traits.fireBreathing) return `The last breath of ${subject} comes out in sparks.`
  if (noun === "hydra") return `The heads of ${subject} fall one by one. The last snaps once at empty air.`
  if (noun === "dragon" || noun === "wyvern") return `${name} beats its wings once, hard, and crashes to the ground.`
  if (noun === "sphinx") return `${name} settles its chin upon its paws and closes its eyes for the last time.`
  if (noun === "basilisk") return `The jaws of ${subject} snap shut. Its tail gives one last twitch.`
  if (noun === "manticore") return `${name} sinks to the ground. The sting is the last thing to drop.`
  if (noun === "chimera") return `${name} dies in a chorus of different voices.`
  if (noun === "beholder") return `One by one the eyes of ${subject} close. The great eye closes last.`
  if (traits.body === "serpentine") return `The coils of ${subject} loosen and lie still.`
  if (traits.body === "beast") return `${name} makes one last leap and falls short at your feet.`
  if (traits.body === "construct") return `${name} takes one more step. Deep inside it, something breaks.`
  if (traits.body === "giant" && /one-eyed/i.test(name)) return `${name} falls, still trying to keep you in sight.`
  if (traits.body === "giant")
    return pick(`${name} pitches forward. The ground heaves.`, `${name} sways, then falls like a great tree.`)
  if (noun === "reaper") return `${name} reaches past you as it falls, grasping at something you cannot see.`
  if (traits.undead && noun === "priest") return `${name} raises two fingers in a last, crooked blessing and collapses.`
  if (traits.undead)
    return pick(`${name} goes limp, like a puppet with cut strings.`, `${name} crumples in a heap of ancient bones.`)
  switch (noun) {
    case "knight":
      return `${name} sinks to one knee, bows low and falls forward.`
    case "general":
      return pick(
        `${name} dies in the middle of an order.`,
        `${name} falls facing you, as straight as a spear.`,
        `${name} stands very straight, salutes you and falls.`
      )
    case "oracle":
      return pick(`${name} mouths a last prediction. No sound comes.`, `“So soon?” asks ${subject}, and dies.`)
    case "priest":
    case "messiah":
      return pick(`${name} dies with a prayer half spoken.`, `${name} reaches up with both hands, then falls.`)
    case "witch":
    case "magus":
    case "savant":
      return pick(
        `${name} dies tracing a sign in the air.`,
        `The last spell of ${subject} breaks off on a single syllable.`
      )
    case "god":
      return pick(
        `${name} dies with a small, astonished sigh.`,
        `${name} cries out and falls. The voice is human.`,
        `The last breath of ${subject} blows your hair back.`
      )
    case "queen":
      return pick(
        `${name} falls, one hand still raised for silence.`,
        `${name} draws a last breath and lets it go slowly.`
      )
    case "king":
    case "emperor":
      return pick(
        `At last, ${subject} bows. Then falls.`,
        `${name} dies struggling to speak.`,
        `${name} makes one last gesture of dismissal and slumps to the ground.`
      )
    case "prince":
      return `${name} stumbles, looks back for help and falls.`
    default:
      return pick(
        `${name} falls at your feet.`,
        `${name} folds slowly to the floor.`,
        `${name} takes one last, faltering step and falls.`
      )
  }
}

// Each image stands alone. Imply nothing about unexplored rooms, rewards,
// changes to the map, or whether anyone else in the fight is still standing.
function motif(name: string, wet: boolean) {
  if (/\bone-eyed\b/i.test(name)) return "A single pale light winks out."
  if (/\bblind\b/i.test(name)) return "For an instant you stand in utter darkness. Then your sight returns."
  if (/\bfallen\b/i.test(name)) return "The air is full of the sound of marching feet, receding into the distance."
  if (/\bgrey\b/i.test(name)) return "The color drains from the room and seeps back by degrees."
  if (/\b(ice|frozen)\b/i.test(name)) return "A trickle of meltwater finds its way between the stones."
  if (/\bstorm\b/i.test(name)) return "A flash of lightning casts your shadow on the wall. The thunder never comes."
  if (/\b(fire|ember)\b/i.test(name) && /\bghost\b/.test(name)) return "Its ashes drift upward, bright as sparks."
  if (/\b(fire|ember)\b/i.test(name))
    return "A little red light lingers in the cracks between the stones, then goes out."
  if (/\bshadow\b/i.test(name)) return "Your shadow draws back across the floor to meet your heels."
  if (/\bimmortal\b/i.test(name)) return "You wait for the next breath. It never comes."
  if (/\b(vampire|lich)\b/i.test(name)) return "The cold at the back of your neck lets go."
  if (/\b(undead|zombie)\b/i.test(name)) return "The smell of freshly turned earth fills the room."
  if (/\b(iron|steel)\b/i.test(name)) return "Every scrap of iron in the room hums in the same low key."
  if (/\b(gold|golden|amber)\b/i.test(name)) return "The last of the golden light slips up the walls and is gone."
  if (/\bjade\b/i.test(name)) return "A soft green light lingers on your palms."
  if (/\b(diamond|obsidian)\b/i.test(name)) return "A sound like breaking glass runs through the stone beneath you."
  if (/\b(blood|scarlet|red)\b/i.test(name))
    return "A pulse beats once in the walls. After that you hear only your own."
  if (/\b(serpent|viper)\b/i.test(name))
    return wet
      ? "A long wake winds across the water. There is nothing at its head."
      : "A long hiss slips away along the floor."
  if (/\bspider\b/i.test(name)) return "A thousand fine threads brush your face as they break."
  if (/\bmoon\b/i.test(name)) return "A disc of pale light wanes to a crescent on the floor, then disappears."
  if (/\bvoid\b/i.test(name)) return "For the space of a heartbeat, even the sound of your own breathing is gone."
  if (/\bsilent\b/i.test(name))
    return "You hear the faint scratch of your sleeve against your side. It seems terribly loud."
  if (/\bdemon\b/i.test(name)) return "A breath of furnace heat rises through the floor."
  if (/\bdread\b/i.test(name)) return "Your hands are shaking. Only now do you notice."
  if (/\bcursed\b/i.test(name)) return "You feel a weight lift from your chest that you never knew was there."
  if (/\braven\b/i.test(name)) return "You hear the beat of wings, hundreds of them, wheeling away overhead."
  if (/\bwhite\b/i.test(name)) return "A little snow falls, quite impossibly, inside the room."
  if (/\bmad\b/i.test(name))
    return "A little laugh escapes into the dark. From somewhere in the distance comes an answer."
  if (/\b(black|dark)\b/i.test(name)) return "The dark recedes from the edges of your sight."
}

function placeEcho(title: string) {
  const place = title.toLowerCase().split(" of ")[0].split(" ").pop()
  switch (place) {
    case "abbey":
    case "chapel":
    case "basilica":
    case "monastery":
      return "Somewhere high above, a bell tolls once."
    case "shrine":
    case "temple":
    case "sanctum":
      return "A murmur of voices rises all around you, soft as a congregation at prayer."
    case "tomb":
    case "mausoleum":
    case "sepulcher":
    case "crypt":
    case "catacombs":
      return "All around you the long dead seem to breathe out together."
    case "pyramid":
      return "A thin stream of sand begins to fall from the ceiling."
    case "library":
    case "archive":
      return "You hear the soft thump of a heavy book closing."
    case "observatory":
      return "A pinprick of light crosses the ceiling like a falling star."
    case "maze":
    case "labyrinth":
      return "An echo goes wandering down the passages, looking for a way out."
    case "vault":
      return "A low note sounds in the stone, too deep to hear except in your bones."
    case "castle":
    case "palace":
      return "For a moment the air is thick with the whispers of a court in mourning."
    case "mansion":
    case "manor":
    case "house":
      return "A long sigh passes through the house, from room to room."
    case "prison":
      return "Far off in the dark, a chain rattles against a wall."
    case "fort":
    case "fortress":
    case "citadel":
    case "hold":
    case "keep":
    case "stronghold":
      return "From the battlements comes the faint, clear call of a horn."
    case "asylum":
      return "For a moment you hear a hundred people whispering your name."
    case "den":
    case "lair":
      return "A cold draught brings the smell of the world outside."
    case "hall":
    case "halls":
    case "chambers":
      return "Dust rains down the whole length of the hall."
  }
}

function storyEcho(story: string) {
  if (/destroyed .*battle/.test(story)) return "The clash of a long-dead battle rings in your ears."
  if (/destroyed .*earthquake/.test(story))
    return "The floor lurches under you, just as it did on the day of the earthquake."
  if (/destroyed .*fire/.test(story)) return "For a few breaths the air tastes of ashes."
  if (/destroyed .*flood/.test(story)) return "Deep in the stone you hear the roar of rushing water."
  if (/\b(coast|shore|island)\b/.test(story)) return "Even here you can hear the sea."
  if (/\bmountains?\b/.test(story))
    return "High above, a stone breaks loose. You hear it strike the slope again and again."
  if (/\bwoodland\b/.test(story)) return "The scent of wet leaves steals into the room."
}

export function compileBossDeath(enemy: Enemy, room: Room, setting: Setting): BossDeath {
  const name = capitalize(toThe(enemy.name))
  const traits = creatureTraits(enemy)
  if (traits.invisible)
    return [`You hear the last breath of ${toThe(enemy.name)}.`, "The air beside you is still again."]

  const { water, columns } = setting.roomFeatures(room)
  const ending = writtenEnding(setting, name, water.length > 0, columns.length)
  if (ending) return ending

  // Keep the entire choice local to compilation, independent of combat and loot.
  const wording = new RandomNumberGenerator(setting.seed ?? 42)
  const pick = (...lines: string[]) => lines[wording.nextInt(0, lines.length)]
  const fall = lastAct(name, traits, pick)
  const theme = motif(name, water.length > 0)
  if (theme && (traits.body === "hydra" || traits.body === "giant" || /\b(spider|storm|ice)\b/i.test(name)))
    return [fall, theme]
  const echoes = [
    placeEcho(setting.title),
    storyEcho(setting.story),
    traits.spectral ? "This time, death holds." : undefined,
    water.length ? "A single ripple travels across the water against the others." : undefined,
    columns.length > 1 ? "A shudder passes from column to column." : undefined,
    room.rotunda ? "A whisper circles the chamber and dies away behind you." : undefined,
  ].filter(Boolean)
  const settingEcho = echoes.length
    ? pick(...echoes)
    : pick("Dust drifts from the ceiling like fine snow.", "The stones beneath your feet are warm.")
  const aftermath = theme && (!echoes.length || wording.getNext() < 0.6) ? theme : settingEcho
  return [fall, aftermath]
}
