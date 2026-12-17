// The game around the plays: dead ball → huddle (play calls) → pre-snap → live → dead … with downs,
// scoring, the clock, quarters, halftime, fourth-down kicks and the coach's fatigue substitutions.
//
// Kicks are real plays (kicks.ts). The clock stops and runs the NFL way (research/NFL-RULES.md §6), with
// a runoff between in-bounds plays standing in for the huddle (D17), a two-minute warning and timeouts
// scaled to the quarter length, and regular-season overtime (§11).
import { pstat } from './pstats'
import { BALL, FIELD, RULES, relYard } from '../constants'
import { emit } from '../events'
import { clamp } from '../math'
import { faceToward, faceVelocity, groundSlide, integrate, locomote, maxSpeed, tickMoves, tickStamina } from '../physics/locomotion'
import { motionDone, motionVelocity, moverOf, startMotion } from './motion'
import { brakeAccel } from '../ratings'
import { random } from '../rng'
import type { GameState, HumanSetup, PlayCall, TeamId } from '../types'
import type { Inputs } from '../step'
import { coachCall, chooseDefense, chooseOffense, fourthDown, offerDefense, offerOffense } from '../ai/coach'
import { DEF_BY_ID } from '../plays/defense'
import { PLAY_BY_ID } from '../plays/playbook'
import { attackDir, humanPlayer, setupPlay, toggleKeepIn } from './setup'
import { carryBall, snap, stepLive } from './live'
import { setupKick, snapKick, stepKickLive } from './kicks'
import { choosableFoul, enforceAfterPlay, foulName, preSnapFoul } from './penalties'
import { hardCount, presnapLife, qbClap } from './presnap'
import { hashGauss } from '../rng'
import { askDecision, humanDecides } from './decisions'
import { tagOf } from '../teams/apply'
import { afterWhistle } from './afterplay'
import { celebrateMove, CELEBRATIONS, startCelebration, stepCelebration } from './celebrate'
import { CLOCK, canKneelOut, clockMode, onsideDecision, endOfHalfKick, runoffFor, saveTimeForKick, timeoutCaller } from './clockplan'

const DEAD_TIME = 2.6
/** The dead ball's last moment after a celebration (s). */
const AFTER_DANCE = 1.2
const HUDDLE_AUTO = 30
const PRESNAP_CPU = 1.6
/** The play clock (D129, NFL Rule 4-6): 40 s from the end of the play, 25 s after an administrative
 *  stoppage (timeout, change of possession, penalty, score, the 1 minute warning, a new period). */
export const PLAY_CLOCK = { full: 40, admin: 25, coachCalls: 18, callMin: 8, red: 5 }
/** With a human on defense the computer offense snaps after a random wait, so there's time to read the
 *  formation and no rhythm to learn (E-Football-Two's offline timing). Ready snaps it right away. */
const DEF_WAIT_MIN = 6
const DEF_WAIT_MAX = 14
/** Ready: the snap follows almost at once (the QB's cadence), with no countdown (user request). */
const READY_COUNTDOWN = 0.35
/** A human receiver or back gets a moment to look at his assignment before the computer QB snaps. */
const PRESNAP_HUMAN_OFFENSE = 3
/** The warning before the end of each half (the user's rule: always at 1:00, the "1 minute warning"). */
const WARNING_AT = 60
/** Game-clock runoff after an in-bounds play (stands in for the huddle and the play clock). */
const RUNOFF = 14
const BENCH_BELOW = 30
const RETURN_AT = 70
/** Breaks between periods (D78), seconds: the end-of-quarter screen, halftime (skippable after `skipAfter`),
 *  and the start of overtime. */
export const PERIOD_BREAK = { quarter: 5, halftime: 30, overtime: 5, skipAfter: 1.5 }

