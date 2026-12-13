// Offensive computer players (other than the QB and the ball carrier): routes, pass protection, run
// blocking (zone steps, pullers, lead blocks), stalk blocks, the screen release, and the back's path to
// the handoff. Ported in spirit from E-Football-Two systems/movement.js (getPassBlockTarget,
// assignRunBlockers, getRunBlockTarget, getStalkBlockTarget).
import { FIELD } from '../constants'
import { clamp, hypot2 } from '../math'
import { maxSpeed, startDive, startJump } from '../physics/locomotion'
import { ballAt, predictArrival } from '../physics/ball'
import { cutRetention } from './routeRunning'
import type { GameState, Player } from '../types'
import { carrierOf, free, sinceSnap, stand, steerTo } from './common'
import { PLAY_BY_ID } from '../plays/playbook'
import { FORMATIONS } from '../plays/formations'

/** Defenders who are coming after the QB (crossed or crossing the line). */
function rushers(s: GameState, team: number): Player[] {
  const play = s.play!
  return s.players.filter((d) => d.onField && d.team !== team && d.downT <= 0 && (d.ai.role === 'rush' || d.ai.role === 'blitz' || (d.z - play.losZ) * play.dir < 2.5))
}

/**
 * The protection call, made for the whole line at once (every 0.3 s): rushers are matched to blockers by
 * lateral position, the most dangerous (closest to the QB) first, so the tackle takes the end and the
 * guard takes the tackle. Spare blockers double the nearest rusher. Backs and tight ends only take a
 * rusher nobody else can.
 */
function assignProtection(s: GameState, team: number, qb: Player): void {
  const blockers = s.players.filter((p) => p.onField && p.team === team && p.ai.role === 'passPro' && p.downT <= 0)
  const rs = rushers(s, team).sort((a, b) => hypot2(a.x - qb.x, a.z - qb.z) - hypot2(b.x - qb.x, b.z - qb.z))
  const free = new Set(blockers.map((b) => b.id))
  const cost = (b: Player, r: Player) => Math.abs(b.x - r.x) + 0.4 * Math.abs(b.z - r.z) + (b.ai.tag.startsWith('OL') ? 0 : 2.5) + (b.engaged === r.id ? -3 : 0)
  for (const r of rs) {
    let best: Player | null = null
    let bc = 7.5
    for (const b of blockers) {
      if (!free.has(b.id)) continue
      const c = cost(b, r)
      if (c < bc) {
        bc = c
        best = b
      }
    }
    if (best) {
      best.ai.target = r.id
      free.delete(best.id)
    }
  }
  // Spares: help on the closest rusher to them (a double team), or hold the pocket.
  for (const b of blockers) {
    if (!free.has(b.id)) continue
    let best = -1
    let bd = 4
    for (const r of rs) {
      const d = Math.abs(r.x - b.x)
      if (d < bd) {
        bd = d
        best = r.id
      }
    }
    b.ai.target = best
  }
  for (const b of blockers) b.ai.t = 0.3
}

/** Pass protection: take the assigned rusher and stay between him and the QB. */
export function thinkPassPro(s: GameState, p: Player): void {
  const play = s.play!
  const qb = s.players.find((q) => q.onField && q.team === p.team && q.ai.tag === 'QB')
  if (!qb) return stand(p)
  if (p.engaged >= 0) return
  p.ai.t -= 1 / 60
  if (p.ai.t <= 0 || (p.ai.target >= 0 && (!s.players[p.ai.target].onField || s.players[p.ai.target].downT > 0))) assignProtection(s, p.team, qb)
  const t = p.ai.target >= 0 ? s.players[p.ai.target] : null
  if (!t) {
    // Nobody to block: hold the pocket's shape.
    steerTo(p, p.x, play.losZ - play.dir * 1.6, false)
    return
  }
  // Set point: on the line from the QB to the rusher, ~1 yd in front of the rusher.
  const dx = t.x - qb.x
  const dz = t.z - qb.z
  const d = hypot2(dx, dz) || 1
  const k = Math.max(1.6, d - 1.0) / d
  steerTo(p, qb.x + dx * k, qb.z + dz * k, false, 5)
  // Pass pro shouldn't drift downfield (ineligible man downfield).
  if ((p.z - play.losZ) * play.dir > 0.5) p.ai.dvz = -play.dir * 2
}

