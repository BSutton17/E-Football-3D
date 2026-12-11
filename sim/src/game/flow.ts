// The game around the plays: dead ball → huddle (play calls) → pre-snap → live → dead … with downs,
// scoring, the clock, quarters, halftime, fourth-down kicks and the coach's fatigue substitutions.
//
// M3 simplifications (see DECISIONS.md D17): kickoffs are touchbacks to the 25, punts and field goals
// are resolved by the numbers rather than played, and the extra point is automatic at 94%.
import { FIELD, RULES, relYard } from '../constants'
import { emit } from '../events'
import { clamp } from '../math'
import { faceToward, integrate, locomote, tickMoves } from '../physics/locomotion'
import { gauss, random } from '../rng'
import type { GameState, PlayCall, TeamId } from '../types'
import type { Inputs } from '../step'
import { coachCall, chooseDefense, chooseOffense, fourthDown } from '../ai/coach'
import { DEF_BY_ID } from '../plays/defense'
import { PLAY_BY_ID } from '../plays/playbook'
import { attackDir, humanPlayer, setupPlay } from './setup'
import { snap, stepLive } from './live'

const DEAD_TIME = 2.6
const HUDDLE_AUTO = 30
const PRESNAP_CPU = 1.6
const PRESNAP_HUMAN_MAX = 25
/** Game-clock runoff after an in-bounds play (stands in for the huddle and the play clock). */
const RUNOFF = 14
const BENCH_BELOW = 30
const RETURN_AT = 70

export function stepGame(s: GameState, inputs: Inputs, dt: number): void {
  if (s.phase === 'over') return idle(s, dt)
  if (s.phase === 'live') {
    stepLive(s, inputs, dt)
    s.sit.clock = Math.max(0, s.sit.clock - dt)
    if (s.play?.result) finishPlay(s)
    return
  }
  lookAround(s, inputs)
  idle(s, dt)
  s.timer -= dt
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
    const hq = s.humanId >= 0 ? s.players[s.humanId] : null
    const humanQb = hq && hq.ai.tag === 'QB' && hq.team === s.sit.possession
    const hike = humanQb ? !!inputs[hq.id]?.hike || s.phaseT > PRESNAP_HUMAN_MAX : s.timer <= 0
    if (hike) {
      s.phase = 'live'
      s.phaseT = 0
      snap(s)
    }
  }
}

/** Between plays: players drift to a stop and breathe; the human can look around. */
function idle(s: GameState, dt: number): void {
  for (const p of s.players) {
    if (!p.onField) {
      p.stamina = Math.min(100, p.stamina + 8 * dt)
      continue
    }
    tickMoves(p, dt)
    if (p.human && p.id === s.humanId) {
      // Look around freely; feet stay put before the snap.
      faceToward(p, p.lookYaw, dt)
    }
    locomote(p, 0, 0, false, dt)
    integrate(p, dt, true)
    p.stamina = Math.min(100, p.stamina + 3 * dt)
  }
}

/** Apply a human's look direction during dead time (client keeps sending inputs). */
export function lookAround(s: GameState, inputs: Inputs): void {
  if (s.humanId < 0) return
  const inp = inputs[s.humanId]
  const p = s.players[s.humanId]
  if (inp && p) {
    p.lookYaw = inp.lookYaw
    p.lookPitch = inp.lookPitch
  }
}

// ── Huddle and calls ────────────────────────────────────────────────────────────────────────────

/** Which side (if any) the human calls this play. */
function humanCalls(s: GameState): '' | 'offense' | 'defense' {
  const h = s.human
  if (!h) return ''
  const onOffense = h.team === s.sit.possession
  if (onOffense && h.callsOffense && !h.benchedOff) return 'offense'
  if (!onOffense && h.callsDefense && !h.benchedDef) return 'defense'
  return ''
}

function startHuddle(s: GameState): void {
  s.phase = 'huddle'
  s.phaseT = 0
  if (s.sit.down === 4 && kickInstead(s)) {
    if (!s.over) {
      s.phase = 'dead'
      s.timer = DEAD_TIME
    }
    return
  }
  s.nextCall = null
  s.awaitingCall = humanCalls(s)
  s.timer = HUDDLE_AUTO
  fillCalls(s, false)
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
  if (s.phase !== 'huddle' || s.awaitingCall !== side) return false
  if (side === 'offense' && !PLAY_BY_ID[id]) return false
  if (side === 'defense' && !DEF_BY_ID[id]) return false
  const base = s.nextCall ?? { offense: chooseOffense(s, s.rng).id, defense: chooseDefense(s, s.rng), mirror: 1 as const }
  s.nextCall = side === 'offense' ? { ...base, offense: id, mirror } : { ...base, defense: id }
  s.awaitingCall = ''
  return true
}

function lineUp(s: GameState): void {
  setupPlay(s)
  s.phase = 'presnap'
  s.phaseT = 0
  s.timer = PRESNAP_CPU
  const h = s.human
  if (h) {
    const unit = h.team === s.sit.possession ? 'O' : 'D'
    const me = humanPlayer(s, unit)
    const benched = unit === 'O' ? h.benchedOff : h.benchedDef
    if (me && !me.onField && !benched) emit(s, 'sub', me.id, -1, 'Not in this formation: watching from the sideline')
  }
}

// ── After the whistle ───────────────────────────────────────────────────────────────────────────

function flip(s: GameState, yardLine: number): void {
  s.sit.possession = (1 - s.sit.possession) as TeamId
  s.sit.yardLine = clamp(yardLine, 1, 99)
  s.sit.down = 1
  s.sit.distance = Math.min(RULES.FIRST_DOWN_YARDS, 100 - s.sit.yardLine)
  s.sit.ballX = FIELD.CENTER_X
}

