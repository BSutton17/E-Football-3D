// Penalties, first set (M4; research/NFL-RULES.md §12). Fouls come out of what physically happens:
//   • holding: a beaten blocker grabs instead of letting his man go (engage.ts);
//   • defensive pass interference: a defender all over the intended receiver as the ball arrives (live.ts);
//   • intentional grounding: a throw-away from inside the tackle box (live.ts);
//   • false start / offside: rare pre-snap jumps; delay of game: a human QB who never hikes.
// The fouled team accepts or declines by comparing the two outcomes in yards and downs (D22).
import { tagOf } from '../teams/apply'
import { crowdPressure } from './presnap'
import { RULES, relYard } from '../constants'
import { emit } from '../events'
import { clamp } from '../math'
import { chance } from '../rng'
import type { Flag, FlagKind, GameState, TeamId } from '../types'

const YARDS: Record<FlagKind, number> = { hold: 10, dpi: 0, grounding: 10, falseStart: 5, offside: 5, delay: 5 }
const NAME: Record<FlagKind, string> = {
  hold: 'Holding, offense',
  dpi: 'Pass interference, defense',
  grounding: 'Intentional grounding',
  falseStart: 'False start',
  offside: 'Offside, defense',
  delay: 'Delay of game',
}

/** Throw a flag during a live play (one per kind per play). */
export function flag(s: GameState, kind: FlagKind, team: TeamId, spotZ: number, by = -1): void {
  const play = s.play
  if (!play || play.flags.some((f) => f.kind === kind)) return
  play.flags.push({ kind, team, spotZ, by })
  emit(s, 'penalty', by, team, 'FLAG')
}

/** Move the ball for a foul, never more than half the distance to the offending team's goal. */
function walk(s: GameState, fouler: TeamId, yards: number): number {
  const off = s.sit.possession
  const yl = s.sit.yardLine
  const n = fouler === off ? -Math.min(yards, yl / 2) : Math.min(yards, (100 - yl) / 2)
  s.sit.yardLine = clamp(Math.round((yl + n) * 2) / 2, 1, 99)
  return n
}

function count(s: GameState, team: TeamId, yards: number): void {
  s.stats.penalties[team]++
  s.stats.penaltyYds[team] += Math.abs(Math.round(yards))
}

/**
 * Pre-snap fouls, rolled at the moment of the snap. Returns the foul if one happened (the play doesn't
 * happen; the caller lines up again).
 */
export function preSnapFoul(s: GameState, humanQbDelay: boolean, forced?: FlagKind): FlagKind | null {
  const off = s.sit.possession
  const def = (1 - off) as TeamId
  let kind: FlagKind | null = forced ?? null
  if (kind) {
    // decided by the caller (a hard count)
  } else if (humanQbDelay) kind = 'delay'
  // A loud road crowd: the visiting line can't hear the count (up to 3× the false starts).
  else if (chance(s.rng, 0.007 * (1 + 2 * crowdPressure(s)))) kind = 'falseStart'
  else if (chance(s.rng, 0.006)) kind = 'offside'
  if (!kind) return null
  const fouler = kind === 'offside' ? def : off
  const n = walk(s, fouler, YARDS[kind])
  s.sit.distance = clamp(Math.round(s.sit.distance - n), 0, 99)
  if (s.sit.distance <= 0) {
    s.sit.down = 1
    s.sit.distance = Math.min(RULES.FIRST_DOWN_YARDS, 100 - s.sit.yardLine)
  }
  count(s, fouler, n)
  emit(s, 'penalty', -1, fouler, `${NAME[kind]}, ${Math.abs(Math.round(n))} yards. Replay ${['1st', '2nd', '3rd', '4th'][s.sit.down - 1]} down.`)
  return kind
}

/**
 * After a scrimmage play: enforce accepted fouls. Returns true if the play's result was replaced by the
 * penalty (the caller then skips the normal down/distance update).
 */
export function enforceAfterPlay(s: GameState, gain: number): boolean {
  const play = s.play!
  if (!play.flags.length) return false
  const off = s.sit.possession
  const def = (1 - off) as TeamId
  const offFlags = play.flags.filter((f) => f.team === off)
  const defFlags = play.flags.filter((f) => f.team === def)
  const res = play.result
  // Offsetting: replay the down.
  if (offFlags.length && defFlags.length) {
    emit(s, 'penalty', -1, -1, 'Offsetting penalties. Replay the down.')
    return true
  }
  const f: Flag = (offFlags[0] ?? defFlags[0])!
  const startYL = s.sit.yardLine
  if (play.penaltyChoice === 'decline') {
    emit(s, 'penalty', -1, f.team, 'Penalty declined')
    return false
  }
  const forced = play.penaltyChoice === 'accept'
  if (f.team === def) {
    // Pass interference: the offense takes it unless the play itself was better (a catch for more).
    const caught = res !== 'incomplete' && !play.turnover
    let spot = clamp(Math.round(relYard(f.spotZ, play.dir)), startYL + 1, 99)
    if (relYard(f.spotZ, play.dir) >= 100) spot = 99
    if (!forced && caught && gain >= spot - startYL) return false
    if (!forced && res === 'td' && !play.turnover) return false
    if (play.turnover) s.stats.ints[def] = Math.max(0, s.stats.ints[def] - 1)
    count(s, def, spot - startYL)
    s.sit.yardLine = spot
    s.sit.down = 1
    s.sit.distance = Math.min(RULES.FIRST_DOWN_YARDS, 100 - spot)
    emit(s, 'penalty', f.by, def, `${NAME[f.kind]}: ${spot - startYL} yards, automatic first down`)
    return true
  }
  // An offensive foul: the defense accepts unless the play was already worse for the offense.
  if (!forced) {
    if (play.turnover || res === 'safety') return false
    if (f.kind === 'hold' && res === 'sack' && gain <= -YARDS.hold) return false
    if (f.kind === 'hold' && res === 'incomplete' && s.sit.down === 4) return false
  }
  if (f.kind === 'grounding') {
    // Loss of down, 10 yards or the spot of the pass, whichever is worse.
    const spotYL = relYard(f.spotZ, play.dir)
    const back = Math.max(YARDS.grounding, startYL - spotYL)
    const n = walk(s, off, back)
    count(s, off, n)
    s.sit.down++
    s.sit.distance = clamp(Math.round(s.sit.distance - n), 1, 99)
    emit(s, 'penalty', f.by, off, `${NAME[f.kind]}: loss of down, ${Math.abs(Math.round(n))} yards`)
    if (s.sit.down > RULES.DOWNS) return false
    return true
  }
  const n = walk(s, off, YARDS[f.kind])
  count(s, off, n)
  s.sit.distance = clamp(Math.round(s.sit.distance - n), 1, 99)
  const by = f.by >= 0 ? ` (${tagOf(s.players[f.by]!)})` : ''
  emit(s, 'penalty', f.by, off, `${NAME[f.kind]}${by}: ${Math.abs(Math.round(n))} yards, replay the down`)
  return true
}

/** The foul the human would be asked about after this play, or null (no flags, or offsetting). */
export function choosableFoul(s: GameState): Flag | null {
  const play = s.play
  if (!play || !play.flags.length) return null
  const off = s.sit.possession
  const offFlags = play.flags.filter((f) => f.team === off)
  const defFlags = play.flags.filter((f) => f.team !== off)
  if (offFlags.length && defFlags.length) return null
  return (offFlags[0] ?? defFlags[0])!
}

export function foulName(kind: FlagKind): string {
  return NAME[kind]
}
