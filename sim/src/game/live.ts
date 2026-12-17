// One tick of a live play: the snap, every player's brain (or the human's input), movement, blocks,
// bodies bumping, the ball (carried, snapped, flying, caught or knocked away), handoffs, tackles and the
// whistle (tackle, out of bounds, touchdown, safety, incomplete). Scoring, downs and the clock are in
// flow.ts, which reads `s.play.result`.
import { tagOf } from '../teams/apply'
import { pstat } from './pstats'
import { BALL, BODY, FIELD, GRAVITY, relYard } from '../constants'
import { emit } from '../events'
import { applyHumanMovement } from '../human'
import { clamp, hypot2 } from '../math'
import { applyThrowError, freeAimVelocity, launchBall, leadErrorSd, predictArrival, releasePoint, throwErrorSd, flyBall } from '../physics/ball'
import { catchFactors, findContact, looksAt, resolveContact } from '../physics/catch'
import { flag } from './penalties'
import { startBlocks, updateBlocks, release, type HumanRush } from '../physics/engage'
import { endMove, faceToward, faceVelocity, groundSlide, integrate, locomote, tickMoves, tickStamina } from '../physics/locomotion'
import { inTackleRange, resolveTackle } from '../physics/tackle'
import { chance, gauss, type RngState } from '../rng'
import type { DownLook, GameState, Player, PlayerInput } from '../types'
import { neutralInput } from '../types'
import type { Inputs } from '../step'
import { thinkCarrier } from '../ai/carrier'
import { carrierOf, sinceSnap, stand, steerTo } from '../ai/common'
import { TACKLE_BOX_HALF, thinkDefender } from '../ai/defense'
import { catchPoint, thinkPassPro, thinkRoute, thinkRunBlock, thinkRunnerPreHandoff, thinkScreenBlock } from '../ai/offense'
import { lookAtRead, planThrow, pressureOn, rushArrival, thinkQb, throwWindup, type ThrowPlan } from '../ai/qb'
import { FORMATIONS } from '../plays/formations'
import { PLAY_BY_ID } from '../plays/playbook'
import { humanJamClick, stepJams } from './jam'
import { callForBall } from './callball'
import { GESTURE } from './presnap'

/** How long the QB's snap clap shows after the snap (s), D113. */
export const SNAP_CLAP = 0.3

/** Snap the ball (called by flow.ts when the play starts). */
export function snap(s: GameState): void {
  const play = s.play!
  const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')
  play.snapT = s.time
  s.ball.state = 'snap'
  s.ball.carrier = qb ? qb.id : -1
  s.ball.y = 0.3
  for (const p of s.players) p.ai.gest = p.ai.gestT = p.ai.showT = 0
  // The clap that sent the snap (D113): drawn for the first moment of the play.
  if (qb) {
    qb.ai.gest = GESTURE.clap
    qb.ai.gestT = SNAP_CLAP
  }
  emit(s, 'snap')
}

function qbOf(s: GameState): Player | undefined {
  return s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')
}

/** Throw a planned pass with the passer's error. */
export function executeThrow(s: GameState, qb: Player, plan: { vx: number; vy: number; vz: number }, target: number, rng: RngState, aimed = false): void {
  const play = s.play!
  const pressure = clamp(1 - (pressureOn(s, qb) - 1) / 3, 0, 1)
  const sd = throwErrorSd(qb.r.accuracy, pressure, hypot2(qb.vx, qb.vz), aimed)
  const v = applyThrowError(plan, sd, rng)
  // For the grounding call if it falls incomplete (D71): in the tackle box (between where the tackles
  // lined up), and was he getting rid of it to dodge a sack?
  play.throwFrom = {
    x: qb.x, z: qb.z,
    inBox: Math.abs(qb.x - s.sit.ballX) < GROUNDING.box,
    pressured: pressureOn(s, qb) < GROUNDING.pressure || rushArrival(s, qb) < GROUNDING.arrival,
    receivers: s.players.filter((q) => q.onField && q.team === qb.team && q.id !== qb.id && ELIGIBLE[q.pos]).map((q) => ({ x: q.x, z: q.z })),
  }
  qb.lookYaw = Math.atan2(v.vx, v.vz)
  launchBall(s.ball, qb, v, sd * 6, target)
  s.ball.forwardPass = (qb.z - play.losZ) * play.dir <= 0.05
  play.passThrown = true
  play.throwT = sinceSnap(s)
  play.catcher = target
  play.passer = qb.id
  s.stats.passAtt[qb.team]++
  pstat(s, qb.id).passAtt++
  if (target >= 0) pstat(s, target).targets++
  emit(s, 'throw', qb.id, target)
}

