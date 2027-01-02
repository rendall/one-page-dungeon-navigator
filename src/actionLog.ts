import type { Enemy } from "../lib/dungeon"
import { enemyCondition } from "../lib/opponent"
import type { GameOutput } from "../lib/gameLoop"
import { formatDungeonText } from "../lib/dungeonText"
import { capitalize, deCapitalize, toThe } from "../lib/utilties"
import { attackSummary, groupEnemies } from "./combat"
import { actionText } from "./actionText"

function textElement(tag: string, text: string, className = "") {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = formatDungeonText(text)
  return element
}

function scene(className: string, [heading, text]: [string, string]) {
  const element = document.createElement("div")
  element.className = className
  element.append(textElement("p", heading), textElement("p", text))
  return element
}

// Dungeon text can include user-supplied names and signs. Always insert it as text.
function feedback(tag: string, className: string, { text, parts }: ReturnType<typeof actionText>) {
  const element = document.createElement(tag)
  element.className = className
  let cursor = 0
  for (const { start, end, role } of parts) {
    const span = document.createElement("span")
    span.className = role
    span.textContent = text.slice(start, end)
    element.append(text.slice(cursor, start), span)
    cursor = end
  }
  element.append(text.slice(cursor))
  return element
}

type EnemyGroups = ReturnType<typeof groupEnemies>

function showCondition(element: HTMLElement, enemy: Enemy, groupTarget: boolean) {
  const condition = enemyCondition(enemy)
  if (!condition) return
  const label = groupTarget ? "Target " + condition : capitalize(condition)
  element.append(" · ", textElement("span", label, "enemy-condition"))
}

function showRetreat(turn: HTMLElement, attackers: Enemy[]) {
  if (attackers.length === 1) {
    const [enemy] = attackers
    // Compiled solo attacks omit the name. Ordinary hits already include it.
    const from = enemy.attacks?.length ? " " + toThe(enemy.name) : ""
    turn.append(textElement("p", `As you flee${from}, ${deCapitalize(enemy.message)}`, "agent-message"))
    return
  }
  const details = document.createElement("details")
  details.append(textElement("summary", attackSummary(attackers, true)))
  for (const enemy of attackers) details.append(textElement("p", enemy.message, "agent-message"))
  turn.append(details)
}

function showAttacks(turn: HTMLElement, groups: EnemyGroups) {
  for (const { members, target } of groups) {
    const attackers = members.filter((enemy) => enemy.message)
    const messages = attackers.map((enemy) => {
      const message = textElement("p", enemy.message, "agent-message")
      if (attackers.length > 1) showCondition(message, enemy, enemy === target)
      return message
    })
    if (attackers.length > 1) {
      const details = document.createElement("details")
      details.append(textElement("summary", attackSummary(attackers)), ...messages)
      turn.append(details)
    } else turn.append(...messages)
  }
}

function createControls(result: GameOutput, groups: EnemyGroups) {
  const list = document.createElement("ul")
  list.className = "controls"
  function add(text: string, command: string, parent = list) {
    const control = textElement("li", text, "control")
    control.dataset.command = command
    control.dataset.turn = String(result.turn)
    parent.append(control)
    return control
  }

  function addTarget(text: string, command: string, parent = list) {
    const control = add(text, command, parent)
    control.tabIndex = 0
    control.setAttribute("role", "button")
    return control
  }

  // Keep the finish action away from the last search or attack button.
  if (result.finish || result.objectiveMet) addTarget("Finish your expedition", "quit").classList.add("finish-expedition")
  result.exits.forEach((exit, i) => {
    const outside = exit.to === "outside"
    add(exit.description + (outside ? " (quit)" : ""), outside ? "q" : String(i + 1))
  })
  // Group optional item uses when several are available. Opening the list
  // is a native disclosure and never spends a turn or consumes a bottle.
  const items: [string, string][] = []
  for (const [text, command] of result.imperatives ?? []) {
    if (command.startsWith("use potion ") || command.endsWith(" cursed")) items.push([text, command])
    else addTarget(text, command)
  }
  if (items.length > 1) {
    const row = document.createElement("li")
    const details = document.createElement("details")
    const options = document.createElement("ul")
    options.className = "controls"
    details.append(textElement("summary", `Use an item (${items.length})`), options)
    for (const [text, command] of items) addTarget(text, command, options)
    row.append(details)
    list.append(row)
  } else if (items.length) addTarget(items[0][0], items[0][1])
  if (!result.statuses?.includes("searched")) add("You can also search", "x")

  // Keep the button order independent of which member of a group just died.
  for (const { target, members } of groups.slice().reverse()) {
    const name = members.length > 1 ? target.name : toThe(target.name)
    const control = addTarget(`Attack ${name}`, `attack ${target.id}`)
    if (members.length > 1) control.append(textElement("span", ` (${members.length} here)`, "enemy-count"))
    showCondition(control, target, members.length > 1)
  }
  return list
}

