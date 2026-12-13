// D95: a QB holding the ball in the pocket moves slower (once his drop is done), and a stronger pass
// rush gets to a human QB who just runs around back there (it used to take ~9 s and rarely got him).
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, type GameState } from '../src/index'
import { sinceSnap } from '../src/ai/common'
import { POCKET } from '../src/game/live'
import { maxSpeed } from '../src/physics/locomotion'

describe('the pocket', () => {
  it('slows a QB with the ball behind the line, and the rush gets to one who scrambles around', () => {
    const times: number[] = []
    let sacks = 0
    let checkedSlow = 0
    for (const seed of [1, 2, 3, 4]) {
      const s: GameState = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 100000 })
      let plays = 0
      for (let n = 0; plays < 10 && n < 60 * 60 * 30; n++) {
        const me = s.players[s.humanId]
        const inp = neutralInput(me?.lookYaw ?? 0)
        const live = s.phase === 'live' && !!s.play && !s.play.special && me?.team === s.sit.possession
        if (live && s.ball.state === 'held' && s.ball.carrier === me.id && !s.play!.isRun) {
          // Sprint side to side behind the line, never throwing.
          const t = sinceSnap(s)
          inp.moveX = Math.floor(t / 1.5) % 2 ? 1 : -1
          inp.moveZ = -s.play!.dir * 0.2
          inp.sprint = true
          if (t > POCKET.rampTo + 0.05 && (me.z - s.play!.losZ) * s.play!.dir < 0) {
            expect(me.pocketSlow).toBeLessThanOrEqual(POCKET.wide)
            expect(maxSpeed(me, true)).toBeLessThan(maxSpeed({ ...me, pocketSlow: 1 }, true) * 0.91)
            checkedSlow++
          }
        }
        step(s, { [s.humanId]: inp }, DT)
        if (live && s.phase !== 'live' && !s.play!.isRun) {
          plays++
          times.push(s.time - s.play!.snapT)
          if (s.play!.result === 'sack') sacks++
          for (const p of s.players) expect(p.pocketSlow ?? 1).toBe(1)
        }
      }
    }
    times.sort((a, b) => a - b)
    expect(checkedSlow).toBeGreaterThan(100)
    expect(times.length).toBeGreaterThan(15)
    expect(times[times.length >> 1]).toBeLessThan(7)
    expect(sacks / times.length).toBeGreaterThan(0.4)
  }, 120000)
})
