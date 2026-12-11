// The player builder (D27, D81): a 95 overall at most; each rating has a ceiling for the position that
// the body moves (heavier: stronger and slower; taller: longer arms, less agile); height and weight stay
// inside the position's real range; a built player replaces the starter the human would have taken over.
import { describe, expect, it } from 'vitest'
import {
  ARCHETYPES, CREATOR_MAX_OVR, CREATOR_RATINGS, CREATOR_SIZE, DT, applyCustom, creatorBase, creatorOverall, fromArchetype, legalize,
  newCustom, newGame, ratingCap, setRating, setSize, step, type Pos,
} from '../src/index'

const POSITIONS = Object.keys(CREATOR_RATINGS) as Pos[]

describe('player builder', () => {
  it('maxing every rating is over 95 at median size, so the 95 overall binds at every position', () => {
    for (const pos of POSITIONS) {
      const z = CREATOR_SIZE[pos]!
      const maxed = newCustom(pos)
      for (const k of CREATOR_RATINGS[pos]!) maxed.ratings[k] = ratingCap(pos, k, z.h, z.w)
      expect(creatorOverall(pos, maxed.ratings), pos).toBeGreaterThan(CREATOR_MAX_OVR)
      expect(creatorOverall(pos, maxed.ratings), pos).toBeLessThanOrEqual(99)
      // Ask for everything: you get exactly 95.
      let c = newCustom(pos)
      for (const k of CREATOR_RATINGS[pos]!) c = setRating(c, k, 99)
      expect(creatorOverall(pos, c.ratings), pos).toBe(CREATOR_MAX_OVR)
    }
  })

  it('weight trades speed for strength; height trades agility for reach', () => {
    const z = CREATOR_SIZE.LB!
    expect(ratingCap('LB', 'speed', z.h, z.wMax)).toBeLessThan(ratingCap('LB', 'speed', z.h, z.wMin))
    expect(ratingCap('LB', 'strength', z.h, z.wMax)).toBeGreaterThan(ratingCap('LB', 'strength', z.h, z.wMin))
    const c = CREATOR_SIZE.CB!
    expect(ratingCap('CB', 'press', c.hMax, c.w)).toBeGreaterThan(ratingCap('CB', 'press', c.hMin, c.w))
    expect(ratingCap('CB', 'agility', c.hMax, c.w)).toBeLessThan(ratingCap('CB', 'agility', c.hMin, c.w))
    // Ratings the body doesn't touch keep their ceiling.
    expect(ratingCap('QB', 'accuracy', 70, 192)).toBe(ratingCap('QB', 'accuracy', 78, 252))
  })

  it('getting heavier brings speed down to its new ceiling', () => {
    const z = CREATOR_SIZE.WR!
    let c = setSize(newCustom('WR'), z.h, z.wMin)
    c = setRating(c, 'speed', 99)
    const fast = c.ratings.speed!
    c = setSize(c, z.h, z.wMax)
    expect(c.ratings.speed!).toBeLessThan(fast)
    expect(c.ratings.speed!).toBe(ratingCap('WR', 'speed', z.h, z.wMax))
  })

  it('height and weight stay inside the position limits', () => {
    const z = CREATOR_SIZE.RB!
    const c = setSize(newCustom('RB'), 90, 400)
    expect(c.heightIn).toBe(z.hMax)
    expect(c.weightLb).toBe(z.wMax)
    const d = setSize(newCustom('RB'), 50, 100)
    expect(d.heightIn).toBe(z.hMin)
    expect(d.weightLb).toBe(z.wMin)
  })

  it('every archetype builds a legal 95', () => {
    for (const pos of POSITIONS) {
      for (const a of ARCHETYPES[pos] ?? []) {
        const c = fromArchetype(newCustom(pos), a)
        expect(creatorOverall(pos, c.ratings), `${pos} ${a.id}`).toBe(CREATOR_MAX_OVR)
        expect(legalize(c), `${pos} ${a.id}`).toEqual(c)
        // Its first rating is at its ceiling.
        expect(c.ratings[a.order[0]], `${pos} ${a.id}`).toBe(ratingCap(pos, a.order[0], c.heightIn, c.weightLb))
      }
    }
  })

  it('a built player takes the starter’s place, made legal whatever was stored', () => {
    const c = newCustom('WR')
    c.name = 'Ace Rivera'
    c.num = 1
    c.heightIn = 77
    c.weightLb = 230
    // A tampered save: everything 99.
    for (const k of Object.keys(c.ratings) as (keyof typeof c.ratings)[]) c.ratings[k] = 99
    const s = newGame({ seed: 4, human: { team: 0, offPos: 'WR', defPos: 'CB', custom: [c] }, teams: ['BUF', 'KC'], quarterSeconds: 300 })
    const me = s.players.find((p) => p.human && p.unit === 'O')!
    expect(me.name).toBe('Ace Rivera')
    expect(me.num).toBe(1)
    expect(me.heightIn).toBe(77)
    expect(me.mass).toBe(230)
    expect(me.ovr).toBeLessThanOrEqual(CREATOR_MAX_OVR)
    expect(me.r.speed).toBeLessThanOrEqual(ratingCap('WR', 'speed', 77, 230))
    expect(me.r.catching).toBeGreaterThan(creatorBase('WR').catching)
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

  it('heavier is stronger and slower in the game', () => {
    const light = fromArchetype(newCustom('LB'), ARCHETYPES.LB![0])
    const heavy = fromArchetype(newCustom('LB'), ARCHETYPES.LB![0])
    const a0 = setSize(light, 74, 210)
    const b0 = setSize(heavy, 74, 280)
    const s = newGame({ seed: 1, human: null })
    const a = s.players.find((p) => p.pos === 'LB')!
    const b = s.players.filter((p) => p.pos === 'LB')[1]!
    applyCustom(a, setRating(setRating(a0, 'strength', 99), 'speed', 99))
    applyCustom(b, setRating(setRating(b0, 'strength', 99), 'speed', 99))
    expect(b.r.strength).toBeGreaterThan(a.r.strength)
    expect(b.mass).toBeGreaterThan(a.mass)
    expect(ratingCap('LB', 'speed', 74, 280)).toBeLessThan(ratingCap('LB', 'speed', 74, 210))
  })
})
