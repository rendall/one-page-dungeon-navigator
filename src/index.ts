/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { DungeonSource, dungeonUrl, findDungeon } from "./dungeonLinks"
import { getNextInput } from "./turnInput"
import { createActionLog } from "./actionLog"
import DOMPurify from "dompurify"
import { prepareExpedition } from "./expedition"
import { Dungeon, Action } from "../lib/dungeon"
import { parseDungeon } from "../lib/parseDungeon"
import { game, GameOutput, GameResult } from "../lib/gameLoop"
import { tallyArray, addCount, toThe } from "../lib/utilties"

const INSTRUCTIONS = `
<p class="instructions">Navigate the dungeon by pressing the buttons below, using the arrow keys, or pressing the following keys:</p>
<ul>
  <li>To move up, or north, press <span>w</span> or <span>up arrow</span></li>
  <li>To move right, or east, press <span>d</span> or <span>right arrow</span></li>
  <li>To move down, or south, press <span>s</span> or <span>down arrow</span></li>
  <li>To move left, or west, press <span>a</span> or <span>left arrow</span></li>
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

type DungeonFiles = [string, Dungeon]

const generateDungeon = async (source: DungeonSource, signal: AbortSignal): Promise<DungeonFiles> => {
  const response = await fetch(dungeonUrl(location.origin + "/api/dungeon", source), { signal })
  if (!response.ok) throw new Error("Dungeon generation failed: " + response.status)
  const pair = await response.json()
  const svg = DOMPurify.sanitize(pair.svg, {
    ALLOWED_TAGS: ["svg", "g", "path", "rect", "circle", "ellipse", "line", "polygon", "polyline"],
    ALLOWED_ATTR: [
      "width",
      "height",
      "x",
      "y",
      "cx",
      "cy",
      "r",
      "rx",
      "ry",
      "x1",
      "x2",
      "y1",
      "y2",
      "points",
      "transform",
      "d",
      "fill",
      "fill-rule",
      "fill-opacity",
      "stroke",
      "stroke-width",
      "stroke-opacity",
      "stroke-linejoin",
      "stroke-linecap",
      "opacity",
    ],
  })
  return [svg, pair.dungeon]
}

const loadFiles = async (source: DungeonSource, controller: AbortController): Promise<DungeonFiles | null> => {
  if (source.file) {
    const base = "dungeons/" + source.file
    const { signal } = controller
    const [image, data] = await Promise.all([fetch(base + ".svg", { signal }), fetch(base + ".json", { signal })])
    if (image.ok && data.ok) return [await image.text(), await data.json()]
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

/** Returns an array of paths that correspond to the dungeon rooms and
 * doors. The index of the element corresponds to that room or door's id */
const getSVGPaths = (svg: SVGElement) => {
  const gDungeon = svg.querySelector("#dungeon-map")
  const pathNodes = gDungeon.querySelectorAll("path")
  const paths = Array.from(pathNodes).slice(2)
  return paths
}

/** A higher-order function.
 * @returns (id:number) => SVGPathElement - accepts a room id and unmasks its shape
 */
const revealRoomFunc = (paths: SVGPathElement[], mask: SVGMaskElement) => (id: number) => {
  const pathId = `room-${id}`
  if (document.getElementById(pathId)) return paths[id]

  const dAttr = paths[id].getAttribute("d")

  if (mask) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
    path.setAttribute("d", dAttr)
    path.setAttribute("fill", "#FFFFFF")
    path.setAttribute("id", pathId)
    mask.appendChild(path)
  }
  return paths[id]
}

/** Move the avatar to the center point of the shape represented by "d"
 * @param d:string - The path param
 */
const moveAvatar = (d: string) => {
  const [cx, cy] = getMidPoint(d)
  const avatar = document.getElementById("avatar") as unknown as SVGCircleElement
  const xOffset = -parseInt(avatar.getAttribute("width")) / 2
  const yOffset = -parseInt(avatar.getAttribute("height")) / 2
  avatar.setAttribute("x", `${cx + xOffset}`)
  avatar.setAttribute("y", `${cy + yOffset}`)
  centerAvatar()
}

/** Set the top, left coordinates of the map svg to place the
 * avatar in the center of the map-container */
const centerAvatar = () => {
  const avatar = document.getElementById("avatar")
  const mapContainer = document.querySelector("#map-container")
  const svg = mapContainer.querySelector("svg")

  const mapBound = mapContainer.getBoundingClientRect()
  const avatarBound = avatar.getBoundingClientRect()
  const svgBound = svg.getBoundingClientRect()

  const targetX = mapBound.width / 2 // this is the midpoint of the map-container
  const avatarX = avatarBound.width / 2 + avatarBound.left // this is the midpoint of the avatar which should move to targetX
  const xOffset = targetX - avatarX
  const svgLeft = `${svgBound.left + xOffset}px`

  const targetY = mapBound.height / 2 + mapBound.top // this is the midpoint of the map-container
  const avatarY = avatarBound.height / 2 + avatarBound.top // this is the midpoint of the avatar which should move to targetY
  const yOffset = targetY - avatarY
  const svgTop = `${svgBound.top + yOffset}px`

  svg.style.left = svgLeft
  svg.style.top = svgTop
}

/** A function used in an `array.reduce` that returns the input
 * array stripped of duplicates */
const unique = <T>(uq: T[], c: T) => (uq.some((u) => u === c) ? uq : [...uq, c])

/** Output an array of [x,y] coordinates representing the vertices of an svg "d" attribute */
const getCoords = (d: string) =>
  d
    .split(" ")
    .filter((e) => e !== "M" && e !== "L" && e !== "")
    .reduce(unique, [])
    .map((e) => e.split(",").map((c: string) => parseInt(c)))
const getMidPoint = (d: string) =>
  getCoords(d)
    .reduce(([sumX, sumY]: [number, number], [x, y]: [number, number]) => [sumX + x, sumY + y], [0, 0])
    .map((avg: number) => avg / getCoords(d).length)

const getSvgBounds = (svg: SVGElement) => {
  const paths = svg.querySelectorAll("path")
  type Bound = {
    left?: number
    right?: number
    top?: number
    bottom?: number
  }

  const reduceToBound = (bound: Bound, [x, y]: [number, number]): Bound => {
    const boundleft = bound.left ?? x
    const boundright = bound.right ?? x
    const boundtop = bound.top ?? y
    const boundbottom = bound.bottom ?? y

    const left = boundleft > x ? x : boundleft
    const right = boundright < x ? x : boundright
    const top = boundtop > y ? y : boundtop
    const bottom = boundbottom < y ? y : boundbottom

    return { left, right, top, bottom }
  }

  const bounds = Array.from(paths)
    .map((path) => path.getAttribute("d"))
    .flatMap((d) => d.match(/[\d.-]*,[\d.-]*/g))
    .map((point) => point.split(",").map((p) => parseFloat(p)))
    .reduce(reduceToBound, {})

  return bounds
}

/** Void function that alters the svg in a consistent way for display */
const normalizeMapSvg = (svg: SVGElement) => {
  const setSvgAttributes = (svg: SVGElement) => {
    svg.setAttribute("id", "dungeon-svg")
    const gTransform = svg.querySelector(`g[transform]`) as SVGGElement
    gTransform.setAttribute("id", "dungeon-layer")

    const gDungeon = gTransform.querySelector("g:nth-of-type(2)")
    gDungeon.setAttribute("id", "dungeon-map")

    svg.querySelector("rect").removeAttribute("fill") // the background of the dungeon should be controlled by the page

    // Fit the SVG's viewBox to its content
    const bounds = getSvgBounds(svg)
    const viewBox = `${bounds.left} ${bounds.top} ${bounds.right - bounds.left} ${bounds.bottom - bounds.top}`

    // replace width, height properties with viewBox for all elements that have them
    const widthHeights = [...Array.from(svg.querySelectorAll("[width], [height]")), svg]
    widthHeights.forEach((g) => {
      g.removeAttribute("width")
      g.removeAttribute("height")
      g.setAttribute("viewBox", viewBox)
    })

    // remove transformations
    Array.from(svg.querySelectorAll("[transform]")).forEach((e) => e.removeAttribute("transform"))

    // This normalizes the apparent size of the rooms no matter the size of the map
    const width = bounds.right - bounds.left
    svg.style.width = `${width}px`
  }

  // remove non-map layers (notes, title, legends, etc)
  const removeNonMapLayers = (g: SVGGElement) => {
    const siblingLayer = g.nextElementSibling
    if (siblingLayer) {
      siblingLayer.remove()
      removeNonMapLayers(g)
    }
  }

  const addMaskLayerToMap = (svg: SVGElement): void => {
    const dungeonMap = svg.querySelector("#dungeon-layer")
    dungeonMap.setAttribute("mask", "url(#map-mask)")
    const mapMask = document.createElementNS("http://www.w3.org/2000/svg", "mask")
    mapMask.setAttribute("id", "map-mask")
    mapMask.setAttribute("fill", "#FFFFFF")
    dungeonMap.parentNode.insertBefore(mapMask, dungeonMap)
  }

  const addAvatarLayer = (svg: SVGElement): void => {
    const dungeonLayer = svg.querySelector("#dungeon-layer")
    const avatarLayer = document.createElementNS("http://www.w3.org/2000/svg", "g")
    avatarLayer.setAttribute("id", "avatar-layer")
    dungeonLayer.insertAdjacentElement("afterend", avatarLayer)
    const avatar = document.getElementById("avatar-icon").cloneNode(true) as SVGElement
    avatar.setAttribute("id", "avatar")
    avatarLayer.appendChild(avatar)
  }

  setSvgAttributes(svg)
  removeNonMapLayers(svg.querySelector("#dungeon-layer") as SVGGElement)
  addMaskLayerToMap(svg)
  addAvatarLayer(svg)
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
  const svgContainer = document.querySelector("div#map-container") as HTMLDivElement
  const svg = displayMap(mapSvgData, svgContainer)
  if (!svg) {
    throw new Error(`Svg data is corrupt in ${dungeonData.title}`)
  }
  normalizeMapSvg(svg)

  // init essential display functions
  const paths = getSVGPaths(svg)
  const mask = svg.querySelector("#map-mask") as SVGMaskElement
  const revealRoom = revealRoomFunc(paths, mask)
  const scroll = document.getElementById("message-scroll")
  const log = createActionLog(scroll, INSTRUCTIONS)
  const showRoom = (result: GameOutput) => {
    const path = revealRoom(result.room)
    moveAvatar(path.getAttribute("d"))
    result.exits.forEach((exit) => {
      if (exit.door) revealRoom(exit.door.id)
    })
  }

  // init game loop functions
  const dungeon: Dungeon = parseDungeon(dungeonData)
  const inputToGame = game(dungeon)
  const initResult = inputToGame("init")
  log.render(initResult)
  showRoom(initResult)
  onReady()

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
    showRoom(result)

    if (result.end) {
      return result
    } else {
      return innerGameLoop(result)
    }
  }

  const onResize = () => {
    centerAvatar()
    log.resize()
  }
  window.addEventListener("resize", onResize)
  try {
    return (await innerGameLoop(initResult)) as GameResult
  } finally {
    window.removeEventListener("resize", onResize)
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
  document.getElementById("map-container").replaceChildren()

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
      document.title = files[1].title + " · One Page Dungeon Explorer"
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

const showGameSummary = ({
  artifact,
  artifactFound,
  boss,
  defeatedBy,
  enemiesDefeated,
  moreSecrets,
  moreTreasures,
  title,
  treasuresFound,
  endResult,
}: GameResult): void => {
  const defeatGraphic = document.getElementById("defeat-graphic")!
  const victoryGraphic = document.getElementById("victory-graphic")!
  const escapeGraphic = document.getElementById("escape-graphic")!
  const gameResultElement = document.getElementById("game-result")!
  const mapLink = document.querySelector<HTMLAnchorElement>("#watabou-link")
  mapLink.href = dungeonUrl("https://watabou.github.io/one-page-dungeon/", currentSource).href
  const defeatedByHeader = document.getElementById("defeated-by")!
  const defeatedByUL = document.getElementById("defeated-by-list")!
  const enemiesDefeatedUL = document.getElementById("enemies-defeated")!
  const treasuresFoundUL = document.getElementById("treasures-found")!
  const moreTreasuresSecrets = document.getElementById("more-treasures-secrets")!

  document.querySelectorAll(".game-result").forEach((item) => item.remove())

  gameResultElement.textContent =
    endResult === "victory"
      ? `Victory in The ${title}`
      : endResult === "defeat"
      ? `Defeat in The ${title}`
      : `Escape from The ${title}`

  // the three ending states are:
  // -victory (alive, and destroyed boss and/or all enemies)
  // -defeat (killed by enemy)
  // -escape (quit without victory)
  defeatGraphic.classList.add("hide")
  escapeGraphic.classList.add("hide")
  victoryGraphic.classList.add("hide")

  switch (endResult) {
    case "victory":
      victoryGraphic.classList.remove("hide")
      break
    case "defeat":
      defeatGraphic.classList.remove("hide")
      break
    case "escape":
      escapeGraphic.classList.remove("hide")
      break
  }

  if (endResult !== "defeat" && artifact) {
    const message = `You ${artifactFound ? "recovered" : "did not recover"} ${toThe(artifact)}${
      artifactFound ? "!" : ""
    }`
    const artifactResult = document.createElement("p")
    artifactResult.classList.add("game-result")
    artifactResult.innerText = message
    mapLink.insertAdjacentElement("afterend", artifactResult)
  }

  if (boss) {
    const message = endResult === "victory" ? `You defeated ${toThe(boss)}!` : `You did not defeat ${toThe(boss)}!`
    const bossResult = document.createElement("p")
    bossResult.classList.add("game-result")
    bossResult.innerText = message
    mapLink.insertAdjacentElement("afterend", bossResult)
  }

  const defeatedByList =
    endResult === "defeat" && defeatedBy
      ? tallyArray(defeatedBy).map(([count, enemy]) => (count === 1 ? enemy : addCount(count, enemy)))
      : []

  defeatedByHeader.textContent = endResult === "defeat" ? "You were defeated by:" : ""
  defeatedByUL.innerHTML = defeatedByList.map((enemy) => `<p>${enemy}</p>`).join("")

  const enemiesList = tallyArray(enemiesDefeated).map(([count, enemy]) =>
    count === 1 ? enemy : addCount(count, enemy)
  )

  enemiesDefeatedUL.innerHTML =
    enemiesList.length === 0 ? "<p>none</p>" : enemiesList.map((listItem: string) => `<p>${listItem}</p>`).join("")

  const treasuresList = tallyArray(treasuresFound).map(([count, treasure]) =>
    count === 1 ? treasure : addCount(count, treasure)
  )

  treasuresFoundUL.innerHTML = treasuresList.length
    ? treasuresList.map((treasure) => `<p>${treasure}</p>`).join("")
    : "<p>none</p>"

  moreTreasuresSecrets.textContent = ""
  if (endResult !== "defeat") {
    if (moreSecrets && moreTreasures)
      moreTreasuresSecrets.textContent = `There are more secrets and treasures to be discovered in The ${title}`
    else if (moreSecrets) moreTreasuresSecrets.textContent = `There are more secrets to be discovered in The ${title}`
    else if (moreTreasures)
      moreTreasuresSecrets.textContent = `There are more treasures to be discovered in The ${title}`
  }

  gameSummary.showModal()
  gameSummary.querySelector(".game-summary-content").scrollTop = 0
}

const gameEnd = (result: GameResult) => {
  const gameSection = document.querySelector("section#game")
  gameSection.classList.add("hide")

  const menuSection = document.querySelector("section#menu")
  menuSection.classList.remove("hide")

  if (result.turn > 2 || result.endResult !== "escape") showGameSummary(result)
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
