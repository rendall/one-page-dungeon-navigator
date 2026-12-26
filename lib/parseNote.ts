import { legendaryItem } from "./artifacts"
import { artworkFeature } from "./artwork"
import { parseEncounter } from "./encounters"
import { JsonNote, NoteType, Note } from "./dungeon"
import { visibleLoot } from "./visibleLoot"
import {
  aAn,
  arrEqual,
  capitalize,
  containsElementsOf,
  curiousImperative,
  curiousMessage,
  deCapitalize,
  hasProperty,
  thereIs,
  toList,
  toThe,
} from "./utilties"

export const notePatterns = [
  /^(?<rear>A rear entrance into [A-Za-z-\s]+)\. (?<more>.+)$/,
  /^(?<rear>A rear entrance into [A-Za-z-\s]+)\.$/,
  /(?<remains>Remains of an? [A-Za-z-\s]+) apparently killed by (?<enemy>[A-Za-z-\s]+), (?<item>[A-Za-z-,\s]+) clutched in his hands./,
  /(?<remains>Remains of an? [A-Za-z-\s]+) apparently killed by (?<enemy>[A-Za-z-\s]+), (?<item>[A-Za-z-,\s]+) in his hands./,
  /(?<remains>Remains of an? [A-Za-z-\s]+), (?<item>[A-Za-z-,\s]+) clutched in his hands./,
  /(?<remains>Remains of an? [A-Za-z-\s]+), (?<item>[A-Za-z-,\s]+) in his hands./,
  /(?<feature>A (?:lifelike )?(?:statue|sculpture) of [A-Za-z-\s]+), (?<item>[A-Za-z-,\s]+) in its hands./,
  /(?<item>[A-Za-z-,\s]+) hovering (?<hovering>[A-Za-z-,\s]+)./,
  /(?<item>[A-Za-z-,\s]+) in the middle of a (?<feature>[A-Za-z-\s]+)./,
  /(?<item>[A-Za-z-,\s]+) locked in a (?<locked>magical |mechanical | )(?<container>safe)./,
  /(?<item>[A-Za-z-,\s]+) in a (?<feature>(?:shattered |glass |)(?:display|trophy|curio) case)./,
  /(?<item>[A-Za-z-,\s]+) in a (?<locked>magically locked )(?<feature>(?:display|trophy|curio) case)./,
  /(?<item>[A-Za-z-,\s]+) on a (?<feature>pedestal(?: table)?)./,
  /^(?<item>[A-Za-z-,\s]+) on an (?<feature>altar)\.?$/,
  /^An? (?<corpse>[A-Za-z-\s]+), (?<item>[A-Za-z-,\s]+) (nearby|close to it|close by)./,
  /(?<dying>A dying (?<creature>[A-Za-z-\s]+)), (?<item>[A-Za-z-,\s]+) among his belongings./,
  /(?<body>A [A-Za-z-\s]+?) with (?<item>[A-Za-z-,\s]+) in their hands./,
  /(?<hidden>(?<within>A [A-Za-z-,\s]+)) (?:conceals|hides) (?<item>[A-Za-z-,\s]+)./,
  // A comma in "It spawns a mysterious, …" belongs to the reward, not the feature.
  /^(?<feature>The [A-Za-z-\s]+ is filled with (?<object>[A-Za-z-\s]+)\.) It (?<action>[A-Za-z-,\s]+) when (?<trigger>[A-Za-z-\s]+)\.?$/,
  /^(?<feature>[A-Za-z-,\s]+? (?<object>[a-z]+)(\son a lectern|\son the wall|\son the ground)?), (?<action>[A-Za-z-,\s]+) (when|if) (?<trigger>[A-Za-z-,\s]+)./,
  /(?<item>[A-Za-z-,\s]+) (?:tucked under|among|at the|hidden in) (?<hidden>[A-Za-z-,\s]+)./,
  /(?<item>[A-Za-z-,\s]+) under (?<hidden>[A-Za-z-,\s]+)./,
  /(?<door>[A-Za-z-,\s]+) with (?<keyholes>(a|two|three|four) keyholes?) (?:on the|to the) (?<direction>(north|south|east|west))(?:ern wall)?/,
  /(?<door>[A-Za-z-,\s]+) (?:on the|to the) (?<direction>(north|south|east|west))(?:ern wall)?/,
  /(?<container>[A-Za-z-,\s]+) containing (?<item>[A-Za-z-,\s]+)./,
  /(?<container>[A-Za-z-,\s]+) with (?<item>[A-Za-z-,\s]+) in it./,
  /(?<container>[A-Za-z-,\s]+) holds (?<item>[A-Za-z-,\s]+)./,
  /(?<container>[A-Za-z-,\s]+) with (?<item>[A-Za-z-,\s]+)./,
  /(?<item>[A-Za-z-,\s]+) in (?<container>[A-Za-z-,\s]+)./,
]

