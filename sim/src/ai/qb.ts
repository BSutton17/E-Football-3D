// The computer QB: drop, read the progression, throw on time, check down under pressure, scramble when
// the pocket collapses, or eat the sack.
//
// E-Football-Two lesson 10: the QB must read the same thing the outcome is decided on. Here the outcome
// is the real ball flight, so the read SIMULATES THE ACTUAL THROW (same solver, same arm) and asks
// whether any defender can get to the arrival point (or the ball's path) before the ball does.
import { BODY, FIELD } from '../constants'
import { clamp, hypot2, wrapAngle } from '../math'
import { CATCH_HEIGHT, armSpeed, ballAt, releasePoint, solveLeadThrow } from '../physics/ball'
import { topSpeed } from '../ratings'
import { hashGauss } from '../rng'
import type { GameState, Player } from '../types'
import { reactionTime, sinceSnap, steerTo } from './common'
import { PLAY_BY_ID } from '../plays/playbook'
import { FORMATIONS } from '../plays/formations'
import { throwTo } from '../game/callball'

export interface ThrowPlan {
  target: Player
  vx: number
  vy: number
  vz: number
  T: number
  /** Seconds the nearest defender is late to the ball (positive = open). */
  margin: number
  lob: boolean
  /** The arm can get it there (D94). False: the throw would come up short, whatever the speed. */
  reach: boolean
}

/** Predict where a receiver will be in t seconds: along his remaining route if he has one. */
export function predictReceiver(r: Player, t: number): { x: number; z: number } {
  const v = Math.max(2, hypot2(r.vx, r.vz))
  const sp = Math.max(v, topSpeed(r.r.speed) * 0.92)
  const route = r.ai.route
  // A human receiver isn't on rails: his route's waypoints never advance and he may break anywhere,
  // so lead him where he's actually running (the throw is re-aimed again at release).
  if (r.human) {
    const v0 = hypot2(r.vx, r.vz)
    if (v0 < 0.8) return { x: r.x, z: r.z }
    // Still accelerating: he'll be a little faster by the catch.
    const vt = Math.min(Math.max(v0, topSpeed(r.r.speed)), v0 + 2.5 * Math.min(t, 1))
    const k = (v0 + vt) / 2 / v0
    return { x: r.x + r.vx * k * t, z: r.z + r.vz * k * t }
  }
  if (r.ai.role === 'route' || r.ai.role === 'screenTarget') {
    let x = r.x
    let z = r.z
    let left = sp * t
    for (let i = r.ai.wp; i < route.length && left > 0; i++) {
      const w = route[i]
      const d = hypot2(w.x - x, w.z - z)
      if (d >= left) {
        return { x: x + ((w.x - x) / d) * left, z: z + ((w.z - z) / d) * left }
      }
      left -= d
      x = w.x
      z = w.z
    }
    // Past the end: settle routes stop; others keep going the same way.
    if (route.length >= 2 && left > 0 && r.ai.flag !== 9) {
      const a = route[route.length - 2]
      const b = route[route.length - 1]
      const d = hypot2(b.x - a.x, b.z - a.z) || 1
      const settles = isSettle(r)
      if (!settles) return { x: x + ((b.x - a.x) / d) * left, z: z + ((b.z - a.z) / d) * left }
    }
    return { x, z }
  }
  return { x: r.x + r.vx * t, z: r.z + r.vz * t }
}

function isSettle(r: Player): boolean {
  return ['curl', 'comeback', 'hitch', 'check_down', 'flat', 'return', 'slip', 'tunnel', 'bubble', 'flare', 'swing', 'out', 'quick_out', 'drag', 'dig', 'texas', 'angle', 'delay', 'cross'].includes(r.ai.routeName)
}

/**
 * Plan a throw to `r` and measure the window: for each defender, how early or late can he get his
 * hands to the ball's path? Returns the plan with margin (s) = min over defenders of (his arrival −
 * the ball's arrival). Positive = open.
 */
