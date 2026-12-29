import { isUndeadOrSpectral } from "./creatureTraits"
import { Enemy, Mortal, isAgent, isEnemy, isPlayer } from "./dungeon"
import { accuracyBonus, calculateAttackBonus, calculateDefenseBonus } from "./balance"
import { describeHit } from "./opponent"
import { magicPhase } from "./enchantments"
import type { GameState } from "./gameLoop"
import { capitalize, getRandomNumber, replace, toThe } from "./utilties"

type AttackResult = {
  loss: number
  result: string
}

export const attackBy = (
  attacker: Mortal,
  defender: Mortal,
  inGroup = false,
  misses = 0,
  pierce = false
): AttackResult => {
  const attackBonus = calculateAttackBonus(attacker)
  // An opening strike can bypass a boss's guard, but its equipment
  // still absorbs damage. Preserve both rolls for seeded replays.
  const armoredBoss = isAgent(defender) && isEnemy(defender) && defender.class === "boss"
  const defenseBonus = pierce && !armoredBoss ? 0 : calculateDefenseBonus(defender)

  const attackPower = Math.max(0, attacker.attack + attackBonus)
  const defensePower = pierce ? 0 : defender.defense + defenseBonus

  const attack = getRandomNumber() * attackPower
  const defense = getRandomNumber() * defensePower

  // Use the same two rolls. Accuracy never increases damage or enemy attacks.
  const accuracy = isPlayer(attacker) ? accuracyBonus(misses) : 0
  const isSuccess = attackPower > 0 && (pierce || attack + accuracy * defensePower > defense)
  const damage = attackPower - defenseBonus < 1 ? 1 : attackPower - defenseBonus
  const loss = isSuccess ? damage : 0

  if (!isAgent(attacker)) {
    if (!isAgent(defender)) throw new Error("Defender is unknown agent")
    const successResult = `You attack ${toThe(defender.name)} and hit!`
    const failResult = `You attack ${toThe(defender.name)} and miss!`
    return { loss, result: isSuccess ? successResult : failResult }
  }

  // The roll picks the outcome. Narration never consumes another roll.
  const who = capitalize(toThe(attacker.name))
  if (isEnemy(attacker) && isPlayer(defender)) {
    const pair = attacker.attacks?.[attacker.attackIndex ?? 0]
    if (pair) {
      const line = pair[isSuccess ? 0 : 1]
      return { loss, result: inGroup ? `${who} — ${line}` : line }
    }
  }
  const target = isAgent(defender) ? toThe(defender.name) : "you"
  return { loss, result: isSuccess ? `${who} hits ${target}.` : `${who} misses.` }
}

export const foes = (state: GameState) =>
  state.agents.filter(isEnemy).filter((enemy) => enemy.room === state.id && !enemy.statuses.includes("dead"))

const nameOf = (enemy: Enemy) => toThe(enemy.name)

// Direct hits, delayed damage and collateral damage must all leave a
// searchable corpse and count toward victory. Work on a private turn copy.
function fight(state: GameState) {
  const phase = magicPhase(state)
  const { magic, effects, ready, cast } = phase
  const current: GameState = { ...state, magic, effects, player: { ...state.player } }
  function hurt(id: number, loss: number, direct = false) {
    const enemy = foes(current).find((a) => a.id === id)
    if (!enemy || !loss) return
    const health = enemy.health - loss
    const wounded = { ...enemy, health, maxHealth: enemy.maxHealth ?? enemy.health }
    if (health >= 0) {
      if (direct) current.message = describeHit(enemy, wounded)
      current.agents = replace(wounded, current.agents)
      return
    }

    current.agents = replace({ ...wounded, statuses: [...enemy.statuses, "dead"] }, current.agents)
    current.rooms = current.rooms?.map((r) =>
      r.id === current.id ? { ...r, statuses: r.statuses.filter((s) => s !== "searched") } : r
    )
    if (current.missStreak?.target === id) delete current.missStreak
    // Keep a boss's final moments beside the effect that killed it, even mid-chain.
    if (enemy.class === "boss" && enemy.death) effects.push(enemy.death)
    else {
      const death = `${capitalize(nameOf(enemy))} is dead.`
      if (direct) current.message += " " + death
      else effects.push(death)
    }

    if (ready("unholy") && !magic.empowered) {
      magic.empowered = true
      cast("unholy", "The fallen foe lends strength to your next blow.")
    }
    const others = foes(current)
    if (others.length && ready("blasting")) {
      cast("blasting", `A blast from ${nameOf(enemy)} strikes the other enemies.`, true)
      for (const other of others) hurt(other.id, 1)
    }
    if (!others.length) magic.battle = undefined
  }

  return { ...phase, current, hurt }
}

