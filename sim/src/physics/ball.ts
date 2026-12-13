// The ball in flight: gravity plus a little linear drag, integrated with the EXACT closed-form solution
// per tick, so the throw solver (which uses the same formulas) is consistent with the flight to the
// millimetre. Units: yards, seconds.
import { BALL, GRAVITY } from '../constants'
import { clamp, hypot2 } from '../math'
import { gauss, type RngState } from '../rng'
import type { Ball, Player } from '../types'

const K = BALL.DRAG
const G = GRAVITY

/** Advance a flying ball by dt (exact for linear drag). */
export function flyBall(b: Ball, dt: number): void {
  const e = Math.exp(-K * dt)
  const f = (1 - e) / K
  b.x += b.vx * f
  b.z += b.vz * f
  b.y += (b.vy + G / K) * f - (G / K) * dt
  b.vx *= e
  b.vz *= e
  b.vy = (b.vy + G / K) * e - G / K
  b.airT += dt
  b.spin += dt * (18 - b.wobble * 8)
}

/** Position of a ball with velocity v0 from p0 after t seconds (same physics as flyBall). */
export function ballAt(
  p0x: number, p0y: number, p0z: number, vx: number, vy: number, vz: number, t: number,
): { x: number; y: number; z: number } {
  const e = Math.exp(-K * t)
  const f = (1 - e) / K
  return { x: p0x + vx * f, y: p0y + (vy + G / K) * f - (G / K) * t, z: p0z + vz * f }
}

/** Launch velocity that takes the ball from p0 to p1 in exactly T seconds. */
export function solveLaunch(
  p0x: number, p0y: number, p0z: number, p1x: number, p1y: number, p1z: number, T: number,
): { vx: number; vy: number; vz: number } {
  const f = (1 - Math.exp(-K * T)) / K
  return {
    vx: (p1x - p0x) / f,
    vz: (p1z - p0z) / f,
    vy: (p1y - p0y + (G / K) * T) / f - G / K,
  }
}

/** Max launch speed for a QB's arm: 18 yd/s (weak) to 28 yd/s (cannon). NUMBERS.md. */
export function armSpeed(throwPower: number): number {
  return 18 + (clamp(throwPower, 0, 99) / 99) * 10
}

/**
 * ── Free-aim throw tuning (D36, D42): change these to change how hard the human QB throws. ──
 * - speedScale: multiplies every throw's speed. Distance grows about with the square of speed: 1.5 makes
 *   throws ~1.9–2× as far as 1.0 at every power setting (the user's "2×", D42). 1.0 was the D36
 *   calibration (80 power, level look: 10 yd).
 * - floor / curve: speed at the bottom of the power bar (a fraction of the arm) and how steeply it climbs
 *   toward 100 (speed = arm × (floor + (1 − floor) × power^curve)).
 * - loft / pitchFollow: launch angle = loft + pitchFollow × the look pitch (radians; 0.16 ≈ 9°).
 */
export const FREE_AIM = {
  speedScale: 1.5,
  floor: 0.25,
  curve: 4,
  loft: 0.16,
  pitchFollow: 0.6,
}

/**
 * A human QB's free-aim launch velocity. Power sets distance; the look sets direction and arc.
 * With a level look and an average arm (85): 80 power ≈ 19 yd, 100 ≈ 51 yd (D42). Looking *down* at a
 * receiver only flattens the arc a little, and looking up throws deep.
 */
export function freeAimVelocity(throwPower: number, charge: number, yaw: number, lookPitch: number): { vx: number; vy: number; vz: number } {
  const c = clamp(charge, 0, 1)
  const sp = armSpeed(throwPower) * FREE_AIM.speedScale * (FREE_AIM.floor + (1 - FREE_AIM.floor) * Math.pow(c, FREE_AIM.curve))
  const pitch = clamp(FREE_AIM.loft + FREE_AIM.pitchFollow * lookPitch, -0.15, 0.9)
  return { vx: Math.sin(yaw) * Math.cos(pitch) * sp, vy: Math.sin(pitch) * sp, vz: Math.cos(yaw) * Math.cos(pitch) * sp }
}

/** Height a pass is aimed at when thrown to a receiver (chest/shoulders of a running receiver). */
export const CATCH_HEIGHT = 1.35

/**
 * When the ball will come down through `height` (descending), and where. Used for the landing ring and
 * by receivers/defenders to know where to go. Returns null if it never gets there (already below).
 */
export function predictArrival(b: Ball, height = CATCH_HEIGHT, maxT = 8): { x: number; z: number; t: number } | null {
  // Step forward in 1/60 s increments (cheap: a pass lives < 5 s).
  let prevY = b.y
  for (let t = 1 / 60; t <= maxT; t += 1 / 60) {
    const p = ballAt(b.x, b.y, b.z, b.vx, b.vy, b.vz, t)
    if (p.y <= height && prevY > height) {
      const vyAt = (b.vy + G / K) * Math.exp(-K * t) - G / K
      if (vyAt < 0) return { x: p.x, z: p.z, t }
    }
    if (p.y < 0) return { x: p.x, z: p.z, t }
    prevY = p.y
  }
  return null
}

/**
 * Throw accuracy: angular error (radians, 1 s.d.) from the accuracy rating, pressure and throwing on the
 * run. A 99-accuracy QB at rest misses by ~0.3 yd at 30 yd; a 50 by ~1 yd.
 */
