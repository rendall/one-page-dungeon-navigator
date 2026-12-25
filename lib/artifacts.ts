// Watabou's assets/grammar.json, rumorArtifact and rumorsSay. The object can
// have several words (e.g. "tarot deck") and the generated name can be hyphenated.
export function legendaryItem(text: string): string | undefined {
  const nameFirst = text.match(/^([a-z'-]+), a legendary ([a-z -]+),?$/i)
  if (nameFirst) return `${nameFirst[1]}, a legendary ${nameFirst[2]}`
  const objectFirst = text.match(/^(?:a|the) legendary ([a-z -]+) ([a-z'-]+)$/i)
  if (objectFirst) return `${objectFirst[2]}, a legendary ${objectFirst[1]}`
}

export function storyArtifact(story: string): string | undefined {
  const rumor = story.match(
    /\b(?:Rumors say|It is said|Word is|It is rumored) that ([^.!?]+?) is (?:still )?hidden here(?:\.|$)/i
  )
  return rumor ? legendaryItem(rumor[1]) : undefined
}