function kickoffTo(s: GameState, receiving: TeamId): void {
  s.sit.possession = receiving
  s.sit.yardLine = RULES.DRIVE_START
  s.sit.down = 1
  s.sit.distance = RULES.FIRST_DOWN_YARDS
  s.sit.ballX = FIELD.CENTER_X
}

export function finishPlay(s: GameState): void {
  const play = s.play!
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
  if (!play.turnover && res !== 'incomplete') {
    if (res === 'sack') s.stats.sacks[def]++
    else if (completed) s.stats.passYds[off] += gain
    else if (carrier && carrier.team === off && (play.handedOff || play.isRun || play.scramble)) {
      s.stats.rushAtt[off]++
      s.stats.rushYds[off] += gain
    }
  }

  // Scoring plays.
  if (res === 'td') {
    const team = carrier ? carrier.team : off
    s.sit.score[team] += RULES.TD_POINTS
    s.stats.tds[team]++
    const xp = random(s.rng) < 0.94
    if (xp) s.sit.score[team] += RULES.XP_POINTS
    emit(s, 'td', carrier?.id ?? -1, -1, `Touchdown! ${xp ? 'Extra point good.' : 'Extra point no good.'}`)
    kickoffTo(s, (1 - team) as TeamId)
    return endOfPlayClock(s)
  }
  if (res === 'safety') {
    s.sit.score[def] += RULES.SAFETY_POINTS
    emit(s, 'safety', -1, -1, 'Safety!')
    kickoffTo(s, def)
    s.sit.yardLine = 35 // a free kick lands further up than a kickoff
    return endOfPlayClock(s)
  }

  // Turnovers (interceptions): the other team takes over where the return ended.
  if (play.turnover) {
    const ndir = (-dir) as 1 | -1
    let yl = relYard(play.endZ, ndir)
    if (yl <= 0) yl = 20 // touchback
    flip(s, yl)
    s.sit.ballX = clamp(play.endX, FIELD.HASH_LEFT, FIELD.HASH_RIGHT)
    emit(s, 'turnover', carrier?.id ?? -1, -1, 'Interception')
    s.clockRuns = res !== 'outOfBounds'
    return endOfPlayClock(s)
  }

  // Normal downs.
  if (res !== 'incomplete') {
    s.sit.yardLine = clamp(Math.round(Math.min(endYL, 99)), 1, 99)
    s.sit.ballX = play.endX
    s.clockRuns = res === 'tackle' || res === 'sack'
  }
  if (gain >= s.sit.distance) {
    s.sit.down = 1
    s.sit.distance = Math.min(RULES.FIRST_DOWN_YARDS, 100 - s.sit.yardLine)
    play.firstDown = true
    emit(s, 'firstDown', -1, -1, 'First down')
  } else {
    s.sit.down++
    s.sit.distance -= gain
    if (s.sit.down > RULES.DOWNS) {
      emit(s, 'turnover', -1, -1, 'Turnover on downs')
      flip(s, 100 - s.sit.yardLine)
    }
  }
  endOfPlayClock(s)
}

/** Runoff, quarter ends, halftime, the final whistle, and the human's fatigue subs. */
function endOfPlayClock(s: GameState): void {
  if (s.clockRuns) s.sit.clock = Math.max(0, s.sit.clock - RUNOFF)
  if (s.sit.clock <= 0) {
    s.sit.quarter++
    if (s.sit.quarter > 4) {
      s.phase = 'over'
      s.over = true
      emit(s, 'message', -1, -1, 'Final')
      return
    }
    s.sit.clock = s.quarterLen
    if (s.sit.quarter === 3) {
      kickoffTo(s, (1 - s.firstPossession) as TeamId)
      emit(s, 'message', -1, -1, 'Halftime')
    } else emit(s, 'message', -1, -1, `End of quarter ${s.sit.quarter - 1}`)
  }
  fatigueSubs(s)
}

/** D13: the coach sits the human when he's gassed, and sends him back once he's caught his breath. */
function fatigueSubs(s: GameState): void {
  const h = s.human
  if (!h) return
  for (const unit of ['O', 'D'] as const) {
    const p = humanPlayer(s, unit)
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

// ── Fourth down kicks (resolved by the numbers in M3) ───────────────────────────────────────────

function kickInstead(s: GameState): boolean {
  const choice = fourthDown(s)
  if (choice === 'go') return false
  const off = s.sit.possession
  const rng = s.rng
  if (choice === 'punt') {
    const net = clamp(41 + gauss(rng) * 6, 25, 60)
    const land = s.sit.yardLine + net
    if (land >= 100) {
      flip(s, 20)
      emit(s, 'message', -1, -1, `Punt: touchback`)
    } else {
      flip(s, 100 - land)
      emit(s, 'message', -1, -1, `Punt: ${Math.round(net)} yards net`)
    }
    s.clockRuns = true
    endOfPlayClock(s)
    return true
  }
  const dist = 100 - s.sit.yardLine + 17
  const pMake = dist < 30 ? 0.98 : dist < 40 ? 0.93 : dist < 50 ? 0.82 : dist < 56 ? 0.64 : 0.35
  if (random(rng) < pMake) {
    s.sit.score[off] += RULES.FG_POINTS
    emit(s, 'message', -1, -1, `${dist}-yard field goal is GOOD`)
    kickoffTo(s, (1 - off) as TeamId)
  } else {
    emit(s, 'message', -1, -1, `${dist}-yard field goal is no good`)
    flip(s, Math.max(20, 100 - (s.sit.yardLine - 7)))
  }
  s.clockRuns = false
  endOfPlayClock(s)
  return true
}

export { attackDir }
