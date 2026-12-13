// D57: after a tackle the bodies stay down through the whistle and get up before the huddle, they
// don't glide on while down (D60: the pile slides to the spot together, the tackler on the runner),
// and the ball stays with the man who had it (it used to hang in the air).
import { describe, expect, it } from 'vitest'
import { DT, FIELD } from '../src/constants'
import { hypot2 } from '../src/math'

describe('D57: down after the whistle', () => {
  it('tackled runners and their tacklers lie down, the ball stays with the runner, all up by the huddle', { timeout: 300000 }, async () => {
    const { newGame, step, submitDecision } = await import('../src/index')
    let tackles = 0
    let carried = 0
    for (const seed of [3, 11]) {
      const s = newGame({ seed, human: null, quarterSeconds: 300 })
      let watch: { carrier: number; tackler: number; t: number; slide: number; x: number; z: number; gap: number; touch: boolean } | null = null
      for (let i = 0; i < 60 * 60 * 25 && !s.over; i++) {
        if (s.decision) submitDecision(s, s.decision.options[0]!.id)
        const wasLive = s.phase === 'live'
        step(s, {}, DT)
        const play = s.play
        if (wasLive && s.phase === 'dead' && play && (play.result === 'tackle' || play.result === 'sack') && (play.tackler ?? -1) >= 0) {
          const c = s.players[play.carrier]
          const d = s.players[play.tackler!]
          tackles++
          expect(c.downT).toBeGreaterThan(1.8)
          // (D95: a runner who went down untouched is down when someone touches him; that man stays up.)
          if (!play.reason.includes('down by contact')) expect(d.downT).toBeGreaterThan(1.8)
          // The spot is where his slide ends (the pile moves as one, D60).
          watch = { carrier: c.id, tackler: d.id, t: 0, slide: 0, x: play.endX ?? c.x, z: play.endZ ?? c.z, gap: 0, touch: play.reason.includes('down by contact') }
        }
        if (watch && s.phase === 'dead') {
          watch.t += DT
          const c = s.players[watch.carrier]
          // (Only while he's down: once up he walks to the huddle, D68.)
          // (The spot is kept on the field; a body can lie just out of bounds.)
          if (c.downT > 0) watch.slide = hypot2(Math.min(Math.max(c.x, 0), FIELD.WIDTH) - watch.x, c.z - watch.z)
          // Once the slide is done, the tackler lies on him (not yards behind), until they get up and
          // walk off (D68).
          if (!watch.touch && watch.t > 0.8 && c.downT > 0 && s.players[watch.tackler].downT > 0) watch.gap = Math.max(watch.gap, hypot2(s.players[watch.tackler].x - c.x, s.players[watch.tackler].z - c.z))
          if (s.ball.state === 'held' && s.ball.carrier === c.id) {
            carried++
            // The ball is with him: it comes down with him, onto the turf by his chest.
            expect(hypot2(s.ball.x - c.x, s.ball.z - c.z)).toBeLessThan(1)
            if (c.downT > 0.6 && watch.t > 0.6) expect(s.ball.y).toBeLessThan(0.3)
          }
        }
        if (watch && s.phase !== 'dead') {
          // Up before the huddle, and he didn't slide far after the whistle.
          expect(s.players[watch.carrier].downT).toBe(0)
          expect(s.players[watch.tackler].downT).toBe(0)
          expect(watch.slide).toBeLessThan(0.6)
          expect(watch.gap).toBeLessThan(1.3)
          watch = null
        }
      }
    }
    expect(tackles).toBeGreaterThan(10)
    expect(carried).toBeGreaterThan(100)
  })
})
