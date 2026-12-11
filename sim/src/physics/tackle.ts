// Tackling. Contact within reach becomes a tackle attempt. Whether the carrier breaks it is decided by
// physical things: momentum (mass × closing speed), the angle (square vs. from the side vs. an arm
// tackle from behind), the tackler's `tackling` rating, the carrier's `runPower`/`strength`, and the
// carrier's active move (a spin turns arm tackles into misses; a stiff arm beats tacklers on that side;
// a juke can make the tackler lunge at air).
//
// E-Football-Two's hard-won lesson: break chances must FALL with each extra tackler
// ([0.28, 0.14, 0.06]), or every pile looks like a highlight reel and tackling feels like a coin flip.
import { BODY } from '../constants'
import { clamp, hypot2 } from '../math'
import { random, type RngState } from '../rng'
import type { Player } from '../types'

export const BREAK_BASE = [0.16, 0.08, 0.035] as const

export interface TackleCtx {
  /** How many other defenders have already got a hand on the carrier this play-moment. */
  priorTacklers: number
  diving: boolean
}

export interface TackleResult {
  broken: boolean
  pBreak: number
  /** Physical "hit" size, for camera shake / sound. */
  impact: number
  angle: 'square' | 'side' | 'behind'
}

/** Within tackle reach (centre to centre), allowing a longer reach for a dive. */
export function inTackleRange(d: Player, c: Player, diving: boolean): boolean {
  const reach = diving || d.move === 'dive' ? BODY.DIVE_REACH : BODY.TACKLE_REACH
  if (Math.abs(d.y - c.y) > 1.2) return false
  return hypot2(c.x - d.x, c.z - d.z) <= reach
}

/** The physics-weighted chance this tackle is broken (exported for tests). */
export function breakChance(d: Player, c: Player, ctx: TackleCtx): { p: number; impact: number; angle: TackleResult['angle'] } {
  const dx = c.x - d.x
  const dz = c.z - d.z
  const dist = hypot2(dx, dz) || 1
  const ux = dx / dist
  const uz = dz / dist
  // Closing speed along the line between them (positive = tackler moving into the carrier).
  const closing = (d.vx - c.vx) * ux + (d.vz - c.vz) * uz
  // Angle: where is the tackler relative to the carrier's direction of travel?
  const cs = hypot2(c.vx, c.vz)
  let along = 0
  if (cs > 0.5) along = -((c.vx / cs) * ux + (c.vz / cs) * uz) // +1 = tackler in front of the carrier
  const angle: TackleResult['angle'] = along > 0.45 ? 'square' : along > -0.35 ? 'side' : 'behind'
  let angleQ = angle === 'square' ? 1 : angle === 'side' ? 0.92 : 0.85
  if (ctx.diving) angleQ *= 0.8

  // Carrier moves.
  let resistMul = 1
  if (c.move === 'spin' && angle !== 'square') angleQ *= 0.55
  if (c.move === 'juke' && c.moveT < 0.22) angleQ *= 0.6
  if (c.move === 'stiff' && angle !== 'behind') resistMul *= 1.35 + (c.r.strength / 99) * 0.25

  // Tackler vs. carrier: size (sqrt of mass, so a 300-lb man isn't 'twice' a 150-lb one), skill, and
  // speed into the contact. Ratio > 1 means the carrier is winning the collision.
  const hit = Math.sqrt(d.mass / 220) * (0.5 + 0.5 * (d.r.tackling / 99)) * angleQ * (1 + 0.06 * Math.max(0, closing))
  const power = Math.max(c.r.runPower, c.r.strength * 0.85)
  const resist = Math.sqrt(c.mass / 220) * (0.5 + 0.5 * (power / 99)) * resistMul * (1 + 0.03 * cs)
  const base = BREAK_BASE[Math.min(ctx.priorTacklers, BREAK_BASE.length - 1)]
  const ratio = clamp(resist / hit, 0.25, 4)
  const p = clamp(base * Math.pow(ratio, 1.2), 0.015, 0.75)
  const impact = (d.mass / 250) * Math.max(0, closing)
  return { p, impact, angle }
}

/** Resolve a tackle attempt with the seeded RNG. Does not move players; the caller applies results. */
export function resolveTackle(d: Player, c: Player, ctx: TackleCtx, rng: RngState): TackleResult {
  const { p, impact, angle } = breakChance(d, c, ctx)
  return { broken: random(rng) < p, pBreak: p, impact, angle }
}
