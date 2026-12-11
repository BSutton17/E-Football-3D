// Player stats (D29) add up to the team stats over a whole computer-vs-computer game.
import { describe, expect, it } from 'vitest'
import { DT, leaders, newGame, statLine, step } from '../src/index'

describe('player stats', () => {
  it('player lines add up to the team box score', () => {
    const s = newGame({ seed: 11, human: null, teams: ['BUF', 'KC'], quarterSeconds: 180 })
    for (let i = 0; i < 60 * 60 * 40 && s.phase !== 'over'; i++) step(s, {}, DT)
    const sum = (team: number, f: (k: (typeof s.pstats)[number]) => number) =>
      s.players.filter((p) => p.team === team && s.pstats[p.id]).reduce((a, p) => a + f(s.pstats[p.id]!), 0)
    for (const t of [0, 1]) {
      expect(sum(t, (k) => k.passAtt)).toBe(s.stats.passAtt[t])
      expect(sum(t, (k) => k.passComp)).toBe(s.stats.passComp[t])
      expect(sum(t, (k) => k.passYds)).toBe(s.stats.passYds[t])
      expect(sum(t, (k) => k.rushAtt)).toBe(s.stats.rushAtt[t])
      expect(sum(t, (k) => k.rushYds)).toBe(s.stats.rushYds[t])
      expect(sum(t, (k) => k.sacks)).toBe(s.stats.sacks[t])
      // Every completion's yards are credited to a receiver too.
      expect(sum(t, (k) => k.recYds)).toBe(s.stats.passYds[t])
    }
    expect(Object.values(s.pstats).reduce((a, k) => a + k.tackles, 0)).toBeGreaterThan(20)
    const l = leaders(s, 0)
    expect(l.find((x) => x.label === 'Passing')).toBeTruthy()
    const qb = s.players.find((p) => p.team === 0 && p.pos === 'QB')!
    expect(statLine(s.pstats[qb.id])).toMatch(/yds/)
    console.log(leaders(s, 0).map((x) => x.label + ' ' + x.line).join('\n'))
    console.log(leaders(s, 1).map((x) => x.label + ' ' + x.line).join('\n'))
  }, 120000)
})
