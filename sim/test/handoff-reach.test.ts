// D111: a human back takes the handoff from further away (1.8 yd) than two computer players mesh (1.15).
import { describe, expect, it } from 'vitest'
import { DT, HANDOFF_REACH, neutralInput, newGame, step, type GameState } from '../src/index'

/** Inside zone with a human RB, stopped 0.3 s after the snap with the back held `gap` yd off the QB. */
function meshAt(gap: number): GameState {
  const s = newGame({ seed: 7, human: { team: 0, offPos: 'RB', defPos: 'LB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  for (let n = 0; n < 60 * 120 && !(s.phase === 'huddle' && s.nextCall && s.sit.possession === 0); n++) step(s, {}, DT)
  s.nextCall!.offense = 'izSingle'
  for (let n = 0; n < 60 * 60 && s.phase !== 'live'; n++) step(s, {}, DT)
  const me = s.players[s.humanId]
  // Hold the back still at `gap` from the QB (beside him) until the exchange window opens.
  for (let n = 0; n < 60 * 0.4 && !s.play!.handedOff; n++) {
    const qb = s.players.find((p) => p.onField && p.team === 0 && p.ai.tag === 'QB')!
    me.x = qb.x + gap
    me.z = qb.z
    me.vx = me.vz = 0
    step(s, { [me.id]: neutralInput(me.lookYaw) }, DT)
  }
  return s
}

describe('handoff reach (D111)', () => {
  it('a human back gets it at 1.6 yd, not at 2.2', () => {
    expect(HANDOFF_REACH.human).toBeGreaterThan(HANDOFF_REACH.ai)
    const near = meshAt(1.6)
    expect(near.play!.handedOff).toBe(true)
    expect(near.ball.carrier).toBe(near.humanId)
    expect(meshAt(2.2).play!.handedOff).toBe(false)
  })
})
