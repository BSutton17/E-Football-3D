// D73: on play action the QB holds the fake until the back gets there, so they really mesh (the client
// moves the ball-carrier marker to the back at that moment, as at a real handoff).
import { describe, expect, it } from 'vitest'
import { DT, hypot2, newGame, step, submitDecision } from '../src/index'

describe('play-action fake', () => {
  it('the tailback meshes with the QB (within 1.5 yd) inside 1.3 s while the QB still has the ball', { timeout: 120000 }, () => {
    let meshes = 0
    let plays = 0
    for (const seed of [1, 2, 3, 4]) {
      const s = newGame({ seed, human: null, quarterSeconds: 100000 })
      let n = 0
      for (let i = 0; i < 60 * 60 * 20 && n < 4; i++) {
        if (s.decision) submitDecision(s, s.decision.options[0]!.id)
        if (s.phase === 'huddle' && s.nextCall) s.nextCall.offense = 'paBoot'
        const wasPre = s.phase === 'presnap'
        step(s, {}, DT)
        if (!(wasPre && s.phase === 'live' && s.play && !s.play.special)) continue
        n++
        plays++
        const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')!
        const rb = s.players.find((p) => p.onField && p.team === qb.team && p.pos === 'RB')!
        let met = false
        for (let k = 0; k < 78 && s.phase === 'live'; k++) {
          if (hypot2(rb.x - qb.x, rb.z - qb.z) < 1.5 && s.ball.state === 'held' && s.ball.carrier === qb.id) met = true
          step(s, {}, DT)
        }
        if (met) meshes++
      }
    }
    expect(plays).toBeGreaterThanOrEqual(12)
    expect(meshes / plays).toBeGreaterThan(0.85)
  })
})