export function stepGame(s: GameState, inputs: Inputs, dt: number): void {
  if (s.phase === 'over') return idle(s, dt, {})
  if (s.decision) {
    // Waiting on the human (penalty or 4th down): the clock is stopped; the coach answers at 0.
    lookAround(s, inputs)
    idle(s, dt, {})
    s.decision.timer -= dt
    if (s.decision.timer <= 0) resolveDecision(s, s.decision.coach)
    return
  }
  if (s.phase === 'live') {
    const kickPlay = s.play && s.play.special !== '' && s.play.special !== 'two'
    if (kickPlay) stepKickLive(s, inputs, dt)
    else stepLive(s, inputs, dt)
    s.sit.clock = Math.max(0, s.sit.clock - dt)
    s.clockShow = s.sit.clock
    if (s.play?.result) {
      finishPlay(s)
      holdDeadBall(s, dt)
    }
    return
  }
  lookAround(s, inputs)
  idle(s, dt, inputs)
  tickScoreboardClock(s, dt)
  // Between periods (D78): the screen is up and everything waits (players walk off and catch their breath).
  if (s.periodBreak) {
    const b = s.periodBreak
    b.t -= dt
    b.age += dt
    // Any human may skip halftime (online too), also one watching a kick from the sideline: his input
    // then comes in under his own offensive player (D107 found this: no one could skip it then).
    const asked = s.humans.some((h) => [h.pid, h.offId].some((id) => id >= 0 && (!!inputs[id]?.hike || !!inputs[id]?.click)))
    const skip = b.kind === 'halftime' && b.age > PERIOD_BREAK.skipAfter && asked
    if (b.t <= 0 || skip) s.periodBreak = null
    return
  }
  // A celebration (D119): the dead ball waits for the dance, then a moment more (the replay comes then).
  if (s.phase === 'dead' && s.celebration) {
    if (stepCelebration(s, inputs, dt)) return
    s.timer = Math.max(s.timer, AFTER_DANCE)
  }
  s.timer -= dt
  if (s.pcRun) s.sit.playClock = Math.max(0, s.sit.playClock - dt)
  if (s.phase === 'dead') {
    if (s.timer <= 0) startHuddle(s)
    return
  }
  if (s.phase === 'huddle') {
    if (s.awaitingCall && s.timer > 0) return
    if (s.awaitingCall) {
      // The human didn't call in time: the coach does.
      fillCalls(s, true)
      emit(s, 'message', -1, -1, 'Play clock: the coach made the call')
    }
    lineUp(s)
    return
  }
  if (s.phase === 'presnap') {
    const kickPlay = !!s.play && s.play.special !== '' && s.play.special !== 'two'
    const onField = s.players.filter((p) => p.human && p.onField)
    const hq = kickPlay ? undefined : onField.find((p) => p.ai.tag === 'QB' && p.team === s.sit.possession)
    const humanQb = !!hq
    // The QB's clap (D113) fades on its own; the defense's gestures tick in presnapLife.
    const offQb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')
    if (offQb && offQb.ai.gestT > 0) {
      offQb.ai.gestT -= dt
      if (offQb.ai.gestT <= 0) offQb.ai.gest = 0
    }
    // The man in motion is moving (D96): snap when he gets there, or early on a second hike.
    const mo = kickPlay ? undefined : s.play?.motion
    if (mo && mo.t >= 0) {
      mo.t += dt
      if (motionDone(s) || (hq && inputs[hq.id]?.hike)) {
        s.phase = 'live'
        s.phaseT = 0
        keepShownClock(s)
        snap(s)
      }
      return
    }
    // The human QB snaps it himself before the play clock runs out, or it's delay of game (D129).
    const clockOut = s.sit.playClock <= 0 && !!s.pcRun
    const delay = !!hq && clockOut && !inputs[hq.id]?.hike
    // Humans who are ready (the hike key, or a click: the mouse is locked to the view for everyone but
    // the QB, D50). Once every one on the field is (online: all of them), the snap comes right away.
    for (const p of onField) if (p !== hq && (inputs[p.id]?.hike || inputs[p.id]?.click) && !s.readyIds.includes(p.id)) s.readyIds.push(p.id)
    const allReady = onField.length > 0 && onField.every((p) => p === hq || s.readyIds.includes(p.id))
    if (!humanQb && !kickPlay && allReady && !s.readyCountdown && s.timer > READY_COUNTDOWN) {
      s.readyCountdown = true
      s.timer = READY_COUNTDOWN
    }
    // Double-tap a back's or tight end's number: keep him in to block, or send him back out (D74).
    const keep = hq ? inputs[hq.id]?.keepIn ?? 0 : 0
    if (keep > 0) {
      const r = s.players[s.play?.receivers[keep - 1] ?? -1]
      const done = toggleKeepIn(s, keep)
      if (done && r) emit(s, 'message', r.id, -1, done === 'in' ? `${tagOf(r)}: stay in and block` : `${tagOf(r)}: run your route`)
    }
    // The hard count (double-tap hike): blitzers may show themselves; someone may jump.
    if (hq && s.play && inputs[hq.id]?.hardCount && (s.play.hardCounts ?? 0) < 2) {
      const foul = hardCount(s)
      if (foul) {
        preSnapFoul(s, false, foul)
        lineUp(s)
        adminClock(s)
        return
      }
    }
    // The computer QB's fake count (D113): once in a while, more on short yardage, he claps and barks
    // to make the defense jump or show its blitz. Only with time on the snap timer (a human is reading).
    const fakeAt = s.play?.fakeAt ?? -1
    if (!hq && !kickPlay && fakeAt > 0 && !s.readyCountdown && s.timer <= fakeAt && s.timer + dt > fakeAt) {
      s.play!.fakeAt = -1
      const foul = hardCount(s)
      if (foul) {
        preSnapFoul(s, false, foul)
        lineUp(s)
        adminClock(s)
        return
      }
    }
    const hike = hq ? !!inputs[hq.id]?.hike || clockOut : s.timer <= 0 || (clockOut && !kickPlay)
    if (hike && !kickPlay && s.play?.special !== 'two' && preSnapFoul(s, delay && !s.play?.delayed)) {
      // No play: line up again from the new spot (after a delay of game, the snap comes on its own).
      const wasDelay = delay && !s.play?.delayed
      lineUp(s)
      adminClock(s)
      // After a delay of game the play clock restarts at 25; if it runs out again the snap just comes.
      if (wasDelay && s.play) s.play.delayed = true
      return
    }
    if (hike && mo && mo.t < 0) {
      // The hike starts the motion (D96) with a clap; the snap follows on its own.
      startMotion(s)
      qbClap(s)
      return
    }
    if (hike) {
      s.phase = 'live'
      s.phaseT = 0
      if (kickPlay) snapKick(s)
      else {
        keepShownClock(s)
        snap(s)
      }
    }
  }
}

/** Between plays: players drift to a stop and breathe; the human can look around. */
function idle(s: GameState, dt: number, inputs: Inputs): void {
  const life = s.phase === 'presnap' && !!s.play && s.play.special === '' && !s.decision
  if (life) presnapLife(s, dt)
  const lifeTeam = life ? 1 - s.sit.possession : -1
  // Between plays (D68): coast down, walk to the huddle, stand in it.
  const afterPlay = s.phase === 'dead' || s.phase === 'huddle' || (!!s.decision && s.phase !== 'presnap')
  const since = s.phase === 'dead' ? s.phaseT : s.phaseT + DEAD_TIME
  const mover = moverOf(s)
  for (const p of s.players) {
    if (!p.onField) {
      p.stamina = Math.min(100, p.stamina + 8 * dt)
      continue
    }
    tickMoves(p, dt)
    let mx = 0
    let mz = 0
    let sprint = false
    if (p.human) {
      // Look around freely. Defenders may move before the snap (no false starts on defense) but must
      // stay out of the neutral zone; offensive players are set.
      faceToward(p, p.lookYaw, dt)
      const inp = inputs[p.id]
      if (inp && s.phase === 'presnap' && s.play && p.team !== s.sit.possession && s.play.special === '') {
        // A walk, or with sprint held a full sprint (D67): a safety can race down late to show blitz, a
        // corner can bail to depth. It costs stamina like any sprint.
        sprint = inp.sprint && Math.hypot(inp.moveX, inp.moveZ) > 0.1
        const sp = sprint ? maxSpeed(p, true) : 3.2
        mx = inp.moveX * sp
        mz = inp.moveZ * sp
        // Depth on the defense's side of the ball; never closer than the neutral zone allows.
        // (He can't stop on a dime either, D46: stop asking to go forward a stopping distance early.)
        const vIn = Math.max(0, -p.vz * s.play.dir)
        const depth = (p.z + mz * dt - s.play.losZ) * s.play.dir - (vIn * vIn) / (2 * brakeAccel(p.r.acceleration))
        if (depth < 0.8 && mz * s.play.dir < 0) mz = 0
      }
    }
    // Computer defenders before the snap walk, shift and talk (presnapLife already moved them). Anyone
    // still down from the play slides to a stop and stays put until he gets up (D57).
    const moving = p === mover ? motionVelocity(s, p) : null
    if (moving) {
      mx = moving.vx
      mz = moving.vz
      sprint = moving.sprint
    }
    if (p.downT > 0) groundSlide(p, dt)
    else if (moving) {
      locomote(p, mx, mz, sprint, dt, p.human)
      if (!p.human) faceVelocity(p, dt)
    } else if (s.celebration && s.phase === 'dead' && celebrateMove(s, p, inputs, dt)) {
      // The hero, his crew, and any human walking about (D119).
    } else if (afterPlay && !p.human) afterWhistle(s, p, since, dt)
    else if (!(p.team === lifeTeam && !p.human)) locomote(p, mx, mz, sprint, dt)
    integrate(p, dt, true)
    if (p.human && s.phase === 'presnap' && s.play && p.team !== s.sit.possession && s.play.special === '') {
      // Never into the neutral zone.
      if ((p.z - s.play.losZ) * s.play.dir < 0.6) {
        p.z = s.play.losZ + s.play.dir * 0.6
        if (p.vz * s.play.dir < 0) p.vz = 0
      }
    }
    if (p.human) p.sprinting = sprint
    if (sprint) tickStamina(p, dt)
    else p.stamina = Math.min(100, p.stamina + 3 * dt)
  }
  holdDeadBall(s, dt)
}