/** A human QB's free-aim throw: in the look direction, harder the longer the button was held. */
function freeAimThrow(s: GameState, qb: Player, rng: RngState): void {
  const v = freeAimVelocity(qb.r.throwPower, qb.charge, qb.lookYaw, qb.lookPitch)
  // Intended receiver (for the computer receivers to play the ball): whoever can get to it soonest
  // (a receiver running onto a lead ball is often well away from where it comes down at the release).
  const from = releasePoint(qb)
  const probe = { ...s.ball, x: from.x, y: from.y, z: from.z, vx: v.vx, vy: v.vy, vz: v.vz }
  let target = -1
  // Score: a receiver who can get there beats one who can't, and the first to get his hands on it wins.
  let best = 1.2 // seconds late: past that it's nobody's ball
  for (const id of s.play!.receivers) {
    const r = s.players[id]
    if (!r || !r.onField || r.downT > 0) continue
    const cp = catchPoint(probe, r)
    const score = cp ? (cp.late <= 0 ? cp.t - 10 : cp.late) : Infinity
    if (score < best) {
      best = score
      target = id
    }
  }
  executeThrow(s, qb, v, target, rng, true)
}

export { throwWindup } from '../ai/qb'

/**
 * Throw it away: out of bounds past the line, uncatchable, an incompletion instead of a sack. Like a real
 * QB he puts it out near a receiver working the sideline, so it isn't grounding (D71).
 */
function throwAway(s: GameState, p: Player, rng: RngState): void {
  const play = s.play!
  // The receiver nearest a sideline, downfield of the line: throw it over his head, out of bounds.
  let best: Player | null = null
  for (const q of s.players) {
    if (!q.onField || q.team !== p.team || q.id === p.id || !(q.pos === 'WR' || q.pos === 'TE' || q.pos === 'RB' || q.pos === 'FB')) continue
    if ((q.z - play.losZ) * play.dir < 0) continue
    const edge = Math.min(q.x, FIELD.WIDTH - q.x)
    if (!best || edge < Math.min(best.x, FIELD.WIDTH - best.x)) best = q
  }
  const side = best ? (best.x < FIELD.CENTER_X ? -1 : 1) : p.x < FIELD.CENTER_X ? -1 : 1
  const tx = side < 0 ? -3 : FIELD.WIDTH + 3
  const tz = best ? play.losZ + play.dir * clamp((best.z - play.losZ) * play.dir + 2, 3, 18) : play.losZ + play.dir * 8
  const from = releasePoint(p)
  const T = 0.6 + Math.hypot(tx - from.x, tz - from.z) / 40
  const k = (1 - Math.exp(-BALL.DRAG * T)) / BALL.DRAG
  const g = GRAVITY / BALL.DRAG
  const v = { vx: (tx - from.x) / k, vz: (tz - from.z) / k, vy: (1.2 - from.y + g * T) / k - g }
  // Whether it's grounding is decided where it lands (groundingCheck).
  executeThrow(s, p, v, -1, rng)
  emit(s, 'message', p.id, -1, 'Thrown away')
}

/**
 * Intentional grounding (D71, NFL-RULES.md): a pass thrown away to dodge a sack, with no eligible
 * receiver in the area. Not grounding when:
 *   - nobody touched it (a tipped ball is never grounding);
 *   - the passer wasn't under pressure (he wasn't avoiding a sack);
 *   - he was outside the tackle box and the ball got back to the line;
 *   - an eligible receiver was in the area (generously: within 10 yd of where it came down).
 */
export const GROUNDING = { box: 4.6, pressure: 3.0, arrival: 0.8, area: 10 }
const ELIGIBLE: Partial<Record<Player['pos'], true>> = { WR: true, TE: true, RB: true, FB: true }

function groundingCheck(s: GameState, b: GameState['ball']): void {
  const play = s.play!
  const from = play.throwFrom
  if (!from || !b.forwardPass || b.touchedBy >= 0 || b.tips > 0 || b.batted || !from.pressured) return
  const reachedLos = (b.z - play.losZ) * play.dir >= 0
  if (!from.inBox && reachedLos) return
  // In the area where it came down: where he is now, or (generously) where he was when it was thrown.
  const near = (x: number, z: number) => hypot2(x - b.x, z - b.z) < GROUNDING.area
  const now = s.players.some((q) => q.onField && q.team === s.sit.possession && q.id !== play.passer && ELIGIBLE[q.pos] && near(q.x, q.z))
  if (now || from.receivers.some((r) => near(r.x, r.z))) return
  flag(s, 'grounding', s.sit.possession, from.z, play.passer ?? -1)
}

// ── Human intents ────────────────────────────────────────────────────────────────────────────────

/** A click opens the hands for this long: catching is forgiving on purpose (the user's call). */
const HANDS_WINDOW = 0.8
const SWAT_WINDOW = 0.6
/** A click on offense looks for a man to block for this long (D50). */
const BLOCK_WINDOW = 0.45
/** A click on defense dives at the carrier when he's this close (yd). */
const TACKLE_DIVE_REACH = 3.2

