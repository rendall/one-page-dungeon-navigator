import { Column, DoorType, Exit, ExitDirection, Rect, Water } from "./dungeon"
import { aAn, capitalize, deCapitalize, toWords } from "./utilties"

// The compiler still has Watabou's coordinates. The browser only needs the
// reusable description and, occasionally, a more specific first impression.
function shape(room: Rect, passage: string, columns: number) {
  const short = Math.min(room.w, room.h)
  const long = Math.max(room.w, room.h)
  if (short === 1) return passage
  if (room.rotunda) return long <= 3 ? "small round room" : long >= 7 ? "broad circular hall" : "circular chamber"
  if (short === long) {
    if (short <= 3) return "small square room"
    if (short >= 6) return "spacious square room"
    return "square room"
  }
  if (short === 2 && long <= 3) return "cramped room"
  if (short === 2 || long >= short * 1.6) return long >= 6 ? "long narrow hall" : "narrow chamber"
  if (short >= 5) return columns >= 6 ? "broad hall" : "spacious chamber"
  return long <= 4 ? "small room" : "chamber"
}

// Water occupies tiles. Columns sit on grid intersections. A door's position
// is the tile just outside its room, so its transverse center is offset by ½.
function waterDetail(room: Rect, water: Water[], exits: Exit[]) {
  if (!water.length) return
  const { x, y, w, h } = room
  if (water.length === w * h) return
  if (!room.rotunda && Math.min(w, h) >= 3) {
    const wet = (a: number, b: number) => water.some((p) => p.x === a && p.y === b)
    const walls: [ExitDirection, number][] = [
      ["north", w],
      ["south", w],
      ["west", h],
      ["east", h],
    ]
    for (const [side, length] of walls) {
      const alongX = side === "north" || side === "south"
      const depth = alongX ? h : w
      const inward = (p: Water) =>
        ({ north: p.y - y, south: y + h - 1 - p.y, west: p.x - x, east: x + w - 1 - p.x }[side])
      const half = Math.floor(depth / 2)
      const near = water.filter((p) => inward(p) < half).length
      if (depth >= 5 && near >= 0.9 * length * half && near >= (water.length * 2) / 3)
        return `Water covers most of the ${side}ern half of the floor.`
      if (water.filter((p) => inward(p) === 0).length !== length) continue
      if (water.length === length) return `Water lies along the ${side} wall.`
      if (water.length !== length + 1) continue
      const turn = exits.find(({ door, type, towards }) => {
        if (type !== DoorType.door || alongX === (towards === "north" || towards === "south")) return false
        const tx = Math.max(x, Math.min(x + w - 1, door.x))
        const ty = Math.max(y, Math.min(y + h - 1, door.y))
        return wet(tx, ty) && inward({ x: tx, y: ty }) === 1
      })
      if (turn) return `Water follows the ${side} wall around the corner to the ${turn.towards} door.`
    }
  }
}