/**
 * After the whistle the ball stays with the man who had it (it used to hang in the air where the play
 * ended while he coasted on, D57): tucked while he's on his feet; while he's down it comes down with
 * him (falling under gravity, about as long as his topple takes) and ends on the turf under his chest.
 * The next line-up spots it.
 */
function holdDeadBall(s: GameState, dt: number): void {
  const b = s.ball
  if (b.state !== 'held' || b.carrier < 0) return
  const c = s.players[b.carrier]
  if (!c) return
  if (c.downT <= 0) return carryBall(s, c)
  const REST = 0.22
  b.vy -= BALL_DROP_G * dt
  b.y = Math.max(REST, b.y + b.vy * dt)
  if (b.y <= REST) b.vy = 0
  // Getting up (the last 0.6 s, as Players.tsx draws it): the ball comes up with him.
  if (c.downT < 0.6) {
    const u = 1 - c.downT / 0.6
    b.y = Math.max(b.y, REST + (BALL.CARRY_HEIGHT - REST) * u * u)
    b.vy = 0
  }
  // From his hands (0.22 yd ahead) to his chest lying down (0.75 yd from his feet, the way he fell).
  const over = Math.min(1, Math.max(0, (BALL.CARRY_HEIGHT - b.y) / (BALL.CARRY_HEIGHT - REST)))
  const d = 0.22 + (0.75 * c.fall - 0.22) * over
  b.x = c.x + Math.sin(c.yaw) * d
  b.z = c.z + Math.cos(c.yaw) * d
  b.vx = b.vz = 0
}

/** Gravity in yd/s² (9.8 m/s²). */
const BALL_DROP_G = 10.7

/** Apply a human's look direction during dead time (client keeps sending inputs). */
export function lookAround(s: GameState, inputs: Inputs): void {
  for (const p of s.players) {
    const inp = p.human ? inputs[p.id] : undefined
    if (!inp) continue
    p.lookYaw = inp.lookYaw
    p.lookPitch = inp.lookPitch
  }
}

// ── Huddle and calls ────────────────────────────────────────────────────────────────────────────

/** Which sides humans call this play (online, a caller on each team: both). */
function humanCalls(s: GameState): GameState['awaitingCall'] {
  const off = s.humans.some((h) => h.team === s.sit.possession && h.callsOffense && !h.benchedOff)
  const def = s.humans.some((h) => h.team !== s.sit.possession && h.callsDefense && !h.benchedDef)
  return off && def ? 'both' : off ? 'offense' : def ? 'defense' : ''
}

/** Is a human's call for this side still awaited? */
export function awaits(s: GameState, side: 'offense' | 'defense'): boolean {
  return s.awaitingCall === side || s.awaitingCall === 'both'
}

/** The side this seat's human calls right now ('' if none: online, each caller sees his own). */
export function callingSide(s: GameState, seat = s.viewSeat): '' | 'offense' | 'defense' {
  if (s.phase !== 'huddle') return ''
  const h = s.humans.find((q) => q.seat === seat)
  if (!h) return ''
  if (h.team === s.sit.possession) return h.callsOffense && awaits(s, 'offense') ? 'offense' : ''
  return h.callsDefense && awaits(s, 'defense') ? 'defense' : ''
}

/**
 * The scoreboard clock between plays (D79, user request: "if a play is sped up by clicking Ready, the
 * clock should accelerate to when the ball would have been snapped"). The huddle runoff has already
 * come off `sit.clock`; the scoreboard runs down to it in real time, and after Ready it runs there in
 * the moment before the snap. A new period (the clock reset) just shows.
 */
function tickScoreboardClock(s: GameState, dt: number): void {
  const target = s.sit.clock
  const shown = s.clockShow ?? target
  if (shown <= target || s.periodBreak) {
    s.clockShow = target
    return
  }
  const fast = s.phase === 'presnap' && s.readyCountdown && defenseReadied(s)
  const rate = fast ? (shown - target) / Math.max(dt, s.timer) : 1
  s.clockShow = Math.max(target, shown - rate * dt)
}

/** A human defender pressed Ready (the only thing that runs the clock fast to the snap, D116). */
function defenseReadied(s: GameState): boolean {
  return s.readyIds.some((id) => s.players[id]?.team !== s.sit.possession)
}

/**
 * D116 (the user: "Snapping the ball shouldn't accelerate the clock on offense, that's only if you ready
 * up on defense"). With a human on the field, the snap comes at the time the scoreboard shows: the part
 * of the between-plays runoff that hadn't run yet comes back (a quick snap saves time, as in the NFL).
 * Only a defender's Ready runs it fast to the full runoff first. Computer-only games keep the runoff.
 */
function keepShownClock(s: GameState): void {
  if (!s.humans.length || !s.players.some((p) => p.human && p.onField) || defenseReadied(s)) return
  if (s.lastRunoff <= 0 || s.clockShow === undefined) return
  s.sit.clock = clamp(s.clockShow, s.sit.clock, s.sit.clock + s.lastRunoff)
  s.clockShow = s.sit.clock
  s.lastRunoff = 0
}