function humanTick(s: GameState, p: Player, input: PlayerInput, dt: number, rng: RngState): void {
  const play = s.play!
  const ball = s.ball
  const hasBall = ball.state === 'held' && ball.carrier === p.id
  const frozen = p.engaged >= 0
  const inAir = ball.state === 'air'
  p.handsT = Math.max(0, p.handsT - dt)
  p.swatT = Math.max(0, p.swatT - dt)
  p.blockT = Math.max(0, p.blockT - dt)
  p.rushCd = Math.max(0, p.rushCd - dt)
  // For blocks, the human's push direction is his movement input.
  const v = 6
  p.ai.dvx = input.moveX * v
  p.ai.dvz = input.moveZ * v
  // QB: click to throw where you look, at the power on the bar (Ultimate Football style).
  const canThrow = hasBall && p.ai.tag === 'QB' && !play.passThrown && (p.z - play.losZ) * play.dir <= 0 && !play.handedOff
  if (hasBall && p.ai.tag === 'QB') p.charge = clamp(input.power, 0.05, 1)
  if (canThrow) {
    if (input.passTarget > 0) {
      const id = play.receivers[input.passTarget - 1]
      const r = id !== undefined ? s.players[id] : null
      if (r && r.onField) {
        // Numbered: the game leads him, as well as this passer can (D70). A worse passer misses the lead
        // by more, and more often behind him than ahead.
        const lead = (gauss(rng) - 0.3) * leadErrorSd(p.r.accuracy)
        const plan: ThrowPlan = planThrow(s, p, r, input.passLob, lead)
        executeThrow(s, p, plan, r.id, rng)
        return
      }
    }
    if (input.click) {
      freeAimThrow(s, p, rng)
      return
    }
  }
  // The click (D50): hands (ball in the air), double-click: swat (defense). Otherwise, on offense it's a
  // block (the man in front of you), on defense a diving tackle when the carrier is in reach. A plain
  // dive is its own key (E).
  let dive = input.dive
  if (!canThrow && (input.click || input.dblClick)) {
    if (inAir && !hasBall) {
      if (input.dblClick && p.team !== s.sit.possession) {
        p.swatT = SWAT_WINDOW
        p.handsT = 0
      } else p.handsT = HANDS_WINDOW
    } else if (input.click && !frozen && !hasBall && humanJamClick(s, p, rng)) {
      // A jam (or a shove, or ripping free) at the line (D61).
    } else if (input.click && !frozen && !hasBall && callForBall(s, p, rng)) {
      // Calling for the ball (D75).
    } else if (input.click && !frozen && !hasBall) {
      if (p.team === s.sit.possession) p.blockT = BLOCK_WINDOW
      else {
        const c = carrierOf(s)
        if (c && c.team !== p.team && hypot2(c.x - p.x, c.z - p.z) < TACKLE_DIVE_REACH) dive = true
      }
    }
  }
  if (!frozen) applyHumanMovement(p, dive === input.dive ? input : { ...input, dive }, dt)
  else {
    p.lookYaw = input.lookYaw
    p.lookPitch = input.lookPitch
  }
  p.tracking = inAir && looksAt(p, ball.x, ball.y, ball.z, 0.55)
  if (inAir && !hasBall) {
    const arr = predictArrival(ball)
    const near = !!arr && hypot2(arr.x - p.x, arr.z - p.z) < 3.2 && arr.t < 0.9
    const auto = input.autoHands && near
    if (p.team === s.sit.possession) {
      const on = p.handsT > 0 || input.action || auto
      p.catchIntent = on ? 'catch' : 'none'
      p.handsUp = on
    } else {
      p.catchIntent = p.swatT > 0 ? 'swat' : p.handsT > 0 || input.action ? 'catch' : auto ? 'swat' : 'none'
      p.handsUp = p.catchIntent !== 'none'
    }
  } else {
    p.catchIntent = 'none'
    p.handsUp = false
  }
}

/** A human lineman's pass-rush move this tick, while he's locked in a block: click = power (bull rush),
 *  Z / C = swim to that side, double-tap = spin. */
export function humanRushMove(input: PlayerInput | undefined): HumanRush {
  if (!input) return null
  if (input.spin) return { kind: 'spin', side: input.spin }
  if (input.juke) return { kind: 'swim', side: input.juke }
  if (input.click) return { kind: 'power', side: 0 }
  return null
}

// ── Brains ───────────────────────────────────────────────────────────────────────────────────────

function holeX(s: GameState): number | null {
  const call = PLAY_BY_ID[s.play!.call.offense]
  if (!call.run) return null
  return s.sit.ballX + call.run.hole * s.play!.call.mirror
}

