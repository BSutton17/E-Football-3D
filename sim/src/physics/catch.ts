// Catches are decided by PHYSICS, not by an odds table (D9).
//
// Every tick the ball's path segment is tested against every player's hands (a reach sphere around the
// shoulders, moved by jumps and dives) and body (a vertical capsule). The first player the ball
// physically reaches gets the chance. Whether his hands SECURE it depends on physical things:
//   • eyes on the ball (looking at it vs. it arriving from behind his eyes);
//   • how fast the ball arrives relative to his hands (a fastball at short range is harder);
//   • hands up and ready vs. down at his sides; fingertips at full stretch vs. hands in close;
//   • a defender's hands arriving at the same moment (contested);
//   • ball hitting the body instead of the hands (body catches are less reliable).
// A ball that isn't secured BOUNCES OFF with real velocity, and can be caught by someone else (tips,
// tipped interceptions). See docs/research/CATCHING-TACKLING-PLAYCALLING.md.
import { CREATOR_SIZE } from '../teams/custom'
import { BODY } from '../constants'
import { clamp, hypot2, segPointClosest } from '../math'
import { gauss, range, type RngState } from '../rng'
import type { Ball, Player } from '../types'

export type ContactKind = 'hands' | 'body'

export interface Contact {
  p: Player
  kind: ContactKind
  /** Fraction along this tick's ball segment where contact happens. */
  t: number
  /** How far the ball passes from the shoulder centre, as a fraction of reach (1 = fingertips). */
  stretch: number
  x: number
  y: number
  z: number
}

/** Shoulder centre and reach of a player's hands right now. */
export function handsOf(p: Player): { cx: number; cy: number; cz: number; reach: number } {
  const fx = Math.sin(p.yaw)
  const fz = Math.cos(p.yaw)
  // A created player's height (D27) moves his shoulders: each inch over the position's usual height is about 0.024 yd higher.
  const tall = p.heightIn ? (p.heightIn - (CREATOR_SIZE[p.pos]?.h ?? 74)) / 36 * 0.85 : 0
  let cy = p.y + BODY.SHOULDER + tall
  let fwd = 0.12
  if (p.move === 'dive') {
    cy = p.y + 0.55
    fwd = 0.75
  }
  if (p.downT > 0) cy = 0.3
  const ready = p.handsUp ? 1 : 0.62
  const reach = (BODY.ARM + tall * 0.4) * ready + (clamp(p.r.catching, 0, 99) / 99) * 0.1 + (p.move === 'dive' ? 0.35 : 0)
  return { cx: p.x + fx * fwd, cy, cz: p.z + fz * fwd, reach }
}

/** Who can touch the ball this tick, if anyone? Earliest contact along the segment wins. */
export function findContact(b: Ball, p0: { x: number; y: number; z: number }, players: Player[], extraReach?: (p: Player) => number): Contact | null {
  let best: Contact | null = null
  if (b.batted) return null
  for (const p of players) {
    if (!p.onField || p.downT > 0 || p.engaged >= 0) continue
    // The passer can't catch his own throw right after release; a toucher can't re-touch instantly.
    if (p.id === b.thrower && b.airT < 0.35) continue
    if (p.id === b.touchedBy && b.airT - b.touchAt < 0.22) continue
    const h = handsOf(p)
    if (extraReach) h.reach += extraReach(p)
    const c = segPointClosest(p0.x, p0.y, p0.z, b.x, b.y, b.z, h.cx, h.cy, h.cz)
    const d = Math.sqrt(c.d2)
    if (d <= h.reach && p.catchIntent !== 'none') {
      // Hands behind the body reach less (you can't catch a ball behind your back).
      const px = p0.x + (b.x - p0.x) * c.t
      const pz = p0.z + (b.z - p0.z) * c.t
      const toX = px - p.x
      const toZ = pz - p.z
      const behind = Math.sin(p.yaw) * toX + Math.cos(p.yaw) * toZ < -0.15
      if (!behind || d <= h.reach * 0.55) {
        if (!best || c.t < best.t) {
          best = { p, kind: 'hands', t: c.t, stretch: d / h.reach, x: px, y: p0.y + (b.y - p0.y) * c.t, z: pz }
        }
        continue
      }
    }
    // Body capsule: horizontal distance to the player's axis, and the ball's height within his body.
    const bc = segPointClosest(p0.x, 0, p0.z, b.x, 0, b.z, p.x, 0, p.z)
    const by = p0.y + (b.y - p0.y) * bc.t
    const top = p.y + (p.move === 'dive' ? 0.9 : 1.9)
    if (bc.d2 <= BODY.RADIUS * BODY.RADIUS && by >= p.y + 0.15 && by <= top) {
      if (!best || bc.t < best.t) {
        best = {
          p, kind: 'body', t: bc.t, stretch: 0,
          x: p0.x + (b.x - p0.x) * bc.t, y: by, z: p0.z + (b.z - p0.z) * bc.t,
        }
      }
    }
  }
  return best
}

