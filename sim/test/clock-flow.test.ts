// D79 in the game: the scoreboard clock between plays (and Ready), the kneel-down, the end-of-half kick.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, type GameState } from '../src/index'

function runUntil(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 60 * 20) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

/** Run to the dead ball after a scrimmage play, then set up a late-game situation for the next one. */
function deadBall(seed: number, sit: Partial<GameState['sit']>, timeouts?: [number, number]) {
  const s = newGame({ seed, quarterSeconds: 300 })
  runUntil(s, () => s.phase === 'dead' && !!s.play && !s.play.special && !s.pending && !s.periodBreak)
  Object.assign(s.sit, sit)
  if (timeouts) s.timeouts = timeouts
  s.periodBreak = null
  return s
}

describe('clock management in the game', () => {
  it('the scoreboard runs down between plays, and Ready runs it to the snap', () => {
    const s = newGame({ seed: 3, quarterSeconds: 300, human: { team: 0, offPos: 'WR', defPos: 'CB' } })
    // A dead ball with the clock running (the runoff came off sit.clock at the whistle).
    expect(runUntil(s, () => s.phase === 'dead' && (s.clockShow ?? 0) > s.sit.clock + 3)).toBe(true)
    const shown0 = s.clockShow!
    for (let i = 0; i < 60; i++) step(s, {}, DT)
    // About one second of game clock per second.
    expect(shown0 - s.clockShow!).toBeGreaterThan(0.8)
    expect(shown0 - s.clockShow!).toBeLessThan(1.2)
    // Our defense: press Ready before the snap; the scoreboard catches up by the snap.
    const me = s.humanId
    const human = () => s.players[s.humanId]
    const found = runUntil(s, () => s.phase === 'presnap' && !!human() && human().team !== s.sit.possession && (s.clockShow ?? 0) > s.sit.clock + 1)
    expect(found).toBe(true)
    const gap = s.clockShow! - s.sit.clock
    step(s, { [s.humanId]: { ...neutralInput(), hike: true } }, DT)
    // On a motion play (D96) Ready starts the motion and the snap comes when he gets there (~2.5 s).
    runUntil(s, () => s.phase === 'live', () => ({}), s.play?.motion ? 60 * 4 : 60)
    expect(s.phase).toBe('live')
    // It got there in the Ready moment (well under the gap in real time).
    expect(s.clockShow).toBeCloseTo(s.sit.clock, 1)
    expect(gap).toBeGreaterThan(1)
    void me
  })

  it('a team ahead late kneels it out when the defense is out of timeouts', () => {
    const s = deadBall(5, { quarter: 4, clock: 35, down: 1, distance: 10, yardLine: 40, score: [0, 0] }, [3, 3])
    const off = s.sit.possession
    s.sit.score = off === 0 ? [21, 14] : [14, 21]
    s.timeouts[(1 - off) as 0 | 1] = 0
    runUntil(s, () => s.phase === 'live')
    expect(s.play!.call.offense).toBe('kneel')
    runUntil(s, () => s.phase !== 'live')
    expect(s.events.some((e) => e.text?.includes('takes a knee'))).toBe(true)
  })

  it('in range with seconds left in the half: the field goal unit comes on, whatever the down', () => {
    const s = deadBall(5, { quarter: 2, clock: 6, down: 1, distance: 10, yardLine: 72 })
    runUntil(s, () => s.phase === 'presnap' || s.phase === 'live')
    expect(s.play!.special).toBe('fg')
  })
})
