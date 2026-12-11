// D60: on a field goal or extra point the holder stays on the spot with the ball (he used to run off
// with it), the kicker steps into the kick, and a human coverage player holds still on a kickoff until
// the ball lands or is caught.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitDecision } from '../src/index'
import { hypot2 } from '../src/math'

describe('D60: the hold, the kick, the kickoff hold', () => {
  it('holder stays put, the kicker is at the ball when it is kicked', { timeout: 240000 }, () => {
    let kicks = 0
    for (const seed of [2, 5]) {
      const s = newGame({ seed, human: null, quarterSeconds: 300 })
      let spot: { x: number; z: number } | null = null
      for (let i = 0; i < 60 * 60 * 40 && !s.over; i++) {
        if (s.decision) submitDecision(s, s.decision.options[0]!.id)
        step(s, {}, DT)
        const play = s.play
        if (s.phase !== 'live' || !play || (play.special !== 'fg' && play.special !== 'xp')) {
          spot = null
          continue
        }
        const holder = s.players.find((p) => p.onField && p.ai.tag === 'HOLD')!
        const k = s.players.find((p) => p.onField && p.ai.tag === 'K' && p.team === s.sit.possession)!
        if (!spot) spot = { x: holder.x, z: holder.z }
        if (play.kickT < 0) expect(hypot2(holder.x - spot.x, holder.z - spot.z)).toBeLessThan(0.4)
        if (play.kickT >= 0 && s.time - play.snapT - play.kickT < DT * 1.5) {
          kicks++
          expect(hypot2(k.x - s.ball.x, k.z - s.ball.z)).toBeLessThan(1.2)
        }
      }
    }
    expect(kicks).toBeGreaterThan(4)
  })

  it('a human on the kickoff coverage team holds his spot until the ball lands or is caught', { timeout: 120000 }, () => {
    const s = newGame({ seed: 4, human: { team: 1, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    let checked = 0
    for (let i = 0; i < 60 * 600 && checked < 60; i++) {
      if (s.decision) submitDecision(s, s.decision.options[0]!.id)
      const me = s.players[s.humanId]
      const inp = neutralInput(me ? me.lookYaw : 0)
      inp.moveZ = 1
      inp.sprint = true
      step(s, me ? { [me.id]: inp } : {}, DT)
      if (s.phase === 'live' && s.play?.special === 'kickoff' && me && me.team === s.sit.possession && s.ball.state === 'air') {
        expect(Math.hypot(me.vx, me.vz)).toBeLessThan(0.3)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(30)
  })
})
