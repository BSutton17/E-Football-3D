import { describe, expect, it } from 'vitest'
import { DT } from '../src/constants'
import { makeBall, makePlayer } from '../src/factory'
import {
  CATCH_HEIGHT, applyThrowError, armSpeed, ballAt, flyBall, launchBall, predictArrival, releasePoint, solveLaunch,
  solveLeadThrow, throwErrorSd,
} from '../src/physics/ball'
import { findContact, resolveContact } from '../src/physics/catch'
import { BREAK_BASE, breakChance, resolveTackle } from '../src/physics/tackle'
import { makeRng } from '../src/rng'
import type { Ball, Player } from '../src/types'

function qbAt(x: number, z: number, accuracy = 99): Player {
  const q = makePlayer(1, 0, 'O', 'QB', 12)
  Object.assign(q, { x, z, onField: true, lookYaw: 0 })
  q.r.accuracy = accuracy
  return q
}

describe('ball flight', () => {
  it('flyBall matches the closed-form ballAt', () => {
    const b = makeBall()
    Object.assign(b, { state: 'air', x: 10, y: 2, z: 20, vx: 3, vy: 8, vz: 20 })
    for (let i = 0; i < 90; i++) flyBall(b, DT)
    const p = ballAt(10, 2, 20, 3, 8, 20, 90 * DT)
    expect(b.x).toBeCloseTo(p.x, 6)
    expect(b.y).toBeCloseTo(p.y, 6)
    expect(b.z).toBeCloseTo(p.z, 6)
  })

  it('solveLaunch hits the target point at the requested time', () => {
    const v = solveLaunch(26, 2, 30, 40, CATCH_HEIGHT, 55, 1.4)
    const p = ballAt(26, 2, 30, v.vx, v.vy, v.vz, 1.4)
    expect(p.x).toBeCloseTo(40, 6)
    expect(p.y).toBeCloseTo(CATCH_HEIGHT, 6)
    expect(p.z).toBeCloseTo(55, 6)
  })

  it('a lead throw respects the arm and arrives where the receiver will be', () => {
    const from = { x: 26, y: 2, z: 30 }
    // Receiver running straight downfield at 9 yd/s from 15 yd away.
    const predict = (t: number) => ({ x: 34, z: 45 + 9 * t })
    const s = solveLeadThrow(from, predict, false, armSpeed(85))
    expect(Math.hypot(s.vx, s.vy, s.vz)).toBeLessThanOrEqual(armSpeed(85) + 1e-6)
    const p = ballAt(from.x, from.y, from.z, s.vx, s.vy, s.vz, s.T)
    const r = predict(s.T)
    expect(Math.hypot(p.x - r.x, p.z - r.z)).toBeLessThan(0.01)
  })

  it('predictArrival finds where the ball comes down', () => {
    const b = makeBall()
    const v = solveLaunch(26, 2, 30, 30, CATCH_HEIGHT, 60, 1.8)
    Object.assign(b, { state: 'air', x: 26, y: 2, z: 30, ...v })
    const a = predictArrival(b)!
    expect(a.x).toBeCloseTo(30, 1)
    expect(a.z).toBeCloseTo(60, 1)
    expect(a.t).toBeCloseTo(1.8, 1)
  })

  it('a 99-accuracy QB lands a 30-yd throw within 0.8 yd (95th pct); error grows as accuracy drops', () => {
    const missAt = (accuracy: number) => {
      const rng = makeRng(accuracy * 7 + 1)
      const q = qbAt(26, 30, accuracy)
      const r = releasePoint(q)
      const misses: number[] = []
      for (let i = 0; i < 400; i++) {
        const v = solveLaunch(r.x, r.y, r.z, 26, CATCH_HEIGHT, 60, 1.3)
        const e = applyThrowError(v, throwErrorSd(accuracy, 0, 0), rng)
        const b = makeBall()
        Object.assign(b, { state: 'air', x: r.x, y: r.y, z: r.z, ...e })
        const a = predictArrival(b)!
        misses.push(Math.hypot(a.x - 26, a.z - 60))
      }
      misses.sort((x, y) => x - y)
      return { p95: misses[Math.floor(misses.length * 0.95)], mean: misses.reduce((s, m) => s + m, 0) / misses.length }
    }
    const elite = missAt(99)
    const mid = missAt(70)
    const poor = missAt(40)
    expect(elite.p95).toBeLessThan(0.8)
    expect(mid.mean).toBeGreaterThan(elite.mean)
    expect(poor.mean).toBeGreaterThan(mid.mean)
    // Pressure and throwing on the run make it worse.
    expect(throwErrorSd(90, 1, 0)).toBeGreaterThan(throwErrorSd(90, 0, 0))
    expect(throwErrorSd(90, 0, 7)).toBeGreaterThan(throwErrorSd(90, 0, 0))
  })
})