function brain(s: GameState, p: Player, dt: number, rng: RngState): void {
  const play = s.play!
  const ball = s.ball
  const c = carrierOf(s)
  if (p.team !== s.sit.possession) return thinkDefender(s, p)
  if (c === p && p.ai.role !== 'qb') {
    const behind = p.team === s.sit.possession && (p.z - play.losZ) * play.dir < 0.5
    return thinkCarrier(s, p, dt, rng, behind ? holeX(s) : null)
  }
  // Interception return: the offense chases the ball.
  if (c && c.team !== p.team) return steerTo(p, c.x, c.z, true, 10)
  switch (p.ai.role) {
    case 'qb': {
      if (ball.state === 'snap') return stand(p)
      if (!(ball.state === 'held' && ball.carrier === p.id)) {
        // After the ball's gone: carry out the fake / drift.
        return steerTo(p, p.x - Math.sign(p.vx || 1) * 2, p.z - play.dir * 1, false)
      }
      // Mid-throw: the arm comes through, then the ball is out (re-aimed at release, like a real QB).
      if (p.move === 'throw') {
        stand(p)
        // Set the feet and turn the shoulders to the target through the wind-up.
        const tr = s.players[p.ai.target]
        if (p.ai.flag !== -2 && tr && tr.onField) lookAtRead(p, tr, play.dir)
        if (p.moveT >= throwWindup(p)) {
          endMove(p)
          if (p.ai.flag === -2) return throwAway(s, p, rng)
          const r = s.players[p.ai.target]
          if (r && r.onField) {
            const plan = planThrow(s, p, r, p.ai.flag === 1)
            executeThrow(s, p, plan, r.id, rng)
          }
        }
        return
      }
      const d = thinkQb(s, p)
      if (d.kind === 'throw') {
        p.move = 'throw'
        p.moveT = 0
        p.ai.target = d.plan.target.id
        p.ai.flag = d.plan.lob ? 1 : 0
      } else if (d.kind === 'throwAway') {
        p.move = 'throw'
        p.moveT = 0
        p.ai.flag = -2
      } else if (d.kind === 'scramble') {
        p.ai.role = 'runner'
        play.scramble = true
        p.ai.t = 0
      }
      return
    }
    case 'runner': {
      const qb = qbOf(s)
      if (p.ai.tag === 'QB') {
        // Sneak: wait for the snap to arrive, then follow the centre.
        return stand(p)
      }
      if (qb && !play.handedOff) return thinkRunnerPreHandoff(s, p, qb)
      return steerTo(p, p.x, p.z + play.dir * 4, true)
    }
    case 'route':
    case 'screenTarget':
      return thinkRoute(s, p, dt)
    case 'passPro':
      return thinkPassPro(s, p)
    case 'runBlock':
      return thinkRunBlock(s, p)
    case 'screenBlock':
      return thinkScreenBlock(s, p)
    case 'idle':
      return stand(p)
    default:
      return stand(p)
  }
}

// ── Bodies ───────────────────────────────────────────────────────────────────────────────────────

/** Push overlapping bodies apart (by mass), so players can't run through each other. */
export function separate(s: GameState): void {
  const ps = s.players.filter((p) => p.onField && p.downT <= 0 && p.y < 0.5)
  const minD = BODY.RADIUS * 2 - 0.05
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i]
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const d2 = dx * dx + dz * dz
      if (d2 >= minD * minD) continue
      if (a.engaged === b.id) continue
      const d = Math.sqrt(d2) || 0.01
      const over = minD - d
      const wa = b.mass / (a.mass + b.mass)
      const ux = d > 0.011 ? dx / d : 1
      const uz = d > 0.011 ? dz / d : 0
      a.x -= ux * over * wa
      a.z -= uz * over * wa
      b.x += ux * over * (1 - wa)
      b.z += uz * over * (1 - wa)
    }
  }
}

// ── The ball ─────────────────────────────────────────────────────────────────────────────────────

export function carryBall(s: GameState, c: Player): void {
  const b = s.ball
  b.x = c.x + Math.sin(c.yaw) * 0.22
  b.z = c.z + Math.cos(c.yaw) * 0.22
  b.y = c.y + BALL.CARRY_HEIGHT
  b.vx = c.vx
  b.vz = c.vz
  b.vy = 0
}

