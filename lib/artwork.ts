import { aAn, period } from "./utilties"

// Watabou's enviro_walls can omit "on the wall". A specified surface
// always takes precedence, including for patterned mosaics and magical frescoes.
const wallPlacement = new Map([
  ["mosaic", "adorns one wall"],
  ["mural", "covers one wall"],
  ["painting", "hangs on the wall"],
  ["tapestry", "hangs from the wall"],
  ["fresco", "adorns the wall"],
  ["relief", "is carved into the wall"],
  ["carving", "is set into the wall"],
  ["graffiti", "covers part of the wall"],
])

export function artworkFeature(feature: string) {
  const match = feature.match(/^A (colorful )?(\w+)(?: on the (walls?|floor|ceiling))?$/)
  if (!match) return
  const [, color = "", subject, surface = "wall"] = match
  const placement = wallPlacement.get(subject)
  if (!placement) return

  const name = subject === "graffiti" ? "Graffiti" : `A ${color}${subject}`
  const location = surface === "wall" ? placement : `adorns the ${surface}`
  return { subject, pristine: `${name} ${location}.`, located: `${name} on the ${surface}` }
}

export type Artwork = {
  kind: "examine"
  subject: string
  imperative: string
  pristine: string
  detail: string
  after: string
  symbol?: string
}

export function parseArtwork(text: string): Artwork | undefined {
  const image = text.match(/^(.+?) depicting (.+)$/)
  const damage = text.match(/^(.+?), totally destroyed by (.+)$/)
  const pattern = text.match(/^(A (?:colorful )?mosaic) of an? (.+) pattern (on the (?:walls?|floor|ceiling))\.?$/)
  const feature = image?.[1] ?? damage?.[1] ?? (pattern && `${pattern[1]} ${pattern[3]}`)
  if (!feature) return
  const art = artworkFeature(feature)
  if (!art) return
  const { subject, pristine, located } = art
  const base = { kind: "examine" as const, subject, imperative: `Examine the ${subject}`, pristine }

  if (damage) {
    return {
      ...base,
      pristine: `Only traces of ${located.toLowerCase()} remain.`,
      detail: period(`You can make out only the damage left by ${damage[2]}`),
      after: period(`${located} was destroyed by ${damage[2]}`),
    }
  }
  if (pattern) {
    const symbol = pattern[2]
    return {
      ...base,
      symbol,
      detail: `You trace the ${symbol} in the tiles. The pattern repeats without a break.`,
      after: `${located} shows a repeating ${symbol} pattern.`,
    }
  }

  // Keep the entire portrait or landscape, including any items in the subject's hands.
  const depiction = image[2].replace(/^a scene of (\w+)\.?$/, (_, scene) => aAn(scene))
  return {
    ...base,
    detail: period(`The ${subject} depicts ${depiction}`),
    after: period(`${located} depicts ${depiction}`),
  }
}