export const isSecret = (note: null | RegExpMatchArray) =>
  note ? containsElementsOf(["hidden", "item"], Object.keys(note.groups)) : false
export const isContainer = (note: null | RegExpMatchArray) =>
  note ? arrEqual(Object.keys(note.groups), ["container", "item"]) : false
export const isFeatureItem = (note: null | RegExpMatchArray) =>
  note ? containsElementsOf(["feature", "item"], Object.keys(note.groups)) : false
export const isLockedContainer = (note: null | RegExpMatchArray) =>
  note ? arrEqual(Object.keys(note.groups), ["container", "item", "locked"]) : false

const matchNoteFunc =
  (patterns: RegExp[]) =>
  (note: string): RegExpMatchArray | null =>
    patterns.reduce<RegExpMatchArray | null>((out, pattern) => (out ? out : note.match(pattern)), null)

export const matchNote = matchNoteFunc(notePatterns)

export const matchType = (note: null | RegExpMatchArray): NoteType => {
  if (note === null) return NoteType.none
  if (note.groups.more) return NoteType.more
  if (note.groups.door) return NoteType.door
  if (note.groups.body) return NoteType.body
  if (note.groups.corpse) return NoteType.corpse
  if (note.groups.remains) return NoteType.remains
  if (note.groups.dying) return NoteType.dying
  if (note.groups.hovering) return NoteType.hovering
  if (note.groups.trigger) return NoteType.curious
  if (isFeatureItem(note)) return NoteType.feature
  if (isLockedContainer(note)) return NoteType.lockedcontainer
  if (isContainer(note)) return NoteType.container
  if (isSecret(note)) return NoteType.secret
  return NoteType.none
}

// Keep commas inside mystery traits and named artifacts when reading a loot list.
export const splitItemList = (items: string): string[] =>
  items.split(/ and |(?<!mysterious|strange|uncanny|weird),(?! a legendary )/).map((item) => item.trim())

export const parseItems = (items: string): string[] =>
  splitItemList(items).map((item) => legendaryItem(item) ?? deCapitalize(item))

