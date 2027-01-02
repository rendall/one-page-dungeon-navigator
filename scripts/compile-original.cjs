const { formatVersion } = require("../lib/compiledDungeon")
const { DoorType } = require("../lib/dungeon")

// Read just the flat data exported by Questline. Generated state/event names
// are local to this export. The bindings only know permanent metadata IDs.
function compileQuest(machine, bindings, world) {
  function only(object, keys, where) {
    for (const key of Object.keys(object)) {
      if (!keys.includes(key)) throw Error("Unsupported " + key + " at " + where)
    }
  }
  only(machine, ["id", "meta", "initial", "states"], "quest")
  const nodes = new Map(Object.entries(machine.states))
  const initial = nodes.get(machine.initial)?.meta.id
  if (!initial) throw Error("Missing start scene")
  const scenes = Object.create(null)
  const seen = new Set()
  const actors = world.people.filter((p) => !p.isEnemy).map((p) => p.id)
  const items = world.rooms.flatMap((room) => room.cache?.items ?? [])
  for (const [key, state] of nodes) {
    const { id, description, summary, actions } = state.meta
    if (!id || scenes[id]) throw Error("Duplicate or missing scene " + id)
    only(state, ["meta", "on", "type"], id)
    if (actions.length ? state.type || !state.on : state.type !== "final" || state.on) throw Error("Bad ending " + id)
    if (new Set(actions.map((a) => a.event)).size !== actions.length ||
        Object.keys(state.on ?? {}).length !== actions.length) throw Error("Bad routing " + id)
    const choices = actions.map((a) => {
      const rule = bindings[a.id]
      const to = nodes.get(a.target)?.meta.id
      if (!to || state.on[a.event] !== a.target || !a.id || seen.has(a.id) || rule?.from !== id)
        throw Error("Invalid transition " + id + " / " + a.id)
      seen.add(a.id)
      only(rule, ["from", "actor", "defeat", "item", "spend", "carry", "move", "moveAgent",
        "destination", "open", "hostile", "alarm", "recover", "room"], a.id)
      if (rule.recover && !world.rooms[rule.room]?.cache?.items.includes(rule.recover))
        throw Error("Bad discovery " + a.id)
      const involved = rule.defeat ?? (rule.recover ? [] : [rule.actor])
      if ((!rule.recover && !involved.length) || involved.some((actor) => !actors.includes(actor)) ||
          (rule.moveAgent != null && !actors.includes(rule.moveAgent))) throw Error("Bad actor " + a.id)
      for (const room of [rule.move, rule.destination]) {
        if (room != null && !world.rooms.some((r) => r.id === room)) throw Error("Bad room " + a.id)
      }
      for (const item of [rule.item, rule.spend]) {
        if (item && !items.includes(item)) throw Error("Missing item " + item + " for " + a.id)
      }
      const { from, ...requirements } = rule
      return { id: a.id, label: a.label, to, ...requirements }
    })
    scenes[id] = { description, summary, choices }
  }
  for (const id of Object.keys(bindings)) if (!seen.has(id)) throw Error("Unused binding " + id)
  for (const actor of world.people) {
    for (const scene of Object.keys(actor.responses ?? {})) {
      if (!scenes[scene]) throw Error("Unknown reaction scene " + scene + " for " + actor.id)
    }
  }
  return { initial, scenes }
}