function startHuddle(s: GameState): void {
  s.celebration = null
  s.phase = 'huddle'
  s.phaseT = 0
  if (s.pending) return startSpecial(s)
  // The half is about to end and he's in range: kick it now, whatever the down (D79).
  if (endOfHalfKick(s)) {
    if (humanDecides(s, s.sit.possession)) {
      const fgDist = 100 - s.sit.yardLine + 17
      askDecision(s, {
        kind: 'fourth', team: s.sit.possession, title: `${Math.ceil(s.sit.clock)} seconds left: your call`,
        detail: 'Coach says: kick the field goal now.',
        options: [{ id: 'fg', label: `Field goal (${fgDist} yards)` }, { id: 'go', label: 'Run one more play' }], coach: 'fg',
      })
      return
    }
    return kickPlay(s, 'fg', s.sit.possession)
  }
  if (s.sit.down === 4) {
    const choice = fourthDown(s)
    if (humanDecides(s, s.sit.possession)) {
      const fgDist = 100 - s.sit.yardLine + 17
      const options = [{ id: 'go', label: `Go for it (${s.sit.distance} to go)` }, { id: 'punt', label: 'Punt' }]
      if (fgDist <= 63) options.push({ id: 'fg', label: `Field goal (${fgDist} yards)` })
      askDecision(s, {
        kind: 'fourth', team: s.sit.possession, title: `4th & ${s.sit.distance >= 100 - s.sit.yardLine ? 'Goal' : s.sit.distance}: your call`,
        detail: `Coach says: ${choice === 'go' ? 'go for it' : choice === 'fg' ? 'kick the field goal' : 'punt'}.`, options, coach: choice,
      })
      return
    }
    if (choice !== 'go') return kickPlay(s, choice, s.sit.possession)
  }
  callPlays(s)
}

/** Dev/tests: call the next play again from the current situation (to check the calls offered in a
 *  set situation, D106). Only in the huddle. */
export function devRecall(s: GameState): void {
  if (s.phase === 'huddle') callPlays(s)
}

function callPlays(s: GameState): void {
  s.nextCall = null
  s.awaitingCall = humanCalls(s)
  s.timer = callWindow(s)
  fillCalls(s, false)
  // Victory formation: the coach kneels it out when the defense can't stop the clock enough (D79).
  const called = s.nextCall as PlayCall | null
  if (called && !awaits(s, 'offense') && canKneelOut(s, RUNOFF)) s.nextCall = { ...called, offense: 'kneel', mirror: 1 }
  const call = s.nextCall as PlayCall | null // set by fillCalls
  if (s.awaitingCall && call) {
    s.offers = {
      offense: awaits(s, 'offense') ? offerOffense(s, s.rng, call.offense) : [],
      defense: awaits(s, 'defense') ? offerDefense(s, s.rng, call.defense) : [],
    }
  }
}

/**
 * How long the human has on the call screen (D129). The coach's radio to the QB cuts out at 15 on the
 * play clock, so the call has to be in by about 18, leaving time to line up and snap. A held play clock
 * (25 after an administrative stoppage starts at the line-up) leaves the full time.
 */
function callWindow(s: GameState): number {
  if (!s.pcRun) return HUDDLE_AUTO
  return clamp(s.sit.playClock - PLAY_CLOCK.coachCalls, PLAY_CLOCK.callMin, HUDDLE_AUTO)
}

/** A new play clock after the whistle: 40, or 25 held until the line-up after an administrative stop. */
function resetPlayClock(s: GameState, admin: boolean): void {
  s.sit.playClock = admin ? PLAY_CLOCK.admin : PLAY_CLOCK.full
  s.pcRun = !admin
}

/** An administrative stoppage before the snap (a pre-snap foul): 25 on the play clock, running now. */
function adminClock(s: GameState): void {
  s.sit.playClock = PLAY_CLOCK.admin
  s.pcRun = true
  syncSnapTimer(s)
}

/** The computer's snap comes within the play clock: late when milking it, early in the hurry-up. */
function syncSnapTimer(s: GameState): void {
  if (!s.pcRun || !s.play || s.play.special !== '') return
  s.timer = Math.min(s.timer, Math.max(PRESNAP_CPU, s.sit.playClock - 1))
}

/** The coach fills whatever the human isn't calling. */
function fillCalls(s: GameState, force: boolean): void {
  const rng = s.rng
  const cur: PlayCall = s.nextCall ?? coachCall(s, rng)
  if (force || s.awaitingCall === '') {
    s.nextCall = cur
    s.awaitingCall = ''
    return
  }
  // Waiting on the human for one side; the coach's half is kept.
  s.nextCall = cur
}

/** The human's play call from the client. `side` must match what we're waiting for. */
export function submitCall(s: GameState, side: 'offense' | 'defense', id: string, mirror: 1 | -1 = 1): boolean {
  if (s.phase !== 'huddle' || !awaits(s, side)) return false
  if (side === 'offense' && !PLAY_BY_ID[id]) return false
  if (side === 'defense' && !DEF_BY_ID[id]) return false
  const base = s.nextCall ?? { offense: chooseOffense(s, s.rng).id, defense: chooseDefense(s, s.rng), mirror: 1 as const }
  s.nextCall = side === 'offense' ? { ...base, offense: id, mirror } : { ...base, defense: id }
  // The call history is what was actually run (the coach logged his own suggestion).
  if (side === 'offense') {
    const mem = s.recentCalls[s.sit.possession]
    if (mem.length) mem[mem.length - 1] = id
  }
  // The other side's caller (online) may still be choosing.
  s.awaitingCall = s.awaitingCall === 'both' ? (side === 'offense' ? 'defense' : 'offense') : ''
  return true
}

/** Line up a kick and go straight to the pre-snap (nobody calls a play for a kick). */
function kickPlay(s: GameState, kind: 'punt' | 'fg' | 'xp' | 'kickoff' | 'onside', team: TeamId): void {
  s.nextCall = null
  s.awaitingCall = ''
  setupKick(s, kind, team)
  s.pcRun = false
  s.phase = 'presnap'
  s.phaseT = 0
  s.timer = PRESNAP_CPU + 0.6
  if (s.humans.length) emit(s, 'sub', -1, -1, kind === 'punt' ? 'Punt team' : kind === 'fg' ? 'Field goal team' : kind === 'xp' ? 'Extra point' : kind === 'onside' ? 'Onside kick!' : 'Kickoff')
}

/** Kickoffs, free kicks and the try after a touchdown. */
function startSpecial(s: GameState): void {
  const pd = s.pending!
  s.pending = null
  s.sit.ballX = FIELD.CENTER_X
  if (pd.kind === 'try') {
    s.sit.possession = pd.team
    if (goForTwo(s, pd.team)) {
      s.twoPoint = true
      s.sit.yardLine = 98
      s.sit.down = 1
      s.sit.distance = 2
      emit(s, 'message', -1, -1, 'Going for two')
      s.nextCall = null
      s.awaitingCall = humanCalls(s)
      s.timer = callWindow(s)
      fillCalls(s, false)
      return
    }
    s.sit.yardLine = 85 // snapped at the 15
    return kickPlay(s, 'xp', pd.team)
  }
  s.sit.yardLine = pd.kind === 'safetyKick' ? 20 : 35
  return kickPlay(s, onsideNow(s, pd.team) ? 'onside' : 'kickoff', pd.team)
}

