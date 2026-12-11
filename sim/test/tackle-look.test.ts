// D80: how a made tackle looks (the renderer draws it). The look follows the angle, the impact, the
// runner's speed, a dive, and whether a second defender is arriving; it never moves the spot.
import { describe, expect, it } from 'vitest'
import { DT, newGame, step } from '../src/index'
import { TACKLE_DOWN, TACKLE_LOOK, tackleLook } from '../src/game/live'

describe('tackleLook', () => {
  it('picks the look from the angle, impact, speed, dive and help', () => {
    expect(tackleLook('square', 4, 6, false, 0)).toBe('fall')
    expect(tackleLook('square', TACKLE_LOOK.bigImpact + 1, 8, false, 0)).toBe('big')
    expect(tackleLook('side', 3, 8, false, 0)).toBe('side')
    expect(tackleLook('side', 3, 3, false, 0)).toBe('spin')
    expect(tackleLook('side', 3, 8, true, 0)).toBe('trip')
    expect(tackleLook('behind', 3, 8, true, 0)).toBe('trip')
    expect(tackleLook('square', 3, 8, true, 0)).toBe('fall')
    expect(tackleLook('square', 3, 5, false, 1)).toBe('held')
    // Help doesn't stand up a runner in full flight, one caught from behind, or a dive.
    expect(tackleLook('square', 3, TACKLE_LOOK.heldMaxSpeed + 1, false, 2)).toBe('fall')
    expect(tackleLook('behind', 3, 5, false, 2)).toBe('fall')
    expect(tackleLook('side', 3, 8, true, 2)).toBe('trip')
  })
})

describe('tackle looks in real games', () => {
  it('mixes the looks, and gang tackles put more than one defender down', () => {
    const counts: Record<string, number> = {}
    let heldTackles = 0
    let heldDown = 0
    for (const seed of [1, 2]) {
      const s = newGame({ seed, human: null, quarterSeconds: 100000 })
      let prev = s.phase
      for (let i = 0; i < 60 * 60 * 20; i++) {
        step(s, {}, DT)
        if (prev === 'live' && s.phase !== 'live') {
          const c = s.players.find(p => p.onField && Math.abs(p.downT - TACKLE_DOWN.carrier) < 0.05)
          if (c) {
            counts[c.downLook] = (counts[c.downLook] ?? 0) + 1
            if (c.downLook === 'held') {
              heldTackles++
              heldDown += s.players.filter(p => p.onField && p.downT > 0 && p.team !== c.team && p.downLook === 'held').length
              expect(c.downDelay).toBe(TACKLE_LOOK.held)
            }
          }
        }
        prev = s.phase
      }
    }
    const n = Object.values(counts).reduce((a, b) => a + b, 0)
    expect(n).toBeGreaterThan(100)
    for (const look of ['fall', 'side', 'held', 'big', 'trip']) expect(counts[look] ?? 0, look).toBeGreaterThan(n * 0.04)
    expect(counts.fall).toBeLessThan(n * 0.5)
    expect(heldDown / heldTackles).toBeGreaterThanOrEqual(2)
  }, 300000)
})
