// Bug hunt (run 2): whole short games with the human at every position pair, driven by a crude bot
// (random movement, sprint, action, hike, jukes, dives, sometimes idle) and the human's decisions left
// to time out. Every game must reach the final whistle with no play that never ends and no NaN.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitDecision, type PlayerInput, type Pos } from '../src/index'
import { makeRng, random } from '../src/rng'

const PAIRS: [Pos, Pos][] = [['QB', 'LB'], ['RB', 'CB'], ['WR', 'S'], ['TE', 'DE'], ['QB', 'CB'], ['WR', 'LB']]

function botInput(rng: () => number, t: number): PlayerInput {
  const inp = neutralInput(rng() * Math.PI * 2)
  const mode = Math.floor(t / 2) % 4 // change behavior every 2 s
  if (mode === 3) return inp // idle
  inp.moveZ = rng() < 0.8 ? 1 : -1
  inp.moveX = rng() * 2 - 1
  inp.sprint = rng() < 0.6
  inp.action = rng() < 0.05
  inp.click = inp.action
  inp.hike = rng() < 0.02
  inp.juke = rng() < 0.01 ? (rng() < 0.5 ? -1 : 1) : 0
  inp.dive = rng() < 0.005
  inp.jump = rng() < 0.005
  inp.passTarget = rng() < 0.01 ? 1 + Math.floor(rng() * 4) : 0
  return inp
}

describe('human soak: whole games at every position', () => {
  for (const [off, def] of PAIRS) {
    it(`${off}/${def} reaches the final whistle`, () => {
      const s = newGame({ seed: 100 + off.length * 7 + def.length, human: { team: 0, offPos: off, defPos: def }, teams: ['PHI', 'DAL'], quarterSeconds: 120 })
      const r = makeRng(42)
      const rng = () => random(r)
      let liveTicks = 0
      let worstLive = 0
      for (let i = 0; i < 60 * 60 * 60 && s.phase !== 'over'; i++) {
        if (s.decision && rng() < 0.01) submitDecision(s, s.decision.options[0]!.id)
        step(s, s.humanId >= 0 ? { [s.humanId]: botInput(rng, s.time) } : {}, DT)
        if (s.phase === 'live') {
          liveTicks++
          worstLive = Math.max(worstLive, liveTicks)
        } else liveTicks = 0
        if (i % 600 === 0) for (const p of s.players) expect(Number.isFinite(p.x) && Number.isFinite(p.z), `player ${p.id} NaN`).toBe(true)
      }
      expect(s.phase).toBe('over')
      expect(worstLive).toBeLessThan(60 * 30) // no play longer than 30 s
      expect(Number.isFinite(s.ball.x) && Number.isFinite(s.ball.z)).toBe(true)
    }, 180000)
  }
})

// Online play (lockstep or server-authoritative replays) needs the sim to be a pure function of the
// seed and the inputs: the same game twice must end in exactly the same state, and the state must
// survive a JSON round trip (what a server would send) and keep playing identically.
describe('determinism for online play', () => {
  const run = (s: ReturnType<typeof newGame>, ticks: number, seed: number) => {
    const r = makeRng(seed)
    for (let i = 0; i < ticks; i++) step(s, s.humanId >= 0 ? { [s.humanId]: botInput(() => random(r), s.time) } : {}, DT)
  }
  it('same seed + same inputs = same game', () => {
    const a = newGame({ seed: 77, human: { team: 1, offPos: 'QB', defPos: 'LB' }, teams: ['SF', 'SEA'], quarterSeconds: 120 })
    const b = newGame({ seed: 77, human: { team: 1, offPos: 'QB', defPos: 'LB' }, teams: ['SF', 'SEA'], quarterSeconds: 120 })
    run(a, 60 * 120, 5)
    run(b, 60 * 120, 5)
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
  }, 120000)
  it('a JSON snapshot resumes identically', () => {
    const a = newGame({ seed: 78, human: { team: 0, offPos: 'RB', defPos: 'S' }, teams: ['GB', 'CHI'], quarterSeconds: 120 })
    run(a, 60 * 60, 6)
    const b = JSON.parse(JSON.stringify(a)) as typeof a
    run(a, 60 * 60, 9)
    run(b, 60 * 60, 9)
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
  }, 120000)
})
