// D116: a quick snap on offense doesn't run the clock fast to the full between-plays runoff: the clock
// keeps what the scoreboard shows. (Only a defender's Ready runs it fast, D79.)
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitCall, type GameState } from '../src/index'

function until(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

describe('snap clock (D116)', () => {
  it('a human QB snapping fast saves the part of the runoff that has not run yet', () => {
    let checked = 0
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 900 })
      s.firstPossession = 0
      for (let play = 0; play < 4; play++) {
        if (!until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense' && s.sit.possession === 0)) break
        submitCall(s, 'offense', 'izSingle', 1)
        if (!until(s, () => s.phase === 'presnap')) break
        const shown = s.clockShow ?? s.sit.clock
        const target = s.sit.clock
        const qb = s.humanId
        step(s, { [qb]: { ...neutralInput(0), hike: true } }, DT)
        if (s.phase !== 'live') continue
        if (shown > target + 1) {
          // It was still counting down to the runoff: the snap keeps the shown time.
          expect(s.sit.clock).toBeGreaterThan(target + 0.5)
          expect(Math.abs(s.sit.clock - shown)).toBeLessThan(0.2)
          checked++
        }
        until(s, () => s.phase !== 'live', () => ({ [qb]: neutralInput(0) }))
      }
    }
    expect(checked).toBeGreaterThan(2)
  }, 120000)
})
