import { isUndeadOrSpectral } from "./creatureTraits"
import type { PlayableDungeon } from "./compiledDungeon"
import { breatheFire, foes } from "./combat"
import { equipment } from "./enchantments"
import type { GameState } from "./gameLoop"
import { dangerHint } from "./roomClues"
import { getRandomElementOf, toThe } from "./utilties"

const labels = {
  unknown: "Inspect the unknown potion",
  vitality: "Drink the potion of vitality",
  "mind reading": "Drink the potion of mind reading",
  "fire breath": "Drink the potion of fire breath",
  poison: "Coat your weapon with poison",
  resistance: "Drink the potion of resistance",
  growth: "Drink the potion of growth",
  heroism: "Drink the potion of heroism",
  speed: "Drink the potion of speed",
  flying: "Drink the potion of flying",
  invisibility: "Drink the potion of invisibility",
}
type Potion = keyof typeof labels
const potionName = (item: string) => {
  if (item === "an unknown potion") return "unknown"
  if (!item.startsWith("a potion of ")) return
  const name = item.slice("a potion of ".length).replace(/^resistence$/, "resistance")
  if (Object.hasOwn(labels, name)) return name as Potion
}

function choices(state: GameState) {
  const magic = state.magic ?? {}
  const enemies = foes(state)
  const options = new Map<Potion, number>()
  state.player.inventory.forEach((item, index) => {
    const name = potionName(item)
    if (!name || options.has(name)) return
    if (name === "vitality" && magic.vitality) return
    if (!enemies.length && !["unknown", "mind reading", "vitality", "invisibility"].includes(name)) return
    if (name === "growth" && magic.growth) return
    if ((name === "flying" || name === "invisibility") && magic.escape) return
    if ((name === "poison" || name === "heroism" || name === "resistance") && magic.battle?.[name]) return
    if (name === "poison" && (equipment(state.player.inventory).items.venom || enemies.every(isUndeadOrSpectral)))
      return
    options.set(name, index)
  })
  return options
}

export function itemActions(state: GameState) {
  const actions: [string, string][] = []
  choices(state).forEach((_, name) => actions.push([labels[name], "use potion " + name]))
  if (state.player.health > 1 && equipment(state.player.inventory).items.cursed) {
    const target = foes(state).sort((a, b) => b.id - a.id)[0]
    if (target)
      actions.push([`Cursed strike against ${toThe(target.name)} (costs 1 health)`, `attack ${target.id} cursed`])
  }
  return actions
}

export function usePotion(state: GameState, dungeon: PlayableDungeon): GameState {
  const name = state.action.slice("use potion ".length) as Potion
  const index = choices(state).get(name)
  if (index === undefined) return { ...state, message: "That potion is unavailable." }
  const magic = { ...state.magic }
  const effects: string[] = []
  const inventory = [...state.player.inventory]
  const player = { ...state.player, inventory }
  const next = { ...state, magic, effects, player }
  if (name === "unknown") {
    const contents = getRandomElementOf([
      "healing",
      "greater healing",
      ...Object.keys(labels).filter((k) => k !== "unknown"),
    ])
    inventory[index] = "a potion of " + contents
    next.message = `You examine the liquid. It is ${inventory[index]}.`
    return next
  }

  inventory.splice(index, 1)
  next.message = `You drink a potion of ${name}.`
  switch (name) {
    case "vitality":
      player.attack++
      magic.vitality = true
      effects.push("Strength floods your limbs. Your attack rises by one for the rest of the expedition.")
      break
    case "mind reading":
      effects.push(dangerHint(dungeon, state, true) ?? "You sense no hostile thoughts along the open passages.")
      break
    case "fire breath":
      effects.push("A sheet of flame sweeps across your enemies.")
      return breatheFire(next)
    case "growth":
      magic.growth = 3
      effects.push("You grow taller. Your next three strikes gain strength.")
      break
    case "invisibility":
    case "flying":
      magic.escape = name
      next.skipResponse = true
      effects.push(
        name === "flying"
          ? "You rise above the fray. You can leave safely."
          : "You vanish from sight. You can enter the next room unseen."
      )
      break
    case "speed":
      next.skipResponse = true
      effects.push("Your enemies seem to slow. You can act again before they respond.")
      break
    case "heroism":
    case "resistance":
    case "poison":
      magic.battle = { ...magic.battle, [name]: true }
      if (name === "poison") next.message = "You coat your weapon with poison for this fight."
      else
        effects.push(
          name === "heroism"
            ? "Your attack and defense improve for this fight."
            : "You take less damage for this fight."
        )
      break
  }
  return next
}
