import { Artwork, parseArtwork } from "./artwork"
import { capitalize, deCapitalize, toThe } from "./utilties"

// Match what the person is doing first. The same occupation can appear in
// many situations, and only an idle smith is available to work on a blade.
type PersonRule = [RegExp, (who: string, detail?: string) => string]

const situations = {
  hunger: [/^weak of starvation$/, (who) => `Give rations to ${who}`],
  sick: [/^(mortally wounded|looking sick)$/, (who) => `Give a potion of healing to ${who}`],
  cage: [/^locked in a cage$/, (who) => `Free ${who} with lockpicks`],
  chains: [/^chained to the wall$/, (who) => `Pry off ${who}'s chains with a crowbar`],
  tied: [/^(?:tightly )?tied to a stake$/, (who) => `Untie ${who}`],
  ambush: [/^lying in ambush$/, (who) => `Confront ${who}`],
  cook: [/^cooking over a campfire$/, (who) => `Share ${who}'s fire`],
  fallen: [/^standing over a killed (.+)$/, (who, foe) => `Ask ${who} about the dead ${foe}`],
  hiding: [/^trying to hide (.+) behind their back$/, (who) => `Ask what ${who} is hiding`],
  examining: [/^examining (.+)$/, (who) => `Look over ${who}'s shoulder`],
  checking: [/^checking the content of (.+)$/, (who, item) => `Inspect ${toThe(item)} with ${who}`],
  frightened: [/^(shaking out of fear|utterly surprised)$/, (who) => `Reassure ${who}`],
  listen: [
    /^(slightly drunk|muttering gibberish|talking to an invisible friend|whistling tunelessly)$/,
    (who) => `Listen to ${who}`,
  ],
  talk: [/^(eager to talk|apparently expecting you)$/, (who) => `Talk to ${who}`],
  directions: [
    /^(lost and confused|needs help to get out from .+|desperately needs help)$/,
    (who) => `Show ${who} the way out`,
  ],
  message: [/^claims to have a message for you$/, (who) => `Hear ${who}'s message`],
  mission: [/^(has a quest for you|would like to hire you for a job)$/, (who) => `Ask ${who} about the job`],
  recruit: [
    /^(wants to join you|can be convinced to help you in your mission)$/,
    (who) => `Ask ${who} to assist your next attack`,
  ],
  hire: [/^would like to join you for a reward$/, (who) => `Hire ${who} for one attack (some gold)`],
  borrow: [/^pleads to borrow (.+)$/, (who, item) => `Give ${item} to ${who}`],
  trade: [/^has (.+) for trade$/, (who, item) => `Trade ${price(item)} for ${item} with ${who}`],
  disposal: [/^wants to pay you to get rid of (.+)$/, (who, item) => `Take ${item} off ${who}'s hands for gold`],
} satisfies Record<string, PersonRule>

export const price = (item: string) => (item === "some gold" ? "rations" : "some gold")

export type Encounter =
  | Artwork
  | {
      kind: keyof typeof situations | "smith" | "idle" | "read"
      subject: string
      imperative: string
      detail?: string
      pristine?: string
    }

export function parseEncounter(text: string): Encounter | undefined {
  const inscription = text.match(/^An? (sign|writing) on the (?:wall|ceiling|floor)(?: painted in blood)?: (.+)$/)
  if (inscription) {
    return { kind: "read", subject: inscription[1], imperative: `Read the ${inscription[1]}`, detail: inscription[2] }
  }

  const art = parseArtwork(text)
  if (art) return art

  const person = text.match(/^(An? [\w' -]+?)(?:, |\. | is )(.+?)\.?$/)
  if (!person) return
  const subject = toThe(person[1])
  const situation = deCapitalize(person[2])
  const idle = situation.match(/^(sleeping|lying|sitting|resting) (?:in (?:a|the) corner|on the ground)$/)
  if (idle) {
    const verb = idle[1] === "sleeping" ? "wake" : idle[1] === "lying" ? "check on" : "talk to"
    return {
      kind: subject.endsWith(" smith") ? "smith" : "idle",
      subject,
      imperative: `${capitalize(verb)} ${subject}`,
    }
  }

  for (const kind of Object.keys(situations) as (keyof typeof situations)[]) {
    const [pattern, label] = situations[kind]
    const match = situation.match(pattern)
    if (!match) continue
    const encounter = { kind, subject, detail: match[1], imperative: label(subject, match[1]) }
    switch (kind) {
      case "examining":
        return { ...encounter, pristine: `${person[1]} is studying something in their hands.` }
      case "hiding":
        return { ...encounter, pristine: `${person[1]} slips something behind their back.` }
      case "ambush":
        return {
          ...encounter,
          detail: deCapitalize(person[1]),
          pristine: `You catch a glimpse of ${deCapitalize(person[1])} in the shadows.`,
        }
      default:
        // Watabou separates a character and their request with a full stop.
        // Join them only for display, after recognizing the interaction.
        if (text.startsWith(`${person[1]}. `)) {
          const who = person[1].replace(/^An one-/, "A one-")
          return { ...encounter, pristine: `${who} ${situation}.` }
        }
        return encounter
    }
  }
}
