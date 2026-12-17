// The computer coaches' clock management (D79; NFL-RULES.md §6a): when to hurry and when to milk the
// clock, when to kneel it out, when to stop the clock for a field goal at the end of a half, and when to
// call timeouts. Pure decisions on the game state; flow.ts acts on them.
import type { GameState, TeamId } from '../types'

export const CLOCK = {
  /** Between-plays runoff multipliers: a hurry-up offense snaps fast; a team milking the clock uses
   *  nearly the whole play clock. */
  hurry: 0.45,
  milk: 1.35,
  /** Longest field goal the coach will try at the end of a half (yd). */
  fgMax: 52,
  /** Kick now if the clock is this low (s): there's no time for another play first. */
  kickNow: 10,
  /** At the end of a half, leave this much for the kick when the runoff would run it out. */
  leaveForKick: 3,
}

/** A real-NFL time (s) scaled to this game's quarter length (same as flow.ts lateSecs). */
export function scaled(s: GameState, real: number): number {
  return Math.max(20, Math.round((real * s.quarterLen) / 900))
}

function margin(s: GameState, team: TeamId): number {
  return s.sit.score[team] - s.sit.score[1 - team]
}

/** How the team with the ball treats the clock between plays. */
export function clockMode(s: GameState): 'hurry' | 'milk' | 'normal' {
  const { quarter: q, clock, yardLine } = s.sit
  const m = margin(s, s.sit.possession)
  if (q >= 4 && m < 0 && clock <= scaled(s, 300)) return 'hurry'
  if (q >= 4 && m <= -9 && clock <= scaled(s, 600)) return 'hurry'
  // A drive before the half, once it's out of its own end.
  if (q === 2 && clock <= scaled(s, 120) && yardLine >= 35) return 'hurry'
  if (q >= 4 && m > 0 && clock <= scaled(s, 360)) return 'milk'
  return 'normal'
}

/** Seconds that come off between plays in this mode. */
export function runoffFor(s: GameState, base: number): number {
  const mode = clockMode(s)
  return base * (mode === 'hurry' ? CLOCK.hurry : mode === 'milk' ? CLOCK.milk : 1)
}

/**
 * Victory formation: the team ahead can kneel out the clock when the defense can't stop it enough.
 * Each kneel runs a full (milked) play clock unless the defense uses a timeout, so from this down the
 * offense gets (4 − down − defense timeouts) runoffs before it would have to give the ball back.
 */
export function canKneelOut(s: GameState, base: number): boolean {
  const { quarter: q, clock, down } = s.sit
  const off = s.sit.possession
  if (q < 4 && q !== 2) return false
  if (margin(s, off) <= 0 && q >= 4) return false
  // Before the half, only from his own side of the field (nothing to gain by risking a turnover).
  if (q === 2 && s.sit.yardLine >= 50) return false
  const stops = 4 - down - s.timeouts[(1 - off) as TeamId]
  if (stops < 1) return false
  return clock <= base * CLOCK.milk * stops + 1
}

/** Points are worth kicking for at the end of this half (and a kneel isn't the better answer). */
function wantsFieldGoal(s: GameState): boolean {
  const { quarter: q } = s.sit
  const m = margin(s, s.sit.possession)
  if (q === 2) return true
  // End of the game: tied or down by a field goal or less. (Ahead, he kneels or runs; down more, a
  // field goal doesn't help.)
  return q >= 4 && m <= 0 && m >= -3
}

export function inFieldGoalRange(s: GameState): boolean {
  return 100 - s.sit.yardLine + 17 <= CLOCK.fgMax
}

/** Kick the field goal now, whatever the down: the half is about to end. */
export function endOfHalfKick(s: GameState): boolean {
  if (s.ot) return false
  const end = s.sit.quarter === 2 || s.sit.quarter >= 4
  return end && s.sit.clock > 0 && s.sit.clock <= CLOCK.kickNow && wantsFieldGoal(s) && inFieldGoalRange(s)
}

/**
 * After a play, at the end of a half: the runoff would run the clock out on a team in field goal range
 * that wants the points. Returns 'timeout' (stop it now), 'hurry' (the kicking unit sprints on; the
 * clock is left at a few seconds), or null.
 */
export function saveTimeForKick(s: GameState, runoff: number): 'timeout' | 'hurry' | null {
  if (s.ot) return null
  const end = s.sit.quarter === 2 || s.sit.quarter >= 4
  if (!end || s.sit.clock - runoff > CLOCK.leaveForKick || s.sit.clock <= 0) return null
  if (!wantsFieldGoal(s) || !inFieldGoalRange(s)) return null
  return s.timeouts[s.sit.possession] > 0 ? 'timeout' : 'hurry'
}

/** Which team (if any) calls a timeout after an in-bounds play with the clock running. */
export function timeoutCaller(s: GameState, base: number): TeamId | null {
  const { quarter: q, clock, yardLine } = s.sit
  const off = s.sit.possession
  const def = (1 - off) as TeamId
  const m = margin(s, off)
  const late = (q === 2 || q >= 4) && clock <= scaled(s, 120) * 1.6
  if (!late || clock <= 0) return null
  let who: TeamId | null = null
  if (q >= 4) {
    if (m < 0) who = off // behind: save time
    else if (m <= 8 && !canKneelOut(s, base)) who = def // ahead by one score: get the ball back
  } else if (q === 2 && yardLine >= 45) who = off // a drive to score before the half
  return who !== null && s.timeouts[who] > 0 ? who : null
}

/**
 * D115: the coach's onside-kick decision (NFL-RULES.md §7). He kicks deep if, after a stop, there is
 * still time to score all the points he needs; if not, he goes onside, the only way to save the time a
 * defensive stop costs. Declared onside kicks are recovered ~6–10% of the time in the NFL (2024–25), so
 * kicking deep is right whenever the clock allows it. Only when trailing in the 4th quarter (or overtime).
 * `runoff` is the between-plays runoff (s) of a normal snap.
 */
export const ONSIDE_PLAN = { playT: 6, driveT: 75, maxBehind: 24, warning: 60 }
export function onsideDecision(s: GameState, team: TeamId, runoff: number): boolean {
  const behind = -margin(s, team)
  if (s.sit.quarter < 4 || behind <= 0 || behind > ONSIDE_PLAN.maxBehind) return false
  const scores = Math.ceil(behind / 8)
  // The other team's possession after a deep kick: three plays and a punt, milking the clock between
  // them unless our timeouts (or the 1-minute warning, a free one) stop it.
  const warn = s.sit.clock > ONSIDE_PLAN.warning ? 1 : 0
  const gaps = 3 - Math.min(3, s.timeouts[team] + warn)
  const stopCost = 4 * ONSIDE_PLAN.playT + gaps * runoff * CLOCK.milk
  return s.sit.clock < scores * (stopCost + ONSIDE_PLAN.driveT)
}
