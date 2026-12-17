// D78: breaks between periods. The end of a quarter holds the game ~5 s; halftime holds it up to 30 s
// and a click skips it once it's been up a moment.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, PERIOD_BREAK, step, type GameState } from '../src/index'

function runUntil(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 60 * 30) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

describe('period breaks', () => {
  it('end of a quarter: the screen is up about 5 s and nobody snaps meanwhile', () => {
    const s = newGame({ seed: 7, quarterSeconds: 40 })
    expect(runUntil(s, () => !!s.periodBreak)).toBe(true)
    expect(s.periodBreak!.kind).toBe('quarter')
    expect(s.periodBreak!.ended).toBe(1)
    expect(s.sit.quarter).toBe(2)
    const t0 = s.time
    const phase = s.phase
    runUntil(s, () => !s.periodBreak)
    expect(s.time - t0).toBeGreaterThan(PERIOD_BREAK.quarter - 0.1)
    expect(s.time - t0).toBeLessThan(PERIOD_BREAK.quarter + 0.2)
    // Frozen in the dead ball (or huddle) it started in: no play was run during it.
    expect(['dead', 'huddle']).toContain(phase)
    expect(s.phase === 'live').toBe(false)
  })

  it('halftime: up to 30 s, and a click skips it after a moment (not before)', () => {
    const s = newGame({ seed: 7, quarterSeconds: 40, human: { team: 0, offPos: 'WR', defPos: 'CB' } })
    expect(runUntil(s, () => s.periodBreak?.kind === 'halftime')).toBe(true)
    expect(s.pending?.kind).toBe('kickoff')
    // Watching or playing: the human's input (his own player when he's on the sideline).
    const me = s.humanId >= 0 ? s.humanId : s.humans[0].offId
    // An early click does nothing.
    step(s, { [me]: { ...neutralInput(), click: true } }, DT)
    expect(s.periodBreak).toBeTruthy()
    runUntil(s, () => s.periodBreak!.age > PERIOD_BREAK.skipAfter + 0.05)
    step(s, { [me]: { ...neutralInput(), click: true } }, DT)
    expect(s.periodBreak).toBeFalsy()
  })

  it('halftime without a click ends on its own', () => {
    const s = newGame({ seed: 7, quarterSeconds: 40 })
    runUntil(s, () => s.periodBreak?.kind === 'halftime')
    const t0 = s.time
    runUntil(s, () => !s.periodBreak)
    expect(s.time - t0).toBeGreaterThan(PERIOD_BREAK.halftime - 0.1)
  })
})
