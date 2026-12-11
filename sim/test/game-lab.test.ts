// The headless computer-vs-computer lab (M3 acceptance): plays end, nothing hangs, and the numbers look
// like football. Ranges are deliberately wide (it's 200 plays): the point is to catch a broken system
// (no passes, no runs, 40% sacks), not to pin the tuning.
import { describe, expect, it } from 'vitest'
import { runPlays, summarize } from './lab'

describe('computer vs computer lab', () => {
  for (const seed of [1, 2]) {
    it(`seed ${seed}: 200 plays end on their own and the numbers look like football`, () => {
      const { rows, s } = runPlays(seed, 200)
      const sum = summarize(rows)
      if (process.env.LAB) {
        console.log(JSON.stringify(sum), 'score', s.sit.score)
        const byPlay: Record<string, number[]> = {}
        for (const r of rows) (byPlay[r.off] ??= []).push(r.yards)
        for (const [k, v] of Object.entries(byPlay)) console.log(k.padEnd(12), v.length, (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1))
      }
      expect(rows.length).toBe(200)
      expect(sum.ypp).toBeGreaterThan(3)
      expect(sum.ypp).toBeLessThan(9)
      expect(sum.runYpc).toBeGreaterThan(1.5)
      expect(sum.runYpc).toBeLessThan(7)
      expect(sum.compPct).toBeGreaterThan(45)
      expect(sum.compPct).toBeLessThan(80)
      expect(sum.sackPct).toBeGreaterThan(1)
      expect(sum.sackPct).toBeLessThan(15)
      expect(sum.passAtt).toBeGreaterThan(50)
      expect(sum.runs).toBeGreaterThan(40)
    }, 120000)
  }

  // The user asked for screens that actually work: against the coach's mix of coverages, each screen
  // should gain yards on average, not lose them.
  for (const off of ['rbScreen', 'wrTunnel']) {
    it(`${off} gains yards on average`, () => {
      // 240 plays over 6 seeds: with 80 a seed-to-seed swing of ±1.5 yd made this flaky (D51).
      const rows = [3, 4, 5, 6, 7, 8].flatMap((seed) => runPlays(seed, 40, { forceOff: off }).rows)
      const avg = rows.reduce((a, r) => a + r.yards, 0) / rows.length
      if (process.env.LAB) console.log(off, rows.length, avg.toFixed(2))
      expect(avg).toBeGreaterThan(0.5)
    }, 180000)
  }

  it('interceptions happen, but rarely', () => {
    const sum = summarize([1, 2, 3, 4, 5, 6].flatMap((seed) => runPlays(seed, 200).rows))
    expect(sum.ints).toBeGreaterThan(0)
    expect(sum.ints / sum.passAtt).toBeLessThan(0.05)
  }, 120000)
})
