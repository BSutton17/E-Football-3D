// D79: the computer coaches' clock decisions (NFL-RULES.md §6a).
import { describe, expect, it } from 'vitest'
import { newGame, type GameState } from '../src/index'
import { canKneelOut, clockMode, endOfHalfKick, saveTimeForKick, timeoutCaller } from '../src/game/clockplan'

const RUNOFF = 14
function at(o: Partial<GameState['sit']> & { score?: [number, number]; timeouts?: [number, number] }): GameState {
  const s = newGame({ seed: 1, quarterSeconds: 300 })
  Object.assign(s.sit, { possession: 0, down: 1, distance: 10, yardLine: 30, quarter: 1, clock: 300 }, o)
  if (o.score) s.sit.score = o.score
  if (o.timeouts) s.timeouts = o.timeouts
  return s
}

describe('clock management', () => {
  it('hurries when behind late or driving before the half; milks when ahead late', () => {
    expect(clockMode(at({ quarter: 4, clock: 60, score: [10, 14] }))).toBe('hurry')
    expect(clockMode(at({ quarter: 2, clock: 30, yardLine: 50 }))).toBe('hurry')
    expect(clockMode(at({ quarter: 4, clock: 90, score: [17, 14] }))).toBe('milk')
    expect(clockMode(at({ quarter: 1, clock: 200 }))).toBe('normal')
  })

  it('kneels it out only when the defense cannot stop the clock enough', () => {
    // 1st down, defense out of timeouts: 3 kneels x ~19 s cover the last ~57 s.
    expect(canKneelOut(at({ quarter: 4, clock: 50, score: [21, 14], timeouts: [3, 0] }), RUNOFF)).toBe(true)
    // Same clock, but the defense has 2 timeouts: only one runoff it can't stop. Not yet.
    expect(canKneelOut(at({ quarter: 4, clock: 50, score: [21, 14], timeouts: [3, 2] }), RUNOFF)).toBe(false)
    expect(canKneelOut(at({ quarter: 4, clock: 15, score: [21, 14], timeouts: [3, 2] }), RUNOFF)).toBe(true)
    // Behind or tied: never.
    expect(canKneelOut(at({ quarter: 4, clock: 15, score: [14, 14], timeouts: [3, 0] }), RUNOFF)).toBe(false)
  })

  it('kicks at the end of a half when in range and time is short', () => {
    expect(endOfHalfKick(at({ quarter: 2, clock: 6, yardLine: 75, down: 2 }))).toBe(true)
    expect(endOfHalfKick(at({ quarter: 2, clock: 6, yardLine: 45, down: 2 }))).toBe(false) // out of range
    expect(endOfHalfKick(at({ quarter: 4, clock: 6, yardLine: 75, score: [14, 17] }))).toBe(true)
    expect(endOfHalfKick(at({ quarter: 4, clock: 6, yardLine: 75, score: [14, 24] }))).toBe(false) // a FG doesn't help
    expect(endOfHalfKick(at({ quarter: 3, clock: 6, yardLine: 75 }))).toBe(false)
  })

  it('stops the clock for the kick instead of letting the runoff end the half', () => {
    expect(saveTimeForKick(at({ quarter: 2, clock: 12, yardLine: 75, timeouts: [1, 3] }), 14)).toBe('timeout')
    expect(saveTimeForKick(at({ quarter: 2, clock: 12, yardLine: 75, timeouts: [0, 3] }), 14)).toBe('hurry')
    expect(saveTimeForKick(at({ quarter: 2, clock: 40, yardLine: 75, timeouts: [1, 3] }), 14)).toBe(null)
  })

  it('timeouts: the trailing offense late, the defense down one score, a drive before the half', () => {
    expect(timeoutCaller(at({ quarter: 4, clock: 50, score: [10, 14] }), RUNOFF)).toBe(0)
    expect(timeoutCaller(at({ quarter: 4, clock: 50, score: [17, 14], timeouts: [3, 0] }), RUNOFF)).toBe(null)
    // Ahead but the defense can still stop it: the defense calls one.
    expect(timeoutCaller(at({ quarter: 4, clock: 60, score: [17, 14], timeouts: [3, 3] }), RUNOFF)).toBe(1)
    expect(timeoutCaller(at({ quarter: 2, clock: 40, yardLine: 55 }), RUNOFF)).toBe(0)
    expect(timeoutCaller(at({ quarter: 1, clock: 40 }), RUNOFF)).toBe(null)
  })
})