function updateBall(s: GameState, dt: number, rng: RngState): void {
  const b = s.ball
  const play = s.play!
  if (b.state === 'snap') {
    const qb = s.players[b.carrier]
    const under = FORMATIONS[PLAY_BY_ID[play.call.offense].formation].underCenter
    const T = under ? 0.12 : 0.36
    const t = (s.time - play.snapT) / T
    if (!qb || t >= 1) {
      b.state = 'held'
      if (qb) carryBall(s, qb)
      return
    }
    const sx = s.sit.ballX
    b.x = sx + (qb.x - sx) * t
    b.z = play.losZ + (qb.z - play.losZ) * t
    b.y = 0.3 + (1.1 - 0.3) * t + Math.sin(t * Math.PI) * (under ? 0 : 0.5)
    return
  }
  if (b.state === 'held') {
    const c = s.players[b.carrier]
    if (c) carryBall(s, c)
    return
  }
  if (b.state !== 'air') return
  const p0 = { x: b.x, y: b.y, z: b.z }
  flyBall(b, dt)
  const onField = s.players.filter((p) => p.onField)
  const c = findContact(b, p0, onField)
  if (c) {
    // Pass interference: a defender draped on the intended receiver as the ball gets there.
    if (b.forwardPass && c.p.id === b.intended && c.p.team === s.sit.possession) {
      const contest = catchFactors(b, c, onField).contest
      if (contest < 0.8 && chance(rng, (1 - contest) * 0.2)) {
        const d = onField.filter((q) => q.team !== c.p.team).reduce((a, q) => (hypot2(q.x - c.x, q.z - c.z) < hypot2(a.x - c.x, a.z - c.z) ? q : a))
        flag(s, 'dpi', d.team, c.z, d.id)
      }
    }
    const out = resolveContact(b, c, onField, rng)
    if (out === 'caught') {
      const p = c.p
      const inBounds = p.x >= 0 && p.x <= FIELD.WIDTH && p.z >= 0 && p.z <= FIELD.LENGTH
      if (!inBounds) return endPlay(s, 'incomplete', play.losZ, s.sit.ballX, 'Incomplete: caught out of bounds')
      b.state = 'held'
      b.carrier = p.id
      b.forwardPass = false
      play.carrier = p.id
      p.handsUp = false
      p.catchIntent = 'none'
      // Securing the ball costs a step: the catch isn't made at full stride.
      p.vx *= 0.72
      p.vz *= 0.72
      if (p.team === s.sit.possession) {
        play.catcher = p.id
        s.stats.passComp[p.team]++
        if (play.passer !== undefined && play.passer >= 0) pstat(s, play.passer).passComp++
        pstat(s, p.id).rec++
        emit(s, 'catch', p.id)
      } else {
        play.turnover = true
        s.stats.ints[p.team]++
        pstat(s, p.id).ints++
        if (play.passer !== undefined && play.passer >= 0) pstat(s, play.passer).intThrown++
        emit(s, 'int', p.id, b.thrower, 'Intercepted!')
      }
      // Everyone stops trying to catch.
      for (const q of onField) {
        q.handsUp = false
        q.catchIntent = 'none'
      }
      carryBall(s, p)
      return
    }
    if (out === 'swatted' && c.p.team !== s.sit.possession) pstat(s, c.p.id).pbu++
    emit(s, 'deflect', c.p.id, -1, out)
  }
  if (b.y <= BALL.RADIUS || b.airT > 8) {
    b.y = BALL.RADIUS
    b.state = 'dead'
    groundingCheck(s, b)
    endPlay(s, 'incomplete', play.losZ, s.sit.ballX, b.batted ? 'Incomplete: knocked down' : 'Incomplete')
  }
}

// ── Handoffs and tackles ─────────────────────────────────────────────────────────────────────────

export const HANDOFF_REACH = { ai: 1.15, human: 1.8 }

function handoff(s: GameState): void {
  const play = s.play!
  const b = s.ball
  if (!play.isRun || play.handedOff || b.state !== 'held') return
  const qb = s.players[b.carrier]
  if (!qb || qb.ai.tag !== 'QB') return
  if (qb.ai.role === 'runner') return // designed QB run
  const rb = s.players.find((p) => p.onField && p.team === qb.team && p.ai.role === 'runner' && p.id !== qb.id)
  const t = sinceSnap(s)
  // The exchange reaches further when a human is in it (D111, the user: "increase the range to accept
  // handoffs and jet sweeps"): a human back judging the mesh in first person, or a human QB judging his
  // back, gets 1.8 yd; two computer players still meet at 1.15 so it looks like a real mesh.
  const reach = rb && (rb.human || qb.human) ? HANDOFF_REACH.human : HANDOFF_REACH.ai
  if (rb && t > 0.25 && hypot2(rb.x - qb.x, rb.z - qb.z) < reach) {
    b.carrier = rb.id
    play.handedOff = true
    play.carrier = rb.id
    qb.ai.role = 'idle'
    emit(s, 'handoff', qb.id, rb.id)
    return
  }
  // The back never arrived (a human back who went the wrong way): the QB keeps it.
  if (t > 2.6) {
    qb.ai.role = 'runner'
    play.scramble = true
  }
}

/**
 * How long a tackle keeps bodies down (D57), in seconds; the dead time between plays is 2.6 s, so they
 * get up just before the huddle. A runner whose net momentum into the hit is under `backBelow` yd/s,
 * hit square, goes down on his back; up to `pileMax` defenders within `pileReach` yd, still moving,
 * land on the pile.
 */
export const TACKLE_DOWN = { carrier: 2.3, tackler: 2.1, pile: 1.9, backBelow: 1.2, pileReach: 1.6, pileMax: 2 }

/**
 * How a tackle looks (D80). The sim picks one and the renderer draws it:
 * - held: a second defender is closing too and he isn't flying; they stand him up for a moment, then
 *   the pile takes him down.
 * - trip: a diving tackler takes his legs from the side or behind; he pitches forward fast.
 * - big: a square hit at high impact; he's knocked straight back.
 * - side: hit from the side at speed; he goes down sideways, away from the tackler.
 * - spin: hit from the side while slow; the hit twists him round as he goes down.
 * - fall: everything else (forward, or back if stopped square), as before.
 */
export const TACKLE_LOOK = { held: 0.55, heldMaxSpeed: 7.5, heldPileMax: 3, heldReach: 3.2, bigImpact: 10, spinBelow: 5.5 }

