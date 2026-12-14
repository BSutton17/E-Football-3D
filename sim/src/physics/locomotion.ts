// Player movement for EVERYONE (human and computer): the same limits apply to both, so a human can't
// outrun his ratings and the computer can't cheat (ARCHITECTURE.md).
//
// Ported in spirit from E-Football-Two's steer/advance (utils/movement.js), extended for live control:
//   • speed builds as v(t) = vTop·(1 − e^(−k t)) (acceleration rating → k);
//   • braking is limited (acceleration rating);
//   • sideways acceleration is limited (agility rating), so a hard cut at full speed has to shed speed
//     first, while a gentle curve costs almost nothing;
//   • jukes, spins, stiff arms, jumps and dives are short, rating-gated moves.
import { BODY, FIELD, GRAVITY } from '../constants'
import { clamp, hypot2, turnToward, wrapAngle, yawOf } from '../math'
import { HARD_BRAKE_DRAIN, accelK, brakeAccel, coastDecel, hardBrakeAccel, jogRecovery, lateralAccel, sprintDrain, topSpeed } from '../ratings'
import type { MoveKind, Player } from '../types'

/** Fraction of top speed a player runs at without the sprint button. */
export const JOG_FRACTION = 0.74

/** Speed multiplier from fatigue: full speed at ≥ 50 stamina, 82% at 0. */
export function fatigueMult(stamina: number): number {
  return 0.82 + 0.18 * clamp(stamina / 50, 0, 1)
}

/** The fastest this player can run right now. */
export function maxSpeed(p: Player, sprint: boolean): number {
  return topSpeed(p.r.speed) * fatigueMult(p.stamina) * (sprint ? 1 : JOG_FRACTION) * (p.pocketSlow ?? 1) * ((p.stunT ?? 0) > 0 ? STUN_SPEED : 1)
}

/** A stunned blocker (D102) staggers at this share of his speed. */
export const STUN_SPEED = 0.35

export function isDown(p: Player): boolean {
  return p.downT > 0
}

export function isAirborne(p: Player): boolean {
  return p.y > 0.001 || p.move === 'jump' || p.move === 'dive'
}

/** How a player sheds speed this tick (D46). A cut plants as hard as a hard stop (that's what makes a
 *  sharp cut at full speed cost speed) but doesn't drain stamina. */
export type BrakeMode = 'coast' | 'brake' | 'cut' | 'hard'

/**
 * How a player is slowing down, from what he asks for. A human who lets go eases down (coast), one
 * who pulls back plants (brake) and with sprint held digs in (hard, costs stamina); a cut is a brake;
 * easing off from a sprint to a jog is a coast. A computer player always means it: brake, cut, or hard
 * when he's sprinting and reverses.
 */
export function brakeModeFor(p: Player, dvx: number, dvz: number, sprint: boolean, human: boolean): BrakeMode {
  const s = hypot2(p.vx, p.vz)
  const d = hypot2(dvx, dvz)
  const cos = s > 0.01 && d > 0.01 ? (p.vx * dvx + p.vz * dvz) / (s * d) : 1
  if (!human) return cos < -0.3 ? (sprint ? 'hard' : 'brake') : cos > 0.7 || d < 0.1 ? 'brake' : 'cut'
  if (d < 0.1 * maxSpeed(p, false)) return 'coast'
  if (cos < -0.3) return sprint ? 'hard' : 'brake'
  return cos > 0.7 ? 'coast' : 'cut'
}

/**
 * Steer the player's velocity toward (dvx, dvz) for one tick, within his physical limits.
 * The desired vector's length is the desired speed (it is capped at what he can run). `human` picks
 * the braking from his input (brakeModeFor); computer players brake as they mean to.
 */