export function breatheFire(state: GameState) {
  const { current, hurt } = fight(state)
  for (const foe of foes(state)) hurt(foe.id, 3)
  return current
}

export function handleAttack({ missStreak, ...state }: GameState): GameState {
  const [, target] = state.action.split(" ")
  const alive = foes(state)
  const enemy = target ? alive.find((a) => a.id === Number(target)) : alive.sort((a, b) => b.id - a.id)[0]
  if (!enemy) {
    const dead = state.agents.filter(isEnemy).find((a) => a.room === state.id && a.id === Number(target))
    const message = dead
      ? `${capitalize(nameOf(dead))} is dead.`
      : alive.length
      ? "That enemy is unknown."
      : "There is nothing here to attack."
    return { ...state, message }
  }

  const phase = fight(state)
  const { current, magic, items, ready, cast, hurt } = phase
  const { player } = current
  const { assistance, nextAttack } = player
  const name = nameOf(enemy)
  let bonus = (assistance ? 2 : 0) + (nextAttack?.bonus ?? 0)
  const messages = []
  if (assistance) messages.push(`${capitalize(assistance)} helps you strike.`)
  if (nextAttack) messages.push(`The effect of the ${nextAttack.reason} fades as you strike.`)
  delete player.assistance
  delete player.nextAttack

  if (state.action.endsWith(" cursed")) {
    if (!items.cursed || player.health <= 1) return { ...state, message: "You cannot risk a cursed strike." }
    player.health--
    current.healthChanged = true
    cast("cursed", "You give up one health for a powerful strike.")
    bonus += 3
  }
  if (magic.empowered) bonus += 1
  if (magic.invoked) bonus += 2
  magic.empowered = magic.invoked = false
  if (magic.battle?.heroism) bonus++
  if (magic.growth) {
    bonus += 2
    magic.growth--
    if (!magic.growth) current.effects.push("You return to your usual size.")
  }
  if (alive.length > 1 && ready("summoning")) {
    cast("summoning", "A shadow takes shape beside you and helps you strike.", true)
    bonus += 2
  }
  const desperate = ready("death wish") && player.health <= player.maxHealth / 4
  if (desperate) {
    cast("death wish", "With your last reserves of strength, you strike home.", true)
    bonus += 3
  }
  const vorpal = items.vorpal && enemy.health === (enemy.maxHealth ?? enemy.health)
  if (vorpal) cast("vorpal", "Your opening blow slips past the guard.")
  const misses = missStreak?.target === enemy.id ? missStreak.count : 0
  const blow = attackBy({ ...player, attack: player.attack + bonus }, enemy, false, misses, !!vorpal || desperate)
  current.message = blow.result

  if (!blow.loss) {
    current.missStreak = { target: enemy.id, count: misses + 1 }
    magic.streak = undefined
    if (ready("magic missile")) {
      cast("magic missile", `A dart of light strikes ${name}.`, true)
      hurt(enemy.id, 1)
    }
  } else onHit(phase, enemy, blow.loss)
  current.message = [...messages, current.message].join(" ")
  return current
}