/**
 * The run-blocking call for everyone at once, in the order a real line makes it (D30):
 *   1. Linemen take the defensive front (anyone within 2.2 yards of the line in the box), with the
 *      closest blocker/defender pairs matched first, so nobody walks past the man in front of him.
 *   2. Whoever is left (uncovered linemen, the pullers and the lead back) climbs to the linebackers
 *      nearest the hole, or picks up a front man nobody got.
 *   3. Receivers take the nearest defensive backs.
 * One defender is usually left over, normally the backside end: the back runs away from him.
 */
function assignRunBlocks(s: GameState, team: number, holeX: number): void {
  const play = s.play!
  const blockers = s.players.filter((p) => p.onField && p.team === team && p.ai.role === 'runBlock' && p.downT <= 0)
  const defs = s.players.filter((d) => d.onField && d.team !== team && d.downT <= 0)
  const free = new Set(blockers.map((b) => b.id))
  const taken = new Set<number>()
  const isLine = (b: Player) => b.ai.tag.startsWith('OL') || b.pos === 'TE'
  const isWide = (b: Player) => !isLine(b) && b.ai.flag !== 2
  const depthOf = (d: Player) => (d.z - play.losZ) * play.dir
  const sticky = (b: Player, d: Player) => (b.engaged === d.id ? -4 : b.ai.target === d.id ? -2.5 : 0)
  /** Match blockers to defenders cheapest pair first (cost Infinity = not allowed). */
  const match = (bs: Player[], ds: Player[], cost: (b: Player, d: Player) => number) => {
    const pairs: { b: Player; d: Player; c: number }[] = []
    for (const b of bs) for (const d of ds) {
      const c = cost(b, d)
      if (Number.isFinite(c)) pairs.push({ b, d, c: c + sticky(b, d) })
    }
    pairs.sort((x, y) => x.c - y.c)
    for (const { b, d } of pairs) {
      if (!free.has(b.id) || taken.has(d.id)) continue
      b.ai.target = d.id
      free.delete(b.id)
      taken.add(d.id)
    }
  }
  const box = (d: Player) => Math.abs(d.x - s.sit.ballX) < 10 || Math.abs(d.x - holeX) < 6
  // A pressed corner near the box isn't part of the front: he's on a receiver.
  const front = defs.filter((d) => depthOf(d) < 2.2 && box(d) && d.pos !== 'CB')
  const second = defs.filter((d) => !front.includes(d) && depthOf(d) < 9 && box(d))
  // 1. The front, by the linemen who aren't pulling.
  match(blockers.filter((b) => isLine(b) && b.ai.flag === 0), front, (b, d) => {
    const dx = Math.abs(d.x - b.x)
    return dx > 6 ? Infinity : dx
  })
  // 2. The second level (and any front man still free), by everyone else who blocks inside.
  match(blockers.filter((b) => !isWide(b) && free.has(b.id)), [...front.filter((d) => !taken.has(d.id)), ...second], (b, d) => {
    const depth = depthOf(d)
    if (b.ai.flag === 1 || b.ai.flag === 2) return Math.abs(d.x - holeX) * 0.6 + (depth > 2 ? 0 : 1.5) // pullers/lead: at the hole
    // Linebackers first, the ones who can get to the hole first; a DB in the box only if nobody's left.
    const c = Math.abs(d.x - b.x) + Math.abs(depth) * 0.3 + Math.abs(d.x - holeX) * 0.45 + (d.pos === 'CB' || d.pos === 'S' ? 3 : 0)
    return c > 12 ? Infinity : c
  })
  // 3. Receivers on the nearest defensive backs.
  match(blockers.filter((b) => isWide(b) && free.has(b.id)), defs.filter((d) => !taken.has(d.id)), (b, d) => {
    const c = hypot2(d.x - b.x, (d.z - b.z) * 0.7)
    return Math.abs(d.x - b.x) > 9 ? Infinity : c
  })
  for (const b of blockers) {
    if (free.has(b.id)) b.ai.target = -1
    b.ai.t = 0.45
  }
}

