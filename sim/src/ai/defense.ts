// Defensive computer players: rush with contain, blitz, man coverage with a reaction lag, zone drops
// with landmarks and threat reads, the QB spy, breaking on a thrown ball, and pursuit.
//
// Everything here reacts to what a defender can SEE (the offense's alignment, movement, the ball), never
// to the play call (E-Football-Two lesson 1). Reaction delay comes from awareness.
import { hashGauss } from '../rng'
import { FIELD } from '../constants'
import { clamp, hypot2 } from '../math'
import { predictArrival } from '../physics/ball'
import { canMove, startDive } from '../physics/locomotion'
import { topSpeed } from '../ratings'
import type { GameState, Player } from '../types'
import { carrierOf, interceptPoint, isEligible, leadQuality, reactionTime, sinceSnap, stand, steerTo } from './common'

/** Zone half-widths (how far from the landmark a defender will widen for a threat). */
function zoneWidth(kind: string): number {
  if (kind.startsWith('deepHalf')) return 13
  if (kind.startsWith('deepThird')) return 9
  if (kind === 'deepMiddle' || kind === 'tampaMiddle') return 9
  if (kind.startsWith('quarter')) return 7
  if (kind.startsWith('flat')) return 7
  if (kind.startsWith('curlFlat')) return 7
  return 5.5
}

function isDeep(kind: string): boolean {
  return kind.startsWith('deep') || kind.startsWith('quarter') || kind === 'tampaMiddle'
}

/**
 * Has this defender seen that it's a run (or that the ball is in someone's hands past the QB)?
 * Observable triggers only: a handoff, the QB carrying it over the line, a completed catch, an
 * interception. Each defender notices after his own reaction time.
 */
function sawBallCarrier(s: GameState, d: Player): boolean {
  const c = carrierOf(s)
  const play = s.play!
  if (!c) return false
  const qbCarry = c.ai.tag === 'QB' && (c.z - play.losZ) * play.dir < 0.5 && !(c.ai.role === 'runner')
  if (qbCarry) {
    d.ai.react = 0
    return false
  }
  // Notice, then react.
  if (d.ai.react <= 0) d.ai.react = s.time + reactionTime(d.r.awareness) * (d.pos === 'CB' || d.pos === 'S' ? 1.4 : 1)
  return s.time >= d.ai.react
}

export function thinkDefender(s: GameState, d: Player): void {
  const play = s.play!
  const ball = s.ball
  const dir = play.dir
  d.handsUp = false
  d.catchIntent = 'none'
  d.tracking = false

  if (ball.state === 'air' && !ball.batted && ball.forwardPass) return playBallInAir(s, d)
  const c = carrierOf(s)
  if (c && c.team !== d.team && sawBallCarrier(s, d)) return pursue(s, d, c)
  if (c && c.team === d.team) return blockForInt(s, d, c)

  const qb = s.players.find((p) => p.onField && p.team !== d.team && p.ai.tag === 'QB')
  if (qb && c === qb && sawScramble(s, d, qb) && reactToScramble(s, d, qb)) return
  switch (d.ai.role) {
    case 'rush':
    case 'blitz':
      return rush(s, d, qb ?? c)
    case 'man':
      return man(s, d)
    case 'zone':
      return zone(s, d, qb)
    case 'spy':
      if (qb) {
        // Mirror the QB from 5 yd; attack if he takes off.
        const run = hypot2(qb.vx, qb.vz) > 3.5 && sinceSnap(s) > 1.2
        if (run || (qb.z - play.losZ) * dir > -1) return pursue(s, d, qb)
        return steerTo(d, qb.x, play.losZ + dir * 4.5, false, 6)
      }
      return stand(d)
    default:
      return stand(d)
  }
}

/**
 * The QB has left the pocket with the ball (D72): outside the tackle box, or stepping up hard toward
 * the line. Each defender sees it after his own reaction time (eyes on the QB see it sooner).
 */
/** Half the width of the tackle box (yd from the ball's spot): outside it a QB has left the pocket. */
export const TACKLE_BOX_HALF = 5.2

export function scrambling(s: GameState, qb: Player): boolean {
  const play = s.play!
  if (play.passThrown || play.handedOff || sinceSnap(s) < 0.8) return false
  const outside = Math.abs(qb.x - s.sit.ballX) > TACKLE_BOX_HALF
  const depth = (qb.z - play.losZ) * play.dir
  const up = depth > -3 && qb.vz * play.dir > 3
  return (outside && hypot2(qb.vx, qb.vz) > 2.5) || up
}