type Notice = { warning?: string; help?: boolean }

export function createActionLog(scroll: HTMLElement, instructions: string) {
  let roomId: number
  let room: HTMLElement
  let description: HTMLElement
  let occupants: GameOutput["agents"]
  let controls: HTMLElement
  let latest: HTMLElement
  let lastScrollTop: number
  let complete = false

  // The scroll range ends at the last button. Asking for the start of the
  // latest turn therefore bottom-aligns short turns and top-aligns long ones.
  function followTurn() {
    scroll.scrollTop = latest.offsetTop
    lastScrollTop = scroll.scrollTop
  }

  function render(result: GameOutput, notice: Notice = {}) {
    controls?.remove()
    const opening = result.action === "init"
    if (opening) {
      const [title, story] = result.message.split("\n")
      scroll.replaceChildren(textElement("h1", title, "title"), textElement("p", story, "story"))
      const intro = matchMedia("(pointer: coarse)").matches
        ? "<p>Drag the map. Tap the circle to recenter.</p><hr>"
        : instructions
      scroll.insertAdjacentHTML("beforeend", intro)
    }

    latest = document.createElement("div")
    latest.className = "turn"
    // Let the player read the discovery before a potentially long inventory.
    if (result.artifactDiscovery) latest.append(scene("artifact-discovery", result.artifactDiscovery))
    const message =
      !opening && result.message
        ? feedback("p", "message", actionText(result.action, result.message, result.inventoryGains))
        : null
    const entering = roomId !== result.room
    if (entering) {
      // Keep movement in the history above the new room's description.
      if (message) scroll.append(message, document.createElement("hr"))
      roomId = result.room
      room = document.createElement("div")
      room.className = "room-log"
      scroll.append(room)
      description = document.createElement("div")
      description.className = "description"
      latest.append(description)
    } else if (message) latest.append(message)

    // Refresh only this visit when a creature changes. Keep the entrance
    // prose, which the engine shortens on subsequent turns.
    const changed =
      entering ||
      !!result.scene ||
      result.agents.length !== occupants.length ||
      result.agents.some((agent, i) => {
        const was = occupants[i]
        return agent.id !== was.id || agent.isEnemy !== was.isEnemy || agent.health !== was.health || agent.statuses !== was.statuses
      })
    occupants = result.agents
    if (changed) {
      const [layout, ...lines] = result.description.split("\n")
      const openingLine = description.firstElementChild ?? textElement("p", layout)
      description.replaceChildren(openingLine, ...lines.map((line) => textElement("p", line)))
    }

    if (notice.warning) latest.append(textElement("p", notice.warning, "error"))
    if (notice.help) latest.insertAdjacentHTML("beforeend", instructions)

    // Keep the cause of any damage visible with the health update, even
    // when the movement line has scrolled above the new room description.
    if (result.retreatAttacks) showRetreat(latest, result.retreatAttacks)
    for (const effect of result.effects ?? []) {
      if (typeof effect === "string") latest.append(textElement("p", effect, "message"))
      else latest.append(scene("boss-death", effect))
    }
    const groups = groupEnemies(result.agents)
    showAttacks(latest, groups)
    if (result.healthMessage) {
      // Keep short updates inline, but never hide them inside a collapsed attack group.
      const last = latest.lastElementChild
      const health = feedback("span", "health-message", actionText("health", result.healthMessage))
      if (last?.matches("p.agent-message, p.message")) last.append(" ", health)
      else latest.append(health)
    }
    if (!complete && result.finish === "complete") {
      latest.append(
        textElement(
          "p",
          "The dungeon falls silent. You’ve explored every chamber, defeated every enemy and claimed the last of the loot.",
          "conquest-message"
        )
      )
    }
    complete = result.finish === "complete"
    controls = createControls(result, groups)
    room.append(latest, controls)
    room.classList.toggle("opening", opening)
    if (opening) scroll.scrollTop = 0
    else followTurn()
  }

  function resize() {
    // Leave players who scrolled back to read the history where they are.
    const atBottom = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 1
    if (lastScrollTop !== undefined && (scroll.scrollTop === lastScrollTop || atBottom)) followTurn()
  }

  return { render, resize }
}
