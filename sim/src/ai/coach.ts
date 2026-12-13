// The computer coach: situational play calling (research §3 in CATCHING-TACKLING-PLAYCALLING.md) and
// fourth-down decisions. The defensive coach decides from the situation only, never from the
// offense's call (E-Football-Two lesson 1).
import { FIELD } from '../constants'
import { random, type RngState } from '../rng'
import type { GameState, PlayCall } from '../types'
import { DEF_BY_ID, DEF_CALLS, defKind } from '../plays/defense'
import { PLAYBOOK, PLAY_BY_ID, type OffPlay } from '../plays/playbook'

function weighted<T>(rng: RngState, items: [T, number][]): T {
  const total = items.reduce((a, [, w]) => a + Math.max(0, w), 0)
  let r = random(rng) * total
  for (const [it, w] of items) {
    r -= Math.max(0, w)
    if (r <= 0) return it
  }
  return items[items.length - 1][0]
}

/** Recently called plays, per team, so the coach doesn't run the same thing four times in a row. */
function memory(s: GameState): string[][] {
  return s.recentCalls
}

/** How likely the coach is to pass in this situation (0..1). */
export function passRate(s: GameState): number {
  const { down, distance, yardLine, quarter, clock, score, possession } = s.sit
  let p = 0.55
  if (down === 1) p = 0.52
  if (down === 2) p = distance >= 7 ? 0.65 : distance <= 3 ? 0.42 : 0.55
  if (down >= 3) p = distance >= 7 ? 0.86 : distance <= 2 ? 0.35 : 0.68
  if (yardLine >= 98 && distance <= 2) p = 0.3
  // Late in the game: losing → pass; leading → run.
  const margin = score[possession] - score[1 - possession]
  if (quarter >= 4 && clock < 150) {
    if (margin < 0) p = Math.max(p, 0.85)
    else if (margin > 0) p = Math.min(p, 0.3)
  }
  return p
}

/** Situational weight for every play of one kind (pass or run). */
function offenseWeights(s: GameState, pass: boolean): [OffPlay, number][] {
  const { down, distance, yardLine } = s.sit
  const mem = memory(s)[s.sit.possession]
  const goal = yardLine >= 97
  const short = distance <= 2
  const toGoal = 100 - yardLine
  const candidates: [OffPlay, number][] = []
  for (const play of PLAYBOOK) {
    const isPass = play.kind !== 'run'
    if (isPass !== pass) continue
    let w = 1
    if (play.id === 'kneel') continue // only the clock plan calls it (D79)
    if (play.id === 'sneak') w = short && distance <= 1 && (down >= 3 || goal) ? 3 : 0
    if (play.id === 'diveGoal') w = goal || (short && down >= 3) ? 3 : 0.15
    if (play.tags.includes('goalLine') && !goal && !short) w *= 0.1
    if (short && play.tags.includes('short')) w *= 2.5
    if (distance >= 8 && pass) {
      if (play.tags.includes('deep')) w *= 1.8
      if (play.tags.includes('quick') || play.kind === 'screen') w *= down >= 3 ? 0.6 : 1
    }
    if (goal && play.tags.includes('deep')) w *= 0.2
    // Authored routes can't run through the back of the end zone (E-Football-Two recommend.js).
    if (play.paths && toGoal < 20) {
      const deepest = Math.max(...Object.values(play.paths).flatMap((p) => p!.map((q) => q[1])))
      if (deepest > toGoal + 8) w *= 0.15
    }
    if (play.kind === 'screen') w *= 0.55
    if (play.kind === 'pa' && down <= 2 && distance <= 10) w *= 1.5
    if (play.kind === 'pa' && down >= 3) w *= 0.3
    // The core book is hand-tuned for this engine; keep it in the mix next to the 150 ported plays.
    if (play.source !== 'efb2') w *= pass ? 5 : 2
    // Motion plays (D96): a little more often, so they show up on the menu and in the coach's calls.
    if (play.motion) w *= 1.5
    if (mem.includes(play.id)) w *= 0.25
    candidates.push([play, w])
  }
  return candidates
}

/** Mirror toward the wide side of the field most of the time (more room for the play side). */
function pickMirror(s: GameState, rng: RngState): 1 | -1 {
  const wide: 1 | -1 = s.sit.ballX < FIELD.CENTER_X - 0.5 ? 1 : s.sit.ballX > FIELD.CENTER_X + 0.5 ? -1 : random(rng) < 0.5 ? 1 : -1
  return random(rng) < 0.7 ? wide : (-wide as 1 | -1)
}

/** Is the human a receiver on the team calling this play? (Then the coach leans to the pass.) */
function humanReceiverOnOffense(s: GameState): boolean {
  return s.humans.some((h) => h.team === s.sit.possession && h.offPos === 'WR')
}

/**
 * With a human receiver the coach leans a little to the pass, and never calls a third run in a row
 * outside the red zone (user request: a receiver who never sees the ball has nothing to play).
 */
export function receiverPassRate(s: GameState): number {
  const base = passRate(s)
  if (!humanReceiverOnOffense(s)) return base
  if (s.sit.yardLine < 80) {
    const mem = memory(s)[s.sit.possession]
    const last2 = mem.slice(-2)
    if (last2.length === 2 && last2.every((id) => PLAY_BY_ID[id]?.kind === 'run')) return 1
  }
  return Math.min(0.95, base + 0.08)
}

