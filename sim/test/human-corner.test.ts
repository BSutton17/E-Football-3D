// D94: with a human at corner, the computer defense calls man more often, and the computer QB is
// drawn to the receiver the human is covering.
import { describe, expect, it } from 'vitest'
import { chooseDefense, DEF_BY_ID, HUMAN_EDGE, humanEdge, newGame } from '../src/index'
import { makeRng } from '../src/rng'

function manShare(defPos: 'CB' | 'S'): number {
  // The human is on team 0; team 1 has the ball, so team 0 is defending.
  const s = newGame({ seed: 3, human: { team: 0, offPos: 'WR', defPos }, quarterSeconds: 300 })
  s.sit.possession = 1
  const human = s.players.find((p) => p.human)!
  human.team = 0
  human.pos = defPos
  const rng = makeRng(11)
  let man = 0
  const N = 4000
  for (let i = 0; i < N; i++) if (DEF_BY_ID[chooseDefense(s, rng)].tags.includes('man')) man++
  return man / N
}

describe('a human corner (D94)', () => {
  it('the computer defense calls man about twice as often', () => {
    const base = manShare('S')
    const cb = manShare('CB')
    expect(base).toBeLessThan(0.3)
    expect(cb).toBeGreaterThan(0.35)
    expect(cb).toBeGreaterThan(base * 1.7)
  })

  it("the computer QB favors the receiver a human defender covers", () => {
    const s = newGame({ seed: 5, human: { team: 1, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    const corner = s.players.find((p) => p.human)!
    const wr = s.players.find((p) => p.team !== corner.team && p.pos === 'WR')!
    const other = s.players.filter((p) => p.team !== corner.team && p.pos === 'WR')[1]
    for (const p of s.players) p.onField = true
    corner.x = 10
    corner.z = 40
    wr.x = 10
    wr.z = 42
    other.x = 45
    other.z = 42
    corner.ai.role = 'zone'
    expect(humanEdge(s, wr)).toBe(HUMAN_EDGE.vsHuman)
    expect(humanEdge(s, other)).toBe(1)
    // In man on him, from anywhere.
    corner.ai.role = 'man'
    corner.ai.target = other.id
    expect(humanEdge(s, other)).toBe(HUMAN_EDGE.vsHuman)
  })
})