// ── Catching ─────────────────────────────────────────────────────────────────────────────────────

interface CatchScene {
  receiver: Player
  defender?: Player
  qb: Player
}

/** Throw at the receiver's chest and run the physics until someone touches it or it lands. */
function runCatch(scene: CatchScene, seed: number): 'catch' | 'int' | 'incomplete' {
  const rng = makeRng(seed)
  const players = [scene.qb, scene.receiver, ...(scene.defender ? [scene.defender] : [])]
  const b: Ball = makeBall()
  const r = scene.receiver
  const s = solveLeadThrow(releasePoint(scene.qb), (t) => ({ x: r.x + r.vx * t, z: r.z + r.vz * t }), false, armSpeed(85))
  launchBall(b, scene.qb, applyThrowError(s, throwErrorSd(scene.qb.r.accuracy, 0, 0), rng), 0, r.id)
  for (let i = 0; i < 400; i++) {
    const p0 = { x: b.x, y: b.y, z: b.z }
    flyBall(b, DT)
    for (const p of players) {
      if (p === scene.qb) continue
      p.x += p.vx * DT
      p.z += p.vz * DT
    }
    const c = findContact(b, p0, players)
    if (c) {
      const out = resolveContact(b, c, players, rng)
      if (out === 'caught') return c.p.team === r.team ? 'catch' : 'int'
      // Tips and glances keep flying; swats and bounces fall.
    }
    if (b.y <= 0) return 'incomplete'
  }
  return 'incomplete'
}

function scene(opts: { defenderGap?: number; tracking?: boolean; handsUp?: boolean; speed?: number }): CatchScene {
  const qb = qbAt(26.67, 30, 99) // a perfect passer: these tests are about the catch, not the throw
  const receiver = makePlayer(2, 0, 'O', 'WR', 81)
  Object.assign(receiver, {
    x: 26.67, z: 48, vz: opts.speed ?? 0, onField: true, yaw: Math.PI, lookYaw: Math.PI,
    handsUp: opts.handsUp ?? true, tracking: opts.tracking ?? true, catchIntent: 'catch',
  })
  let defender: Player | undefined
  if (opts.defenderGap !== undefined) {
    defender = makePlayer(3, 1, 'D', 'CB', 24)
    Object.assign(defender, {
      x: 26.67 + opts.defenderGap, z: 47.5, vz: opts.speed ?? 0, onField: true, yaw: Math.PI, lookYaw: Math.PI,
      handsUp: true, tracking: true, catchIntent: 'swat',
    })
  }
  return { qb, receiver, defender }
}

function rate(make: () => CatchScene, n = 300) {
  const out = { catch: 0, int: 0, incomplete: 0 }
  for (let i = 0; i < n; i++) out[runCatch(make(), 1000 + i)]++
  return { catch: out.catch / n, int: out.int / n, inc: out.incomplete / n }
}