export interface CatchFactors {
  eyes: number
  speed: number
  reach: number
  ready: number
  contest: number
  body: number
  quality: number
}

/** How good this catch chance is physically, 0..1. Exported for tests and the dev overlay. */
export function catchFactors(b: Ball, c: Contact, players: Player[]): CatchFactors {
  const p = c.p
  const cat = clamp(p.r.catching, 0, 99) / 99
  // Eyes: is the ball coming from where he's looking? (Incoming direction = −ball velocity.)
  const vb = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) || 1
  const ix = -b.vx / vb
  const iz = -b.vz / vb
  const lookDot = Math.sin(p.lookYaw) * ix + Math.cos(p.lookYaw) * iz
  const eyes = p.tracking ? (lookDot > 0.25 ? 1 : lookDot > -0.35 ? 0.85 : 0.6) : 0.4
  // Ball speed relative to the hands. Up to what his hands can absorb (16 yd/s for stone hands, 30 for
  // great hands) costs nothing; faster than that (a fastball at short range) gets harder quickly.
  const rel = Math.sqrt((b.vx - p.vx) ** 2 + (b.vy - p.vy) ** 2 + (b.vz - p.vz) ** 2)
  const absorb = 16 + cat * 14
  const speed = clamp(1 - (Math.max(0, rel - absorb) / absorb) * 1.5, 0.25, 1)
  // Fingertips at full stretch are harder than hands in close.
  const reach = c.kind === 'body' ? 1 : c.stretch < 0.75 ? 1 : 1 - (c.stretch - 0.75) * 1.4
  const ready = c.kind === 'body' ? 1 : p.handsUp ? 1 : 0.7
  // Contested: an opponent whose hands are at the ball too.
  let contest = 1
  for (const o of players) {
    if (!o.onField || o.team === p.team || o.downT > 0 || o.catchIntent === 'none') continue
    const h = handsOf(o)
    const d = Math.sqrt((h.cx - c.x) ** 2 + (h.cy - c.y) ** 2 + (h.cz - c.z) ** 2)
    // A defender playing the ball within about a yard and a half of the catch gets an arm in (rakes
    // the hands, hits the receiver as the ball arrives); right on top of it is a real fight.
    if (d < h.reach + 0.8) {
      const how = 1 - clamp((d - h.reach * 0.5) / (h.reach + 0.9), 0, 1)
      contest = Math.min(contest, 1 - how * (0.52 + 0.3 * (o.r.coverage / 99) - 0.25 * cat))
    }
  }
  const body = c.kind === 'body' ? 0.5 + cat * 0.15 : 1
  const dive = p.move === 'dive' ? 0.88 : 1
  const quality = clamp(eyes * speed * reach * ready * contest * body * dive, 0, 1)
  return { eyes, speed, reach, ready, contest, body, quality }
}

/**
 * Does he hold on? Physical quality, scaled by hands, against a small seeded wobble. A clean,
 * eyes-on, hands-ready catch (quality ≈ 1) is near-certain; a blind or contested one is a fight.
 */
export function securesCatch(q: number, catching: number, rng: RngState): boolean {
  const hands = 0.72 + (clamp(catching, 0, 99) / 99) * 0.28
  return q * hands > 0.5 + gauss(rng) * 0.09
}

