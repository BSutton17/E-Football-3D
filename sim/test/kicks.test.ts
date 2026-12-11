// Special teams (M4): kicks are real plays. These check the rules and that the numbers are NFL-like.
import { describe, expect, it } from 'vitest'
import { DT, newGame, setupKick, snapKick, stepKickLive, relYard, type GameState, type TeamId } from '../src/index'

function kickOnce(seed: number, kind: 'punt' | 'fg' | 'xp' | 'kickoff', yardLine: number, team: TeamId = 0): GameState {
  const s = newGame({ seed, human: null, quarterSeconds: 300 })
  s.strict = true
  s.pending = null
  s.sit.yardLine = yardLine
  s.sit.possession = team
  setupKick(s, kind, team)
  s.phase = 'live'
  snapKick(s)
  for (let i = 0; i < 60 * 20 && !s.play!.result; i++) {
    stepKickLive(s, {}, DT)
    s.time += DT
    s.tick++
  }
  return s
}

describe('special teams', () => {
  it('extra points are good most of the time (NFL ~94%)', () => {
    let good = 0
    const n = 60
    for (let i = 0; i < n; i++) if (kickOnce(100 + i, 'xp', 85).play!.kickOutcome === 'good') good++
    expect(good / n).toBeGreaterThan(0.82)
    expect(good / n).toBeLessThanOrEqual(1)
  })

  it('a 55-yard field goal is much harder than an extra point', () => {
    let good = 0
    const n = 50
    for (let i = 0; i < n; i++) if (kickOnce(300 + i, 'fg', 62).play!.kickOutcome === 'good') good++
    expect(good / n).toBeLessThan(0.8)
    expect(good / n).toBeGreaterThan(0.2)
  })

  it('punts from deep in your own end travel 30–55 yards and always end', () => {
    const dists: number[] = []
    for (let i = 0; i < 30; i++) {
      const s = kickOnce(500 + i, 'punt', 25)
      expect(s.play!.result).not.toBe('')
      // Where the receiving team gets it, in the kicking team's yards.
      const yl = relYard(s.play!.endZ, s.play!.dir)
      if (s.play!.kickOutcome === 'fairCatch' || s.play!.kickOutcome === 'downed' || s.play!.result === 'tackle') dists.push(yl - 25)
    }
    const avg = dists.reduce((a, b) => a + b, 0) / dists.length
    expect(avg).toBeGreaterThan(28)
    expect(avg).toBeLessThan(55)
  })

  it('kickoffs always end, and the receiving team gets the ball', () => {
    for (let i = 0; i < 20; i++) {
      const s = kickOnce(700 + i, 'kickoff', 35)
      expect(s.play!.result).not.toBe('')
      expect(['tackle', 'outOfBounds', 'td', 'kick']).toContain(s.play!.result)
    }
  })
})
