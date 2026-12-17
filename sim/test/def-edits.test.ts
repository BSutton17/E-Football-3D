// D121: the player's playbook edits. Any defender's job can be changed (a zone moved anywhere, man, rush,
// spy); the game lines up and drops to the edited spots; clearing the edits puts the call back.
import { afterEach, describe, expect, it } from 'vitest'
import { DEF_BY_ID, FIELD, customizeDefense, defenseArt, nearestZone, newGame, originalJobs, setupPlay, zoneSpot } from '../src/index'

afterEach(() => customizeDefense({}))

function line(defense: string) {
  const s = newGame({ seed: 4, teams: ['CIN', 'HOU'] })
  s.sit.ballX = FIELD.CENTER_X
  s.nextCall = { offense: 'slantFlat', defense, mirror: 1 }
  setupPlay(s)
  return s
}

describe('defensive playbook edits (D121)', () => {
  it('a zone moved to a new spot is where the defender drops', () => {
    const job = { kind: 'zone' as const, zone: nearestZone(-4, 22), x: -4, depth: 22 }
    customizeDefense({ cover3: { FS: job } })
    expect(DEF_BY_ID.cover3.jobs.FS).toEqual(job)
    const s = line('cover3')
    const fs = s.players.find((p) => p.onField && p.team !== s.sit.possession && p.ai.tag === 'FS')!
    expect(fs.ai.role).toBe('zone')
    expect(fs.ai.zoneX).toBeCloseTo(FIELD.CENTER_X - 4, 0)
    expect(Math.abs(fs.ai.zoneZ - s.play!.losZ)).toBeCloseTo(22, 0)
    expect(zoneSpot(job).deep).toBe(true)
  })

  it('jobs change, the badges follow, and clearing the edits restores the call', () => {
    customizeDefense({ cover3: { SAM: { kind: 'rush' }, MIKE: { kind: 'rush' } } })
    expect(DEF_BY_ID.cover3.tags).toContain('blitz')
    const s = line('cover3')
    const mike = s.players.find((p) => p.onField && p.team !== s.sit.possession && p.ai.tag === 'MIKE')!
    expect(mike.ai.role).toBe('blitz')
    customizeDefense({})
    expect(DEF_BY_ID.cover3.jobs).toBe(originalJobs('cover3'))
    expect(DEF_BY_ID.cover3.tags).not.toContain('blitz')
  })

  it('the play card draws the edited zone', () => {
    customizeDefense({ cover2: { MIKE: { kind: 'zone', zone: 'middleHook', x: 3, depth: 12 } } })
    const z = defenseArt('cover2').zones.find((q) => q.owner === 'MIKE')!
    expect(z.x).toBeCloseTo(3, 1)
    expect(z.y).toBe(12)
  })
})