export function tackles(s: GameState, inputs: Inputs, rng: RngState): void {
  const play = s.play!
  const c = carrierOf(s)
  if (!c || c.downT > 0) return
  for (const d of s.players) {
    if (!d.onField || d.team === c.team || d.downT > 0 || d.engaged >= 0 || d.moveCd > 0) continue
    const diving = d.move === 'dive'
    if (!inTackleRange(d, c, diving)) continue
    // Humans tackle by running into the carrier: no button needed (the user's call).
    const prior = s.time - play.lastHitT < 1.2 ? play.tacklers : 0
    const res = resolveTackle(d, c, { priorTacklers: prior, diving }, rng)
    play.tacklers = prior + 1
    play.lastHitT = s.time
    if (res.broken) {
      d.moveCd = 0.9
      if (res.angle === 'behind' || diving || chance(rng, 0.35)) d.downT = Math.max(d.downT, 0.7)
      c.vx *= 0.8
      c.vz *= 0.8
      emit(s, 'brokenTackle', c.id, d.id)
      continue
    }
    // Down they go, and they stay down through the whistle (D57): the runner, the tackler on top of
    // him, and anyone arriving to finish the pile. They get up near the end of the dead time.
    c.downT = Math.max(c.downT, TACKLE_DOWN.carrier)
    play.downBy = c.id
    d.downT = Math.max(d.downT, TACKLE_DOWN.tackler)
    d.yaw = Math.atan2(c.x - d.x, c.z - d.z)
    d.fall = 1
    // Yards after contact (D30): the two bodies meet like an inelastic collision along the runner's
    // path. The pile keeps the net momentum for a moment, the runner leans and drives (run power), and a
    // hit from the side or behind can't stop him square. A back at full speed drives a linebacker's
    // square tackle 1–2 yards; a big hit from a fast safety stops him where he stands.
    const cs = hypot2(c.vx, c.vz)
    if (cs > 0.5) {
      const ux = c.vx / cs
      const uz = c.vz / cs
      const against = Math.max(0, -(d.vx * ux + d.vz * uz)) // tackler's speed into the runner's path
      const net = (c.mass * cs - d.mass * against) / (c.mass + d.mass)
      const drive = c.ai.tag === 'QB' ? 0.1 : 0.25 + (Math.max(c.r.runPower, c.r.strength * 0.85) / 99) * 0.45
      const fall = clamp(net * 0.35 + drive + (res.angle === 'side' ? 0.35 : res.angle === 'behind' ? 0.7 : 0), -0.8, 3)
      // The pile slides there together (it used to jump the runner ahead and leave the tackler
      // yards behind, D60).
      c.slideX = ux * fall
      c.slideZ = uz * fall
      // Stopped square, or driven back: he goes down on his back. Otherwise he falls forward, the way
      // he was going.
      c.fall = res.angle === 'square' && net < TACKLE_DOWN.backBelow ? -1 : 1
      if (c.fall > 0) c.yaw = Math.atan2(ux, uz)
    } else c.fall = res.angle === 'behind' ? 1 : -1
    // Who else is arriving: they finish the pile.
    const free = s.players.filter(o => o !== d && o.onField && o.team !== c.team && o.downT <= 0 && o.engaged < 0 && hypot2(o.vx, o.vz) >= 1.5)
    const gang = free.filter(o => hypot2(o.x - c.x, o.z - c.z) <= TACKLE_DOWN.pileReach)
    // A second man closing within a couple of yards is enough to stand him up while he gets there.
    const helpers = free.filter(o => hypot2(o.x - c.x, o.z - c.z) <= TACKLE_LOOK.heldReach && o.vx * (c.x - o.x) + o.vz * (c.z - o.z) > 0)
    const look = tackleLook(res.angle, res.impact, cs, diving, helpers.length)
    if (look === 'held') for (const o of helpers) if (!gang.includes(o)) gang.push(o)
    // The look is only how it's drawn: the spot (the slide above) doesn't change with it.
    const delay = look === 'held' ? TACKLE_LOOK.held : 0
    if (look === 'big') c.fall = -1
    c.downLook = look
    c.downDelay = delay
    // +1: the tackler hit him from his left (the rig's local +x), so he falls to his right.
    c.downSide = (d.x - c.x) * Math.cos(c.yaw) - (d.z - c.z) * Math.sin(c.yaw) >= 0 ? 1 : -1
    d.downLook = look === 'held' ? 'held' : 'fall'
    d.downDelay = delay
    // Where the runner ends up; the tackler lands on him (his body across the runner's legs), however
    // far his dive or reach started from.
    const ex = c.x + c.slideX
    const ez = c.z + c.slideZ
    landOn(d, ex, ez, 0.8)
    let piled = 0
    const pileMax = look === 'held' ? TACKLE_LOOK.heldPileMax : TACKLE_DOWN.pileMax
    for (const o of gang) {
      if (piled >= pileMax) break
      o.downT = TACKLE_DOWN.pile
      o.fall = 1
      o.downLook = look === 'held' ? 'held' : 'fall'
      o.downDelay = delay
      landOn(o, ex, ez, 1.0)
      piled++
    }
    emit(s, 'hit', d.id, c.id, res.impact.toFixed(2))
    const sack = c.ai.tag === 'QB' && !play.passThrown && !play.handedOff && (c.z - play.losZ) * play.dir < 0 && !play.isRun
    // The spot is where the slide ends.
    const [cx, cz] = [c.x, c.z]
    c.x = ex
    c.z = ez
    endByCarrier(s, c, sack ? 'sack' : 'tackle', d)
    c.x = cx
    c.z = cz
    return
  }
}

