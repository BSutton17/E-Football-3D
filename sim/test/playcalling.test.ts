// D106: situational play calling. The user: "Why are we calling cover four on 1st and goal from the 1.
// Why are we calling four verts on 4th and 1".
import { describe, expect, it } from 'vitest'
import { chooseDefense, chooseOffense, DEF_BY_ID, newGame, PLAY_BY_ID } from '../src/index'
import { defShape, routeDepths } from '../src/ai/coach'
import { makeRng } from '../src/rng'
import type { GameState } from '../src/types'

function at(down: number, distance: number, yardLine: number): GameState {
  const s = newGame({ seed: 7, human: { team: 0, offPos: 'QB', defPos: 'S' }, quarterSeconds: 300 })
  s.sit.possession = 1
  Object.assign(s.sit, { down, distance, yardLine, quarter: 2, clock: 200, score: [0, 0] })
  return s
}

function calls(s: GameState, n: number, side: 'off' | 'def'): string[] {
  const rng = makeRng(21)
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    s.recentCalls = [[], []]
    out.push(side === 'off' ? chooseOffense(s, rng).id : chooseDefense(s, rng))
  }
  return out
}

describe('the defense reads the situation (D106)', () => {
  it('1st & goal at the 1: never two-deep or quarters coverage; mostly the goal-line call', () => {
    const c = calls(at(1, 1, 99), 3000, 'def')
    expect(c.filter((id) => defShape(DEF_BY_ID[id]).deep >= 2).length).toBe(0)
    expect(c.filter((id) => id === 'cover4').length).toBe(0)
    expect(c.filter((id) => DEF_BY_ID[id].tags.includes('goalLine')).length / c.length).toBeGreaterThan(0.3)
  })

  it('3rd & 1 at midfield: almost no two-high shells; man and pressure up', () => {
    const c = calls(at(3, 1, 50), 3000, 'def')
    expect(c.filter((id) => defShape(DEF_BY_ID[id]).high >= 2).length / c.length).toBeLessThan(0.08)
  })

  it('3rd & 15: no goal-line front; deep coverage most of the time', () => {
    const c = calls(at(3, 15, 40), 3000, 'def')
    expect(c.filter((id) => DEF_BY_ID[id].tags.includes('goalLine')).length).toBe(0)
    expect(c.filter((id) => defShape(DEF_BY_ID[id]).deep >= 2).length / c.length).toBeGreaterThan(0.4)
  })
})

describe('the offense reads the situation (D106)', () => {
  const allDeep = (id: string) => {
    const p = PLAY_BY_ID[id]
    return p.kind !== 'run' && Math.min(...routeDepths(p).depths) >= 10
  }

  it('4th & 1: no Four Verts, and no play with only deep routes', () => {
    const c = calls(at(4, 1, 55), 4000, 'off')
    const verts = c.filter((id) => PLAY_BY_ID[id].kind !== 'run' && routeDepths(PLAY_BY_ID[id]).depths.filter((d) => d >= 15).length >= 3)
    expect(c.filter((id) => id === 'fourVerts' || id === 'a_four_verticals').length).toBe(0)
    expect(verts.length / c.length).toBeLessThan(0.003)
    expect(c.filter(allDeep).length / c.length).toBeLessThan(0.005)
  })

  it('3rd & 12: nearly every pass has a route at or past the sticks as its first read', () => {
    const c = calls(at(3, 12, 35), 3000, 'off').filter((id) => PLAY_BY_ID[id].kind !== 'run')
    const short = c.filter((id) => routeDepths(PLAY_BY_ID[id]).depths.every((d) => d < 11.5))
    expect(short.length / c.length).toBeLessThan(0.03)
    const firstPast = c.filter((id) => routeDepths(PLAY_BY_ID[id]).primary >= 11.5)
    expect(firstPast.length / c.length).toBeGreaterThan(0.6)
  })

  it('1st & goal at the 1: runs from heavy sets lead, no deep-only passes', () => {
    const c = calls(at(1, 1, 99), 3000, 'off')
    expect(c.filter(allDeep).length).toBe(0)
    const runs = c.filter((id) => PLAY_BY_ID[id].kind === 'run')
    expect(runs.length / c.length).toBeGreaterThan(0.55)
    const heavy = runs.filter((id) => ['goalLine', 'iForm', 'singleback'].includes(PLAY_BY_ID[id].formation))
    expect(heavy.length / runs.length).toBeGreaterThan(0.5)
  })

  it('3rd & 1: short-yardage runs, not draws or sweeps', () => {
    const runs = calls(at(3, 1, 45), 3000, 'off').filter((id) => PLAY_BY_ID[id].kind === 'run')
    const bad = runs.filter((id) => ['draw', 'jetSweep', 'outsideZone'].includes(PLAY_BY_ID[id].run!.scheme))
    expect(bad.length / runs.length).toBeLessThan(0.15)
  })
})
