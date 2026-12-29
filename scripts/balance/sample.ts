// Optional offline check for powers the analytical planner cannot model.
// Follow its prepared route, including the same guaranteed loot and target
// order, but let the game resolve each attack with a fresh stream of rolls.
import { readFileSync, readdirSync } from "node:fs"
import { createMenaceManifest } from "../../lib/agentKeeper"
import { enemiesAttack, foes, handleAttack } from "../../lib/combat"
import { isEnemy, JsonDungeon } from "../../lib/dungeon"
import { fieldMagic } from "../../lib/fieldMagic"
import { GameState, resetState } from "../../lib/gameLoop"
import { analyzeDungeon, parseDungeon } from "../../lib/parseDungeon"
import { RandomNumberGenerator } from "../../lib/utilties"
import { evaluate, prepare } from "./routes"

function sample(input: JsonDungeon, runs: number) {
  const { best, title } = evaluate(input)
  if (!best) throw new Error(`No route to the boss in ${title}`)
  const dungeon = parseDungeon(input)
  const { player, agents } = createMenaceManifest(analyzeDungeon(dungeon), input.balance)
  const sites = prepare(dungeon, player, agents.filter(isEnemy))
  const route = best.rooms.map((id) => sites.find((site) => site.room.id === id))

  function clearRoute() {
    let state: GameState = { id: 0, player, agents: [], rooms: [], doors: [], end: false, turn: 0, message: "" }
    for (const site of route) {
      // The planner only enters each uncleared room once. No one attacks
      // on the opening screen. Backtracking through cleared rooms is free.
      const id = site.room.id
      const entry: GameState = { ...resetState(state), id, agents: site.foes, missStreak: undefined, action: undefined }
      state = fieldMagic(dungeon, entry, id === 0 ? undefined : state)
      if (id !== 0 && site.foes.length) state = enemiesAttack(state)
      while (!state.end && foes(state).length) {
        state = enemiesAttack(handleAttack({ ...resetState(state), action: "attack" }))
      }
      if (state.end) return false
      if (site.loot.length && !site.boss) {
        const inventory = state.player.inventory.concat(site.loot)
        state = fieldMagic(
          dungeon,
          { ...resetState(state), action: "search", player: { ...state.player, inventory } },
          state
        )
      }
    }
    return true
  }

  RandomNumberGenerator.setSeed(input.seed)
  let wins = 0
  for (let i = 0; i < runs; i++) if (clearRoute()) wins++
  return { title, planned: best.survival, sampled: wins / runs }
}

const runs = Number(process.argv[2] ?? 1000)
if (!Number.isSafeInteger(runs) || runs < 1) throw new Error("Specify a positive number of trials per dungeon.")
const results = readdirSync("static/dungeons")
  .filter((file) => file.endsWith(".json"))
  .map((file) => {
    const result = sample(JSON.parse(readFileSync("static/dungeons/" + file, "utf8")), runs)
    console.info(result.title, result.planned.toFixed(5), result.sampled.toFixed(5))
    return result
  })
const mean = (key: "planned" | "sampled") => results.reduce((sum, result) => sum + result[key], 0) / results.length
console.info({ dungeons: results.length, runs, planned: mean("planned"), sampled: mean("sampled") })