export function planThrow(s: GameState, qb: Player, r: Player, lob: boolean, leadMiss = 0): ThrowPlan {
  const from = releasePoint(qb)
  // leadMiss: yards the lead is off along his run (+ ahead of him, − behind), for a human's numbered throw.
  const sp = hypot2(r.vx, r.vz)
  const ux = sp > 0.5 ? r.vx / sp : 0
  const uz = sp > 0.5 ? r.vz / sp : 0
  const predict = (t: number) => {
    const q = predictReceiver(r, t)
    return { x: q.x + ux * leadMiss, z: q.z + uz * leadMiss }
  }
  const plan = solveLeadThrow(from, predict, lob, armSpeed(qb.r.throwPower), CATCH_HEIGHT)
  let margin = 3
  const defenders = s.players.filter((p) => p.onField && p.team !== qb.team && p.downT <= 0)
  // Sample the flight: the window is tightest near the catch, but a defender in the lane matters too.
  for (const f of [0.35, 0.6, 0.8, 0.92, 1.0]) {
    const t = plan.T * f
    const b = ballAt(from.x, from.y, from.z, plan.vx, plan.vy, plan.vz, t)
    if (b.y > BODY.SHOULDER + BODY.ARM + 0.9) continue // over everyone's hands (a jump adds ~0.8)
    for (const d of defenders) {
      if (d.engaged >= 0 && f < 0.6) continue
      const reach = BODY.ARM + 0.35
      const dist = Math.max(0, hypot2(d.x - b.x, d.z - b.z) - reach)
      const tDef = dist / Math.max(3, topSpeed(d.r.speed)) + reactionTime(d.r.awareness)
      margin = Math.min(margin, tDef - t)
    }
  }
  return { target: r, vx: plan.vx, vy: plan.vy, vz: plan.vz, T: plan.T, margin, lob, reach: plan.reach }
}

/** Seconds from deciding to throw to the ball leaving the hand (quicker with a better QB). */
export function throwWindup(qb: Player): number {
  return 0.34 - (qb.r.awareness / 99) * 0.1
}

/** Distance from the QB to the nearest free rusher. */
export function pressureOn(s: GameState, qb: Player): number {
  let best = 99
  for (const d of s.players) {
    if (!d.onField || d.team === qb.team || d.downT > 0 || d.engaged >= 0) continue
    best = Math.min(best, hypot2(d.x - qb.x, d.z - qb.z))
  }
  return best
}

/**
 * Seconds until the nearest free rusher gets to the QB, at the speed he's closing (D30). A blitzer
 * 6 yards away at full speed is as urgent as a lineman 2 yards away: this is what makes the QB throw
 * hot instead of taking a sack.
 */
export function rushArrival(s: GameState, qb: Player): number {
  let best = 9
  for (const d of s.players) {
    if (!d.onField || d.team === qb.team || d.downT > 0 || d.engaged >= 0) continue
    const dx = qb.x - d.x
    const dz = qb.z - d.z
    const dist = hypot2(dx, dz) || 0.01
    const closing = (d.vx * dx + d.vz * dz) / dist
    if (dist > 9) continue
    best = Math.min(best, Math.max(0, dist - 1.1) / Math.max(2.5, closing))
  }
  return best
}

/** Point the QB's eyes at a receiver, kept within ~80° of straight downfield. */
export function lookAtRead(qb: Player, r: Player, dir: 1 | -1): void {
  const down = dir === 1 ? 0 : Math.PI
  const want = Math.atan2(r.x - qb.x, r.z - qb.z)
  qb.lookYaw = down + clamp(wrapAngle(want - down), -1.4, 1.4)
}

export type QbDecision = { kind: 'none' } | { kind: 'throw'; plan: ThrowPlan } | { kind: 'scramble' } | { kind: 'throwAway' }