/** Run blocking: zone/gap/pull/lead. The target is chosen near the play's hole, then driven. */
export function thinkRunBlock(s: GameState, p: Player): void {
  const play = s.play!
  const call = PLAY_BY_ID[play.call.offense]
  if (p.engaged >= 0) return
  const dir = play.dir
  const t = sinceSnap(s)
  const holeX = s.sit.ballX + (call.run?.hole ?? 0) * play.call.mirror
  const carrier = carrierOf(s)
  // Pullers: run flat behind the line to the hole, then up through it.
  const pullTgt = p.ai.target >= 0 ? s.players[p.ai.target] : null
  const attack = pullTgt && hypot2(pullTgt.x - p.x, pullTgt.z - p.z) < 3.2
  if (p.ai.flag === 1 && t < 1.3 && !attack) {
    const behind = play.losZ - dir * 1.4
    if (Math.abs(p.x - holeX) > 2.0) return steerTo(p, holeX, behind, true)
    return steerTo(p, holeX, play.losZ + dir * 2, true)
  }
  p.ai.t -= 1 / 60
  const tgt = p.ai.target >= 0 ? s.players[p.ai.target] : null
  if (p.ai.t <= 0 || (tgt && (!tgt.onField || tgt.downT > 0))) assignRunBlocks(s, p.team, holeX)
  const target = p.ai.target >= 0 ? s.players[p.ai.target] : null
  if (!target) {
    // Climb to the second level.
    return steerTo(p, p.x, play.losZ + dir * 5, true)
  }
  // Get between the defender and the ball carrier (or the hole), then into him.
  const bx = carrier ? carrier.x : holeX
  const bz = carrier ? carrier.z : play.losZ - dir * 3
  const ex = target.x - bx
  const ez = target.z - bz
  const e = hypot2(ex, ez) || 1
  steerTo(p, target.x - (ex / e) * 0.9, target.z - (ez / e) * 0.9, true, 6)
}