/** The two-point chart (simplified): late, go for two when the margin after the TD calls for it. */
function goForTwo(s: GameState, team: TeamId): boolean {
  const d = s.sit.score[team] - s.sit.score[1 - team]
  const late = s.sit.quarter >= 4 || (s.sit.quarter === 3 && s.sit.clock < s.quarterLen * 0.3)
  return late && [-2, -5, -9, -10, -12, 1, 5].includes(d)
}

/** Onside (D115): the coach goes for it when kicking deep wouldn't leave him time to come back. */
function onsideNow(s: GameState, team: TeamId): boolean {
  return onsideDecision(s, team, RUNOFF)
}

/** A real-NFL time (s) scaled to this game's quarter length (a 2:00 warning is 0:40 in 5-min quarters). */
export function lateSecs(s: GameState, real: number): number {
  return Math.max(20, Math.round((real * s.quarterLen) / 900))
}

function lineUp(s: GameState): void {
  setupPlay(s)
  if (s.twoPoint && s.play) {
    s.play.special = 'two'
    s.twoPoint = false
  }
  s.phase = 'presnap'
  s.phaseT = 0
  s.timer = PRESNAP_CPU
  s.readyCountdown = false
  s.readyIds = []
  // With a human defender on the field the snap waits a while (he's reading); with a human receiver or
  // back it waits a little; a human QB snaps it himself.
  let defWait = false
  let offWait = false
  for (const h of s.humans) {
    const unit = h.team === s.sit.possession ? 'O' : 'D'
    const me = humanPlayer(s, unit, h.seat)
    if (me?.onField && unit === 'D') defWait = true
    else if (me?.onField && me.ai.tag !== 'QB') offWait = true
    const benched = unit === 'O' ? h.benchedOff : h.benchedDef
    if (me && !me.onField && !benched) emit(s, 'sub', me.id, -1, 'Not in this formation: watching from the sideline')
  }
  if (defWait) {
    s.timer = DEF_WAIT_MIN + random(s.rng) * (DEF_WAIT_MAX - DEF_WAIT_MIN)
    // Milking the clock, the computer QB lets the play clock run nearly out; in the hurry-up he's quick.
    const mode = clockMode(s)
    if (mode === 'milk') s.timer = Math.max(s.timer, (s.pcRun ? s.sit.playClock : PLAY_CLOCK.admin) - 1.5 - random(s.rng))
    else if (mode === 'hurry') s.timer = DEF_WAIT_MIN * 0.6
  } else if (offWait) s.timer = PRESNAP_HUMAN_OFFENSE
  // A held play clock (25 after an administrative stoppage) starts now, at the line-up.
  if (!s.pcRun && s.play?.special === '') {
    s.sit.playClock = PLAY_CLOCK.admin
    s.pcRun = true
  }
  if (s.play && s.play.special !== '' && s.play.special !== 'two') s.pcRun = false
  syncSnapTimer(s)
  if (s.play) s.play.fakeAt = fakeCountAt(s, s.timer)
}

/** D113: when (snap-timer seconds left) the computer QB fakes the snap count this play, or −1. Short
 *  yardage is when real QBs lean on the hard count (to draw the defense offside), so it's likelier then. */
export const FAKE_COUNT = { chance: 0.3, shortChance: 0.6, minTimer: 2.5 }
function fakeCountAt(s: GameState, timer: number): number {
  const play = s.play
  if (!play || play.special !== '' || timer < FAKE_COUNT.minTimer) return -1
  const short = s.sit.down >= 3 && s.sit.distance <= 2
  const u = 0.5 * (1 + Math.tanh(0.8 * hashGauss(play.noise, 7711)))
  if (u > (short ? FAKE_COUNT.shortChance : FAKE_COUNT.chance)) return -1
  const v = 0.5 * (1 + Math.tanh(0.8 * hashGauss(play.noise, 7712)))
  return 1.2 + v * (timer - 2.2)
}

// ── After the whistle ───────────────────────────────────────────────────────────────────────────

function flip(s: GameState, yardLine: number): void {
  s.pcAdmin = true
  s.sit.possession = (1 - s.sit.possession) as TeamId
  s.sit.yardLine = clamp(yardLine, 1, 99)
  s.sit.down = 1
  s.sit.distance = Math.min(RULES.FIRST_DOWN_YARDS, 100 - s.sit.yardLine)
  s.sit.ballX = FIELD.CENTER_X
}

/** Score points and tell everyone. */
function score(s: GameState, team: TeamId, pts: number, text: string, who = -1): void {
  s.sit.score[team] += pts
  emit(s, 'score', who, team, text)
}