function sawScramble(s: GameState, d: Player, qb: Player): boolean {
  if (!scrambling(s, qb)) {
    d.ai.scrT = 0
    return false
  }
  const eyes = d.ai.role === 'zone' || d.ai.role === 'spy' || d.ai.role === 'rush' || d.ai.role === 'blitz' ? 1 : 1.5
  if (d.ai.scrT <= 0) d.ai.scrT = s.time + reactionTime(d.r.awareness) * eyes
  return s.time >= d.ai.scrT
}

/**
 * What a defender does about a scramble. Returns false to carry on with his normal job.
 * - Rushers already chase the QB (with contain).
 * - Underneath zones squeeze toward his side and come up; anyone close attacks him as he nears the line.
 * - Deep zones drift toward his side but stay deep (a scramble drill throw is coming).
 * - Man defenders stay on their man (receivers keep working in a scramble drill) until the QB is about
 *   to cross the line, or is coming straight at them.
 */
function reactToScramble(s: GameState, d: Player, qb: Player): boolean {
  const play = s.play!
  const dir = play.dir
  if (d.ai.role === 'rush' || d.ai.role === 'blitz' || d.ai.role === 'spy') return false
  const qbDepth = (qb.z - play.losZ) * dir // < 0: still behind the line
  const dist = hypot2(qb.x - d.x, qb.z - d.z)
  const myDepth = (d.z - play.losZ) * dir
  // Near the line (or past it) and I'm the man close enough to get him: go.
  // (They have to respect the pass until he's at the line.)
  const coming = qbDepth > -0.5 && qb.vz * dir > 1.5
  if ((coming && dist < 10 && myDepth < 8) || (dist < 3.5 && myDepth < 6)) {
    pursue(s, d, qb)
    return true
  }
  if (d.ai.role === 'zone') {
    const deep = isDeep(d.ai.zoneKind)
    if (deep) {
      // Over the top, shaded toward his side of the field.
      const ax = d.ai.zoneX + clamp(qb.x - d.ai.zoneX, -8, 8) * 0.35
      steerTo(d, clamp(ax, 1, FIELD.WIDTH - 1), Math.max(d.z * dir, d.ai.zoneZ * dir) * dir, true, 8)
    } else {
      // Squeeze toward his side and hold at 4–8 yd, between him and the receivers there (not up on
      // the line yet: a throw can still come).
      const ax = d.ai.zoneX + clamp(qb.x - d.ai.zoneX, -10, 10) * 0.4
      const az = play.losZ + dir * clamp(myDepth, 4, 8)
      steerTo(d, clamp(ax, 1, FIELD.WIDTH - 1), az, true, 8)
    }
    d.lookYaw = Math.atan2(qb.x - d.x, qb.z - d.z)
    return true
  }
  return false
}

/** Chase the ball carrier with an intercept angle (better awareness = better angle). */
export function pursue(s: GameState, d: Player, c: Player): void {
  const lead = leadQuality(d.r.awareness)
  const p = interceptPoint(d, c, lead)
  // Keep leverage near the sideline: don't let him turn the corner (aim slightly inside him).
  const dist = hypot2(c.x - d.x, c.z - d.z)
  const close = dist < 3
  steerTo(d, close ? c.x + c.vx * 0.15 : p.x, close ? c.z + c.vz * 0.15 : p.z, true, 12)
  // Close but not gaining (running stride for stride): lay out for him.
  if (dist < 2.0 && dist > 1.1 && canMove(d)) {
    const ux = (c.x - d.x) / dist
    const uz = (c.z - d.z) / dist
    const closing = (d.vx - c.vx) * ux + (d.vz - c.vz) * uz
    if (closing < 1.2) startDive(d, Math.atan2(c.x + c.vx * 0.2 - d.x, c.z + c.vz * 0.2 - d.z))
  }
}

function rush(s: GameState, d: Player, qb: Player | null | undefined): void {
  const play = s.play!
  if (!qb) return stand(d)
  const t = sinceSnap(s)
  if (t < 0) return stand(d)
  // Edge rushers keep contain: stay outside the QB until they're level with him.
  const edge = d.ai.tag === 'DE_L' || d.ai.tag === 'DE_R' || d.ai.tag === 'OLB_L' || d.ai.tag === 'OLB_R'
  let ax = qb.x
  const depth = (d.z - qb.z) * play.dir // >0: still in front of the QB
  if (edge && depth > 1.2) {
    const side = d.ai.tag === 'DE_L' || d.ai.tag === 'OLB_L' ? -1 : 1
    ax = qb.x + side * clamp(depth * 0.5, 0.8, 3)
  }
  // Blitzers pick the gap they lined up over until they're past the line.
  if (d.ai.role === 'blitz' && (d.z - play.losZ) * play.dir > 0.5) ax = d.x * 0.6 + qb.x * 0.4
  steerTo(d, ax, qb.z, true, 10)
}

