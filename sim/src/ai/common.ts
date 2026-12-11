// Helpers shared by the computer players' brains.
import { FIELD } from '../constants'
import { hypot2 } from '../math'
import { maxSpeed } from '../physics/locomotion'
import { topSpeed } from '../ratings'
import type { GameState, Player } from '../types'

/** Desired velocity toward a point, slowing to arrive. */
export function steerTo(p: Player, x: number, z: number, sprint = true, arrive = 3.2): void {
  const dx = x - p.x
  const dz = z - p.z
  const d = hypot2(dx, dz)
  const v = maxSpeed(p, sprint)
  if (d < 0.08) {
    p.ai.dvx = 0
    p.ai.dvz = 0
    p.ai.sprint = false
    return
  }
  const sp = Math.min(v, d * arrive)
  p.ai.dvx = (dx / d) * sp
  p.ai.dvz = (dz / d) * sp
  p.ai.sprint = sprint && sp > v * 0.75
}

export function stand(p: Player): void {
  p.ai.dvx = 0
  p.ai.dvz = 0
  p.ai.sprint = false
}

export function carrierOf(s: GameState): Player | null {
  return s.ball.state === 'held' && s.ball.carrier >= 0 ? s.players[s.ball.carrier] : null
}

export function onField(s: GameState): Player[] {
  return s.players.filter((p) => p.onField)
}

export function sinceSnap(s: GameState): number {
  return s.play && s.play.snapT >= 0 ? s.time - s.play.snapT : -1
}

/** Seconds for player p to reach (x,z) at full speed, ignoring turning. */
export function timeTo(p: Player, x: number, z: number): number {
  return hypot2(x - p.x, z - p.z) / Math.max(1, topSpeed(p.r.speed))
}

/** Intercept point for chasing a moving target, with a lead quality in 0..1 (awareness). */
export function interceptPoint(chaser: Player, t: Player, lead: number): { x: number; z: number } {
  const sp = Math.max(1, topSpeed(chaser.r.speed))
  let px = t.x
  let pz = t.z
  for (let i = 0; i < 4; i++) {
    const tt = hypot2(px - chaser.x, pz - chaser.z) / sp
    px = t.x + t.vx * tt * lead
    pz = t.z + t.vz * tt * lead
  }
  return { x: Math.max(-1, Math.min(FIELD.WIDTH + 1, px)), z: pz }
}

/** Awareness → reaction delay (s) and pursuit lead quality. Ported from E-Football-Two ratings.js. */
export function reactionTime(awareness: number): number {
  return 0.5 - (Math.max(0, Math.min(99, awareness)) / 99) * 0.4
}
export function leadQuality(awareness: number): number {
  return 0.45 + (Math.max(0, Math.min(99, awareness)) / 99) * 0.55
}

export function isEligible(p: Player): boolean {
  return p.pos === 'WR' || p.pos === 'TE' || p.pos === 'RB' || p.pos === 'FB'
}

/** Is a defender actively able to make a play (not down, not locked in a block)? */
export function free(p: Player): boolean {
  return p.onField && p.downT <= 0 && p.engaged < 0
}