/** Screen blockers: sell pass for ~1.6 s, let the rusher go, then release in front of the target. */
export function thinkScreenBlock(s: GameState, p: Player): void {
  const play = s.play!
  const call = PLAY_BY_ID[play.call.offense]
  const t = sinceSnap(s)
  const target = s.players.find((q) => q.onField && q.team === p.team && q.ai.role === 'screenTarget')
  const isTackle = p.ai.tag === 'OL0' || p.ai.tag === 'OL4'
  const rbScreen = call.screen?.target === 'RB'
  // A slow screen (to the back) sells pass so the rush runs past; a quick screen to a receiver is
  // thrown right away, so linemen just jab and go block the second level.
  const sellTime = !rbScreen ? (p.ai.tag.startsWith('OL') ? 0.35 : 0.15) : p.ai.tag.startsWith('OL') ? 0.95 : 0.5
  if (t < sellTime || (rbScreen && isTackle)) {
    if (p.ai.tag.startsWith('OL') || p.pos === 'TE' || p.pos === 'RB') {
      p.ai.role = 'passPro'
      thinkPassPro(s, p)
      p.ai.role = 'screenBlock'
      return
    }
  }
  if (p.engaged >= 0 && t >= sellTime && p.ai.flag !== 7) {
    // Release: let him go.
    const d = s.players[p.engaged]
    p.engaged = -1
    if (d) d.engaged = -1
    p.shedT = 0.8
    p.ai.flag = 7
  }
  if (!target) return stand(p)
  const carrier = carrierOf(s)
  const focus = carrier && carrier.team === p.team ? carrier : target
  // Slow screen, ball not caught yet: the released linemen first get to their convoy spots, a wall
  // just in front of where the back will catch it (inside, middle, outside).
  if (rbScreen && p.ai.tag.startsWith('OL') && !(carrier && carrier.team === p.team && carrier.id === target.id)) {
    const k = Number(p.ai.tag.slice(2)) - 2 // -2..2
    const side = call.screen!.side * play.call.mirror
    const sx = target.x + side * (1.5 - Math.abs(k) * 0.4) - side * 1.6 * (k * side > 0 ? 0 : 1) + k * 0.2
    const sz = play.losZ + play.dir * (0.6 + Math.abs(k) * 0.3)
    if (hypot2(sx - p.x, sz - p.z) > 1.2) return steerTo(p, sx, sz, true, 6)
  }
  // Flat / alley / peel: pick the nearest defender to the focus who isn't already being blocked.
  const taken = new Set<number>()
  for (const q of s.players) if (q.onField && q.team === p.team && q.id !== p.id && q.ai.role === 'screenBlock' && q.ai.target >= 0) taken.add(q.ai.target)
  let best: Player | null = null
  let bestD = Infinity
  for (const d of s.players) {
    if (!d.onField || d.team === p.team || d.downT > 0) continue
    // Only defenders in front of the catcher (the rushers we let go are behind him: leave them).
    if ((d.z - focus.z) * play.dir < -0.5) continue
    // On a quick screen the pass rushers are chasing the QB, not the play: leave them too.
    if (!rbScreen && (d.ai.role === 'rush' || d.ai.role === 'blitz') && hypot2(d.x - focus.x, d.z - focus.z) > 6) continue
    const dd = hypot2(d.x - focus.x, d.z - focus.z) + (taken.has(d.id) ? 8 : 0)
    if (dd < bestD) {
      bestD = dd
      best = d
    }
  }
  if (!best) return steerTo(p, focus.x, focus.z + play.dir * 4, true)
  p.ai.target = best.id
  // Position between that defender and the focus, leaning downfield.
  const ex = best.x - focus.x
  const ez = best.z - focus.z
  const e = hypot2(ex, ez) || 1
  const k = Math.min(e - 0.8, Math.max(1.5, e * 0.5)) / e
  steerTo(p, focus.x + ex * k, focus.z + ez * k, true, 6)
}