export function chooseOffense(s: GameState, rng: RngState): { id: string; mirror: 1 | -1 } {
  const pass = random(rng) < receiverPassRate(s)
  const candidates = offenseWeights(s, pass)
  const play = weighted(rng, candidates.length ? candidates : [[PLAYBOOK[0], 1]])
  const mem = memory(s)[s.sit.possession]
  mem.push(play.id)
  if (mem.length > 3) mem.shift()
  return { id: play.id, mirror: pickMirror(s, rng) }
}

/**
 * The three plays on the play-call screen (E-Football-Two's shortlist): the coach's own call first, then
 * two more from DIFFERENT formations, so three cards are three real choices. A run and a pass are both on
 * the menu unless the situation rules one out.
 */
export function offerOffense(s: GameState, rng: RngState, coachId: string): string[] {
  const out = [coachId]
  const forms = new Set([PLAY_BY_ID[coachId]?.formation])
  const rate = receiverPassRate(s)
  const coachPass = PLAY_BY_ID[coachId]?.kind !== 'run'
  const wantPass = [!coachPass, random(rng) < rate]
  if (rate > 0.85) wantPass[0] = true
  if (rate >= 1) wantPass[1] = true
  if (rate < 0.2) wantPass[0] = false
  for (const pass of wantPass) {
    const pool = offenseWeights(s, pass).filter(([p]) => !out.includes(p.id) && !forms.has(p.formation))
    if (!pool.length) continue
    const p = weighted(rng, pool)
    out.push(p.id)
    forms.add(p.formation)
  }
  return out
}

function defenseWeights(s: GameState): Record<string, number> {
  const { down, distance, yardLine, quarter, clock, score, possession } = s.sit
  const w: Record<string, number> = { cover3: 26, cover1: 13, cover2: 11, cover4: 11, tampa2: 7, cover3n: 8, cover2man: 6, fireZone: 4, cover0: 2, goalLine: 0, cover6: 6, cover9: 5, samBlitz: 3, midBlitz: 3, willBlitz: 3, safetyBlitz: 2, nickelBlitz: 2, creeper: 3 }
  if (down >= 3 && distance >= 7) {
    w.cover1 += 8
    w.cover2man += 8
    w.fireZone += 6
    w.cover0 += 4
    w.cover4 += 6
    w.willBlitz += 4
    w.nickelBlitz += 3
    w.creeper += 4
  }
  if (distance <= 2) {
    w.cover1 += 10
    w.cover0 += 5
    w.cover2 -= 6
    w.cover4 -= 6
  }
  if (yardLine >= 80) {
    w.cover1 += 10
    w.cover0 += 4
    w.fireZone += 4
  }
  if (yardLine >= 96 && distance <= 3) w.goalLine = 60
  // Defending a lead late: deep zones.
  const defMargin = score[1 - possession] - score[possession]
  if (quarter >= 4 && clock < 150 && defMargin > 0) {
    w.cover4 += 25
    w.cover2 += 10
    w.cover0 = 0
  }
  // A human corner on this defense (D94): lean toward man coverage, so he gets a receiver of his own
  // to cover. Man calls (any call with the man tag, blitzes included) go from about 1 in 5 to about 2
  // in 5.
  if (s.players.some((p) => p.human && p.team !== possession && p.pos === 'CB')) {
    for (const d of DEF_CALLS) if (d.tags.includes('man') && (w[d.id] ?? 0) > 0) w[d.id] *= MAN_FOR_HUMAN_CB
  }
  return w
}

/** How much more often the computer calls man when a human plays corner (D94). */
export const MAN_FOR_HUMAN_CB = 2.5

export function chooseDefense(s: GameState, rng: RngState): string {
  const w = defenseWeights(s)
  return weighted(rng, DEF_CALLS.map((d) => [d.id, w[d.id] ?? 1] as [string, number]))
}

/** Three defensive calls: always one zone, one man and one pressure (E-Football-Two recommend.js), the
 *  coach's own call in its bucket. */
export function offerDefense(s: GameState, rng: RngState, coachId: string): string[] {
  const w = defenseWeights(s)
  const coachKind = DEF_BY_ID[coachId] ? defKind(DEF_BY_ID[coachId]) : ''
  const out: string[] = []
  for (const kind of ['zone', 'man', 'blitz'] as const) {
    if (kind === coachKind) {
      out.push(coachId)
      continue
    }
    const pool = DEF_CALLS.filter((d) => defKind(d) === kind && (w[d.id] ?? 1) > 0).map((d) => [d.id, w[d.id] ?? 1] as [string, number])
    if (pool.length) out.push(weighted(rng, pool))
  }
  return out
}

export function coachCall(s: GameState, rng: RngState): PlayCall {
  const o = chooseOffense(s, rng)
  return { offense: o.id, defense: chooseDefense(s, rng), mirror: o.mirror }
}

export type FourthDown = 'go' | 'punt' | 'fg'

/** Fourth-down decision (a simple version of the modern, more aggressive charts). */
export function fourthDown(s: GameState): FourthDown {
  const { distance, yardLine, quarter, clock, score, possession } = s.sit
  const margin = score[possession] - score[1 - possession]
  const fgDist = 100 - yardLine + 17
  const desperate = quarter >= 4 && clock < 180 && margin < 0
  if (desperate && !(margin >= -3 && fgDist <= 50 && clock < 20)) return 'go'
  if (distance <= 1 && yardLine >= 45) return 'go'
  if (distance <= 2 && yardLine >= 60 && yardLine < 67) return 'go'
  if (fgDist <= 52) return 'fg'
  if (yardLine >= 60) return distance <= 3 ? 'go' : 'punt'
  return 'punt'
}
