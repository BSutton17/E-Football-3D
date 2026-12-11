// Headless computer-vs-computer lab: run plays and collect outcomes (used by game-lab.test.ts and by
// `npx tsx sim/test/lab.ts` style runs during tuning).
import { DT, newGame, step, PLAY_BY_ID, type GameState } from '../src/index'

export interface PlayRow {
  off: string
  def: string
  kind: string
  result: string
  yards: number
  reason: string
  throwT: number
  airYds: number
  catcher: number
  ticks: number
  events: string[]
  /** Yards past the LOS where the ball was caught (completions), and after-catch yards. */
  airYdsAtCatch: number
}

export interface KickRow {
  kind: string
  outcome: string
  reason: string
}

export function runPlays(seed: number, n: number, opts: { forceOff?: string; forceDef?: string; maxTicks?: number } = {}): { rows: PlayRow[]; s: GameState; kicks: KickRow[] } {
  const kicks: KickRow[] = []
  const s = newGame({ seed, human: null, quarterSeconds: 100000 })
  s.strict = true
  const rows: PlayRow[] = []
  let guard = 0
  let ticksInPlay = 0
  let lastPlay: GameState['play'] = null
  let seq = 0
  let evs: string[] = []
  let catchAt = NaN
  while (rows.length < n && guard++ < n * 60 * 40) {
    if (s.phase === 'huddle' && s.nextCall && (opts.forceOff || opts.forceDef)) {
      if (opts.forceOff) s.nextCall.offense = opts.forceOff
      if (opts.forceDef) s.nextCall.defense = opts.forceDef
    }
    const before = s.phase
    step(s, {}, DT)
    for (const e of s.events) if (e.seq > seq) { seq = e.seq; if (e.kind === 'catch' && s.play) catchAt = (s.ball.z - s.play.losZ) * s.play.dir; if (['deflect', 'catch', 'int', 'brokenTackle', 'handoff', 'throw'].includes(e.kind)) evs.push(e.kind + (e.text ? ':' + e.text : '')) }
    if (s.phase === 'live') {
      ticksInPlay++
      if (ticksInPlay > (opts.maxTicks ?? 60 * 25)) throw new Error(`play never ended: ${s.play?.call.offense} vs ${s.play?.call.defense}`)
    }
    if (before === 'live' && s.phase !== 'live' && s.play && s.play.special !== '' && s.play.special !== 'two') {
      // Kicks aren't scrimmage plays: keep them out of the offensive numbers.
      kicks.push({ kind: s.play.special, outcome: s.play.kickOutcome || s.play.result, reason: s.play.reason })
      evs = []
      catchAt = NaN
      ticksInPlay = 0
      if (s.over) break
      continue
    }
    if (before === 'live' && s.phase !== 'live') {
      const p = s.play!
      lastPlay = p
      rows.push({
        off: p.call.offense, def: p.call.defense, kind: PLAY_BY_ID[p.call.offense].kind, result: p.result,
        yards: p.yards, reason: p.reason, throwT: p.throwT, airYds: 0, catcher: p.catcher, ticks: ticksInPlay, events: evs, airYdsAtCatch: catchAt,
      })
      evs = []
      catchAt = NaN
      ticksInPlay = 0
    }
    if (s.over) break
  }
  void lastPlay
  return { rows, s, kicks }
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

export function summarize(rows: PlayRow[]) {
  const runs = rows.filter((r) => r.kind === 'run')
  const passes = rows.filter((r) => r.kind !== 'run')
  // An interception ends as a tackle (or TD) of the returner, so find it by its event.
  const isInt = (r: PlayRow) => r.result === 'int' || r.events.some((e) => e.startsWith('int'))
  const comp = passes.filter((r) => r.result !== 'incomplete' && r.result !== 'sack' && !isInt(r) && r.throwT >= 0)
  const att = passes.filter((r) => r.throwT >= 0)
  const sacks = rows.filter((r) => r.result === 'sack')
  const ints = rows.filter(isInt)
  const avg = (a: PlayRow[]) => (a.length ? a.reduce((x, r) => x + r.yards, 0) / a.length : 0)
  return {
    plays: rows.length,
    ypp: +avg(rows).toFixed(2),
    runYpc: +avg(runs).toFixed(2),
    runs: runs.length,
    passAtt: att.length,
    compPct: +(att.length ? (comp.length / att.length) * 100 : 0).toFixed(1),
    ypa: +(att.length ? att.reduce((x, r) => x + (r.result === 'incomplete' || isInt(r) ? 0 : r.yards), 0) / att.length : 0).toFixed(2),
    sackPct: +((sacks.length / Math.max(1, passes.length)) * 100).toFixed(1),
    ints: ints.length,
    tds: rows.filter((r) => r.result === 'td').length,
    airAtCatch: +(mean(rows.filter((r) => !isNaN(r.airYdsAtCatch)).map((r) => r.airYdsAtCatch))).toFixed(1),
    yac: +(mean(rows.filter((r) => !isNaN(r.airYdsAtCatch) && !isInt(r)).map((r) => r.yards - r.airYdsAtCatch))).toFixed(1),
    bigPlays20: rows.filter((r) => r.yards >= 20).length,
    results: rows.reduce<Record<string, number>>((m, r) => ((m[r.result] = (m[r.result] ?? 0) + 1), m), {}),
  }
}

if (process.argv[1] && process.argv[1].endsWith('lab.ts')) {
  const n = Number(process.argv[2] ?? 200)
  const seed = Number(process.argv[3] ?? 1)
  const t0 = Date.now()
  const { rows, s } = runPlays(seed, n)
  console.log(JSON.stringify(summarize(rows), null, 1))
  console.log('score', s.sit.score, 'ms', Date.now() - t0)
  const byPlay: Record<string, number[]> = {}
  for (const r of rows) (byPlay[r.off] ??= []).push(r.yards)
  for (const [k, v] of Object.entries(byPlay)) console.log(k.padEnd(12), v.length, (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1), v.join(' '))
  for (const r of rows.slice(0, 25)) console.log(r.off, r.def, r.result, r.yards, r.reason, r.throwT.toFixed?.(2))
}