describe('catching is physical', () => {
  it('an open, eyes-on, hands-ready receiver catches it almost always', () => {
    expect(rate(() => scene({})).catch).toBeGreaterThan(0.9)
  })

  it('a tight defender half a step ahead with his hands in the window makes it a fight', () => {
    const r = rate(() => scene({ defenderGap: 0.7 }))
    expect(r.catch).toBeLessThan(0.75)
    expect(r.catch).toBeGreaterThan(0.1)
  })

  it('not looking at the ball (eyes off) drops more', () => {
    const blind = rate(() => scene({ tracking: false }))
    const eyes = rate(() => scene({}))
    expect(blind.catch).toBeLessThan(eyes.catch - 0.3)
  })

  it('a ball that only reaches the body is caught less often than one in the hands', () => {
    const body = rate(() => scene({ handsUp: false }))
    expect(body.catch).toBeLessThan(rate(() => scene({})).catch)
  })

  it('a defender squarely in the throwing lane, looking at the ball, knocks it away nearly always', () => {
    // Defender directly between the QB and the receiver, in the throwing lane.
    const r = rate(() => {
      const s = scene({})
      s.defender = makePlayer(3, 1, 'D', 'CB', 24)
      Object.assign(s.defender, {
        x: 26.67, z: 44, onField: true, yaw: Math.PI, lookYaw: Math.PI, handsUp: true, tracking: true, catchIntent: 'swat',
      })
      return s
    })
    expect(r.catch).toBeLessThan(0.2)
  })
})

describe('tackling', () => {
  function pair(carrierPos: 'RB' | 'WR', tacklerPos: 'LB' | 'CB', angle: 'square' | 'behind', carrierSpeed = 7, tacklerSpeed = 6) {
    const c = makePlayer(1, 0, 'O', carrierPos, 22)
    const d = makePlayer(2, 1, 'D', tacklerPos, 54)
    Object.assign(c, { x: 26, z: 50, vz: carrierSpeed })
    if (angle === 'square') Object.assign(d, { x: 26, z: 51, vz: -tacklerSpeed })
    else Object.assign(d, { x: 26, z: 49, vz: carrierSpeed + 1 })
    return { c, d }
  }

  it('break chance falls with each extra tackler', () => {
    const { c, d } = pair('RB', 'LB', 'square')
    const p = [0, 1, 2].map((n) => breakChance(d, c, { priorTacklers: n, diving: false }).p)
    expect(p[0]).toBeGreaterThan(p[1])
    expect(p[1]).toBeGreaterThan(p[2])
    expect(BREAK_BASE[0]).toBeGreaterThan(BREAK_BASE[1])
  })

  it('a square tackle by a LB on a RB is broken 5–30% of the time; an arm tackle from behind more', () => {
    const sq = pair('RB', 'LB', 'square')
    const bh = pair('RB', 'LB', 'behind')
    const rng = makeRng(5)
    let brokenSq = 0
    let brokenBh = 0
    for (let i = 0; i < 2000; i++) {
      if (resolveTackle(sq.d, sq.c, { priorTacklers: 0, diving: false }, rng).broken) brokenSq++
      if (resolveTackle(bh.d, bh.c, { priorTacklers: 0, diving: false }, rng).broken) brokenBh++
    }
    expect(brokenSq / 2000).toBeGreaterThan(0.05)
    expect(brokenSq / 2000).toBeLessThan(0.3)
    expect(brokenBh).toBeGreaterThan(brokenSq)
  })

  it('a spin beats side/arm tackles more than square ones; a stiff arm helps', () => {
    const { c, d } = pair('RB', 'CB', 'behind')
    const base = breakChance(d, c, { priorTacklers: 0, diving: false }).p
    c.move = 'spin'
    expect(breakChance(d, c, { priorTacklers: 0, diving: false }).p).toBeGreaterThan(base)
    const sq = pair('RB', 'CB', 'square')
    const sqBase = breakChance(sq.d, sq.c, { priorTacklers: 0, diving: false }).p
    sq.c.move = 'stiff'
    expect(breakChance(sq.d, sq.c, { priorTacklers: 0, diving: false }).p).toBeGreaterThan(sqBase)
  })

  it('a big back running at a small corner breaks more than a small receiver running at a linebacker', () => {
    const big = pair('RB', 'CB', 'square', 8, 3)
    const small = pair('WR', 'LB', 'square', 6, 6)
    big.c.mass = 235
    const pBig = breakChance(big.d, big.c, { priorTacklers: 0, diving: false }).p
    const pSmall = breakChance(small.d, small.c, { priorTacklers: 0, diving: false }).p
    expect(pBig).toBeGreaterThan(pSmall)
  })
})
