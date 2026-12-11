// The character creator (D27): the points budget holds, size trades speed for strength, and a created
// player replaces the starter the human would have taken over.
import { describe, expect, it } from 'vitest'
import { CREATOR_POINTS, DT, applyCustom, creatorBase, newCustom, newGame, pointsSpent, raiseCost, step } from '../src/index'

describe('character creator', () => {
  it('top-end points cost more', () => {
    expect(raiseCost(70, 80)).toBe(10)
    expect(raiseCost(80, 90)).toBe(20)
    expect(raiseCost(90, 99)).toBe(27)
  })

  it('a created player takes the starter’s place, within budget', () => {
    const c = newCustom('WR')
    c.name = 'Ace Rivera'
    c.num = 1
    c.heightIn = 77
    c.weightLb = 230
    // Ask for far more than the budget allows: everything 99.
    for (const k of Object.keys(c.ratings) as (keyof typeof c.ratings)[]) c.ratings[k] = 99
    expect(pointsSpent(c)).toBeGreaterThan(CREATOR_POINTS)
    const s = newGame({ seed: 4, human: { team: 0, offPos: 'WR', defPos: 'CB', custom: [c] }, teams: ['BUF', 'KC'], quarterSeconds: 300 })
    const me = s.players.find((p) => p.human && p.unit === 'O')!
    expect(me.name).toBe('Ace Rivera')
    expect(me.num).toBe(1)
    expect(me.heightIn).toBe(77)
    // Spent only what the budget allows (weight moves speed and strength after spending, so leave those out).
    const base = creatorBase('WR')
    const after = { ...c, ratings: { ...c.ratings, catching: me.r.catching, routeRunning: me.r.routeRunning, acceleration: me.r.acceleration, agility: me.r.agility, runPower: me.r.runPower, stamina: me.r.stamina, speed: base.speed, strength: base.strength } }
    expect(pointsSpent(after)).toBeLessThanOrEqual(CREATOR_POINTS)
    expect(me.r.catching).toBeGreaterThan(base.catching)
    // The defense side stays the real starter.
    const cb = s.players.find((p) => p.human && p.unit === 'D')!
    expect(cb.name).not.toBe('')
    expect(cb.name).not.toBe('Ace Rivera')
    // The game runs into the first scrimmage snap.
    let n = 0
    while (!(s.phase === 'presnap' && s.play?.special === '') && n < 60 * 120) {
      step(s, {}, DT)
      n++
    }
    expect(s.phase).toBe('presnap')
  })

  it('heavier is stronger and slower', () => {
    const light = newCustom('LB')
    const heavy = newCustom('LB')
    light.weightLb = 210
    heavy.weightLb = 270
    const s = newGame({ seed: 1, human: null })
    const a = s.players.find((p) => p.pos === 'LB')!
    const b = s.players.filter((p) => p.pos === 'LB')[1]!
    applyCustom(a, light)
    applyCustom(b, heavy)
    expect(b.r.strength).toBeGreaterThan(a.r.strength)
    expect(b.r.speed).toBeLessThan(a.r.speed)
    expect(b.mass).toBeGreaterThan(a.mass)
  })
})
