// D70: numbered throws lead the receiver (missing by more with a worse passer) and he catches in stride;
// for aimed throws the passer's accuracy matters much less.
import { describe, expect, it } from 'vitest'
import { DT, hypot2, neutralInput, newGame, step, submitCall, type GameState } from '../src/index'
import { leadErrorSd, throwErrorSd } from '../src/physics/ball'

function until(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

describe('leading the receiver', () => {
  it('accuracy: a big part of a numbered throw, a small part of an aimed one', () => {
    expect(leadErrorSd(95)).toBeLessThan(0.3)
    expect(leadErrorSd(70)).toBeGreaterThan(1.2)
    const gap = (aimed: boolean) => throwErrorSd(65, 0, 0, aimed) - throwErrorSd(95, 0, 0, aimed)
    expect(gap(true)).toBeLessThan(gap(false) * 0.4)
  })

  it('a numbered throw to a receiver in full stride is caught without him pulling up', { timeout: 120000 }, () => {
    let caught = 0
    let stride = 0
    for (const seed of [1, 2, 3, 4, 5, 6]) for (const slot of [1, 2, 3]) {
      const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
      s.firstPossession = 0
      until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense')
      // The same defense every time (the coach's choice changes with the book, D107): this is about the throw.
      if (s.nextCall) s.nextCall.defense = 'cover3'
      submitCall(s, 'offense', 'fourVerts')
      until(s, () => s.phase === 'presnap')
      const qb = s.players[s.humanId]
      const me = () => ({ [qb.id]: neutralInput(qb.lookYaw) })
      step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), hike: true } }, DT)
      until(s, () => s.time - s.play!.snapT > 1.7, me, 300)
      if (s.phase !== 'live' || s.ball.carrier !== qb.id) continue
      const r = s.players[s.play!.receivers[slot - 1]]
      const v0 = hypot2(r.vx, r.vz)
      step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), passTarget: slot } }, DT)
      let last = v0
      while (s.ball.state === 'air') {
        last = hypot2(r.vx, r.vz)
        step(s, me(), DT)
      }
      if (s.ball.state === 'held' && s.ball.carrier === r.id) {
        caught++
        // Still running at (nearly) full stride the tick before the catch. (A lead that misses behind
        // him makes him reach back, so not every one.)
        if (last > v0 * 0.9) stride++
      }
    }
    expect(caught).toBeGreaterThanOrEqual(5)
    expect(stride / caught).toBeGreaterThan(0.6)
  })
})
