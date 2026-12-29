import type { Enemy } from "./dungeon"

// Compiler only. A title like "Spider Queen" describes a queen, not a spider.
// Perception and modifiers are independent of anatomy (e.g. an undead hydra).
function bodyOf(name: string) {
  if (/\bhydra$/i.test(name)) return "hydra"
  if (/\b(spider|scorpion|ant|beetle|wasp)$/i.test(name)) return "many-legged"
  if (/\b(serpent|snake|worm|wyrm)$/i.test(name)) return "serpentine"
  if (/\b(eagle|owl|crow|bat|wyvern|hawk|griffin)$/i.test(name)) return "winged"
  if (/\b(golem|automaton|construct)$/i.test(name)) return "construct"
  if (/\b(slime|ooze|jelly|blob)$/i.test(name)) return "amorphous"
  if (/\b(dragon|lizard|basilisk)$/i.test(name)) return "scaled"
  if (/\b(rat|wolf|bear|mammoth|beast|manticore|chimera|sphinx)$/i.test(name)) return "beast"
  if (/\bbeholder$/i.test(name)) return "beholder"
  if (/\bskeleton$/i.test(name)) return "skeleton"
  if (
    /\b(queen|lady|king|prince|lord|baron|emperor|knight|templar|general|champion|master|gladiator|warrior|soldier|captain|guard)$/i.test(
      name
    )
  )
    return "humanoid"
  if (/\b(priest|wizard|witch|magus|savant|mage|oracle|messiah|sorcerer)$/i.test(name)) return "caster"
  if (/\b(ogre|titan|giant)$/i.test(name)) return "giant"
  return "unknown"
}

// The combat rules and the compiler must recognize the same creatures,
// including older cached enemies that only have a descriptive name.
function spectral({ name, statuses }: Enemy) {
  return statuses.includes("spectral") || /\b(ghost|spectral|wraith|apparition|phantom)\b/i.test(name)
}

function undead({ name, statuses }: Enemy) {
  return statuses.includes("undead") || /\b(undead|skeleton|zombie|revenant|lich)\b/i.test(name)
}

export function isUndeadOrSpectral(enemy: Enemy) {
  return spectral(enemy) || undead(enemy)
}

export function creatureTraits(enemy: Enemy) {
  const { name, statuses } = enemy
  return {
    body: bodyOf(name),
    invisible: statuses.includes("invisible") || /\binvisible\b/i.test(name),
    spectral: spectral(enemy),
    undead: undead(enemy),
    fireBreathing: statuses.includes("fire-breathing") || /\bfire-breathing\b/i.test(name),
  }
}

// Each line must make sense on its own. A heavy opening hit can skip straight
// to the last one. Perception takes precedence over visible physical details.
type Lines = [string, string, string]

function lines(enemy: Enemy, traits: ReturnType<typeof creatureTraits>): Lines {
  if (traits.invisible)
    return ["You hear a sharp hiss.", "A low groan answers the blow.", "You hear a faint, uneven rasp."]
  if (traits.spectral) return ["Its outline flickers.", "Its shape blurs.", "Only a faint outline remains."]
  switch (traits.body) {
    case "hydra":
      return ["Its heads draw back.", "One head hangs low.", "Its many heads droop."]
    case "many-legged":
      return ["It scuttles back.", "Its legs tremble.", "Its legs buckle."]
    case "serpentine":
      return ["It coils tightly.", "Its coils loosen.", "It can barely stir."]
    case "winged":
      return ["Its wings flare.", "A wing dips.", "Its wings hang limp."]
    case "construct":
      return ["A fine crack appears.", "Cracks spread across its frame.", "It barely holds together."]
    case "amorphous":
      return ["Its surface ripples.", "It sags.", "It barely holds its shape."]
    case "scaled":
      return ["It draws back.", "Its tail drags.", "It can barely lift its head."]
    case "beast":
      return ["It flinches.", "It stumbles.", "Its legs buckle."]
    case "beholder":
      return ["It blinks.", "Its gaze wavers.", "Its eye almost closes."]
    case "skeleton":
      return ["Its bones rattle.", "A bone cracks.", "It barely holds together."]
    case "humanoid":
      if (/\b(queen|lady)$/i.test(enemy.name)) return ["She flinches.", "She reels.", "She can barely stand."]
      if (/\b(king|prince|baron|emperor)$/i.test(enemy.name))
        return ["He flinches.", "He staggers.", "He struggles to stand."]
      return ["Their guard slips.", "They reel.", "They can barely stand."]
    case "caster":
      return ["They draw back.", "Their hands tremble.", "They sway on their feet."]
    case "giant":
      return ["It grunts.", "It sways.", "Its knees buckle."]
    default:
      return ["It recoils.", "It falters.", "It barely moves."]
  }
}

export function compileReactions(enemy: Enemy, fromStory: boolean): Enemy["reactions"] {
  if (enemy.class === "peon") return
  const traits = creatureTraits(enemy)
  const [first, serious, last] = lines(enemy, traits)
  const physical = !traits.invisible && !traits.spectral
  if (enemy.class === "elite") {
    // Let successive guards react differently without drawing a combat roll.
    const simple = physical && (traits.body === "humanoid" || traits.body === "unknown")
    const brief = ["They stagger.", "They falter.", "They reel."]
    return { "near defeat": simple ? brief[enemy.id % brief.length] : last }
  }

  const reactions: Enemy["reactions"] = {
    "badly wounded": physical && traits.fireBreathing ? "Smoke curls from its mouth." : serious,
    "near defeat": last,
  }
  if (enemy.class === "boss" || fromStory) {
    reactions.wounded = first
    if (physical && traits.undead && traits.body !== "skeleton") {
      reactions.wounded = traits.body === "hydra" ? "Its heads jerk back in unison." : "A dry rattle answers the blow."
    }
  }
  return reactions
}