/** The computer QB's movement + decision for this tick (the caller executes a throw). */
export function thinkQb(s: GameState, qb: Player): QbDecision {
  const play = s.play!
  const call = PLAY_BY_ID[play.call.offense]
  const t = sinceSnap(s)
  const dir = play.dir
  const f = FORMATIONS[call.formation]
  const startZ = play.losZ - dir * f.qbDepth
  // Runs: open up and meet the back at the mesh point (under centre: step back to ~3 yd).
  if (call.kind === 'run') {
    const side = Math.sign(call.run!.hole * play.call.mirror) || 1
    // A jet sweep (D97): stay home and hand it to him as he flies by (under centre, a short step back).
    const jet = call.run!.scheme === 'jetSweep'
    const meshZ = f.underCenter ? play.losZ - dir * (jet ? 1.4 : 3.0) : startZ
    steerTo(qb, s.sit.ballX + (jet ? 0 : side * 0.5), meshZ, true, 8)
    qb.lookYaw = Math.atan2(side, 0)
    return { kind: 'none' }
  }
  // Dropback (play action fakes toward the back first).
  const dropZ = startZ - dir * call.drop
  // The fake lasts until the back gets there (about 0.9 s from an I or offset set, D73), then he drops.
  const back = call.kind === 'pa' ? s.players.find((p) => p.onField && p.team === qb.team && p.pos === 'RB') : undefined
  const meshing = !!back && t < 0.95 && hypot2(back.x - qb.x, back.z - qb.z) < 1.6
  const fake = call.kind === 'pa' && (t < 0.55 || (t < 0.95 && !!back && (meshing || (back.z - qb.z) * dir < -0.5)))
  if (fake) steerTo(qb, s.sit.ballX + 0.8, startZ - dir * 1.2, false)
  else if ((qb.z - dropZ) * dir > 0.3) steerTo(qb, qb.x, dropZ, true)
  else {
    // In the pocket: step up away from edge pressure, slide from interior pressure.
    let px = 0
    let pz = 0
    for (const d of s.players) {
      if (!d.onField || d.team === qb.team || d.downT > 0) continue
      const dd = hypot2(d.x - qb.x, d.z - qb.z)
      if (dd < 4.5 && d.engaged < 0) {
        px -= (d.x - qb.x) / (dd * dd + 0.5)
        pz -= (d.z - qb.z) / (dd * dd + 0.5)
      }
    }
    // On a screen the rush is let through on purpose: hold the spot (slide sideways only) rather than
    // retreat from it, or he backs himself into a 15-yard sack before the back is even set.
    const screen = call.kind === 'screen'
    const back = screen ? clamp(pz * 5, -0.4, 2) : clamp(pz * 5, -2, 2)
    steerTo(qb, qb.x + clamp(px * 5, -2.5, 2.5), qb.z + back + dir * 0.3, false)
  }
  qb.lookYaw = dir === 1 ? 0 : Math.PI

  if (play.passThrown || (qb.z - play.losZ) * dir > 0) return { kind: 'none' }
  const pressure = pressureOn(s, qb)
  const receivers = play.receivers.map((id) => s.players[id]).filter((r) => r && r.onField && r.downT <= 0)

  // Screens: throw once the target is set and has room (blockers in front take care of the rest).
  if (call.kind === 'screen' && call.screen) {
    const r = receivers.find((x) => x.ai.role === 'screenTarget')
    // The wind-up starts a beat before the back turns, so the ball meets him as he's set.
    if (r && t >= r.ai.ready - throwWindup(qb) * 0.8) {
      const quick = call.screen.target !== 'RB'
      const plan = planThrow(s, qb, r, false)
      // A quick screen goes as soon as he turns (the blockers are the point); a slow screen waits
      // for the rush to clear.
      if (quick || plan.margin > -0.3 || t > r.ai.ready + 0.35 || pressure < 2.6) return { kind: 'throw', plan }
    }
    if (pressure < 2.0) {
      const r2 = receivers.find((x) => x.ai.role === 'screenTarget')
      if (r2) return { kind: 'throw', plan: planThrow(s, qb, r2, true) }
    }
    return { kind: 'none' }
  }
  if (fake || t < 0.55) return { kind: 'none' }

  // A human receiver called for it and the QB heard him (D75): throw to him if it's on.
  const called = play.called && t <= play.called.until ? s.players[play.called.id] : undefined
  if (called && called.onField && called.downT <= 0) {
    const plan = throwTo(s, qb, called)
    if (plan) {
      lookAtRead(qb, called, dir)
      return { kind: 'throw', plan }
    }
  }

  // The line to gain (D108). On 3rd and 4th & long a throw short of the sticks loses the down (or the
  // ball), so it's worth much less: he works the reads that get there first, and the check-down only
  // comes once the play is old or the rush is on him (the want falls below, so it still comes).
  const need = Math.max(1, Math.min(s.sit.distance, 100 - s.sit.yardLine))
  const money = s.sit.down >= 3 && need >= 5
  const sticksBonus = money ? 4 + need * 0.5 : 4
  const shortOfSticks = (depth: number): number => {
    if (!money || depth >= need - 0.5) return 1
    // Close to the sticks is worth something (yards after the catch); a 2-yard dump on 3rd & 12 isn't.
    const frac = clamp(depth / need, 0, 1)
    const floor = s.sit.down === 4 ? 0.1 : 0.22
    return floor + (1 - floor) * frac * frac
  }
  // Progression: each read gets ~0.45–0.7 s (awareness) before the eyes move on.
  const readTime = 0.75 - (qb.r.awareness / 99) * 0.3
  // Each read is valued as (chance it's open) × (yards it gains, more past the sticks). The QB takes a
  // throw when the value beats what he's waiting for, which drops as the play ages and the rush comes.
  let bestPlan: ThrowPlan | null = null
  let bestValue = -1
  let bestOpen = 0
  let clock = 0.55
  let eyes: Player | null = null
  for (const r of receivers) {
    // Not open yet (route still developing)? Glance at the next one; come back to it later.
    if (t < r.ai.ready) continue
    const readyAt = Math.max(r.ai.ready, clock)
    if (t < readyAt) break
    clock = readyAt + readTime
    eyes = r
    const deep = (r.ai.route.length ? (r.ai.route[r.ai.route.length - 1].z - play.losZ) * dir : 0) > 16
    let plan = planThrow(s, qb, r, false)
    if (deep && hypot2(r.x - qb.x, r.z - qb.z) > 14) {
      const lob = planThrow(s, qb, r, true)
      if (lob.margin > plan.margin) plan = lob
    }
    // Range is the arm itself (D94): the throw's speed and arc adjust to the distance, so only a throw
    // no speed can get there is off the table. Coverage (the margin) decides the rest.
    const pe = predictReceiver(r, plan.T)
    if (!plan.reach) continue
    // Never lead a receiver out of bounds (or out the back of the end zone).
    if (pe.x < 0.9 || pe.x > FIELD.WIDTH - 0.9 || pe.z < 0.5 || pe.z > FIELD.LENGTH - 0.5) continue
    // What he THINKS the window is: a misread that holds for ~0.6 s, bigger for low awareness and
    // with a rusher in his face. This is where interceptions come from (a throw into a window that
    // wasn't there), not from a dice roll at the catch.
    const misread = 0.03 + 0.13 * (1 - qb.r.awareness / 99)
    const seen = plan.margin + hashGauss(play.noise, r.id, Math.floor(t / 0.6)) * misread * (pressure < 3 ? 1.6 : 1)
    const pOpen = 1 / (1 + Math.exp(-(seen + 0.33) / 0.09))
    const depth = (pe.z - play.losZ) * dir
    // Where he'll likely get to: the catch point plus some room to run if the window is wide (a
    // defender a second late gives ~5 yd after the catch), for the sticks only.
    const reach = depth + clamp(plan.margin, 0, 1) * 5
    // A human receiver gets a slight edge (the user's request: don't force it, but favor him); a
    // receiver a human defender is covering gets more (D94: throw at the human corner), and a human
    // receiver manned up by a human defender the most (D82).
    const value = Math.pow(pOpen, 1.6) * (Math.max(1, depth + 2) + (reach >= need ? sticksBonus : 0)) * shortOfSticks(reach) * humanEdge(s, r)
    if (value > bestValue) {
      bestValue = value
      bestPlan = plan
      bestOpen = pOpen
    }
  }
  // Eyes (and shoulders, see live.ts) on the current read, never turned back toward his own goal.
  if (eyes) lookAtRead(qb, eyes, dir)
  // A free rusher on the way: the hot read. Take what's there sooner (and a smart QB senses it sooner).
  // Some plays he's locked on his read and never feels the free man coming (more often for a low-
  // awareness QB): that's where most sacks come from. Decided once per play from its noise seed.
  const lockP = 0.62 - (qb.r.awareness / 99) * 0.32
  const lockedOn = 1 / (1 + Math.exp(-1.702 * hashGauss(play.noise, 9001))) < lockP
  const arrive = lockedOn ? 9 : rushArrival(s, qb)
  const feel = 0.12 + (qb.r.awareness / 99) * 0.3 // 0.12–0.42 s of warning
  const hot = arrive < feel + 0.3
  const want = Math.max(1.2, 10 - 3 * Math.max(0, t - 1.0)) * (pressure < 2.5 || hot ? 0.45 : 1)
  if (bestPlan && bestValue >= want && bestOpen > (hot ? 0.3 : 0.42)) return { kind: 'throw', plan: bestPlan }
  // Under real pressure: best available if it's not suicidal; else a mobile QB with a lane takes off;
  // a smart one throws it away; others hang on (and may take the sack).
  const lane = scrambleLane(s, qb)
  // On 4th down a throwaway loses the ball as surely as a sack: give his man a chance instead (D108).
  const lastDown = s.sit.down === 4
  if ((pressure < 2.4 || arrive < feel) && t > 0.8) {
    if (bestPlan && bestPlan.margin > (lastDown ? -1.0 : -0.6)) return { kind: 'throw', plan: bestPlan }
    if (lane && (qb.r.speed >= 86 || lastDown)) return { kind: 'scramble' }
    if (qb.r.awareness >= 60 && !lastDown) return { kind: 'throwAway' }
  }
  if (t > 3.4) {
    if (bestPlan && bestPlan.margin > (lastDown ? -1.0 : -0.6)) return { kind: 'throw', plan: bestPlan }
    if (lane && (qb.r.speed >= 86 || lastDown)) return { kind: 'scramble' }
    return { kind: 'throwAway' }
  }
  return { kind: 'none' }
}