export function locomote(p: Player, dvx: number, dvz: number, sprint: boolean, dt: number, human = false): void {
  if (p.downT > 0 || isAirborne(p)) return
  const mode = brakeModeFor(p, dvx, dvz, sprint, human)
  const vTop = maxSpeed(p, sprint)
  let dLen = hypot2(dvx, dvz)
  if (dLen > vTop) {
    dvx *= vTop / dLen
    dvz *= vTop / dLen
    dLen = vTop
  }
  const k = accelK(p.r.acceleration)
  const brake = mode === 'hard' || mode === 'cut' ? hardBrakeAccel(p.r.acceleration) : mode === 'brake' ? brakeAccel(p.r.acceleration) : coastDecel(p.r.acceleration)
  let latA = lateralAccel(p.r.agility)
  // During a juke or spin the feet commit to the burst: the sideways velocity carries for the move.
  if (p.move === 'juke') latA *= 0.3
  if (p.move === 'spin') latA *= 0.4

  const s = hypot2(p.vx, p.vz)
  if (s < 0.35) {
    // Standing start (or nearly): push straight toward the desired velocity.
    const maxDv = Math.max(k * vTop, brake) * dt
    let ex = dvx - p.vx
    let ez = dvz - p.vz
    const e = hypot2(ex, ez)
    if (e > maxDv) {
      ex *= maxDv / e
      ez *= maxDv / e
    }
    p.vx += ex
    p.vz += ez
  } else {
    const ux = p.vx / s
    const uz = p.vz / s
    // n = u rotated +90° (to the right when facing +z is −x… sign doesn't matter, it's a basis).
    const nx = uz
    const nz = -ux
    const along = dvx * ux + dvz * uz
    const perp = dvx * nx + dvz * nz
    let s2: number
    if (along > s) {
      const gain = Math.max(0, k * (vTop - s)) * dt
      s2 = Math.min(along, s + gain)
    } else {
      s2 = Math.max(along, s - brake * dt)
      // Digging in costs legs.
      if (mode === 'hard' && s2 < s) p.stamina = Math.max(0, p.stamina - HARD_BRAKE_DRAIN * dt)
    }
    if (s2 < 0) s2 = 0
    const p2 = clamp(perp, -latA * dt, latA * dt)
    p.vx = ux * s2 + nx * p2
    p.vz = uz * s2 + nz * p2
  }
}

/** Advance position by velocity, apply gravity for airborne players, keep him on the playing surface. */
export function integrate(p: Player, dt: number, allowOut: boolean): void {
  if (p.downT > 0 && (p.slideX !== 0 || p.slideZ !== 0)) {
    // A tackle's slide: the pile covers its yards as one, easing out over about half a second.
    const f = 1 - Math.exp(-dt * 6)
    const mx = p.slideX * f
    const mz = p.slideZ * f
    p.slideX -= mx
    p.slideZ -= mz
    if (Math.abs(p.slideX) + Math.abs(p.slideZ) < 0.01) {
      p.x += p.slideX
      p.z += p.slideZ
      p.slideX = p.slideZ = 0
    }
    p.vx = dt > 0 ? mx / dt : 0
    p.vz = dt > 0 ? mz / dt : 0
    p.x += mx
    p.z += mz
    const margin = allowOut ? 6 : 4
    p.x = clamp(p.x, -margin, FIELD.WIDTH + margin)
    p.z = clamp(p.z, -margin, FIELD.LENGTH + margin)
    return
  }
  if (p.downT <= 0) p.slideX = p.slideZ = 0
  if (p.downT > 0) {
    // On the ground: slide to a stop.
    const f = Math.max(0, 1 - 6 * dt)
    p.vx *= f
    p.vz *= f
  }
  p.x += p.vx * dt
  p.z += p.vz * dt
  if (p.y > 0 || p.vy > 0) {
    p.vy -= GRAVITY * dt
    p.y += p.vy * dt
    if (p.y <= 0) {
      p.y = 0
      p.vy = 0
      land(p)
    }
  }
  // Players can run a few yards past the lines (out of bounds is a rule, not a wall), but not into the stands.
  const margin = allowOut ? 6 : 4
  p.x = clamp(p.x, -margin, FIELD.WIDTH + margin)
  p.z = clamp(p.z, -margin, FIELD.LENGTH + margin)
}

function land(p: Player): void {
  if (p.move === 'dive') {
    p.downT = 0.9
    p.vx *= 0.4
    p.vz *= 0.4
  }
  if (p.move === 'jump' || p.move === 'dive') endMove(p)
}

export function endMove(p: Player): void {
  p.move = 'none'
  p.moveT = 0
}

/** Turn the body toward a yaw at a rate that drops with speed. */
export function faceToward(p: Player, yaw: number, dt: number): void {
  const s = hypot2(p.vx, p.vz)
  const rate = 9 - Math.min(5, s * 0.5) // rad/s
  p.yaw = turnToward(p.yaw, yaw, rate * dt)
}

/** Face the direction of travel when moving, otherwise keep facing. */
export function faceVelocity(p: Player, dt: number): void {
  if (hypot2(p.vx, p.vz) > 1) faceToward(p, yawOf(p.vx, p.vz), dt)
}

// ── Moves ────────────────────────────────────────────────────────────────────────────────────────

const MOVE_TIME: Record<MoveKind, number> = {
  none: 0, juke: 0.32, spin: 0.55, stiff: 0.6, jump: 0, dive: 0, tackle: 0.35, stumble: 0.5, throw: 0.6,
}
const MOVE_COOLDOWN: Partial<Record<MoveKind, number>> = { juke: 0.55, spin: 0.9, stiff: 0.8, tackle: 0.6 }

export function canMove(p: Player): boolean {
  return p.downT <= 0 && p.move === 'none' && p.moveCd <= 0 && !isAirborne(p) && p.engaged < 0
}

