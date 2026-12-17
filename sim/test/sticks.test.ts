// D108: on 3rd and 4th & long the computer QB works the reads that reach the line to gain before he
// checks down. Measured on forced dropback passes: the share of throws whose receiver is past the
// sticks when the ball gets there (it was ~20% on 4th & 10 before D108, ~32–39% after).
import { describe, expect, it } from 'vitest'
import { DT, newGame, step } from '../src/index'
import { PLAYBOOK } from '../src/plays/playbook'

const PASSES = PLAYBOOK.filter((p) => p.kind === 'pass').map((p) => p.id)

function pastSticksShare(down: number, dist: number, seeds: number[], perSeed: number): { share: number; throws: number } {
  let throws = 0
  let past = 0
  for (const seed of seeds) {
    const s = newGame({ seed, human: null, quarterSeconds: 100000 })
    let n = 0
    let guard = 0
    let k = 0
    let tgt = -1
    let applied = false
    let wasAir = false
    while (n < perSeed && guard++ < perSeed * 3000) {
      if (s.phase === 'huddle' && s.nextCall) s.nextCall.offense = PASSES[(seed * 7 + k++) % PASSES.length]
      if (s.phase === 'presnap' && !applied) {
        s.sit.down = down
        s.sit.distance = dist
        s.sit.yardLine = Math.min(s.sit.yardLine, 60)
        applied = true
      }
      const before = s.phase
      step(s, {}, DT)
      const p = s.play
      if (p && p.special === '' && (s.phase === 'live' || before === 'live')) {
        if (s.ball.state === 'air' && s.ball.forwardPass && !wasAir) tgt = s.players[s.ball.thrower].ai.target
        if (wasAir && s.ball.state !== 'air' && tgt >= 0) {
          throws++
          if ((s.players[tgt].z - p.losZ) * p.dir >= dist) past++
          tgt = -1
        }
        wasAir = s.ball.state === 'air'
      }
      if (before === 'live' && s.phase !== 'live') {
        if (p && p.special === '') n++
        applied = false
        wasAir = false
        tgt = -1
      }
      if (s.over) break
    }
  }
  return { share: past / Math.max(1, throws), throws }
}

describe('QB on money downs (D108)', () => {
  it('throws past the sticks on 4th & 10 far more than a check-down QB would', () => {
    const r = pastSticksShare(4, 10, [1, 2, 3, 4, 5, 6], 30)
    expect(r.throws).toBeGreaterThan(100)
    expect(r.share).toBeGreaterThan(0.27)
  }, 240000)
})
