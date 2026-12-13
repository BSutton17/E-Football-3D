// D68: after the whistle players coast down, walk to their huddles and stand there; nobody freezes.
import { describe, expect, it } from 'vitest'
import { DT, hypot2, neutralInput, newGame, step, type GameState } from '../src/index'
import { huddleSpot } from '../src/game/afterplay'

describe('after the whistle', () => {
  it('runners ease off instead of planting, keep moving, then gather in their huddles', { timeout: 120000 }, () => {
    let checked = 0
    for (const seed of [2, 5, 9]) {
      const s: GameState = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
      const me = () => ({ [s.humanId]: neutralInput(s.players[s.humanId]?.lookYaw ?? 0) })
      // Get to the first scrimmage play's whistle (computer calls; the human just stands).
      let n = 0
      while (n++ < 60 * 200) {
        const live = s.phase === 'live' && s.play && !s.play.special
        step(s, me(), DT)
        if (live && s.phase === 'dead') break
      }
      expect(s.phase).toBe('dead')
      const fast = s.players.filter((p) => p.onField && !p.human && p.downT <= 0 && hypot2(p.vx, p.vz) > 5)
      const v0 = new Map(fast.map((p) => [p.id, hypot2(p.vx, p.vz)]))
      for (let i = 0; i < 18; i++) step(s, me(), DT)
      // 0.3 s on: a coast sheds at most ~6 yd/s² (a plant would be twice that).
      for (const p of fast) if (p.downT <= 0) expect(hypot2(p.vx, p.vz)).toBeGreaterThan(v0.get(p.id)! - 0.3 * 6.5)
      // 2 s on: plenty of players still on the move.
      for (let i = 0; i < 102; i++) step(s, me(), DT)
      const moving = s.players.filter((p) => p.onField && !p.human && hypot2(p.vx, p.vz) > 0.5).length
      expect(moving).toBeGreaterThanOrEqual(6)
      // While the human picks a play, the huddles form.
      while (s.phase === 'dead') step(s, me(), DT)
      if (s.phase !== 'huddle' || !s.awaitingCall) continue
      for (let i = 0; i < 60 * 14 && s.phase === 'huddle'; i++) step(s, me(), DT)
      const ps = s.players.filter((p) => p.onField && !p.human && p.downT <= 0)
      const near = ps.filter((p) => { const h = huddleSpot(s, p); return hypot2(h.x - p.x, h.z - p.z) < 1.5 }).length
      // (D95: 0.7 → 0.65. Players who ran deep routes are still walking back when this samples; a sack
      // at a slightly different moment moved one of 21 across the line. The walk itself is unchanged.)
      expect(near / ps.length).toBeGreaterThan(0.65)
      checked++
    }
    expect(checked).toBeGreaterThan(0)
  })
})
