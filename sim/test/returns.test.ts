// D109: kick and punt returns. The computer returner catches a kickoff on the move and runs upfield,
// his blockers each take a man and go and hit him, and the numbers land near the NFL's (dynamic
// kickoff: ~26 yd a return, the drive starting near the 30; punts: ~10 yd a return, few long ones;
// here ~22 and ~12, the blocking a little better than the coverage).
import { describe, expect, it } from 'vitest'
import { DT, newGame, relYard, setupKick, snapKick, stepKickLive } from '../src/index'

function kick(seed: number, kind: 'punt' | 'kickoff', yardLine: number) {
  const s = newGame({ seed, human: null, quarterSeconds: 300 })
  s.pending = null
  s.sit.yardLine = yardLine
  s.sit.possession = 0
  setupKick(s, kind, 0)
  s.phase = 'live'
  snapKick(s)
  let catchZ = NaN
  for (let i = 0; i < 60 * 25 && !s.play!.result; i++) {
    stepKickLive(s, {}, DT)
    s.time += DT
    s.tick++
    if (Number.isNaN(catchZ) && s.ball.state === 'held' && s.players[s.ball.carrier].team === 1) catchZ = s.ball.z
  }
  const p = s.play!
  const out = p.kickOutcome || p.result
  const start = out === 'touchback' ? (kind === 'punt' || p.reason === 'Downed in the end zone' ? 20 : 35) : out === 'td' ? 100 : relYard(p.endZ, -p.dir as 1 | -1)
  const ret = out === 'tackle' || out === 'outOfBounds' || out === 'td' ? (p.endZ - catchZ) * -p.dir : NaN
  return { out, start, ret }
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)

describe('returns (D109)', () => {
  it('kickoff returns gain ~20 yd and the drive starts near the 30', () => {
    const rows = Array.from({ length: 60 }, (_, i) => kick(2000 + i, 'kickoff', 35))
    const rets = rows.map((r) => r.ret).filter((x) => !Number.isNaN(x))
    expect(rets.length).toBeGreaterThan(30)
    expect(mean(rets)).toBeGreaterThan(17) // was ~10 before D109
    expect(mean(rets)).toBeLessThan(32)
    expect(mean(rows.map((r) => r.start))).toBeGreaterThan(26)
    expect(rows.filter((r) => r.out === 'td').length).toBeLessThanOrEqual(2)
  }, 120000)

  it('punt returns average 6–15 yd with few touchdowns', () => {
    const rows = Array.from({ length: 60 }, (_, i) => kick(3000 + i, 'punt', 30))
    const rets = rows.map((r) => r.ret).filter((x) => !Number.isNaN(x))
    expect(rets.length).toBeGreaterThan(30)
    expect(mean(rets)).toBeGreaterThan(6)
    expect(mean(rets)).toBeLessThan(15)
    expect(rows.filter((r) => r.out === 'td').length).toBeLessThanOrEqual(2)
  }, 120000)
})