export const parseNote = (note: JsonNote & { id: number }): Note | [Note, Note] => {
  // Interpret offers and named objects before the generic "item in container" patterns.
  const encounter = parseEncounter(note.text)
  if (encounter) return { ...note, type: NoteType.encounter, ...encounter }

  const match: RegExpMatchArray | null = matchNote(note.text)
  const type = matchType(match)

  const items = match?.groups?.item ? parseItems(match.groups.item) : undefined

  switch (type) {
    case NoteType.more: {
      // Split these notes into two and return them both.
      // This kind of note always describes the rear entrance first
      // and something else second.
      // Assign an arbitrary id to the first note, because as a
      // "rear" type, it will never need a status update
      const firstNote = parseNote({ ...note, text: match.groups.rear, id: -1 })
      const moreNote = parseNote({ ...note, text: match.groups.more })
      return [firstNote, moreNote] as [Note, Note]
    }
    case NoteType.secret: {
      const messageSecret = hasProperty(match.groups, "within")
        ? `Searching the room, you find ${deCapitalize(toList(items))} hidden within ${deCapitalize(
            match.groups.within
          )}`
        : `Searching the room, you find ${deCapitalize(note.text)}`
      return { ...note, type, ...match.groups, items, message: messageSecret }
    }
    case NoteType.feature: {
      const { visible, taken, discovery } = visibleLoot(items)
      // strip "magically locked" description since there is no game mechanic for locked items
      const noteText = note.text.replace(match.groups.item, visible).replace("magically locked ", "")
      const featureStates = {
        pristine: `Here is ${deCapitalize(noteText)}`,
        empty:
          match.groups.feature === "altar" ? "The altar is empty." : `Here is ${deCapitalize(match.groups.feature)}`,
        message: `You take ${taken}${discovery}`,
        items,
      }
      return { ...note, type, ...match.groups, ...featureStates }
    }
    case NoteType.corpse: {
      const { visible, taken, discovery } = visibleLoot(items)
      const corpseStates = {
        pristine: `Here is ${deCapitalize(note.text.replace(match.groups.item, visible))}`,
        empty: `Here is ${aAn(deCapitalize(match.groups.corpse))}`,
        message: `You take ${taken}${discovery}`,
        items,
      }
      return { ...note, type, ...match.groups, ...corpseStates }
    }
    case NoteType.hovering: {
      const { visible, taken, discovery } = visibleLoot(items)
      const hoveringStates = {
        pristine: `Hovering here ${match.groups.hovering} is ${visible}`,
        empty: "",
        message: `You approach ${taken} hovering ${match.groups.hovering} and take it${discovery}`,
        items,
      }
      return { ...note, type, ...match.groups, ...hoveringStates }
    }
    case NoteType.remains: {
      const { visible, taken, discovery } = visibleLoot(items)
      const remainsStates = {
        message: `You loot ${taken} from the ${deCapitalize(toThe(match.groups.remains))}${discovery}`,
        pristine: `Here are the ${deCapitalize(note.text.replace(match.groups.item, visible))}`,
        empty: `The looted ${deCapitalize(toThe(match.groups.remains))} are here`,
      }
      return { ...note, type, ...match.groups, items, ...remainsStates }
    }
    case NoteType.body: {
      const { visible, taken, discovery } = visibleLoot(items)
      const bodyStates = {
        message: `You take ${taken} from ${toThe(match.groups.body)}${discovery}`,
        pristine: `${match.groups.body} holds ${visible}.`,
        empty: `${capitalize(toThe(match.groups.body))} stands empty-handed.`,
      }
      return { ...note, type, ...match.groups, items, ...bodyStates }
    }
    case NoteType.dying: {
      const dyingStates = {
        message: `You search the belongings of the ${match.groups.creature} and find ${match.groups.item}, just as the ${match.groups.creature} dies`,
        pristine: `A dying ${match.groups.creature} is here`,
        empty: `The looted corpse of ${aAn(match.groups.creature)} is here`,
      }
      return { ...note, type, ...match.groups, items, ...dyingStates }
    }
    case NoteType.lockedcontainer: {
      // Remove the locked description and turn it into a coffer. There is no current mechanism for opening locked safes.
      const lockedContainerStates = {
        message: `You open the coffer and find ${deCapitalize(match.groups.item)}`,
        pristine: `There is a closed coffer here`,
        empty: `An empty, open coffer is here`,
        items,
      }
      return { ...note, type: NoteType.container, ...match.groups, ...lockedContainerStates }
    }
    case NoteType.container: {
      const containerStates = {
        message: `You open ${toThe(match.groups.container)} and find ${deCapitalize(match.groups.item)}`,
        pristine: `There is ${deCapitalize(match.groups.container)} here`,
        empty: `${capitalize(match.groups.container)} is here, open and empty`,
      }
      return { ...note, type, ...match.groups, items, ...containerStates }
    }
    case NoteType.curious: {
      const { feature } = match.groups
      // In "a statue of a wolf" the target is the statue, not the wolf.
      if (feature.startsWith("A statue of ")) match.groups.object = "statue"
      const art = artworkFeature(feature)
      if (art) match.groups.object = art.subject
      const imperative = curiousImperative(match.groups)
      const curiousStates = {
        message: curiousMessage(match.groups),
        imperative,
        pristine: art?.pristine ?? thereIs(feature),
        empty: "",
      }
      return { ...note, type, ...match.groups, items, ...curiousStates }
    }
    default:
      return { ...note, type, contains: note.text, ...match?.groups, items } as Note
  }
}
