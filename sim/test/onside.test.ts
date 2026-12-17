// D115: onside kicks. A hop kick, recovered by the kicking team now and then (the NFL: 6–10% declared,
// 2024–25; here ~12%); the coach goes for it only when a deep kick wouldn't leave time to come back.
import { describe, expect, it } from 'vitest'
import { DT, newGame, onsideDecision, setupKick, snapKick, stepKickLive } from '../src/index'

function onside(seed: number) {
  const s = newGame({ seed, human: null, quarterSeconds: 300 })
  s.pending = null
  s.sit.yardLine = 35
  s.sit.possession = 0
  setupKick(s, 'onside', 0)
  s.phase = 'live'
  snapKick(s)
  for (let i = 0; i < 60 * 25 && !s.play!.result; i++) {
    stepKickLive(s, {}, DT)
    s.time += DT
    s.tick++
  }
  return { out: s.play!.kickOutcome || s.play!.result, z: (s.ball.z - s.play!.losZ) * s.play!.dir }
}

describe('onside kicks (D115)', () => {
  it('the kicking team recovers some, never before the ball has gone 10 yards', () => {
    const rows = Array.from({ length: 120 }, (_, i) => onside(5000 + i))
    const rec = rows.filter((r) => r.out === 'kickingRecovers')
    expect(rec.length).toBeGreaterThanOrEqual(5)
    expect(rec.length).toBeLessThanOrEqual(30)
    for (const r of rec) expect(r.z).toBeGreaterThanOrEqual(10)
  }, 120000)

  it('the coach kicks deep when there is time, onside when there is not', () => {
    const s = newGame({ seed: 1, human: null, quarterSeconds: 900 })
    s.sit.quarter = 4
    s.sit.score = [10, 17]
    s.timeouts = [3, 3]
    s.sit.clock = 400
    expect(onsideDecision(s, 0, 14)).toBe(false) // down 7, plenty of time
    s.sit.clock = 70
    expect(onsideDecision(s, 0, 14)).toBe(true) // down 7, 1:10 left
    s.timeouts = [0, 3]
    s.sit.clock = 120
    expect(onsideDecision(s, 0, 14)).toBe(true) // no timeouts: a stop takes too long
    s.sit.score = [3, 17]
    s.timeouts = [3, 3]
    s.sit.clock = 180
    expect(onsideDecision(s, 0, 14)).toBe(true) // two scores, 3:00 left
    s.sit.score = [20, 17]
    expect(onsideDecision(s, 0, 14)).toBe(false) // ahead
    s.sit.score = [10, 17]
    s.sit.quarter = 3
    s.sit.clock = 10
    expect(onsideDecision(s, 0, 14)).toBe(false) // only in the 4th
  })
})