/** Knock the ball away from a contact: a tip that keeps flying (and can be caught) or a swat down. */
export function deflect(b: Ball, c: Contact, swat: boolean, rng: RngState): void {
  if (swat) {
    // Batted down: driven toward the ground and away from the swatter's hands.
    const h = handsOf(c.p)
    let ax = c.x - h.cx
    let az = c.z - h.cz
    const d = hypot2(ax, az) || 1
    ax /= d
    az /= d
    b.vx = b.vx * 0.06 + ax * range(rng, 2, 4)
    b.vz = b.vz * 0.06 + az * range(rng, 2, 4)
    b.vy = -range(rng, 4, 7)
    b.batted = true
  } else {
    b.vx = b.vx * 0.28 + range(rng, -2.2, 2.2)
    b.vz = b.vz * 0.28 + range(rng, -2.2, 2.2)
    b.vy = range(rng, 1.8, 4.2)
  }
  b.x = c.x
  b.y = c.y
  b.z = c.z
  b.touchedBy = c.p.id
  b.touchAt = b.airT
  b.wobble = 1
}

/** Can the human's view see the ball? (Used to set `tracking` for a human from his camera.) */
export function looksAt(p: Player, bx: number, by: number, bz: number, coneCos = 0.5): boolean {
  const dx = bx - p.x
  const dy = by - (p.y + 1.9)
  const dz = bz - p.z
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
  const cp = Math.cos(p.lookPitch)
  const lx = Math.sin(p.lookYaw) * cp
  const ly = Math.sin(p.lookPitch)
  const lz = Math.cos(p.lookYaw) * cp
  return (dx * lx + dy * ly + dz * lz) / d >= coneCos
}

export function horizDist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return hypot2(a.x - b.x, a.z - b.z)
}

export type ContactOutcome = 'caught' | 'tipped' | 'swatted' | 'glanced' | 'bounced'

/**
 * Resolve the ball reaching a player. Mutates the ball (deflections) but not possession: on 'caught'
 * the caller hands the ball to `c.p`.
 *   caught  — secured.
 *   tipped  — tried to catch, couldn't hold it: it pops up and keeps flying (can be intercepted).
 *   swatted — a defender knocked it down.
 *   glanced — a defender got a finger on it but didn't redirect it much; it keeps going.
 *   bounced — it hit the body (or an uninterested player) and bounced off.
 */
export function resolveContact(b: Ball, c: Contact, players: Player[], rng: RngState): ContactOutcome {
  const p = c.p
  const f = catchFactors(b, c, players)
  if (c.kind === 'body' && p.catchIntent !== 'catch') {
    deflect(b, c, true, rng)
    return 'bounced'
  }
  if (p.catchIntent === 'swat') {
    // Swatting needs eyes and timing too; a defender with his back turned flails.
    const skill = 0.55 + 0.45 * (clamp(p.r.coverage, 0, 99) / 99)
    // Reaching around a receiver who has the better position (closer to the ball) rarely works cleanly.
    const rec = b.intended >= 0 ? players[b.intended] : null
    const behindHim = !!rec && rec.team !== p.team && hypot2(rec.x - c.x, rec.z - c.z) + 0.3 < hypot2(p.x - c.x, p.z - c.z)
    const inLane = !rec || rec.team === p.team || hypot2(p.x - c.x, p.z - c.z) + 0.3 < hypot2(rec.x - c.x, rec.z - c.z)
    const q = (p.tracking ? 1 : 0.45) * (c.stretch < 0.8 ? 1 : 0.7) * skill * (behindHim ? 0.6 : 1)
    // In the lane (in front of him) a swat is routine; side by side or trailing it's a coin flip.
    if (q > (inLane ? 0.45 : 0.57) + gauss(rng) * 0.16) {
      deflect(b, c, true, rng)
      return 'swatted'
    }
    // A glance: a small change of direction and speed.
    b.vx += range(rng, -1, 1)
    b.vy += range(rng, -0.6, 0.8)
    b.vx *= 0.92
    b.vz *= 0.92
    b.touchedBy = p.id
    b.touchAt = b.airT
    return 'glanced'
  }
  if (securesCatch(f.quality, p.r.catching, rng)) return 'caught'
  // A juggle can go on once or twice; after that the ball ends up on the ground.
  b.tips++
  deflect(b, c, b.tips >= 3, rng)
  return 'tipped'
}