export function finishPlay(s: GameState): void {
  const play = s.play!
  if (play.special && play.special !== 'two') return finishKick(s)
  // A flag the human's team gets to accept or decline: ask first (D23).
  const foul = choosableFoul(s)
  if (foul && play.penaltyChoice === undefined && play.special !== 'two') {
    const chooser = (1 - foul.team) as TeamId
    if (humanDecides(s, chooser)) {
      const gain = play.result === 'incomplete' ? 0 : Math.round(Math.min(relYard(play.endZ, play.dir), 100) - s.sit.yardLine)
      const probe = JSON.parse(JSON.stringify(s)) as GameState
      probe.events = []
      const accept = enforceAfterPlay(probe, gain)
      const on = foul.team === s.sit.possession ? 'the offense' : 'the defense'
      askDecision(s, {
        kind: 'penalty', team: chooser, title: `Flag: ${foulName(foul.kind)} on ${on}`,
        detail: `The play: ${describeResult(s, gain)}.`,
        options: [{ id: 'accept', label: 'Accept the penalty' }, { id: 'decline', label: 'Decline: keep the play' }],
        coach: accept ? 'accept' : 'decline',
      })
      return
    }
  }
  const off = s.sit.possession
  const def = (1 - off) as TeamId
  const dir = play.dir
  const carrier = play.carrier >= 0 ? s.players[play.carrier] : null
  const startYL = s.sit.yardLine
  s.stats.plays++
  s.phase = 'dead'
  s.phaseT = 0
  s.timer = DEAD_TIME
  s.clockRuns = false
  const res = play.result
  const endYL = relYard(play.endZ, dir)
  const gain = res === 'incomplete' ? 0 : Math.round(Math.min(endYL, 100) - startYL)
  play.yards = gain

  // Stats.
  const completed = play.catcher >= 0 && carrier && carrier.id === play.catcher && carrier.team === off
  if (!play.turnover && res !== 'incomplete' && play.special !== 'two') {
    const td = res === 'td' && carrier?.team === off
    if (res === 'sack') {
      s.stats.sacks[def]++
      if (play.tackler !== undefined && play.tackler >= 0) pstat(s, play.tackler).sacks++
      if (carrier) pstat(s, carrier.id).sacked++
    } else if (completed) {
      s.stats.passYds[off] += gain
      if (play.passer !== undefined && play.passer >= 0) {
        pstat(s, play.passer).passYds += gain
        if (td) pstat(s, play.passer).passTd++
      }
      pstat(s, carrier.id).recYds += gain
      if (td) pstat(s, carrier.id).recTd++
    } else if (carrier && carrier.team === off && (play.handedOff || play.isRun || play.scramble)) {
      s.stats.rushAtt[off]++
      s.stats.rushYds[off] += gain
      const st = pstat(s, carrier.id)
      st.rushAtt++
      st.rushYds += gain
      if (td) st.rushTd++
    }
    // A sack is also a tackle, as in the NFL's books.
    if (play.tackler !== undefined && play.tackler >= 0) pstat(s, play.tackler).tackles++
  }

  if (play.special !== 'two') logCall(s, play, gain)

  // Accepted penalties replace the play's result (scores and turnovers included).
  if (play.special !== 'two' && enforceAfterPlay(s, gain)) {
    s.clockRuns = false
    return endOfPlayClock(s)
  }

  // The two-point try: one snap from the 2, then the kickoff.
  if (play.special === 'two') {
    const team = carrier ? carrier.team : off
    if (res === 'td' && team === off) score(s, off, RULES.TWO_POINT_POINTS, 'Two-point conversion is GOOD', carrier?.id)
    else if (res === 'td') score(s, team, RULES.TWO_POINT_POINTS, 'Defensive two-point return!', carrier?.id)
    else emit(s, 'message', -1, -1, 'Two-point try fails')
    s.pending = { kind: 'kickoff', team: off }
    return endOfPlayClock(s)
  }

  // Scoring plays.
  if (res === 'td') {
    const team = carrier ? carrier.team : off
    s.stats.tds[team]++
    score(s, team, RULES.TD_POINTS, 'Touchdown!', carrier?.id ?? -1)
    emit(s, 'td', carrier?.id ?? -1, -1, 'Touchdown!')
    if (carrier && CELEBRATIONS.on) startCelebration(s, carrier.id, 'td')
    s.sit.possession = team
    s.pending = { kind: 'try', team }
    return endOfPlayClock(s)
  }
  if (res === 'safety') {
    score(s, def, RULES.SAFETY_POINTS, 'Safety!')
    emit(s, 'safety', -1, -1, 'Safety!')
    s.pending = { kind: 'safetyKick', team: off }
    return endOfPlayClock(s)
  }

  // Turnovers (interceptions): the other team takes over where the return ended.
  if (play.turnover) {
    const ndir = (-dir) as 1 | -1
    let yl = clamp(Math.round(relYard(play.endZ, ndir)), 0, 99)
    if (yl <= 0) yl = 20 // touchback
    flip(s, yl)
    s.sit.ballX = clamp(play.endX, FIELD.HASH_LEFT, FIELD.HASH_RIGHT)
    emit(s, 'turnover', carrier?.id ?? -1, -1, 'Interception')
    if (carrier && CELEBRATIONS.on) startCelebration(s, carrier.id, 'int')
    return endOfPlayClock(s)
  }

  // Normal downs.
  if (res !== 'incomplete') {
    s.sit.yardLine = clamp(Math.round(Math.min(endYL, 99)), 1, 99)
    s.sit.ballX = play.endX
    // In bounds, the clock keeps running; out of bounds it stops late in a half (NFL-RULES §6).
    s.clockRuns = res === 'tackle' || res === 'sack' || (res === 'outOfBounds' && !oobStopsClock(s))
  }
  if (gain >= s.sit.distance) {
    s.sit.down = 1
    s.sit.distance = Math.min(RULES.FIRST_DOWN_YARDS, 100 - s.sit.yardLine)
    play.firstDown = true
    s.stats.firstDowns[off]++
    emit(s, 'firstDown', -1, -1, 'First down')
  } else {
    s.sit.down++
    s.sit.distance -= gain
    if (s.sit.down > RULES.DOWNS) {
      emit(s, 'turnover', -1, -1, 'Turnover on downs')
      flip(s, 100 - s.sit.yardLine)
      s.clockRuns = false
    }
  }
  endOfPlayClock(s)
}

