// D85: every team has its own stadium, and every profile is a sane cross-section.
import { NFL_TEAMS } from '@efb/sim'
import { describe, expect, it } from 'vitest'
import { STADIUM_TEAMS, stadiumFor } from './stadiums'
import { extent, profile, type Edge } from './stacks'

/** Does the closed polygon (0,0) → edges → back to (0,0) cross itself? (The ends are capped with it.) */
function selfCrosses(edges: Edge[]): boolean {
  const pts: [number, number][] = [[0, 0], ...edges.map((e) => e.to)]
  const segs: [[number, number], [number, number]][] = []
  for (let i = 0; i < pts.length; i++) segs.push([pts[i], pts[(i + 1) % pts.length]])
  const cross = (a: [number, number], b: [number, number], c: [number, number]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 2; j < segs.length; j++) {
      if (i === 0 && j === segs.length - 1) continue
      const [p, q] = segs[i]
      const [r, s] = segs[j]
      const d1 = cross(p, q, r)
      const d2 = cross(p, q, s)
      const d3 = cross(r, s, p)
      const d4 = cross(r, s, q)
      if (d1 * d2 < -1e-9 && d3 * d4 < -1e-9) return true
    }
  }
  return false
}

describe('stadiums (D85)', () => {
  it('every NFL team has its own stadium built from cross-sections', () => {
    for (const t of NFL_TEAMS) {
      expect(STADIUM_TEAMS).toContain(t.id)
      expect(stadiumFor(t.id).stack, t.id).toBeTruthy()
    }
  })

  it('profiles start at the field wall, stay in the building and close back to the ground', () => {
    for (const id of STADIUM_TEAMS) {
      const st = stadiumFor(id).stack!
      for (const edges of [st.side, st.side2, st.end, st.end2, st.corner, st.corner2]) {
        if (!edges || !edges.length) continue
        const { back, top } = extent(edges)
        expect(back, id).toBeGreaterThan(10)
        expect(back, id).toBeLessThan(70)
        expect(top, id).toBeLessThan(65)
        expect(edges[edges.length - 1].to[1], id).toBe(0)
        expect(edges.every((e) => e.to[0] >= 0), id).toBe(true)
        expect(selfCrosses(edges), id).toBe(false)
      }
    }
  })

  it('shared buildings are marked shared, and the profile generator stacks decks upward', () => {
    for (const id of ['NYG', 'NYJ', 'LAR', 'LAC']) expect(stadiumFor(id).shared).toBe(true)
    const two = extent(profile([{ rows: 26 }, { rows: 24, suites: 1, ribbon: true, over: 3 }]))
    const one = extent(profile([{ rows: 26 }]))
    expect(two.top).toBeGreaterThan(one.top + 15)
    // A roof sits above the top row.
    const roofed = profile([{ rows: 26 }], { roof: { h: 6, reach: 20 } })
    expect(roofed.some((e) => e.tag === 'roof')).toBe(true)
    expect(extent(roofed).top).toBeGreaterThan(one.top + 5)
  })
})
