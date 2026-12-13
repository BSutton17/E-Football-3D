// D94: the computer QB's range is his arm, not a fixed yardage. The throw's speed and arc adjust to
// the distance, so an open receiver 55 yd away gets the ball; only one no arm speed reaches is refused.
import { describe, expect, it } from 'vitest'
import { newGame } from '../src/index'
import { throwTo } from '../src/game/callball'
import { armSpeed, solveLeadThrow } from '../src/physics/ball'

function setup(power: number, deep: number) {
  const s = newGame({ seed: 7, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
  const qb = s.players.find((p) => p.team === 0 && p.pos === 'QB')!
  const r = s.players.find((p) => p.team === 0 && p.pos === 'WR')!
  qb.r.throwPower = power
  qb.x = 26.7
  qb.z = 20
  r.x = 26.7
  r.z = 20 + deep
  r.vx = r.vz = 0
  r.ai.route = []
  // Everyone else far away: the window is wide open.
  for (const p of s.players) if (p !== qb && p !== r) p.x = -60
  return { s, qb, r }
}

describe('throw range is the arm (D94)', () => {
  it('an open receiver 55 yd away gets a throw from an average arm (the old cap was about 50 yd)', () => {
    const { s, qb, r } = setup(80, 55)
    const plan = throwTo(s, qb, r)
    expect(plan).not.toBeNull()
    expect(plan!.reach).toBe(true)
  })

  it('a throw no arm speed can make is refused', () => {
    const { s, qb, r } = setup(0, 75)
    expect(throwTo(s, qb, r)).toBeNull()
  })

  it('the solver says when the arm reaches', () => {
    const from = { x: 0, y: 1.9, z: 0 }
    expect(solveLeadThrow(from, () => ({ x: 0, z: 40 }), false, armSpeed(70)).reach).toBe(true)
    expect(solveLeadThrow(from, () => ({ x: 0, z: 95 }), false, armSpeed(70)).reach).toBe(false)
  })
})