/** After a kick play: points, who has the ball and where. */
function finishKick(s: GameState): void {
  const play = s.play!
  const kicking = s.sit.possession
  const recv = (1 - kicking) as TeamId
  const dir = play.dir
  const sp = play.special
  const out = play.kickOutcome
  s.phase = 'dead'
  s.phaseT = 0
  s.timer = DEAD_TIME
  s.clockRuns = false
  const carrier = play.carrier >= 0 ? s.players[play.carrier] : null
  if (sp === 'fg' || sp === 'xp') {
    const dist = 100 - s.sit.yardLine + 17
    if (out === 'good') {
      score(s, kicking, sp === 'xp' ? RULES.XP_POINTS : RULES.FG_POINTS, sp === 'xp' ? 'Extra point is good' : `${dist}-yard field goal is GOOD`)
      s.stats.fgMade[kicking] += sp === 'fg' ? 1 : 0
    } else {
      emit(s, 'message', -1, -1, `${sp === 'xp' ? 'Extra point' : `${dist}-yard field goal`} is NO GOOD (${play.reason})`)
    }
    if (sp === 'fg') s.stats.fgAtt[kicking]++
    if (sp === 'xp' || out === 'good') {
      s.pending = { kind: 'kickoff', team: kicking }
      return endOfPlayClock(s)
    }
    // Missed field goal: the other team takes over at the spot of the kick, or the 20.
    flip(s, Math.max(20, 100 - (s.sit.yardLine - 7)))
    return endOfPlayClock(s)
  }
  if (sp === 'punt') s.stats.punts[kicking]++
  // A return touchdown.
  if (play.result === 'td' && carrier) {
    s.stats.tds[carrier.team]++
    score(s, carrier.team, RULES.TD_POINTS, 'Return touchdown!', carrier.id)
    emit(s, 'td', carrier.id, -1, 'Touchdown!')
    if (CELEBRATIONS.on) startCelebration(s, carrier.id, 'td')
    s.sit.possession = carrier.team
    s.pending = { kind: 'try', team: carrier.team }
    return endOfPlayClock(s)
  }
  const rdir = (-dir) as 1 | -1
  const spot = (z: number) => clamp(Math.round(relYard(z, rdir)), 1, 99)
  let yl = 25
  let text = ''
  switch (out) {
    case 'touchback':
      yl = sp === 'punt' ? 20 : play.reason === 'Downed in the end zone' ? 20 : 35
      text = `Touchback: ball at the ${yl}`
      break
    case 'short':
    case 'outOfBounds':
      yl = sp === 'punt' ? spot(play.endZ) : 40
      text = sp === 'punt' ? `Punt out of bounds at the ${yl}` : `Kick ${out === 'short' ? 'short' : 'out of bounds'}: ball at the 40`
      break
    case 'fairCatch':
    case 'downed':
      yl = spot(play.endZ)
      text = out === 'fairCatch' ? `Fair catch at the ${yl}` : `Punt downed at the ${yl}`
      break
    case 'blocked':
      yl = spot(play.endZ)
      text = 'Blocked kick!'
      break
    case 'kickingRecovers': {
      // The kicking team keeps it (muffed punt or onside kick): first down at the spot.
      s.sit.yardLine = clamp(Math.round(relYard(play.endZ, dir)), 1, 99)
      s.sit.down = 1
      s.sit.distance = Math.min(RULES.FIRST_DOWN_YARDS, 100 - s.sit.yardLine)
      s.sit.ballX = FIELD.CENTER_X
      emit(s, 'turnover', -1, -1, sp === 'onside' ? 'Onside kick recovered!' : 'Muffed punt recovered by the kicking team!')
      return endOfPlayClock(s)
    }
    default:
      // A return ended by a tackle or out of bounds.
      yl = spot(play.endZ)
      text = `Return to the ${yl > 50 ? 'opponent ' + (100 - yl) : yl}`
  }
  s.sit.possession = kicking
  flip(s, yl)
  s.sit.ballX = out === 'touchback' || out === 'short' ? FIELD.CENTER_X : clamp(play.endX, FIELD.HASH_LEFT, FIELD.HASH_RIGHT)
  emit(s, 'message', -1, -1, text)
  void recv
  endOfPlayClock(s)
}

/** Out of bounds stops the clock in the last 2:00 of the first half and the last 5:00 of the second. */
function oobStopsClock(s: GameState): boolean {
  const q = s.sit.quarter
  return (q === 2 && s.sit.clock <= lateSecs(s, 120)) || (q >= 4 && s.sit.clock <= lateSecs(s, 300))
}

/** Runoff, the two-minute warning, timeouts, quarter ends, halftime, overtime and the final whistle. */
/** D130: log the scrimmage play for the coaches and the call screen (before the down changes). */
function logCall(s: GameState, play: NonNullable<GameState['play']>, gain: number): void {
  if (play.call.offense === 'kneel') return
  const log = (s.callLog ??= [])
  const prev = log[log.length - 1]
  const team = s.sit.possession
  const drive = prev && prev.team === team && !prev.ends ? prev.drive : (prev?.drive ?? 0) + 1
  const { down, distance } = s.sit
  const td = play.result === 'td' && !play.turnover
  const result = play.turnover ? 'int' : play.flags.length ? 'flag' : play.result
  const need = down === 1 ? 0.4 * distance : down === 2 ? 0.6 * distance : distance
  log.push({ team, drive, off: play.call.offense, def: play.call.defense, down, dist: distance, yl: s.sit.yardLine, gain, result, success: td || (!play.turnover && gain >= need) })
  if (log.length > 200) log.shift()
}

function endOfPlayClock(s: GameState): void {
  // D130: the drive ends when the ball changes hands or someone scores.
  const last = s.callLog?.[s.callLog.length - 1]
  const tos = s.timeouts[0] + s.timeouts[1]
  const warned = s.twoMinWarned
  const play = s.play
  wrapUpClock(s)
  // The next play clock (D129): 25 held to the line-up after an administrative stoppage, else 40.
  const admin = !!s.pcAdmin || s.timeouts[0] + s.timeouts[1] < tos || (!warned && s.twoMinWarned) || !!s.pending ||
    !!s.periodBreak || !!play?.flags.length || (!!play?.special && play.special !== 'two')
  s.pcAdmin = false
  resetPlayClock(s, admin)
  if (last && !last.ends && (s.sit.possession !== last.team || !!s.pending)) last.ends = true
}

