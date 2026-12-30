/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { share, resetSharing } from "./sharing"
import { DungeonSource, dungeonUrl, findDungeon } from "./dungeonLinks"
import { getNextInput } from "./turnInput"
import { createMapView } from "./mapView"
import { createActionLog } from "./actionLog"
import {
  CompiledDungeon,
  CompiledPair,
  dungeonDirectory,
  dungeonEndpoint,
  formatVersion,
  MapGeometry,
} from "../lib/compiledDungeon"
import { prepareExpedition } from "./expedition"
import { Action } from "../lib/dungeon"
import { formatDungeonText } from "../lib/dungeonText"
import { playCompiled, GameOutput, GameResult } from "../lib/gameLoop"
import { showGameSummary } from "./gameSummary"

const INSTRUCTIONS = `
<p class="instructions">Navigate the dungeon by pressing the buttons below, using the arrow keys, or pressing the following keys:</p>
<ul>
  <li>To move up, or north, press <span>w</span> or <span>up arrow</span></li>
  <li>To move right, or east, press <span>d</span> or <span>right arrow</span></li>
  <li>To move down, or south, press <span>s</span> or <span>down arrow</span></li>
  <li>To move left, or west, press <span>a</span> or <span>left arrow</span></li>
  <li>Drag the map to look around. Use the circle in the corner to recenter, or move to another room.</li>
  <li>To search for secrets, press <span>x</span></li>
  <li>To attack, press <span>v</span></li>
  <li>To interact, press <span>u</span> for the first action or use <span>Tab</span> and <span>Enter</span> to choose</li>
  <li>To quit to main menu, press <span>q</span></li>
  <!--<li>To view entire dungeon, press <span>#</span></li>-->
  <li>To move through a specific exit, press its corresponding <span>number</span> key, assigned in a clockwise direction starting with <span>1</span> to the north west.</li>
  <li>To check your status, press <span>i</span></li>
  <li>To view these instructions again, press <span>?</span></li>
</ul>
<hr/>`

type DungeonFiles = [string, CompiledDungeon]

function checkFormat(dungeon: CompiledDungeon) {
  if (dungeon?.format !== formatVersion) throw new Error("Unsupported dungeon format")
}

const generateDungeon = async (source: DungeonSource, signal: AbortSignal): Promise<DungeonFiles> => {
  const response = await fetch(dungeonUrl(location.origin + dungeonEndpoint, source), { signal })
  if (!response.ok) throw new Error("Dungeon generation failed: " + response.status)
  const pair: CompiledPair = await response.json()
  checkFormat(pair.dungeon)
  signal.throwIfAborted()
  const { sanitizeMap } = await import(/* webpackChunkName: "sanitize-map" */ "./sanitizeMap")
  signal.throwIfAborted()
  return [sanitizeMap(pair.svg), pair.dungeon]
}

const loadFiles = async (source: DungeonSource, controller: AbortController): Promise<DungeonFiles | null> => {
  if (source.file) {
    const base = dungeonDirectory + "/" + source.file
    const { signal } = controller
    const [image, data] = await Promise.all([fetch(base + ".svg", { signal }), fetch(base + ".json", { signal })])
    if (image.ok && data.ok) {
      const dungeon: CompiledDungeon = await data.json()
      checkFormat(dungeon)
      return [await image.text(), dungeon]
    }
    // A previous page can outlive its static files during a deployment.
  }
  return prepareExpedition((signal) => generateDungeon(source, signal), controller)
}

const startButton = document.getElementById("start-button")
const gameSummary = document.querySelector<HTMLDialogElement>("#game-summary")

const displayMap = (svgData: string, mapContainer: HTMLDivElement): SVGElement => {
  mapContainer.innerHTML = svgData
  return mapContainer.querySelector("svg")
}

const revealRoomFunc = (paths: SVGPathElement[], mask: SVGMaskElement) => (id: number) => {
  const pathId = `room-${id}`
  if (document.getElementById(pathId)) return
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  path.setAttribute("d", paths[id].getAttribute("d"))
  path.setAttribute("fill", "#FFFFFF")
  path.setAttribute("id", pathId)
  mask.appendChild(path)
}