/** Route running (and catching the ball / blocking after a teammate catches it). */
export function thinkRoute(s: GameState, p: Player, dt: number): void {
  const play = s.play!
  const ball = s.ball
  const carrier = carrierOf(s)
  // A teammate has the ball: block for him.
  const qbInPocket = carrier && carrier.ai.tag === 'QB' && (carrier.z - play.losZ) * play.dir < 0 && carrier.ai.role === 'qb'
  if (carrier && carrier.team === p.team && carrier.id !== p.id && !qbInPocket) {
    p.handsUp = false
    p.catchIntent = 'none'
    return blockFor(s, p, carrier)
  }
  if (ball.state === 'air' && !ball.batted) return playTheBall(s, p)
  p.handsUp = false
  p.catchIntent = 'none'
  const route = p.ai.route
  if (p.ai.wp >= route.length) {
    // End of route: settle routes sit down and work back toward the QB; others keep running.
    if (p.ai.flag === 9 || settleRoute(p.ai.routeName)) {
      p.ai.flag = 9
      const qb = s.players.find((q) => q.onField && q.team === p.team && q.ai.tag === 'QB')
      if (qb) p.lookYaw = Math.atan2(qb.x - p.x, qb.z - p.z)
      const last = route[route.length - 1]
      return steerTo(p, last.x, last.z - play.dir * 0.6, false)
    }
    // Keep going the way the route ends, but never out of bounds: near the sideline, turn upfield.
    const a = route[route.length - 2] ?? { x: p.x, z: play.losZ }
    const b = route[route.length - 1]
    const d = hypot2(b.x - a.x, b.z - a.z) || 1
    let ux = (b.x - a.x) / d
    let uz = (b.z - a.z) / d
    if ((p.x < 4 && ux < 0) || (p.x > FIELD.WIDTH - 4 && ux > 0)) {
      ux = 0
      uz = play.dir
    }
    const tx = Math.max(2, Math.min(FIELD.WIDTH - 2, p.x + ux * 5))
    return steerTo(p, tx, p.z + uz * 5, true, 9)
  }
  const w = route[p.ai.wp]
  const prev = p.ai.wp > 0 ? route[p.ai.wp - 1] : { x: p.ai.memX || p.x, z: p.ai.memZ || p.z }
  const next = route[p.ai.wp + 1]
  const d = hypot2(w.x - p.x, w.z - p.z)
  // The incoming leg's direction: a waypoint is done once he's level with it along that leg (a bump
  // off the line doesn't send him back to touch the exact spot, which looked like a wrong route).
  const segL = hypot2(w.x - prev.x, w.z - prev.z) || 1
  const sx = (w.x - prev.x) / segL
  const sz = (w.z - prev.z) / segL
  const past = (p.x - w.x) * sx + (p.z - w.z) * sz
  const thresh = 1.4 - (p.r.routeRunning / 99) * 1.0
  if (d < Math.max(0.35, thresh) || past > -0.2) {
    p.ai.wp++
    if (next) {
      const keep = cutRetention(p.r.routeRunning)
      p.vx *= keep
      p.vz *= keep
    }
    return thinkRouteAgain(s, p, dt)
  }
  // Sink the hips before a sharp break: slow down over the last couple of yards (better route runners
  // keep more speed), then aim a little into the next leg so the cut is one smooth turn.
  let v = maxSpeed(p, true)
  let tx = w.x
  let tz = w.z
  if (next) {
    const nL = hypot2(next.x - w.x, next.z - w.z) || 1
    const nx = (next.x - w.x) / nL
    const nz = (next.z - w.z) / nL
    const cosT = sx * nx + sz * nz
    const sharp = clamp((1 - cosT) / 1.5, 0, 1) // 0 straight … 1 = a 120°+ comeback
    const corner = v * (1 - sharp * (0.62 - (p.r.routeRunning / 99) * 0.3))
    const brake = 2.2
    if (d < brake) v = corner + (v - corner) * (d / brake)
    if (d < 1.2) {
      tx = w.x + nx * (1.2 - d)
      tz = w.z + nz * (1.2 - d)
    }
  }
  const dx = tx - p.x
  const dz = tz - p.z
  const L = hypot2(dx, dz) || 1
  p.ai.dvx = (dx / L) * v
  p.ai.dvz = (dz / L) * v
  p.ai.sprint = true
}

/** After reaching a waypoint, steer for the next one in the same tick. */
function thinkRouteAgain(s: GameState, p: Player, dt: number): void {
  if (p.ai.flag === 8) return
  p.ai.flag = 8
  thinkRoute(s, p, dt)
  if (p.ai.flag === 8) p.ai.flag = 0
}

function settleRoute(name: string): boolean {
  // Crossers (drag, dig, cross) keep running across the field; these sit down in the open window.
  return ['curl', 'comeback', 'hitch', 'check_down', 'flat', 'return', 'slip', 'tunnel', 'bubble', 'flare', 'swing', 'out', 'quick_out', 'texas', 'angle', 'delay'].includes(name)
}

/** Tuning for playing a pass in the air (the user: "they should not just give up"). */
export const BALL_HAWK = {
  /** Highest ball he can catch on the run (with a jump); lowest he can scoop / dive under. */
  highY: 2.85, standY: 2.25, lowY: 0.15,
  /** Seconds to turn a full-speed run around (scaled by how far he has to turn). */
  turnT: 0.45,
  /** Dive when the ball is this close in time and he can't get there on his feet. */
  diveT: 0.5, diveMax: 4.4,
  /** How late (s) on the planned catch point still counts as "on time" (the estimate is rough). */
  slack: 0.15,
  /** Only lay out for a ball he'd miss on his feet by at least this much (s). */
  diveLate: 0.12,
}