/** Which tackle look (D80) a made tackle gets. `speed` is the runner's speed at contact; `gang` the
 *  number of other defenders arriving to finish it. */
export function tackleLook(angle: 'square' | 'side' | 'behind', impact: number, speed: number, diving: boolean, gang: number): DownLook {
  if (gang >= 1 && !diving && angle !== 'behind' && speed < TACKLE_LOOK.heldMaxSpeed) return 'held'
  if (diving && angle !== 'square') return 'trip'
  if (angle === 'square' && impact > TACKLE_LOOK.bigImpact) return 'big'
  if (angle === 'side') return speed < TACKLE_LOOK.spinBelow ? 'spin' : 'side'
  return 'fall'
}

/** A tackler (or a pile-on) falls onto the runner: he slides to `gap` yd short of where the runner
 *  ends up, facing him. */
function landOn(o: Player, ex: number, ez: number, gap: number): void {
  const dx = o.x - ex
  const dz = o.z - ez
  const d = hypot2(dx, dz) || 1
  const g = Math.min(gap, d)
  o.slideX = ex + (dx / d) * g - o.x
  o.slideZ = ez + (dz / d) * g - o.z
  o.yaw = Math.atan2(-dx, -dz)
}

/** The carrier is down (or out): decide the kind of whistle from where it happened. */
function endByCarrier(s: GameState, c: Player, kind: 'tackle' | 'sack' | 'outOfBounds', by: Player | null): void {
  const play = s.play!
  const offense = c.team === s.sit.possession
  const dir = offense ? play.dir : (-play.dir as 1 | -1)
  const y = relYard(c.z, dir)
  if (y >= 100) return endPlay(s, 'td', c.z, c.x, 'Touchdown!')
  if (offense && relYard(c.z, play.dir) < 0) return endPlay(s, 'safety', c.z, c.x, 'Safety!')
  play.tackler = by && kind !== 'outOfBounds' ? by.id : -1
  const who = tagOf(c)
  const reason =
    kind === 'sack' ? `Sacked by ${by ? tagOf(by) : '?'}` : kind === 'outOfBounds' ? `${who} out of bounds` : `${who} tackled${by ? ` by ${tagOf(by)}` : ''}`
  endPlay(s, kind, c.z, clamp(c.x, 0, FIELD.WIDTH), reason)
}

export function endPlay(s: GameState, result: NonNullable<GameState['play']>['result'], z: number, x: number, reason: string): void {
  const play = s.play!
  if (play.result) return
  play.result = result
  for (const p of s.players) p.pocketSlow = 1
  play.endZ = z
  play.endX = x
  play.reason = reason
  const c = carrierOf(s)
  if (c) play.carrier = c.id
  emit(s, 'whistle', -1, -1, reason)
}

export function whistles(s: GameState): void {
  const play = s.play!
  const c = carrierOf(s)
  if (!c) return
  // Forward progress for the HUD/spot.
  if ((c.z - play.progressZ) * play.dir > 0 && c.team === s.sit.possession) play.progressZ = c.z
  const out = c.x < 0 || c.x > FIELD.WIDTH || c.z < 0 || c.z > FIELD.LENGTH
  const offense = c.team === s.sit.possession
  const dir = offense ? play.dir : (-play.dir as 1 | -1)
  if (relYard(c.z, dir) >= 100 && !out) return endPlay(s, 'td', c.z, c.x, 'Touchdown!')
  if (out) return endByCarrier(s, c, 'outOfBounds', null)
  // NFL rule (D95): a runner is down when he's on the ground AND an opponent has touched him. A tackle
  // is contact; a carrier who dives or falls untouched gets up and runs on unless someone touches him
  // while he's down.
  if (c.downT > 0) {
    if (play.downBy === c.id) return endByCarrier(s, c, 'tackle', null)
    const toucher = touchingFoe(s, c)
    if (toucher) {
      // He stays down through the whistle like a tackled man; the man who touched him gets the tackle.
      c.downT = Math.max(c.downT, TACKLE_DOWN.carrier)
      c.vx = c.vz = c.slideX = c.slideZ = 0
      endByCarrier(s, c, 'tackle', toucher)
      if (s.play?.result === 'tackle') s.play.reason = `${tagOf(c)} down by contact (${tagOf(toucher)})`
      return
    }
  }
}

/**
 * A passer in the pocket (D95, the user: "It should also be harder to move in the pocket as QB...
 * slower"): a QB holding the ball behind the line before he throws moves at a fraction of his speed,
 * ball up and eyes downfield, in traffic. Inside the tackle box the most; outside it (he's escaped
 * wide) less; past the line he's a runner at full speed.
 */
export const POCKET = { box: 0.55, wide: 0.75, rampFrom: 0.6, rampTo: 1.2 }
/** A human passer (D102, the user: "The qb is still way too fast"): slower still, and from earlier in the
 *  drop, so he can't sprint back 15 yards or out to the sideline. (The computer's drops are timed to its
 *  reads, so it keeps the later ramp.) D95 had 0.62 / 0.9 from 0.6–1.2 s for both. */