/** Update a defender's delayed view of his key (reaction lag). */
function look(s: GameState, d: Player, r: Player): void {
  if (s.time >= d.ai.t) {
    d.ai.t = s.time + reactionTime(d.r.awareness) * 0.55
    d.ai.memX = r.x
    d.ai.memZ = r.z
    d.ai.memVx = r.vx
    d.ai.memVz = r.vz
  }
}

function man(s: GameState, d: Player): void {
  const play = s.play!
  const r = d.ai.target >= 0 ? s.players[d.ai.target] : null
  if (!r || !r.onField) return stand(d)
  const t = sinceSnap(s)
  if (t < 0) return stand(d)
  // If my man stays in to block, I help: rush (a "green dog" / hug).
  if (t > 0.9 && (r.ai.role === 'passPro' || r.ai.role === 'runBlock') && hypot2(r.vx, r.vz) < 2) {
    d.ai.role = 'blitz'
    d.ai.label = 'Green dog: rush'
    return
  }
  look(s, d, r)
  const age = Math.max(0, s.time - (d.ai.t - reactionTime(d.r.awareness) * 0.55))
  const lead = 0.25
  const px = d.ai.memX + d.ai.memVx * (age + lead)
  const pz = d.ai.memZ + d.ai.memVz * (age + lead)
  // Cushion: off coverage keeps ~2.5 yd over the top early, closing as the route develops; press is tight.
  const press = (d.z - play.losZ) * play.dir < 2 && t < 0.4
  const deepOfMan = Math.max(0, (d.z - r.z) * play.dir)
  const cushion = press ? 0.6 : clamp(2.6 - t * 0.6, 0.9, 2.6)
  const inside = Math.sign(s.sit.ballX - r.x) * 0.5
  void deepOfMan
  steerTo(d, px + inside, pz + play.dir * cushion, true, 14)
  // Face the man (eyes on him), backpedal early.
  d.lookYaw = Math.atan2(r.x - d.x, r.z - d.z)
}

function zone(s: GameState, d: Player, qb: Player | undefined): void {
  const play = s.play!
  const dir = play.dir
  const t = sinceSnap(s)
  if (t < 0) return stand(d)
  const kind = d.ai.zoneKind
  const deep = isDeep(kind)
  const w = zoneWidth(kind)
  // Play action: second-level defenders bite on a run fake they can see (QB and back meeting).
  if (!deep && t < 0.7 && d.pos === 'LB') {
    const back = s.players.find((p) => p.onField && p.team !== d.team && (p.ai.role === 'runner' || (p.pos === 'RB' && hypot2(p.vx, p.vz) > 3 && (p.z - play.losZ) * dir < 0)))
    if (back && qb && hypot2(back.x - qb.x, back.z - qb.z) < 2.2) {
      // Flow with the back's first step (which is what a counter step exploits).
      return steerTo(d, d.x + clamp(back.vx, -5, 5) * 0.5, play.losZ + dir * 2.5, true)
    }
  }
  let ax = d.ai.zoneX
  let az = d.ai.zoneZ
  // Threat: the most dangerous receiver in or entering my area.
  let threat: Player | null = null
  let bestScore = -Infinity
  for (const r of s.players) {
    if (!r.onField || r.team === d.team || !isEligible(r)) continue
    if (r.ai.role !== 'route' && r.ai.role !== 'screenTarget') continue
    const lateral = Math.abs(r.x - d.ai.zoneX)
    if (lateral > w + 2) continue
    const rDepth = (r.z - play.losZ) * dir
    const zDepth = (d.ai.zoneZ - play.losZ) * dir
    if (deep && rDepth < zDepth - 8) continue
    // Hook and curl defenders "carry" a seam: a receiver running vertically through their area stays
    // their problem until he's well past them (Cover 3 match rules, SCHEMES.md).
    const vertical = (r.vz * dir) > 4.5 && Math.abs(r.vx) < 3
    const carryRange = !deep && vertical && lateral < w ? 14 : 7
    if (!deep && (rDepth > zDepth + carryRange || rDepth < -1)) continue
    const score = deep ? rDepth - lateral * 0.3 : -hypot2(r.x - d.ai.zoneX, r.z - d.ai.zoneZ)
    if (score > bestScore) {
      bestScore = score
      threat = r
    }
  }
  if (threat) {
    look(s, d, threat)
    const rx = d.ai.memX + d.ai.memVx * 0.4
    const rz = d.ai.memZ + d.ai.memVz * 0.4
    if (deep) {
      // Stay over the top: deeper than where the deepest threat will be in a second, by a cushion
      // ("nobody gets deeper than me"), and work toward him laterally.
      const vDeep = Math.max(0, d.ai.memVz * dir)
      const depthNeed = (rz - play.losZ) * dir + vDeep * 0.6 + 3
      az = play.losZ + dir * Math.max((d.ai.zoneZ - play.losZ) * dir, depthNeed)
      ax = clamp(rx, d.ai.zoneX - w, d.ai.zoneX + w)
    } else if ((rz - d.ai.zoneZ) * dir > 2 && d.ai.memVz * dir > 4.5) {
      // Carry the seam: run with him from underneath and inside, so the throw has to go over me.
      const qx = qb ? qb.x : s.sit.ballX
      ax = rx + Math.sign(qx - rx) * 0.8
      az = rz - dir * 1.2
    } else {
      // Wall him off: sit between him and the QB, within reach of my landmark.
      const qx = qb ? qb.x : s.sit.ballX
      const qz = qb ? qb.z : play.losZ
      const tx = rx + (qx - rx) * 0.18
      const tz = rz + (qz - rz) * 0.18
      // A zone defender keeps his area: he leans toward the threat (60%), he doesn't become his shadow.
      const lean = 0.6
      ax = clamp(d.ai.zoneX + (tx - d.ai.zoneX) * lean, d.ai.zoneX - w, d.ai.zoneX + w)
      const lz = d.ai.zoneZ + (tz - d.ai.zoneZ) * lean
      az = clamp(lz, Math.min(d.ai.zoneZ - 4, d.ai.zoneZ + 4 * dir), Math.max(d.ai.zoneZ - 4, d.ai.zoneZ + 4 * dir))
      // Underneath defenders don't drop past their landmark + 4.
    }
  }
  ax = clamp(ax, 1, FIELD.WIDTH - 1)
  steerTo(d, ax, az, true, 8)
  if (qb) d.lookYaw = Math.atan2(qb.x - d.x, qb.z - d.z)
}