function wrapUpClock(s: GameState): void {
  const q = s.sit.quarter
  const half2 = q === 2 || q === 4
  // The 1 minute warning: if the clock crossed 1:00 during the play, it stops now.
  if (half2 && !s.twoMinWarned && s.sit.clock <= WARNING_AT && s.sit.clock > 0) {
    s.twoMinWarned = true
    s.clockRuns = false
    emit(s, 'message', -1, -1, '1 minute warning')
  }
  // A timeout the human called during the play: the clock stops at the whistle (D32).
  s.lastRunoff = 0
  if (s.queuedTimeout >= 0) {
    const who = s.queuedTimeout as TeamId
    s.queuedTimeout = -1
    if (s.timeouts[who] > 0 && s.clockRuns && s.sit.clock > 0) {
      s.timeouts[who]--
      s.clockRuns = false
      emit(s, 'timeout', -1, who, `Timeout, ${s.teams[who].abbr} (${s.timeouts[who]} left)`)
    }
  }
  if (s.clockRuns && s.sit.clock > 0) {
    // Timeouts: late in a half, the team that needs time stops the clock (D79, NFL-RULES.md §6a).
    const who = timeoutCaller(s, RUNOFF)
    if (who !== null) {
      s.timeouts[who]--
      s.clockRuns = false
      emit(s, 'timeout', -1, who, `Timeout, ${s.teams[who].abbr} (${s.timeouts[who]} left)`)
    }
  }
  if (s.clockRuns && s.sit.clock > 0) {
    // In field goal range with the half about to run out: stop it, or the kicking unit hurries on.
    const save = saveTimeForKick(s, runoffFor(s, RUNOFF))
    if (save === 'timeout') {
      const who = s.sit.possession
      s.timeouts[who]--
      s.clockRuns = false
      emit(s, 'timeout', -1, who, `Timeout, ${s.teams[who].abbr} (${s.timeouts[who]} left): setting up the kick`)
    } else if (save === 'hurry') {
      s.lastRunoff = Math.max(0, s.sit.clock - CLOCK.leaveForKick)
      s.sit.clock -= s.lastRunoff
      s.clockRuns = false
      emit(s, 'message', -1, -1, 'The field goal unit hurries on')
    }
  }
  if (s.clockRuns) {
    // Hurry-up when behind late, milking it when ahead late; otherwise the huddle and play clock eat
    // ~14 s (scaled play count, D17).
    const runoff = runoffFor(s, RUNOFF)
    const before = s.sit.clock
    s.sit.clock = Math.max(0, s.sit.clock - runoff)
    s.lastRunoff = before - s.sit.clock
    if (half2 && !s.twoMinWarned && before > WARNING_AT && s.sit.clock <= WARNING_AT) {
      s.sit.clock = WARNING_AT
      s.twoMinWarned = true
      emit(s, 'message', -1, -1, '1 minute warning')
    }
  }
  // Overtime: game over once both teams have had the ball and someone leads (or a first-possession
  // safety), or when the period runs out (a tie).
  if (s.ot) {
    s.ot.poss[s.sit.possession] = true
    const [a, b] = s.sit.score
    if ((s.ot.poss[0] && s.ot.poss[1] && a !== b && !s.pending) || (s.pending?.kind === 'safetyKick')) return final(s)
  }
  if (s.sit.clock <= 0) {
    if (s.pending?.kind === 'try') {
      // The try is still played after time runs out.
      fatigueSubs(s)
      return
    }
    s.sit.quarter++
    if (s.sit.quarter > 4) {
      const tied = s.sit.score[0] === s.sit.score[1]
      if (!tied || s.sit.quarter > 5) return final(s)
      // Overtime: one shorter period, coin toss, two timeouts each.
      s.ot = { poss: [false, false] }
      s.sit.clock = Math.round((s.quarterLen * 10) / 15)
      s.timeouts = [2, 2]
      s.twoMinWarned = false
      const winner = (random(s.rng) < 0.5 ? 0 : 1) as TeamId
      s.pending = { kind: 'kickoff', team: (1 - winner) as TeamId }
      emit(s, 'message', -1, -1, 'Overtime!')
      s.periodBreak = { kind: 'overtime', ended: 4, t: PERIOD_BREAK.overtime, age: 0 }
      fatigueSubs(s)
      return
    }
    s.sit.clock = s.quarterLen
    if (s.sit.quarter === 3) {
      // Halftime: the team that received first kicks off.
      s.pending = { kind: 'kickoff', team: s.firstPossession }
      s.timeouts = [3, 3]
      s.twoMinWarned = false
      emit(s, 'message', -1, -1, 'Halftime')
      s.periodBreak = { kind: 'halftime', ended: 2, t: PERIOD_BREAK.halftime, age: 0 }
    } else {
      emit(s, 'message', -1, -1, `End of quarter ${s.sit.quarter - 1}`)
      s.periodBreak = { kind: 'quarter', ended: s.sit.quarter - 1, t: PERIOD_BREAK.quarter, age: 0 }
    }
  }
  fatigueSubs(s)
}

function final(s: GameState): void {
  s.phase = 'over'
  s.over = true
  s.pending = null
  emit(s, 'message', -1, -1, 'Final')
}

/** D13: the coach sits the human when he's gassed, and sends him back once he's caught his breath. */
function fatigueSubs(s: GameState): void {
  for (const h of s.humans) fatigueSub(s, h)
}

function fatigueSub(s: GameState, h: HumanSetup): void {
  for (const unit of ['O', 'D'] as const) {
    const p = humanPlayer(s, unit, h.seat)
    if (!p) continue
    const key = unit === 'O' ? 'benchedOff' : 'benchedDef'
    if (!h[key] && p.onField && p.stamina < BENCH_BELOW) {
      h[key] = true
      emit(s, 'sub', p.id, -1, 'Coach: "Take a breather." You\'re out until you catch your breath.')
    } else if (h[key] && p.stamina >= RETURN_AT) {
      h[key] = false
      emit(s, 'sub', p.id, -1, 'Coach: "You\'re back in."')
    }
  }
}

export { attackDir }

function describeResult(s: GameState, gain: number): string {
  const play = s.play!
  if (play.turnover) return 'a turnover'
  switch (play.result) {
    case 'incomplete': return 'incomplete'
    case 'td': return 'a touchdown'
    case 'safety': return 'a safety'
    case 'sack': return `a sack for ${gain} yards`
    default: return gain >= 0 ? `a gain of ${gain}` : `a loss of ${-gain}`
  }
}

/** The human's answer to the open question (or the coach's, when time ran out). */
function resolveDecision(s: GameState, id: string): void {
  const d = s.decision
  if (!d) return
  s.decision = null
  if (d.kind === 'penalty') {
    s.play!.penaltyChoice = id === 'decline' ? 'decline' : 'accept'
    finishPlay(s)
    return
  }
  if (id === 'punt' || id === 'fg') {
    kickPlay(s, id, s.sit.possession)
    return
  }
  callPlays(s)
}

/** The client's answer to `s.decision`. Returns false if there's no such question or option. */
/**
 * A team calls a timeout (the human's button, D32). During a play it's taken at the whistle; between
 * plays it stops the clock and gives back the time the huddle runoff took. False if not allowed.
 */
export function callTimeout(s: GameState, team: TeamId): boolean {
  if (s.mode !== 'game' || s.phase === 'over' || s.timeouts[team] <= 0) return false
  if (s.play?.special && s.play.special !== 'two' && s.phase === 'live') return false
  if (s.phase === 'live') {
    if (s.queuedTimeout >= 0) return false
    s.queuedTimeout = team
    emit(s, 'message', -1, team, 'Timeout called: the clock stops at the whistle')
    return true
  }
  if (s.sit.clock <= 0) return false
  s.timeouts[team]--
  // The clock stops where the scoreboard shows it: the part of the runoff that hadn't run yet comes back.
  const shown = s.clockShow ?? s.sit.clock + s.lastRunoff
  s.sit.clock = clamp(shown, s.sit.clock, s.sit.clock + s.lastRunoff)
  s.clockShow = s.sit.clock
  s.lastRunoff = 0
  s.clockRuns = false
  // An administrative stoppage: 25 on the play clock (running now if the teams are already set).
  if (s.phase === 'presnap') adminClock(s)
  else resetPlayClock(s, true)
  emit(s, 'timeout', -1, team, `Timeout, ${s.teams[team].abbr} (${s.timeouts[team]} left)`)
  return true
}

export function submitDecision(s: GameState, id: string): boolean {
  if (!s.decision || !s.decision.options.some((o) => o.id === id)) return false
  resolveDecision(s, id)
  return true
}