export const POCKET_HUMAN = { box: 0.5, wide: 0.68, rampFrom: 0.3, rampTo: 0.8 }

function pocketPace(s: GameState): void {
  const play = s.play!
  const c = s.ball.state === 'held' ? s.players[s.ball.carrier] : null
  for (const p of s.players) {
    if (p !== c || (play.special && play.special !== 'two') || play.passThrown || p.ai.tag !== 'QB' || (p.z - play.losZ) * play.dir > 0) {
      p.pocketSlow = 1
      continue
    }
    // The drop itself is at speed; the pocket slows him from the end of it (blended in over ~0.6 s).
    const P = p.human ? POCKET_HUMAN : POCKET
    const k = clamp((sinceSnap(s) - P.rampFrom) / (P.rampTo - P.rampFrom), 0, 1)
    const slow = Math.abs(p.x - s.sit.ballX) <= TACKLE_BOX_HALF ? P.box : P.wide
    p.pocketSlow = 1 + (slow - 1) * k
  }
}

/** How close (yd, centre to centre) an opponent must be to touch a runner on the ground. */
export const DOWN_TOUCH = 1.1

function touchingFoe(s: GameState, c: Player): Player | null {
  for (const o of s.players) {
    if (!o.onField || o.team === c.team) continue
    if ((o.x - c.x) ** 2 + (o.z - c.z) ** 2 <= DOWN_TOUCH * DOWN_TOUCH) return o
  }
  return null
}

// ── The tick ─────────────────────────────────────────────────────────────────────────────────────

export function stepLive(s: GameState, inputs: Inputs, dt: number): void {
  const rng = s.rng
  const play = s.play!
  for (const p of s.players) if (p.onField) tickMoves(p, dt)
  pocketPace(s)
  // Brains / humans.
  for (const p of s.players) {
    if (!p.onField || p.downT > 0) continue
    if (p.human) humanTick(s, p, inputs[p.id] ?? neutralInput(p.lookYaw), dt, rng)
    else brain(s, p, dt, rng)
    if (play.result) return
  }
  // Victory formation (D79): the QB takes a knee right after the snap and the play is over. (D109: at
  // 0.45 s a tackle that beat the snap could reach him first, and a kneel-down is a safe play: 0.3 s.)
  if (PLAY_BY_ID[play.call.offense]?.run?.scheme === 'kneel' && s.ball.state === 'held') {
    const qb = carrierOf(s)
    if (qb && qb.ai.tag === 'QB' && sinceSnap(s) > 0.3) {
      qb.vx = qb.vz = 0
      return endPlay(s, 'tackle', qb.z, qb.x, `${tagOf(qb)} takes a knee`)
    }
  }
  // Anyone on the ground (a dive, a broken tackle) slides to a stop instead of gliding on.
  for (const p of s.players) if (p.onField && p.downT > 0) groundSlide(p, dt)
  // Movement for the computer players who aren't locked in a block.
  for (const p of s.players) {
    if (!p.onField || p.human) continue
    if (p.engaged >= 0 || p.downT > 0) continue
    locomote(p, p.ai.dvx, p.ai.dvz, p.ai.sprint, dt)
    p.sprinting = p.ai.sprint
    const facesQb = (p.ai.role === 'man' || p.ai.role === 'zone') && s.ball.state !== 'air' && !carrierOf(s)
    // A dropping / setting / throwing QB keeps his eyes and shoulders downfield (he backpedals or
    // shuffles, never turns his back to the defense).
    const pocketQb = p.ai.role === 'qb' && (s.ball.state === 'snap' || (s.ball.state === 'held' && s.ball.carrier === p.id))
    if (pocketQb) faceToward(p, p.lookYaw, dt * 1.6)
    else if (facesQb && hypot2(p.vx, p.vz) < 6) faceToward(p, p.lookYaw, dt)
    else if (p.tracking && s.ball.state === 'air') {
      // Run with the body, eyes over the shoulder; square up to the ball only for the last moment.
      const arr = predictArrival(s.ball)
      if (!arr || arr.t < 0.5) faceToward(p, p.lookYaw, dt)
      else faceVelocity(p, dt)
    }
    else faceVelocity(p, dt)
    if (!p.tracking && !facesQb && !pocketQb) p.lookYaw = p.yaw
  }
  startBlocks(s)
  updateBlocks(s, dt, rng, (d) => humanRushMove(inputs[d.id]))
  stepJams(s, dt, rng)
  for (const p of s.players) {
    if (!p.onField) continue
    integrate(p, dt, true)
    tickStamina(p, dt)
  }
  separate(s)
  // A carrier can't be blocked or block.
  const c = carrierOf(s)
  if (c && c.engaged >= 0) {
    const o = s.players[c.engaged]
    if (o.team === c.team) release(s, o)
    else release(s, c)
  }
  updateBall(s, dt, rng)
  if (play.result) return
  handoff(s)
  tackles(s, inputs, rng)
  if (play.result) return
  whistles(s)
}