/** Is there running room in front of the QB (nobody free within 4 yd of the spot 5 yd ahead)? */
function scrambleLane(s: GameState, qb: Player): boolean {
  const play = s.play!
  for (const side of [0, -4, 4]) {
    const px = qb.x + side
    const pz = play.losZ + play.dir * 1.5
    let ok = true
    for (const d of s.players) {
      if (!d.onField || d.team === qb.team || d.downT > 0 || d.engaged >= 0) continue
      if (hypot2(d.x - px, d.z - pz) < 4) {
        ok = false
        break
      }
    }
    if (ok) return true
  }
  return false
}

/** How much the computer QB favors a receiver (D82, D94): a human one a little; any receiver a human
 *  defender is covering (his man, or within a few yards of him) more, so a human corner gets thrown at;
 *  a human receiver manned up by a human defender the most. */
export const HUMAN_EDGE = { human: 1.15, vsHuman: 1.4, headToHead: 1.6 }

/** A human defender covering this receiver: manned up on him, or close by (zone). */
function coveredByHuman(s: GameState, r: Player): 'man' | 'near' | '' {
  let near = false
  for (const d of s.players) {
    if (!d.human || !d.onField || d.team === r.team) continue
    if (d.ai.role === 'man' && d.ai.target === r.id) return 'man'
    if (hypot2(d.x - r.x, d.z - r.z) < 4) near = true
  }
  return near ? 'near' : ''
}

export function humanEdge(s: GameState, r: Player): number {
  const cov = coveredByHuman(s, r)
  if (r.human && cov === 'man') return HUMAN_EDGE.headToHead
  if (cov) return HUMAN_EDGE.vsHuman
  return r.human ? HUMAN_EDGE.human : 1
}