/** The ball is in the air: break on it if I can get there, otherwise rally to where it's coming down. */
function playBallInAir(s: GameState, d: Player): void {
  const ball = s.ball
  const low = predictArrival(ball)
  if (!low) return stand(d)
  // Aim where hands can first get to it (about head-high on the way down): a receiver in front
  // catches it there, so a defender aiming at the waist-high spot would always be a yard long.
  const high = ball.vy < 0 || ball.y > 2 ? predictArrival(ball, 2.1) : null
  const arr = high && hypot2(high.x - d.x, high.z - d.z) / Math.max(3, topSpeed(d.r.speed)) < high.t + 0.2 ? high : low
  // Read the throw after a reaction delay (eyes on the QB see it sooner than eyes on a receiver).
  const react = reactionTime(d.r.awareness) * (d.ai.role === 'zone' ? 0.8 : 1.1)
  if (ball.airT < react) {
    // Still reacting: keep doing what I was doing (coast).
    d.ai.dvx = d.vx
    d.ai.dvz = d.vz
    d.ai.sprint = true
    return
  }
  d.tracking = true
  d.lookYaw = Math.atan2(ball.x - d.x, ball.z - d.z)
  const dist = hypot2(arr.x - d.x, arr.z - d.z)
  const tGet = Math.max(0, dist - 0.8) / Math.max(3, topSpeed(d.r.speed))
  if (tGet < arr.t + 0.12) {
    // I can get there: play the ball. Ball hawks (good hands, in front) try to catch it; otherwise swat.
    const intended = ball.intended >= 0 ? s.players[ball.intended] : null
    const dMe = hypot2(arr.x - d.x, arr.z - d.z)
    const dHim = intended ? hypot2(arr.x - intended.x, arr.z - intended.z) : 99
    const ahead = dMe < dHim - 0.4
    // Level with him: a ball hawk (good hands) sometimes goes for the pick instead of the swat (D30).
    const hawk = dMe < dHim + 0.4 && d.r.catching >= 65 && hashGauss(s.play!.noise, d.id, 31) > 1.0
    // A tipped ball is anybody's: everyone tries to catch it.
    const tipped = ball.touchedBy >= 0 && s.players[ball.touchedBy].team !== d.team
    d.catchIntent = tipped || (ahead && d.r.catching >= 40 && tGet < arr.t - 0.05) || hawk ? 'catch' : 'swat'
    d.handsUp = arr.t < 0.5 || dist < 1.5
    return steerTo(d, arr.x, arr.z, true, 10)
  }
  // Rally to the catch point to make the tackle.
  steerTo(d, arr.x, arr.z, true, 6)
}

/** After an interception, the defense becomes the blockers. */
function blockForInt(s: GameState, d: Player, carrier: Player): void {
  let best: Player | null = null
  let bestD = Infinity
  for (const o of s.players) {
    if (!o.onField || o.team === d.team || o.downT > 0) continue
    const dd = hypot2(o.x - carrier.x, o.z - carrier.z)
    if (dd < bestD) {
      bestD = dd
      best = o
    }
  }
  if (!best) return stand(d)
  steerTo(d, (best.x + carrier.x) / 2, (best.z + carrier.z) / 2, true)
}