function onHit(phase: ReturnType<typeof fight>, enemy: Enemy, loss: number) {
  const { current, magic, items, ready, cast, hurt } = phase
  const { player } = current
  const name = nameOf(enemy)
  if (items.power) {
    const increase = magic.streak?.id === enemy.id ? Math.min(magic.streak.bonus + 1, 2) : 0
    magic.streak = { id: enemy.id, bonus: increase }
    if (increase) {
      cast("power", "Your blows gather force.")
      loss += increase
    }
  }
  if (items.vengeance && magic.retaliation?.includes(enemy.id)) {
    cast("vengeance", `You repay ${name} for the last blow.`)
    loss += 2
  }
  if (items.smiting && isUndeadOrSpectral(enemy)) {
    cast("smiting", `A flash of light sears ${name}.`)
    loss += 2
  }
  if (items.slaying && enemy.health - loss <= 1 && loss <= enemy.health) {
    cast("slaying", `You find a weak spot in ${name}’s defenses.`)
    loss = enemy.class === "boss" ? loss + 1 : enemy.health + 1
  }
  if (items["life stealing"] && !isUndeadOrSpectral(enemy) && !magic.drained?.includes(enemy.id)) {
    magic.drained = [...(magic.drained ?? []), enemy.id]
    if (player.health < player.maxHealth) {
      player.health++
      current.healthChanged = true
      cast("life stealing", `You draw strength from ${name}.`)
    }
  }

  hurt(enemy.id, loss, true)
  const other = foes(current).find((a) => a.id !== enemy.id)
  if (items.lightning && other) {
    cast("lightning", `Lightning arcs to ${nameOf(other)}.`)
    hurt(other.id, 1)
  }

  if (!foes(current).some((foe) => foe.id === enemy.id)) return
  if (!isUndeadOrSpectral(enemy) && (items.venom || magic.battle?.poison)) {
    magic.poisonedThisTurn = enemy.id
    if (items.venom) cast("venom", `Venom enters ${name}’s wound.`)
    else current.effects.push(`Poison enters ${name}’s wound.`)
  }

  if (ready("charming") && enemy.class !== "boss" && foes(current).length > 1) {
    magic.charmed = enemy.id
    cast("charming", `${capitalize(name)} turns against its allies.`, true)
  } else if (ready("force")) {
    magic.staggered = enemy.id
    cast("force", `${capitalize(name)} staggers and cannot strike back.`, true)
  } else if (items.frost) {
    magic.chilled = enemy.id
    cast("frost", `Frost slows ${name}’s next blow.`)
  }
}

const healingPotion = "a potion of healing"
const greaterPotion = "a potion of greater healing"

// A move can include two attacks. Report the doses and final health just once.
export function healthMessage({ player, potionsUsed = 0, greaterUsed = 0 }: GameState): string {
  const health = `Health ${player.health}/${player.maxHealth}.`
  if (!potionsUsed && !greaterUsed) return health
  const remaining = player.inventory.filter((item) => item === healingPotion || item === greaterPotion).length
  const dose = (count: number, item: string) => (count === 1 ? item : item.replace("a potion", count + " potions"))
  const doses = [greaterUsed && dose(greaterUsed, greaterPotion), potionsUsed && dose(potionsUsed, healingPotion)]
  const left = remaining === 1 ? "1 healing potion" : `${remaining || "No"} healing potions`
  return `You quaff ${doses.filter(Boolean).join(" and ")}. ${health} ${left} left.`
}

