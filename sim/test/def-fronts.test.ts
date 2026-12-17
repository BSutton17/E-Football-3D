// D107: more defensive formations (fronts) and calls out of each.
import { describe, expect, it } from 'vitest'
import { chooseDefense, DEF_BY_ID, DEF_CALLS, FRONT_ROLES, newGame, offerDefense } from '../src/index'
import { makeRng } from '../src/rng'
import { runPlays } from './lab'

describe('defensive fronts (D107)', () => {
  it('there are many more calls, out of at least 8 fronts', () => {
    expect(DEF_CALLS.length).toBeGreaterThanOrEqual(40)
    expect(new Set(DEF_CALLS.map((d) => d.front)).size).toBeGreaterThanOrEqual(8)
  })

  it('every front has 11 players, and every call gives each of them a job', () => {
    for (const [front, roles] of Object.entries(FRONT_ROLES)) expect(roles.length, front).toBe(11)
    for (const d of DEF_CALLS) {
      const roles = FRONT_ROLES[d.front].map((r) => r.role)
      for (const r of roles) expect(d.jobs[r], `${d.id} ${r}`).toBeDefined()
      for (const r of Object.keys(d.jobs)) expect(roles, `${d.id} has a job for ${r} not in its front`).toContain(r)
    }
  })

  it('each new call lines up 11 and plays a down', { timeout: 120000 }, () => {
    for (const d of DEF_CALLS.filter((q) => !['43', 'nickel'].includes(q.front))) {
      const { rows, s } = runPlays(3, 1, { forceDef: d.id })
      expect(rows.length, d.id).toBe(1)
      expect(rows[0].def, d.id).toBe(d.id)
      void s
    }
  })

  it('at the goal line the defense menu has three real choices', () => {
    const s = newGame({ seed: 4, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
    s.sit.possession = 1
    Object.assign(s.sit, { down: 1, distance: 1, yardLine: 99 })
    const rng = makeRng(5)
    const offers = offerDefense(s, rng, chooseDefense(s, rng))
    expect(offers.length).toBe(3)
    for (const id of offers) expect(DEF_BY_ID[id].tags.includes('twoHigh'), id).toBe(false)
  })

  it('prevent only late with a lead (or very long yardage), never on an ordinary down', () => {
    const s = newGame({ seed: 4, human: null, quarterSeconds: 300 })
    s.sit.possession = 1
    const rng = makeRng(9)
    const share = (n = 3000) => {
      let k = 0
      for (let i = 0; i < n; i++) if (DEF_BY_ID[chooseDefense(s, rng)].tags.includes('prevent')) k++
      return k / n
    }
    Object.assign(s.sit, { down: 1, distance: 10, yardLine: 40, quarter: 2, clock: 200, score: [0, 0] })
    expect(share()).toBeLessThan(0.01)
    Object.assign(s.sit, { down: 1, distance: 10, yardLine: 40, quarter: 4, clock: 40, score: [21, 17] })
    expect(share()).toBeGreaterThan(0.3)
  })

  it('3rd & long brings out the dime; 3rd & 1 the heavy fronts', () => {
    const s = newGame({ seed: 4, human: null, quarterSeconds: 300 })
    s.sit.possession = 1
    const rng = makeRng(13)
    const count = (fronts: string[], n = 3000) => {
      let k = 0
      for (let i = 0; i < n; i++) if (fronts.includes(DEF_BY_ID[chooseDefense(s, rng)].front)) k++
      return k / n
    }
    Object.assign(s.sit, { down: 3, distance: 12, yardLine: 40, quarter: 2, clock: 200, score: [0, 0] })
    expect(count(['dime'])).toBeGreaterThan(0.2)
    Object.assign(s.sit, { down: 3, distance: 1, yardLine: 50 })
    expect(count(['dime', 'quarter'])).toBeLessThan(0.02)
    expect(count(['43', '34', '46', 'goal'])).toBeGreaterThan(0.5)
  })
})
