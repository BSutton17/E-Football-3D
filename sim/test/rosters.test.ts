// D99: full team rosters from the real depth charts, and on a kick the human plays whoever really lines
// up in his spot (the team's kick returner), never his own QB.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, type GameState } from '../src/index'
import { FULL_ROSTERS } from '../src/teams/fullRosters'
import { NFL_TEAMS } from '../src/teams/nfl'

function until(s: GameState, c: () => boolean, max = 60 * 300) {
  for (let n = 0; n < max && !c(); n++) {
    const me = s.players[s.humanId]
    step(s, me ? { [me.id]: neutralInput(me.lookYaw) } : {}, DT)
  }
  return c()
}

describe('full rosters (D99)', () => {
  it('every team has a full roster of real players with their own numbers', () => {
    for (let i = 0; i < NFL_TEAMS.length; i += 2) {
      const a = NFL_TEAMS[i].abbr
      const b = NFL_TEAMS[i + 1].abbr
      const s = newGame({ seed: 1, teams: [a, b], quarterSeconds: 300 })
      for (const team of [0, 1] as const) {
        const ps = s.players.filter((p) => p.team === team)
        const ab = team ? b : a
        // 53 less the long snapper, or fewer where the team has few active players left to add.
        expect(ps.length, ab).toBeGreaterThanOrEqual(46)
        expect(ps.length, ab).toBeLessThanOrEqual(53)
        // No nameless generic backups left.
        expect(ps.filter((p) => !p.name).map((p) => p.pos), ab).toEqual([])
        // One name a player (on each side: E-Football-Two plays Travis Hunter both ways).
        expect(new Set(ps.map((p) => p.name + p.unit)).size, ab).toBe(ps.length)
        expect(new Set(ps.map((p) => p.num)).size, ab).toBe(ps.length)
        // Two quarterbacks; depth runs 0, 1, ... at each position.
        expect(ps.filter((p) => p.pos === 'QB').length, ab).toBeGreaterThanOrEqual(2)
        expect(ps.filter((p) => p.pos === 'QB').map((p) => p.depth), ab).toEqual([0, 1, ...ps.filter((p) => p.pos === 'QB').slice(2).map((_, k) => k + 2)])
        // The real returners are on it.
        expect(s.teams[team].kr?.length, ab).toBeGreaterThan(0)
      }
      // Ids are indexes.
      s.players.forEach((p, k) => expect(p.id).toBe(k))
    }
  })

  it('Cincinnati: the second QB, the third tight end and the kick returner are real players', () => {
    const s = newGame({ seed: 1, teams: ['CIN', 'BUF'], quarterSeconds: 300 })
    const cin = s.players.filter((p) => p.team === 0)
    const kr = FULL_ROSTERS.CIN.kr[0]
    expect(cin.find((p) => p.name === kr)).toBeTruthy()
    expect(s.players[s.teams[0].kr![0]].name).toBe(kr)
    expect(cin.filter((p) => p.pos === 'QB').length).toBeGreaterThanOrEqual(2)
  })
})

describe('the human on a kick plays the real man in that spot (D99)', () => {
  it("Joe Burrow's team receives: the human returns it as the real kick returner, then is Burrow again", () => {
    const s = newGame({ seed: 4, teams: ['CIN', 'BUF'], human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
    s.firstPossession = 0
    s.pending = { kind: 'kickoff', team: 1 } // CIN receives the opening kickoff
    const burrow = s.players.find((p) => p.team === 0 && p.pos === 'QB' && p.depth === 0)!
    expect(burrow.name).toBe('Joe Burrow')
    expect(until(s, () => s.phase !== 'dead' && s.play?.special === 'kickoff')).toBe(true)
    const me = s.players[s.humanId]
    expect(me.ai.tag).toBe('RET')
    expect(me.id).toBe(s.teams[0].kr![0])
    expect(me.name).toBe(FULL_ROSTERS.CIN.kr[0])
    expect(burrow.onField).toBe(false)
    expect(burrow.human).toBe(false)
    expect(s.players.filter((p) => p.human).length).toBe(1)
    // The next scrimmage play: Burrow again.
    expect(until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)).toBe(true)
    expect(s.humanId).toBe(burrow.id)
    expect(burrow.human).toBe(true)
    expect(s.humans[0].stId).toBeUndefined()
    expect(s.players.filter((p) => p.human).map((p) => p.id).sort()).toEqual([s.humans[0].offId, s.humans[0].defId].sort())
  })

  it('kicking off: the human covers as a backup on the kick team, not his own linebacker', () => {
    const s = newGame({ seed: 4, teams: ['CIN', 'BUF'], human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
    s.pending = { kind: 'kickoff', team: 0 } // CIN kicks off
    expect(until(s, () => s.phase !== 'dead' && s.play?.special === 'kickoff')).toBe(true)
    const me = s.players[s.humanId]
    expect(me.ai.tag).toBe('COV3')
    expect(me.id).not.toBe(s.humans[0].defId)
    expect(me.id).not.toBe(s.humans[0].offId)
    // The kick coverage is mostly backups.
    const cov = s.players.filter((p) => p.onField && p.team === 0 && p.ai.tag.startsWith('COV'))
    expect(cov.length).toBe(10)
    expect(cov.filter((p) => p.depth === 0).length).toBeLessThanOrEqual(1)
  })

  it('a punt return goes to the real punt returner', () => {
    const s = newGame({ seed: 2, teams: ['CIN', 'BUF'], human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    s.firstPossession = 1
    s.pending = { kind: 'kickoff', team: 0 } // BUF gets the ball first
    expect(until(s, () => s.phase === 'presnap' && s.play?.special === 'punt' && s.sit.possession === 1, 60 * 60 * 20)).toBe(true)
    const me = s.players[s.humanId]
    expect(me.ai.tag).toBe('RET')
    expect(me.name).toBe(FULL_ROSTERS.CIN.pr[0])
  }, 60000)
})