const moveAvatar = ([cx, cy]: [number, number]) => {
  const avatar = document.getElementById("avatar") as unknown as SVGCircleElement
  const xOffset = -parseInt(avatar.getAttribute("width")) / 2
  const yOffset = -parseInt(avatar.getAttribute("height")) / 2
  avatar.setAttribute("x", `${cx + xOffset}`)
  avatar.setAttribute("y", `${cy + yOffset}`)
}

// The compiler supplies the geometry and optional enemy artwork. Only the
// current room's living enemies count, including after a retreat or revisit.
function mountMap(svg: SVGElement, { bounds }: MapGeometry) {
  svg.id = "dungeon-svg"
  svg.setAttribute("viewBox", bounds.join(" "))
  svg.style.width = bounds[2] + "px"
  const layer = svg.querySelector("g")
  layer.id = "dungeon-layer"
  const floor = layer.querySelector(":scope > g:nth-of-type(2)")
  floor.id = "dungeon-map"
  // The floor starts with two drawing helpers before the indexed rooms and doors.
  const paths = Array.from(floor.querySelectorAll("path")).slice(2)

  const mask = document.createElementNS("http://www.w3.org/2000/svg", "mask")
  mask.id = "map-mask"
  mask.setAttribute("fill", "#FFFFFF")
  layer.setAttribute("mask", "url(#map-mask)")
  layer.before(mask)

  const avatarLayer = document.createElementNS("http://www.w3.org/2000/svg", "g")
  avatarLayer.id = "avatar-layer"
  const avatar = document.getElementById("avatar-icon").cloneNode(true) as SVGElement
  avatar.id = "avatar"
  avatarLayer.appendChild(avatar)
  svg.append(avatarLayer)

  const tokens = Array.from(svg.querySelectorAll<SVGGElement>("#enemy-tokens [data-enemies]"), (element) => ({
    element,
    ids: element.dataset.enemies.split(" ").map(Number),
  }))
  const showEnemies = (agents: GameOutput["agents"]) => {
    for (const { element, ids } of tokens) {
      const living = agents.filter((agent) => ids.includes(agent.id) && !agent.statuses.includes("dead"))
      element.dataset.count = String(living.length)
    }
  }
  return { mask, paths, showEnemies }
}

/** Map user input to gameLoop actions */
const getAction = (key: string): Action => {
  const mapping: { [key: string]: Action } = {
    arrowdown: "south",
    arrowleft: "west",
    arrowright: "east",
    arrowup: "north",
    a: "west",
    d: "east",
    i: "info",
    q: "quit",
    s: "south",
    u: "use",
    v: "attack",
    w: "north",
    x: "search",
  }
  if (/^\d$/.test(key)) return key as Action
  return mapping[key] ?? "noop"
}

const gameLoop = async ([mapSvgData, dungeonData]: DungeonFiles, signal: AbortSignal, onReady: () => void) => {
  // init ui
  const svgContainer = document.querySelector<HTMLDivElement>("#map-surface")
  const svg = displayMap(mapSvgData, svgContainer)
  if (!svg) {
    throw new Error(`Svg data is corrupt in ${dungeonData.title}`)
  }
  const { mask, paths, showEnemies } = mountMap(svg, dungeonData.map)

  // init essential display functions
  const revealRoom = revealRoomFunc(paths, mask)
  const scroll = document.getElementById("message-scroll")
  const log = createActionLog(scroll, INSTRUCTIONS)
  const showRoom = (result: GameOutput, previous?: GameOutput) => {
    if (result.room !== previous?.room) {
      revealRoom(result.room)
      moveAvatar(dungeonData.map.centers[result.room])
      map.center(!!previous)
    }
    showEnemies(result.agents)
    result.exits.forEach((exit) => {
      if (exit.door) revealRoom(exit.door.id)
    })
  }

  // init game loop functions
  const inputToGame = playCompiled(dungeonData)
  const initResult = inputToGame("init")
  const map = createMapView(svgContainer, svg, document.getElementById("recenter-map"))

  const innerGameLoop = async (oldResult: GameOutput): Promise<GameOutput> => {
    const input = await getNextInput(document, scroll.querySelectorAll<HTMLElement>(".control"), signal)
    signal.throwIfAborted()
    const isKey = input.length === 1 || input.startsWith("arrow")
    const action = isKey ? getAction(input) : input

    if (input === "#") paths.forEach((_, i) => revealRoom(i))
    const leaving = oldResult.exits.some((exit) => exit.to === "outside" && exit.towards === action)
    const result = inputToGame(leaving ? "noop" : action)
    const unknown = action === "noop" && input !== "#" && input !== "?"
    let warning: string
    if (leaving) warning = "You attempt to leave the dungeon. Press 'q' to quit."
    else if (unknown) warning = `Unknown command '${input}'`
    else if (result.error) warning = "Unknown input."
    log.render(result, { warning, help: input === "?" || unknown || result.error === "syntax" })
    showRoom(result, oldResult)

    if (result.end) {
      return result
    } else {
      return innerGameLoop(result)
    }
  }

  window.addEventListener("resize", log.resize)
  try {
    log.render(initResult)
    showRoom(initResult)
    onReady()
    return (await innerGameLoop(initResult)) as GameResult
  } finally {
    map.dispose()
    window.removeEventListener("resize", log.resize)
  }
}

