// D77: zone discipline. Nobody runs across the field to his zone; every split receiver has a defender over
// him before the snap; against trips, the hook defenders slide toward the three.
import { describe, expect, it } from 'vitest'
import { DEF_CALLS, newGame, PLAY_BY_ID, setupPlay, ZONES } from '../src/index'

const zoneCalls = DEF_CALLS.filter((d) => d.tags.includes('zone'))
const passes = Object.values(PLAY_BY_ID).filter((p) => p.kind === 'pass').filter((_, i) => i % 3 === 0)

function* setups() {
  const s = newGame({ seed: 4, teams: ['CIN', 'HOU'] })
  for (const o of passes) for (const d of DEF_CALLS) for (const ballX of [18, 26.67, 35]) for (const mirror of [1, -1] as const) {
    s.sit.ballX = ballX
    s.nextCall = { offense: o.id, defense: d.id, mirror }
    setupPlay(s)
    yield { s, d }
  }
}

describe('zone discipline and alignment', () => {
  it('no underneath defender lines up on one side of the ball with his zone across the field', () => {
    let n = 0
    let cross = 0
    for (const { s } of setups()) {
      const bx = s.sit.ballX
      for (const p of s.players) {
        if (!p.onField || p.team === s.sit.possession || p.ai.role !== 'zone') continue
        const z = ZONES[p.ai.zoneKind as keyof typeof ZONES]
        if (!z || z.deep) continue
        n++
        if (Math.abs(p.ai.zoneX - p.x) > 14 && Math.sign(p.ai.zoneX - bx) !== Math.sign(p.x - bx)) cross++
      }
    }
    expect(n).toBeGreaterThan(1000)
    expect(cross / n).toBeLessThan(0.005)
  })

  it('a split receiver almost always has a defender over him before the snap', () => {
    let recs = 0
    let alone = 0
    for (const { s } of setups()) {
      const play = s.play!
      const bx = s.sit.ballX
      const def = s.players.filter((p) => p.onField && p.team !== s.sit.possession && p.pos !== 'DE' && p.pos !== 'DT')
      for (const r of s.players) {
        if (!r.onField || r.team !== s.sit.possession || !['WR', 'TE', 'RB', 'FB'].includes(r.pos)) continue
        if (Math.abs(r.x - bx) <= 4.5 || (r.z - play.losZ) * play.dir < -2) continue
        recs++
        if (!def.some((q) => Math.abs(q.x - r.x) < 4 && Math.abs(q.z - play.losZ) < 10)) alone++
      }
    }
    expect(alone / recs).toBeLessThan(0.05)
  })

  it('deep zones are handed out left to right', () => {
    for (const { s, d } of setups()) {
      if (!zoneCalls.includes(d)) continue
      for (const deep of [true]) {
        const g = s.players
          .filter((p) => p.onField && p.team !== s.sit.possession && p.ai.role === 'zone' && p.ai.zoneKind !== 'robber')
          .filter((p) => ZONES[p.ai.zoneKind as keyof typeof ZONES]?.deep === deep)
          .sort((a, b) => a.x - b.x)
        for (let i = 1; i < g.length; i++) expect(g[i].ai.zoneX).toBeGreaterThanOrEqual(g[i - 1].ai.zoneX - 1e-6)
      }
    }
  })
})