/** How long a player needs to get his hands to (x, z) from here, at full speed (rough, for planning). */
export function timeToReach(p: Player, x: number, z: number): number {
  const dx = x - p.x
  const dz = z - p.z
  const raw = hypot2(dx, dz)
  const d = Math.max(0, raw - 0.6)
  const v = maxSpeed(p, true)
  const s = hypot2(p.vx, p.vz)
  const cos = s > 0.5 && raw > 0.01 ? (p.vx * dx + p.vz * dz) / (s * raw) : 1
  return d / (v * 0.92) + (1 - cos) * 0.5 * (s / v) * BALL_HAWK.turnT + 0.05
}

/**
 * Where to play the ball: the EARLIEST point on its path, at a catchable height, that he can get to
 * in time (attack the ball, come back for an underthrow). If there's none, the point he misses by the
 * least: he keeps running for it and lays out at the end.
 */
export function catchPoint(ball: GameState['ball'], p: Player): { x: number; z: number; y: number; t: number; late: number } | null {
  let fallback: { x: number; z: number; y: number; t: number; late: number } | null = null
  for (let t = 1 / 30; t <= 4; t += 1 / 30) {
    const q = ballAt(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz, t)
    if (q.y < 0) break
    if (q.y > BALL_HAWK.highY || q.y < BALL_HAWK.lowY) continue
    const late = timeToReach(p, q.x, q.z) - t
    const pt = { x: q.x, z: q.z, y: q.y, t, late }
    if (late <= 0) return pt
    if (!fallback || late < fallback.late) fallback = pt
  }
  return fallback
}

/** Ball in the air: go get it if it's coming my way (or anyone's near me). */
export function playTheBall(s: GameState, p: Player): void {
  const ball = s.ball
  const arr = predictArrival(ball)
  if (!arr) return
  const d = hypot2(arr.x - p.x, arr.z - p.z)
  const mine = ball.intended === p.id || d < 4
  if (!mine) {
    p.handsUp = false
    p.catchIntent = 'none'
    // Keep running the route (it may still be a decoy).
    return steerTo(p, p.x + p.vx * 0.3, p.z + p.vz * 0.3, true)
  }
  // React to the throw after a beat, then track it and work to it: change direction, come back to it,
  // or keep running and lay out. Never just stop and watch it go by.
  p.tracking = ball.airT > 0.12
  p.lookYaw = Math.atan2(ball.x - p.x, ball.z - p.z)
  p.catchIntent = 'catch'
  // A good ball (he gets to where it comes down in time): run through the catch as thrown. Only a
  // ball he can't get to that way is worth rethinking.
  const onTime = timeToReach(p, arr.x, arr.z) - arr.t < BALL_HAWK.slack
  const cp = ball.airT > 0.12 && !onTime ? catchPoint(ball, p) : null
  if (!cp) {
    p.handsUp = arr.t < 0.4 || d < 1.2
    // Pace it so he and the ball get there together, catching in stride (D70), instead of sprinting to
    // the spot and waiting for it. In the last instant he runs on through.
    if (arr.t > 0.15 && d > 0.4) {
      const vmax = maxSpeed(p, true)
      const sp = Math.min(vmax, d / arr.t)
      p.ai.dvx = ((arr.x - p.x) / d) * sp
      p.ai.dvz = ((arr.z - p.z) / d) * sp
      p.ai.sprint = sp > vmax * 0.75
      return
    }
    return steerTo(p, arr.x + p.vx * 0.3, arr.z + p.vz * 0.3, true, 8)
  }
  const cd = hypot2(cp.x - p.x, cp.z - p.z)
  p.handsUp = cp.t < 0.4 || cd < 1.2
  if (cp.late > 0) {
    // Can't get there on his feet: full speed at it, and dive when it's close enough to reach.
    const sp = Math.max(hypot2(p.vx, p.vz), 3.5) + 1.6
    if (cp.late > BALL_HAWK.diveLate && cp.t < BALL_HAWK.diveT && cd < BALL_HAWK.diveMax && cd - 1.0 <= sp * cp.t + 0.3 && cp.y < 1.9) {
      startDive(p, Math.atan2(cp.x - p.x, cp.z - p.z))
      return
    }
    const ux = (cp.x - p.x) / (cd || 1)
    const uz = (cp.z - p.z) / (cd || 1)
    return steerTo(p, p.x + ux * 10, p.z + uz * 10, true)
  }
  // A high ball: go up for it at the last moment.
  if (cp.y > BALL_HAWK.standY && cp.t < 0.22 && cd < 1.3) startJump(p)
  steerTo(p, cp.x, cp.z, true, 8)
}

