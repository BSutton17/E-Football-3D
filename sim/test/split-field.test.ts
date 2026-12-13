// D89: Cover 6 and Cover 9 are split-field coverages played to the offense's strength. Cover 6: quarters
// to the strength, Cover 2 (a cloud corner in the flat, a safety on the deep half) to the weak side.
// Cover 9 is the mirror. Both cover the curl/flat area on each side underneath.
import { describe, expect, it } from 'vitest'
import { FIELD, newGame, PLAY_BY_ID, setupPlay, ZONES } from '../src/index'

const passes = Object.values(PLAY_BY_ID).filter((p) => p.kind === 'pass')

function* setups(defense: string) {
  const s = newGame({ seed: 9, teams: ['KC', 'BUF'] })
  for (const o of passes) for (const ballX of [18, 26.67, 35]) for (const mirror of [1, -1] as const) {
    s.sit.ballX = ballX
    s.nextCall = { offense: o.id, defense, mirror }
    setupPlay(s)
    const bx = s.sit.ballX
    const eligible = s.players.filter((p) => p.onField && p.team === s.sit.possession && ['WR', 'TE', 'RB', 'FB'].includes(p.pos))
    const strong = eligible.filter((p) => p.x >= bx).length >= eligible.filter((p) => p.x < bx).length ? 1 : -1
    const zoned = s.players.filter((p) => p.onField && p.team !== s.sit.possession && p.ai.role === 'zone')
    yield { s, bx, strong, zoned }
  }
}

const side = (x: number) => Math.sign(x - FIELD.CENTER_X)

describe('split-field coverages', () => {
  for (const [id, quartersStrong] of [['cover6', true], ['cover9', false]] as const) {
    it(`${id}: quarters to the ${quartersStrong ? 'strength' : 'weak side'}, Cover 2 to the other side`, () => {
      let n = 0
      for (const { strong, zoned } of setups(id)) {
        n++
        const quarters = zoned.filter((p) => p.ai.zoneKind.startsWith('quarter'))
        const half = zoned.filter((p) => p.ai.zoneKind.startsWith('deepHalf'))
        const flat = zoned.filter((p) => p.ai.zoneKind === 'flatL' || p.ai.zoneKind === 'flatR')
        expect(quarters).toHaveLength(2)
        expect(half).toHaveLength(1)
        expect(flat).toHaveLength(1)
        const qSide = quartersStrong ? strong : -strong
        for (const q of quarters) expect(side(q.ai.zoneX)).toBe(qSide)
        expect(side(half[0].ai.zoneX)).toBe(-qSide)
        // The cloud corner: a corner, on the Cover 2 side, squatting short.
        expect(flat[0].pos).toBe('CB')
        expect(side(flat[0].ai.zoneX)).toBe(-qSide)
        // Four underneath, at least one landmark on each side of the field.
        const under = zoned.filter((p) => !ZONES[p.ai.zoneKind as keyof typeof ZONES].deep)
        expect(under).toHaveLength(4)
        expect(under.some((p) => p.ai.zoneX < FIELD.CENTER_X - 4)).toBe(true)
        expect(under.some((p) => p.ai.zoneX > FIELD.CENTER_X + 4)).toBe(true)
      }
      expect(n).toBeGreaterThan(50)
    })
  }

  it('nobody runs across the field to his zone', () => {
    for (const id of ['cover6', 'cover9']) {
      for (const { bx, zoned } of setups(id)) {
        for (const p of zoned) {
          const crosses = Math.abs(p.ai.zoneX - p.x) > 14 && Math.sign(p.ai.zoneX - bx) !== Math.sign(p.x - bx)
          expect(crosses, `${id} ${p.ai.tag} ${p.ai.zoneKind} at x ${p.x.toFixed(1)} → ${p.ai.zoneX.toFixed(1)}`).toBe(false)
        }
      }
    }
  })
})