function compileOriginal(world, machine, bindings) {
  const { title, story, combatSeed, player, people, reinforcements } = world
  const rooms = world.rooms.map(({ id, x, y, name, detail, cache }, index) => {
    if (id !== index) throw Error("Expected room " + index)
    const notes = cache ? [{
      id, type: "container", pos: { x, y }, ref: String(id), text: cache.name,
      container: cache.name, items: cache.items, item: cache.items.join(", "),
      imperative: "Search", pristine: cache.clue ?? "You see " + cache.name + ".",
      empty: cache.after ?? "You have searched " + cache.name + ".",
      message: cache.find,
    }] : []
    return { id, x: x * 2, y: y * 2, w: 1, h: 1, area: name, description: name.toLowerCase() + ". " + detail,
      notes, exits: [] }
  })
  const ids = new Set()
  for (const actor of [...people, ...reinforcements]) {
    if (ids.has(actor.id) || !rooms[actor.room]) throw Error("Bad placement for " + actor.id)
    ids.add(actor.id)
  }
  const doors = []
  let gate
  for (const [a, b, kind] of world.links) {
    const start = rooms[a], end = rooms[b]
    if (!start || !end) throw Error("Bad link " + a + "/" + b)
    const dx = (end.x - start.x) / 2, dy = (end.y - start.y) / 2
    if (Math.abs(dx) + Math.abs(dy) !== 1) throw Error("Nonadjacent rooms " + a + "/" + b)
    const type = kind === "gate" ? DoorType.portcullis : kind === "secret" ? DoorType.secret : DoorType.door
    const door = { id: rooms.length + doors.length, x: start.x + dx, y: start.y + dy, dir: { x: dx, y: dy }, type }
    doors.push(door)
    if (kind === "gate") gate = door
    for (const [from, to, sign] of [[start, end, 1], [end, start, -1]]) {
      const towards = dx ? (dx * sign > 0 ? "east" : "west") : dy * sign > 0 ? "south" : "north"
      if (from.exits.some((e) => e.towards === towards)) throw Error("Duplicate exit in " + from.id)
      const description = kind === "gate" ? "portcullis" : kind === "secret" ? "secret hatch" : "door"
      from.exits.push({ towards, to: to.id, door, type, isFacing: sign === 1, description })
    }
  }
  const outside = { id: rooms.length + doors.length, x: rooms[0].x, y: rooms[0].y + 1,
    dir: { x: 0, y: 1 }, type: DoorType.out }
  doors.push(outside)
  rooms[0].exits.push({ towards: "south", to: "outside", description: "passage outside",
    door: outside, type: outside.type, isFacing: true })
  if (!gate) throw Error("Missing lift gate")
  const quest = { ...compileQuest(machine, bindings, world), gate, reinforcements }
  const { map, svg } = drawMap(rooms, doors)
  return { svg, dungeon: { format: formatVersion, version: "original/1", title, story, rooms, doors,
    combatSeed, manifest: { player, agents: people }, map, quest } }
}

// One reveal path per room or passage, indexed by the same ID as the game.
// All drawing coordinates come from the grid. Never interpolate quest prose as markup.
function drawMap(rooms, doors) {
  const centers = {}
  const paths = [], labels = [], fittings = []
  const scale = 82
  const rect = (x, y, w, h) => "M" + (x-w/2) + " " + (y-h/2) + "h" + w + "v" + h + "h-" + w + "Z"
  for (const room of rooms) {
    const x = room.x * scale, y = room.y * scale
    centers[room.id] = [x, y]
    const outline = rect(x, y, 132, 108)
    paths.push('<path d="' + outline + '"/>')
    const name = room.area.replace(/&/g, "&amp;").replace(/</g, "&lt;")
    labels.push(`<text x="${x}" y="${y+38}">${name}</text>`)
    fittings.push(`<rect x="${x-60}" y="${y-48}" width="120" height="96" rx="4"/>`)
  }
  for (const door of doors) {
    const x = door.x * scale, y = door.y * scale
    const outline = rect(x, y, door.dir.x ? 38 : 26, door.dir.y ? 62 : 26)
    paths.push('<path d="' + outline + '"/>')
    const bars = door.type === DoorType.portcullis ? [-6,0,6] : [0]
    for (const offset of bars) {
      const dx = door.dir.y * 12, dy = door.dir.x * 12
      fittings.push(`<line x1="${x-dx}" x2="${x+dx}" y1="${y-dy+offset}" y2="${y+dy+offset}"/>`)
    }
  }
  const xs = rooms.map((r) => r.x * scale), ys = rooms.map((r) => r.y * scale)
  const bounds = [Math.min(...xs)-90, Math.min(...ys)-80,
    Math.max(...xs)-Math.min(...xs)+180, Math.max(...ys)-Math.min(...ys)+210]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.join(" ")}">
<g><g/><g data-indexed="true" fill="#e2c99a" stroke="#573e2d" stroke-width="4">${paths.join("")}</g>
<g fill="none" stroke="#896a45" stroke-width="1.5">${fittings.join("")}</g>
<g font-family="Georgia,serif" font-size="10.5" font-weight="bold" text-anchor="middle" fill="#38251a">${labels.join("")}</g></g></svg>`
  return { svg, map: { bounds, centers } }
}

module.exports = { compileOriginal }
