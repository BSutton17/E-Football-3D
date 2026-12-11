// Real NFL teams (D26): rosters land on the right positions with their real ratings and names.
import { describe, expect, it } from 'vitest'
import { DT, NFL_TEAMS, newGame, step } from '../src/index'

describe('NFL teams', () => {
  it('all 32 teams are complete', () => {
    expect(NFL_TEAMS.length).toBe(32)
    for (const t of NFL_TEAMS) {
      expect(t.qb, t.id).toBeTruthy()
      expect(t.offense.length, t.id).toBe(9)
      expect(t.oline.length, t.id).toBe(5)
      expect(t.defense.length, t.id).toBe(11)
      expect(t.dline.length, t.id).toBe(4)
      expect(t.k && t.p, t.id).toBeTruthy()
    }
  })

  it('a game with two NFL teams uses their names, colors and ratings', () => {
    const s = newGame({ seed: 1, human: { team: 0, offPos: 'QB', defPos: 'LB' }, teams: ['BUF', 'KC'], quarterSeconds: 300 })
    expect(s.teams[0].abbr).toBe('BUF')
    expect(s.teams[1].abbr).toBe('KC')
    const qb = s.players.find((p) => p.team === 0 && p.pos === 'QB')!
    expect(qb.name).toBe('Josh Allen')
    expect(qb.human).toBe(true)
    expect(qb.r.accuracy).toBe(96)
    const buf = NFL_TEAMS.find((t) => t.id === 'BUF')!
    const lt = s.players.find((p) => p.team === 0 && p.pos === 'T')!
    expect(lt.name).toBe(buf.oline[0]![0])
    const k = s.players.find((p) => p.team === 1 && p.pos === 'K')!
    expect(k.name).toBe('Harrison Butker')
    // Every named starter on both teams has a name; ratings stay in range.
    for (const p of s.players) for (const v of Object.values(p.r)) expect(v >= 0 && v <= 99).toBe(true)
    expect(s.players.filter((p) => p.name).length).toBeGreaterThan(60)
    // And the game runs.
    for (let i = 0; i < 60 * 40; i++) step(s, {}, DT)
    expect(s.players.every((p) => Number.isFinite(p.x))).toBe(true)
  })
})