/** After a teammate catches it, block the nearest defender to him. */
export function blockFor(s: GameState, p: Player, carrier: Player): void {
  let best: Player | null = null
  let bestD = Infinity
  for (const d of s.players) {
    if (!free(d) || d.team === p.team) continue
    const dd = hypot2(d.x - carrier.x, d.z - carrier.z)
    if (dd < bestD && hypot2(d.x - p.x, d.z - p.z) < 10) {
      bestD = dd
      best = d
    }
  }
  if (!best) return steerTo(p, carrier.x + (carrier.x > p.x ? -3 : 3), carrier.z + s.play!.dir * 5, true)
  const ex = best.x - carrier.x
  const ez = best.z - carrier.z
  const e = hypot2(ex, ez) || 1
  steerTo(p, best.x - (ex / e) * 0.8, best.z - (ez / e) * 0.8, true, 6)
}

/**
 * A jet sweep (D97): he's already flying across from his motion. Keep the speed, run right past the
 * QB's belly (just in front of him, toward the line) for the handoff, then bend for the edge.
 */
export const JET_MESH = { ahead: 0.6, behind: 0.7, past: 1.2 }
function jetMesh(s: GameState, p: Player, qb: Player, holeX: number): void {
  const play = s.play!
  const side = Math.sign(holeX - qb.x) || 1
  const passed = (p.x - qb.x) * side > JET_MESH.past
  // From the gun he crosses in front of the QB; under centre, behind him.
  const under = FORMATIONS[PLAY_BY_ID[play.call.offense].formation]?.underCenter
  const mz = qb.z + play.dir * (under ? -JET_MESH.behind : JET_MESH.ahead)
  if (!passed) return steerTo(p, qb.x + side * (JET_MESH.past + 1), mz, true, 12)
  // Missed it somehow (the QB kept it): get out of the way toward the edge.
  steerTo(p, holeX, play.losZ - play.dir, true)
}

/** The back before the handoff: get to the mesh point (draw: pass-set first). */
export function thinkRunnerPreHandoff(s: GameState, p: Player, qb: Player): void {
  const play = s.play!
  const call = PLAY_BY_ID[play.call.offense]
  const t = sinceSnap(s)
  const dir = play.dir
  const holeX = s.sit.ballX + (call.run?.hole ?? 0) * play.call.mirror
  if (call.run?.scheme === 'jetSweep') return jetMesh(s, p, qb, holeX)
  if (call.run?.scheme === 'draw' && t < 0.45) return steerTo(p, p.x, p.z, false)
  if (call.run?.scheme === 'counter' && t < 0.35) return steerTo(p, p.x - Math.sign(holeX - s.sit.ballX) * 2, p.z, true)
  // Mesh: aim at the QB's side toward the hole, then on toward the hole.
  const side = Math.sign(holeX - qb.x) || 1
  const mx = qb.x + side * 0.7
  const mz = qb.z + dir * 0.2
  const d = hypot2(mx - p.x, mz - p.z)
  if (d > 0.8) return steerTo(p, mx, mz, true, 10)
  steerTo(p, holeX, play.losZ + dir * 2, true)
}