const select = document.querySelector<HTMLSelectElement>("#dungeon-select")
const catalog: DungeonSource[] = Array.from(select.options, (option) => ({
  file: option.value,
  seed: option.dataset.seed,
  tags: option.dataset.tags,
}))

let currentSource: DungeonSource
let activeGame: AbortController

function randomDungeon() {
  const choices = catalog.filter((entry) => entry !== currentSource)
  return choices[Math.floor(Math.random() * choices.length)] ?? catalog[0]
}

const startGame = async (source: DungeonSource, navigation: "push" | "replace" = "push") => {
  // Back and Forward can interrupt a download, a live turn, or an open summary.
  activeGame?.abort()
  resetSharing()
  const controller = new AbortController()
  activeGame = controller
  const menu = document.getElementById("menu")
  const gameSection = document.getElementById("game")
  const errorMessage = document.getElementById("load-error")
  errorMessage.hidden = true
  gameSummary.close()
  menu.classList.add("hide")
  gameSection.classList.add("hide")
  select.selectedIndex = -1
  document.getElementById("map-surface").replaceChildren()

  try {
    const files = await loadFiles(source, controller)
    if (activeGame !== controller) return
    if (!files) {
      const url = new URL(location.href)
      url.searchParams.delete("seed")
      url.searchParams.delete("tags")
      history.replaceState(null, "", url)
      menu.classList.remove("hide")
      select.focus()
      return
    }

    gameSection.classList.remove("hide")
    const result = await gameLoop(files, controller.signal, () => {
      currentSource = source
      const url = dungeonUrl(location.href, source)
      if (url.href !== location.href) {
        if (navigation === "push") history.pushState(null, "", url)
        else history.replaceState(null, "", url)
      }
      const title = formatDungeonText(files[1].title)
      document.getElementById("share-dungeon").onclick = () => share(source, controller.signal)
      document.title = title + " · One Page Dungeon Explorer"
    })
    if (!controller.signal.aborted) gameEnd(result)
  } catch (error) {
    if (controller.signal.aborted) return
    console.error(error)
    gameSection.classList.add("hide")
    menu.classList.remove("hide")
    errorMessage.textContent = "Could not open this dungeon. Choose another dungeon or reload to try again."
    errorMessage.hidden = false
  }
}

const gameEnd = (result: GameResult) => {
  const gameSection = document.querySelector("section#game")
  gameSection.classList.add("hide")

  const menuSection = document.querySelector("section#menu")
  menuSection.classList.remove("hide")

  if (result.turn > 2 || result.endResult !== "escape") {
    document.getElementById("share-result").onclick = () => share(currentSource, activeGame.signal, result)
    showGameSummary(gameSummary, result, dungeonUrl("https://watabou.github.io/one-page-dungeon/", currentSource))
  }
}

document.getElementById("game-summary-close-button").addEventListener("click", () => gameSummary.close())
document.getElementById("try-again").addEventListener("click", () => startGame(currentSource))
document.getElementById("try-random").addEventListener("click", () => startGame(randomDungeon()))
startButton.addEventListener("click", () => startGame(catalog[select.selectedIndex] ?? randomDungeon()))

function openLocation() {
  const linked = findDungeon(new URLSearchParams(location.search), catalog)
  startGame(linked ?? randomDungeon(), "replace")
}

window.addEventListener("popstate", openLocation)
openLocation()