export function throwErrorSd(accuracy: number, pressure: number, runSpeed: number, aimed = false): number {
  const a = clamp(accuracy, 0, 99) / 99
  // An aimed (free-aim) throw is the player's own aim: the passer's accuracy only adds a little wobble
  // on top (D70). Pressure and throwing on the run still count in full.
  return 0.008 + (1 - a) * (aimed ? 0.045 : 0.15) + clamp(pressure, 0, 1) * 0.04 + clamp(runSpeed / 7, 0, 1) * 0.03
}

/**
 * How far (yards, along the receiver's run) a numbered throw's lead misses by, as a standard deviation
 * (D70): a 95 passer drops it in stride, a 70 is off by a yard or two. The cost of letting the game aim.
 */
export function leadErrorSd(accuracy: number): number {
  return (1 - clamp(accuracy, 0, 99) / 99) * 5
}

/** Apply a random aiming error to a launch velocity (yaw and pitch), seeded. */
export function applyThrowError(
  v: { vx: number; vy: number; vz: number }, sd: number, rng: RngState,
): { vx: number; vy: number; vz: number } {
  const yawErr = gauss(rng) * sd
  const pitchErr = gauss(rng) * sd * 0.4
  const speedErr = 1 + gauss(rng) * sd * 0.18
  const h = hypot2(v.vx, v.vz)
  const yaw = Math.atan2(v.vx, v.vz) + yawErr
  const pitch = Math.atan2(v.vy, h) + pitchErr
  const s = Math.sqrt(v.vx * v.vx + v.vy * v.vy + v.vz * v.vz) * speedErr
  return { vx: Math.sin(yaw) * Math.cos(pitch) * s, vz: Math.cos(yaw) * Math.cos(pitch) * s, vy: Math.sin(pitch) * s }
}

/** Where the ball leaves the passer's hand (above and in front of his throwing shoulder). */
export function releasePoint(qb: Player): { x: number; y: number; z: number } {
  const fx = Math.sin(qb.lookYaw)
  const fz = Math.cos(qb.lookYaw)
  return { x: qb.x + fx * 0.3, y: qb.y + BALL.RELEASE_HEIGHT, z: qb.z + fz * 0.3 }
}

/**
 * Pick a flight time and launch velocity to hit a moving spot. `predict(t)` gives where the target will
 * be t seconds from now. Bullets are flatter and faster; lobs float with touch. The speed is capped by
 * the arm: if a bullet would need more, the flight time grows until it doesn't.
 */
export function solveLeadThrow(
  from: { x: number; y: number; z: number },
  predict: (t: number) => { x: number; z: number },
  lob: boolean,
  arm: number,
  height = CATCH_HEIGHT,
): { vx: number; vy: number; vz: number; T: number; x: number; z: number; reach: boolean } {
  let target = predict(0.6)
  let T = 0.6
  for (let i = 0; i < 6; i++) {
    const d = hypot2(target.x - from.x, target.z - from.z)
    T = lob ? 0.5 + d / 19 : 0.12 + d / (arm * 0.88)
    target = predict(T)
  }
  let v = solveLaunch(from.x, from.y, from.z, target.x, height, target.z, T)
  // Can his arm get it there at any flight time? (D94: the only range limit is the arm itself.)
  let reach = true
  // Respect the arm: if the preferred flight time needs more speed than he has, use the flight time
  // closest to it that he CAN throw (a bullet floats a little longer; a lob comes in flatter). If no
  // flight time works, throw the slowest-needed ball (it will come up short, like a real underthrow).
  const speed = (vv: { vx: number; vy: number; vz: number }) => Math.hypot(vv.vx, vv.vy, vv.vz)
  if (speed(v) > arm) {
    const T0 = T
    let bestT = T
    let bestV = v
    let bestTarget = target
    let bestScore = Infinity
    let minSpeed = Infinity
    let minT = T
    let minV = v
    let minTarget = target
    for (let Tc = 0.25; Tc <= 4.5; Tc += 0.05) {
      const tg = predict(Tc)
      const vc = solveLaunch(from.x, from.y, from.z, tg.x, height, tg.z, Tc)
      const sp = speed(vc)
      if (sp < minSpeed) {
        minSpeed = sp
        minT = Tc
        minV = vc
        minTarget = tg
      }
      if (sp <= arm && Math.abs(Tc - T0) < bestScore) {
        bestScore = Math.abs(Tc - T0)
        bestT = Tc
        bestV = vc
        bestTarget = tg
      }
    }
    if (bestScore < Infinity) {
      T = bestT
      v = bestV
      target = bestTarget
    } else {
      reach = false
      const k = arm / minSpeed
      T = minT
      v = { vx: minV.vx * k, vy: minV.vy * k, vz: minV.vz * k }
      target = minTarget
    }
  }
  return { ...v, T, x: target.x, z: target.z, reach }
}

/** Launch the ball from a passer. */
export function launchBall(b: Ball, qb: Player, v: { vx: number; vy: number; vz: number }, wobble: number, intended: number): void {
  const r = releasePoint(qb)
  b.state = 'air'
  b.carrier = -1
  b.x = r.x
  b.y = r.y
  b.z = r.z
  b.vx = v.vx
  b.vy = v.vy
  b.vz = v.vz
  b.thrower = qb.id
  b.airT = 0
  b.touchedBy = -1
  b.touchAt = 0
  b.tips = 0
  b.batted = false
  b.wobble = clamp(wobble, 0, 1)
  b.intended = intended
}
