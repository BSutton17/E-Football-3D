// D71: intentional grounding is called only when it really is grounding: under pressure, from the
// tackle box (or short of the line), and with no eligible receiver in the area (a generous 10 yards).
import { describe, expect, it } from 'vitest'
import { DT, executeThrow, neutralInput, newGame, releasePoint, solveLaunch, step, submitCall, type GameState, type Player } from '../src/index'

function until(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

const ELIGIBLE = ['WR', 'TE', 'RB', 'FB']

/**
 * A human QB a moment after the snap, then a throw that lands at (dx, dz) from him (dz along the
 * attack). `setup` arranges pressure and receivers just before the throw.
 */
function throwInto(seed: number, dx: number, dz: number, setup: (s: GameState, qb: Player) => void): GameState {
  const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense')
  submitCall(s, 'offense', 'fourVerts')
  until(s, () => s.phase === 'presnap')
  const qb = s.players[s.humanId]
  const me = () => ({ [qb.id]: neutralInput(qb.lookYaw) })
  step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), hike: true } }, DT)
  until(s, () => s.ball.state === 'held' && s.ball.carrier === qb.id && s.time - s.play!.snapT > 0.6, me, 300)
  setup(s, qb)
  const dir = s.play!.dir
  const from = releasePoint(qb)
  const v = solveLaunch(from.x, from.y, from.z, qb.x + dx, 0.2, qb.z + dz * dir, 0.8)
  executeThrow(s, qb, v, -1, s.rng, true)
  // Nobody near it can touch it: clear the area around the flight.
  until(s, () => s.ball.state !== 'air', me, 300)
  return s
}

/** A free rusher right on him. */
function pressure(s: GameState, qb: Player): void {
  const d = s.players.find((p) => p.onField && p.team !== qb.team && p.pos === 'LB')!
  d.engaged = -1
  // On his blind side, away from the throws (which go to his right): a rusher closing on him.
  d.x = qb.x - 1.8
  d.z = qb.z - s.play!.dir * 0.3
}

/** Every eligible receiver far downfield (nobody in the area of a short throw). */
function clearReceivers(s: GameState, qb: Player): void {
  for (const p of s.players) if (p.onField && p.team === qb.team && ELIGIBLE.includes(p.pos)) p.z = s.play!.losZ + s.play!.dir * 30
}

const grounded = (s: GameState) => !!s.play?.flags.some((f) => f.kind === 'grounding')

describe('intentional grounding', () => {
  it('in the box, under pressure, into the dirt with nobody near: grounding', () => {
    const s = throwInto(3, 8, 1, (s, qb) => {
      clearReceivers(s, qb)
      pressure(s, qb)
    })
    expect(grounded(s)).toBe(true)
  })

  it('a receiver within 10 yards of where it lands: not grounding', () => {
    const s = throwInto(3, 8, 1, (s, qb) => {
      clearReceivers(s, qb)
      const r = s.players.find((p) => p.onField && p.team === qb.team && p.pos === 'WR')!
      r.x = qb.x + 8 + 6
      r.z = qb.z + s.play!.dir * (1 + 7)
      pressure(s, qb)
    })
    expect(grounded(s)).toBe(false)
  })

  it('no pressure on him: not grounding (he was not avoiding a sack)', () => {
    const s = throwInto(3, 8, 1, (s, qb) => {
      clearReceivers(s, qb)
      for (const p of s.players) if (p.onField && p.team !== qb.team) p.z = s.play!.losZ + s.play!.dir * 25
    })
    expect(grounded(s)).toBe(false)
  })

  it('outside the tackle box with the ball past the line: not grounding', () => {
    const s = throwInto(3, 6, 14, (s, qb) => {
      clearReceivers(s, qb)
      qb.x = s.sit.ballX + 8
      pressure(s, qb)
    })
    expect(grounded(s)).toBe(false)
  })
})