function colonnade(r: Rect, cols: Column[], exits: Exit[], entrance: boolean) {
  const count = cols.length
  if (!count) return { detail: "" }
  if (count === 1) return { detail: " with one column" }
  const number = toWords(count)
  const plain = { detail: ` with ${number} columns` }
  if (r.rotunda) {
    const radii = cols.map((p) => Math.hypot(p.x - r.x - r.w / 2, p.y - r.y - r.h / 2))
    if (count < 5 || Math.max(...radii) - Math.min(...radii) > 0.01) return plain
    const detail = ` with a ring of ${number} columns`
    const doors = exits.filter((e) => e.type === DoorType.door)
    for (const [a, b] of [
      ["north", "south"],
      ["east", "west"],
    ]) {
      const centered = ({ door }: Exit) =>
        a === "north" ? door.x + 0.5 === r.x + r.w / 2 : door.y + 0.5 === r.y + r.h / 2
      if ([a, b].every((side) => doors.some((e) => e.towards === side && centered(e))))
        return { detail, observation: `The ${a} and ${b} doors face each other across a ring of ${number} columns.` }
    }
    return { detail }
  }
  const xs = Array.from(new Set(cols.map((c) => c.x)))
  const ys = Array.from(new Set(cols.map((c) => c.y)))
  if (xs.length * ys.length !== count || Math.min(xs.length, ys.length) !== 2) return plain
  if (count === 4 && r.w === 3 && r.h === 3 && [1, 2].every((i) => xs.includes(r.x + i) && ys.includes(r.y + i)))
    return { detail: " with four columns in the center" }
  // Look down the aisle in either orientation.
  const horizontal = count === 4 ? r.w > r.h : xs.length > ys.length
  const rows = (horizontal ? ys : xs).sort((a, b) => a - b)
  const ends = horizontal ? ["west", "east"] : ["north", "south"]
  const axis = horizontal ? xs : ys
  const aligned = exits
    .filter((e) => ends.includes(e.towards) && [DoorType.door, DoorType.open, DoorType.narrow].includes(e.type))
    .filter((e) => (horizontal ? e.door.y : e.door.x) + 0.5 === (rows[0] + rows[1]) / 2)
  if (count === 4) {
    const start = horizontal ? r.x : r.y
    const end = start + (horizontal ? r.w : r.h)
    if (!axis.includes(start + 1) || !axis.includes(end - 1) || end - start <= 3) return plain
    const pair = ends.map((side) => aligned.find((e) => e.towards === side))
    const opening = (e: Exit) => e.towards + (e.type === DoorType.door ? " door" : " opening")
    if (pair.every(Boolean))
      return {
        ...plain,
        observation: `Two columns flank the ${opening(pair[0])}. Two more frame the ${opening(pair[1])}.`,
      }
    return plain
  }
  const detail = ` with two rows of ${toWords(count / 2)} columns`
  const door = aligned.find((e) => e.type === DoorType.door)
  const aisle = entrance && rows[1] - rows[0] >= 3 ? "a broad aisle" : "an aisle"
  if (door)
    return {
      detail,
      aisle: true,
      observation: `${capitalize(number)} columns form ${aisle} leading to the ${door.towards} door.`,
    }
  return { detail }
}

export function spatialDescription(
  room: Rect & { id: number },
  exits: Exit[],
  columns: Column[],
  water: Water[],
  passage: string,
  title: string
) {
  const visible = exits.filter((e) => e.door && e.type !== DoorType.secret && e.to !== "outside")
  const noun = shape(room, passage, columns.length)
  const entrance = room.id === 0 && exits.some((e) => e.to === "outside")
  const { detail, observation, aisle } = colonnade(room, columns, visible, entrance)
  const area = room.w * room.h
  const coverage = water.length === area ? "" : water.length > area / 2 ? "most of " : "part of "
  const short = noun + detail + "."
  const description = short + (water.length ? ` Water covers ${coverage}the floor.` : "")
  if (visible.some((e) => e.note?.keyholes)) return { description }
  let arrival: string
  const wet = waterDetail(room, water, visible)
  if (wet) arrival = capitalize(aAn(short)) + " " + wet
  else if (observation && !water.length) {
    arrival = capitalize(aAn(noun)) + ". " + observation
    if (entrance && aisle) arrival = `Beyond the entrance to ${title}, ${deCapitalize(observation)}`
  } else if (entrance && !water.length && !columns.length && !visible.some((e) => e.note)) {
    const place = title.split(/ of /i)[0]
    const named = !title.includes(" of ") && place.includes(" ")
    const where = named ? place : "the " + place.toLowerCase().replace(/^the /, "")
    arrival = `The entrance to ${where} opens into ${aAn(description)}`
  }
  return arrival ? { description, arrival } : { description }
}

export function bossArrival(name: string, room: Rect, title: string) {
  if (/^the (ghost|revenant) of /.test(name)) return `Death has no hold here. ${capitalize(name)} awaits you.`
  if (room.rotunda) return `Here in the round chamber, ${name} awaits you.`
  const place = title.split(/ of /i)[0].split(" ").pop().toLowerCase()
  if (/^(maze|labyrinth)$/.test(place)) return `At the heart of the ${place} waits ${name}.`
  if (/^(crypt|mausoleum|sepulcher|tomb|catacombs)$/.test(place)) return `Here among the dead, ${name} awaits you.`
  if (/^(halls|chambers)$/.test(place)) return `Here at last stands ${name}.`
  return `Here in the heart of the ${place}, ${name} awaits you.`
}
