// Pre-snap motion (D96, the user: "Add plays with pre snap motions, indicated by a blue arrow. Tapping
// hike starts the motion and the ball is hiked automatically at the right time, like in Madden.").
//
// One man moves before the snap along his play's path. The hike (the human QB's, or the computer's
// snap count) starts it; the ball is snapped on its own when he reaches the end: at a jog for a regular
// motion, still flying for a jet. A second hike snaps it early. NFL rule: one man in motion, moving across
// or backward, never toward the line (the paths are written that way).
import { maxSpeed } from '../physics/locomotion'
import type { GameState, Player } from '../types'

export const MOTION = {
  /** Speeds, yd/s: a jog across, a jet at (nearly) full speed. */
  jog: 4.6,
  jet: 7.6,
  /** How close to a turn in the path counts as there (yd). */
  turn: 0.6,
  /** At the end: a jog is snapped as he settles in; a jet as he flies past his spot. */
  arriveJog: 0.45,
  arriveJet: 1.1,
  /** If something blocks him, the ball is snapped anyway after this long (s). */
  maxT: 7,
}

/** The man in motion, while his motion is running (null before the hike and after the snap). */
export function moverOf(s: GameState): Player | null {
  const mo = s.play?.motion
  if (!mo || mo.t < 0 || s.phase !== 'presnap') return null
  return s.players[mo.id] ?? null
}

export function startMotion(s: GameState): void {
  const mo = s.play?.motion
  if (!mo || mo.t >= 0) return
  const p = s.players[mo.id]
  mo.t = 0
  mo.leg = 0
  mo.x0 = p?.x ?? mo.pts[0].x
}

/** The mover's desired velocity this tick (and moves his leg along the path). */
export function motionVelocity(s: GameState, p: Player): { vx: number; vz: number; sprint: boolean } {
  const mo = s.play!.motion!
  const last = mo.pts.length - 1
  let tgt = mo.pts[mo.leg]
  while (mo.leg < last && Math.hypot(tgt.x - p.x, tgt.z - p.z) < MOTION.turn) tgt = mo.pts[++mo.leg]
  const dx = tgt.x - p.x
  const dz = tgt.z - p.z
  const d = Math.hypot(dx, dz) || 1
  const top = Math.min(mo.jet ? MOTION.jet : MOTION.jog, maxSpeed(p, mo.jet))
  // A jog settles into the last spot; a jet keeps flying through it.
  const v = mo.leg === last && !mo.jet ? Math.min(top, d * 3) : top
  return { vx: (dx / d) * v, vz: (dz / d) * v, sprint: mo.jet }
}

/** Time for the snap: he's at the end of his motion (or it's taken too long). */
export function motionDone(s: GameState): boolean {
  const mo = s.play?.motion
  if (!mo || mo.t < 0) return false
  if (mo.t >= MOTION.maxT) return true
  const p = s.players[mo.id]
  if (!p || !p.onField) return true
  const end = mo.pts[mo.pts.length - 1]
  return mo.leg === mo.pts.length - 1 && Math.hypot(end.x - p.x, end.z - p.z) < (mo.jet ? MOTION.arriveJet : MOTION.arriveJog)
}