function rescue(phase: ReturnType<typeof fight>) {
  const { current, magic, cast, effects, items } = phase
  const { player } = current
  const potion = player.inventory.includes(greaterPotion) ? greaterPotion : healingPotion
  const index = player.inventory.indexOf(potion)
  if (index >= 0) {
    player.inventory = player.inventory.filter((_, i) => i !== index)
    player.health = player.maxHealth
    if (potion === greaterPotion) {
      current.greaterUsed = (current.greaterUsed ?? 0) + 1
      magic.ward = true
      effects.push("A ward forms around you. It will absorb the next hit.")
    } else current.potionsUsed = (current.potionsUsed ?? 0) + 1
  } else if (items.resurrection && !magic.revived) {
    magic.revived = true
    player.health = Math.ceil(player.maxHealth / 2)
    cast("resurrection", "Your heart beats again. The enchantment fades.")
  } else {
    current.message = ((current.message || "") + " You succumb to the attack and die.").trim()
    current.end = true
  }
}

// A dose of venom ticks after the following action, even if the player
// searches or flees. A fresh dose refreshes it rather than stacking.
function poisonDamage(phase: ReturnType<typeof fight>) {
  const { magic, current, effects, hurt } = phase
  const target = magic.venom
  magic.venom = magic.poisonedThisTurn
  magic.poisonedThisTurn = undefined
  if (target === undefined) return
  const enemy = foes(current).find((a) => a.id === target)
  if (enemy) {
    effects.push(`The poison weakens ${nameOf(enemy)}.`)
    hurt(enemy.id, 1)
  }
}

export function enemiesAttack(state: GameState, departing = false): GameState {
  const phase = fight(state)
  const { current, magic, items, ready, cast, effects, hurt } = phase
  const { player } = current
  magic.retaliation = []
  poisonDamage(phase)
  const enemies = foes(current)
  if (!enemies.length || current.skipResponse) return current
  if (departing) {
    if (magic.escape) return current
    if (ready("fear")) {
      cast("fear", "Your enemies shrink back as you leave.", true)
      return current
    }
  }

  let attacks = 0
  for (const { id } of enemies) {
    // A charmed ally may have wounded or killed this enemy earlier in the turn.
    const enemy = current.agents.find((a) => a.id === id)
    if (!enemy || !isEnemy(enemy) || enemy.statuses.includes("dead")) continue
    if (magic.staggered === enemy.id) {
      magic.staggered = undefined
      continue
    }
    if (magic.charmed === enemy.id) {
      magic.charmed = undefined
      const victim = foes(current).find((a) => a.id !== enemy.id)
      if (victim) {
        effects.push(`${capitalize(nameOf(enemy))} strikes ${nameOf(victim)}.`)
        hurt(victim.id, 1)
        continue
      }
    }
    const chilled = magic.chilled === enemy.id
    if (chilled) magic.chilled = undefined
    if (++attacks === 2 && ready("illusions")) {
      cast("illusions", `${capitalize(nameOf(enemy))} strikes your double instead.`, true)
      continue
    }

    const defender = magic.battle?.heroism ? { ...player, defense: player.defense + 1 } : player
    const blow = attackBy(enemy, defender, enemies.length > 1)
    const next = { ...enemy }
    if (enemy.attacks?.length) next.attackIndex = ((enemy.attackIndex ?? 0) + 1) % enemy.attacks.length
    current.agents = replace(next, current.agents)
    let loss = blow.loss
    if (loss && magic.ward) {
      magic.ward = false
      effects.push(`The ward takes the blow from ${nameOf(enemy)} and dissolves.`)
      continue
    }
    if (loss && ready("protection")) {
      cast("protection", `An unseen shield turns aside the blow from ${nameOf(enemy)}.`, true)
      continue
    }
    if (loss && items.holy && isUndeadOrSpectral(enemy)) {
      cast("holy", `The blow from ${nameOf(enemy)} weakens.`)
      loss--
    }
    if (chilled) loss--
    if (magic.battle?.resistance) loss--
    if (loss > 0) {
      magic.retaliation.push(enemy.id)
      player.health -= loss
      current.healthChanged = true
    } else if (blow.loss) {
      effects.push(`The attack from ${nameOf(enemy)} does no harm.`)
      continue
    }
    next.message = blow.result
    next.attackHit = loss > 0
  }

  if (player.health < 0) rescue(phase)
  return current
}
