// D102: a human receiver runs the jet sweep 3 times in 4, and takes the handoff.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, type GameState } from '../src/index'

function presnapJet(seed: number, off = 'jetSweep'): GameState {
  const s = newGame({ seed, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  for (let n = 0; n < 60 * 120 && !(s.phase === 'huddle' && s.nextCall && s.sit.possession === 0); n++) step(s, {}, DT)
  s.nextCall!.offense = off
  for (let n = 0; n < 60 * 60 && s.phase !== 'presnap'; n++) step(s, {}, DT)
  return s
}

describe('jet sweep with a human receiver (D102)', () => {
  it('he is the man in jet motion about 3 times in 4', () => {
    let mine = 0
    // 80 seeds: a 75% coin over 40 seeds was too few (a run of bad draws after a change to kicks moved
    // the random stream, D109).
    const N = 80
    for (let seed = 1; seed <= N; seed++) {
      const s = presnapJet(seed, seed % 2 ? 'jetSweep' : 'jetSweepSingle')
      expect(s.play?.motion, `seed ${seed}`).toBeTruthy()
      if (s.players[s.play!.motion!.id].human) mine++
    }
    expect(mine / N).toBeGreaterThan(0.55)
    expect(mine / N).toBeLessThan(0.92)
  })

  it('in motion, he gets the handoff and runs with it', () => {
    let got = 0
    let tried = 0
    for (let seed = 1; seed <= 12 && tried < 4; seed++) {
      const s = presnapJet(seed)
      const me = s.players[s.play!.motion!.id]
      if (!me.human) continue
      tried++
      const dir = Math.sign(s.play!.motion!.pts[0].x - me.x)
      const go = () => ({ [me.id]: { ...neutralInput(me.lookYaw), moveX: dir, moveZ: 0, sprint: true } })
      for (let n = 0; n < 60 * 12 && s.phase !== 'dead' && s.phase !== 'huddle'; n++) {
        step(s, go(), DT)
        if (s.ball.carrier === me.id) { got++; break }
      }
    }
    expect(tried).toBeGreaterThan(0)
    expect(got).toBe(tried)
  })
})
