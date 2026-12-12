// D84: real uniform sets per team, the default picks, the choice carried into a game, and the online room.
import { describe, expect, it } from 'vitest'
import { NFL_TEAMS, Room, clashes, newGame, pickUniforms, teamInfo, uniformOf, uniformsFor } from '../src/index'

const HEX = /^#[0-9A-Fa-f]{6}$/

describe('uniforms', () => {
  it('every team has its sets from the sheets, with valid colors and unique ids', () => {
    for (const t of NFL_TEAMS) {
      const sets = uniformsFor(teamInfo(t))
      expect(sets.length, t.id).toBeGreaterThanOrEqual(3)
      expect(new Set(sets.map((u) => u.id)).size, t.id).toBe(sets.length)
      for (const u of sets) for (const k of ['helmet', 'mask', 'jersey', 'numbers', 'sleeve', 'pants', 'stripe', 'socks'] as const) expect(u[k], `${t.id} ${u.label} ${k}`).toMatch(HEX)
    }
  })

  it('the away team defaults to the set that reads apart from the home jersey', () => {
    const t = (id: string) => teamInfo(NFL_TEAMS.find((n) => n.id === id)!)
    expect(pickUniforms(t('BUF'), t('KC'))).toEqual(['home', 'road'])
    // The Cowboys wear white at home: the visitors wear their color.
    expect(pickUniforms(t('DAL'), t('PHI'))).toEqual(['home', 'color'])
    // An asked-for set is worn.
    expect(pickUniforms(t('CIN'), t('DAL'), ['alt-2-white-bengal', undefined])).toEqual(['alt-2-white-bengal', 'away'])
  })

  it('no default matchup of any two teams clashes', () => {
    const bad: string[] = []
    for (const h of NFL_TEAMS) for (const a of NFL_TEAMS) {
      if (h === a) continue
      const [hu, au] = pickUniforms(teamInfo(h), teamInfo(a))
      const hs = uniformsFor(teamInfo(h)).find((u) => u.id === hu)!
      const as = uniformsFor(teamInfo(a)).find((u) => u.id === au)!
      if (clashes(hs, as)) bad.push(`${h.id}-${a.id}`)
    }
    expect(bad).toEqual([])
  })

  it('a new game wears the picked sets', () => {
    const g = newGame({ seed: 3, teams: ['GB', 'CHI'], uniforms: ['throwback', undefined], human: null })
    expect(g.teams[0].uniform).toBe('throwback')
    expect(g.teams[1].uniform).toBe('white')
    expect(uniformOf(g.teams[0]).jersey).toBe('#1F2A4A')
  })

  it('online: the host picks sets; a team change resets its set; unknown sets are refused', () => {
    const r = new Room('UNIF')
    r.join('Host', 'a')
    r.settings(0, 'GB', 'CHI', 5)
    expect(r.settings(0, 'GB', 'CHI', 5, ['throwback', 'rivalry'])).toBe(true)
    expect(r.lobby().uniforms).toEqual(['throwback', 'rivalry'])
    expect(r.settings(0, 'GB', 'MIN', 5, ['throwback', 'rivalry'])).toBe(true)
    expect(r.lobby().uniforms).toEqual(['throwback', ''])
    expect(r.settings(0, 'GB', 'MIN', 5, ['made-up', ''])).toBe(true)
    expect(r.lobby().uniforms).toEqual(['', ''])
    r.settings(0, 'GB', 'MIN', 5, ['rivalry', 'throwback'])
    r.start(0, 7)
    expect(r.state!.teams.map((t) => t.uniform)).toEqual(['rivalry', 'throwback'])
  })
})