/** A juke: a quick lateral burst. Better agility = bigger burst. dir −1 = left, +1 = right (of facing). */
export function startJuke(p: Player, dir: number): boolean {
  if (!canMove(p)) return false
  const s = hypot2(p.vx, p.vz)
  const yaw = s > 0.5 ? yawOf(p.vx, p.vz) : p.yaw
  // Right of facing (yaw) is yaw + π/2 in our convention (x = sin yaw, z = cos yaw) → right = (cos, −sin)
  // when looking down +z with +x to the left of the camera. We define "right" from the player's view.
  const rx = -Math.cos(yaw)
  const rz = Math.sin(yaw)
  const burst = 3.0 + (p.r.agility / 99) * 2.6
  p.vx = p.vx * 0.86 + rx * dir * burst
  p.vz = p.vz * 0.86 + rz * dir * burst
  begin(p, 'juke', dir)
  p.stamina = Math.max(0, p.stamina - 1.5)
  return true
}

/** A spin: keeps most of the speed, shifts the runner sideways, and turns arm tackles into misses. */
export function startSpin(p: Player, dir: number): boolean {
  // A spin may cut a juke short (the second tap of a double-tap arrives during the juke).
  const fromJuke = p.move === 'juke' && p.downT <= 0 && p.engaged < 0
  if (!fromJuke && !canMove(p)) return false
  const s = hypot2(p.vx, p.vz)
  if (s < 1.5) return false
  const yaw = yawOf(p.vx, p.vz)
  const rx = -Math.cos(yaw)
  const rz = Math.sin(yaw)
  const keep = 0.68 + (p.r.agility / 99) * 0.14
  const side = 1.6 + (p.r.agility / 99) * 0.8
  p.vx = p.vx * keep + rx * dir * side
  p.vz = p.vz * keep + rz * dir * side
  begin(p, 'spin', dir)
  p.stamina = Math.max(0, p.stamina - 3)
  return true
}

export function startStiffArm(p: Player): boolean {
  if (!canMove(p)) return false
  begin(p, 'stiff', 0)
  return true
}

export function startJump(p: Player): boolean {
  if (p.downT > 0 || isAirborne(p) || p.engaged >= 0) return false
  p.vy = 4.1 // ≈ 0.78 yd vertical
  p.y = 0.001
  p.move = 'jump'
  p.moveT = 0
  return true
}

/** A dive forward (catch or tackle). The player ends up on the ground. */
export function startDive(p: Player, yaw = p.yaw): boolean {
  if (p.downT > 0 || isAirborne(p) || p.engaged >= 0) return false
  const s = Math.max(hypot2(p.vx, p.vz), 3.5)
  p.vx = Math.sin(yaw) * (s + 1.6)
  p.vz = Math.cos(yaw) * (s + 1.6)
  p.vy = 2.4
  p.y = 0.001
  p.yaw = yaw
  p.move = 'dive'
  p.moveT = 0
  return true
}

function begin(p: Player, kind: MoveKind, dir: number): void {
  p.move = kind
  p.moveT = 0
  p.moveDir = dir
}

/** A body on the ground slides to a stop on the turf (about a yard from a full run, D57). */
export function groundSlide(p: Player, dt: number): void {
  const k = Math.exp(-dt * 6)
  p.vx *= k
  p.vz *= k
}

/** Tick move timers and cooldowns. */
export function tickMoves(p: Player, dt: number): void {
  if (p.moveCd > 0) p.moveCd = Math.max(0, p.moveCd - dt)
  if (p.downT > 0) {
    p.downT = Math.max(0, p.downT - dt)
  }
  if (p.shedT > 0) p.shedT = Math.max(0, p.shedT - dt)
  if ((p.stunT ?? 0) > 0) p.stunT = Math.max(0, p.stunT! - dt)
  if (p.move === 'none' || p.move === 'jump' || p.move === 'dive') {
    if (p.move !== 'none') p.moveT += dt
    return
  }
  p.moveT += dt
  if (p.moveT >= MOVE_TIME[p.move]) {
    p.moveCd = MOVE_COOLDOWN[p.move] ?? 0
    endMove(p)
  }
}

/** Visual body rotation added during a spin (0 → 2π over the move). */
export function spinAngle(p: Player): number {
  if (p.move !== 'spin') return 0
  return p.moveDir * 2 * Math.PI * Math.min(1, p.moveT / MOVE_TIME.spin)
}

/** Stamina for one tick: sprinting at speed drains, anything else slowly recovers. */
export function tickStamina(p: Player, dt: number): void {
  const s = hypot2(p.vx, p.vz)
  const hard = p.sprinting && s > topSpeed(p.r.speed) * JOG_FRACTION * 0.9
  if (hard) p.stamina = Math.max(0, p.stamina - sprintDrain(p.r.stamina) * dt)
  else p.stamina = Math.min(100, p.stamina + jogRecovery(p.r.stamina) * dt)
}

export function wrapYaw(y: number): number {
  return wrapAngle(y)
}

export { BODY }
