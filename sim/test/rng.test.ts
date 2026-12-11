import { describe, expect, it } from 'vitest'
import { chance, gauss, makeRng, random } from '../src/rng'

describe('seeded rng', () => {
  it('is deterministic for a seed', () => {
    const a = makeRng(42)
    const b = makeRng(42)
    for (let i = 0; i < 100; i++) expect(random(a)).toBe(random(b))
  })

  it('differs between seeds', () => {
    expect(random(makeRng(1))).not.toBe(random(makeRng(2)))
  })

  it('stays in [0, 1) with a sensible mean', () => {
    const r = makeRng(7)
    let sum = 0
    for (let i = 0; i < 10000; i++) {
      const v = random(r)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      sum += v
    }
    expect(sum / 10000).toBeGreaterThan(0.48)
    expect(sum / 10000).toBeLessThan(0.52)
  })

  it('state is plain data that can be copied and resumed', () => {
    const r = makeRng(9)
    random(r)
    const copy = { ...r }
    expect(random(copy)).toBe(random(r))
  })

  it('chance and gauss behave', () => {
    const r = makeRng(3)
    let hits = 0
    let g = 0
    for (let i = 0; i < 10000; i++) {
      if (chance(r, 0.25)) hits++
      g += gauss(r)
    }
    expect(hits / 10000).toBeGreaterThan(0.22)
    expect(hits / 10000).toBeLessThan(0.28)
    expect(Math.abs(g / 10000)).toBeLessThan(0.05)
  })
})
