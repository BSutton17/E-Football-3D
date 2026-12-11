// The computer coach: situational play calling (research §3 in CATCHING-TACKLING-PLAYCALLING.md) and
// fourth-down decisions. The defensive coach decides from the situation only, never from the
// offense's call (E-Football-Two lesson 1).
import { FIELD } from '../constants'
import { random, type RngState } from '../rng'
import type { GameState, PlayCall } from '../types'
import { DEF_CALLS } from '../plays/defense'
import { PLAYBOOK, type OffPlay } from '../plays/playbook'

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

export function chooseOffense(s: GameState, rng: RngState): { id: string; mirror: 1 | -1 } {
  const { down, distance, yardLine } = s.sit
  const mem = memory(s)[s.sit.possession]
  const pass = random(rng) < passRate(s)
  const goal = yardLine >= 97
  const short = distance <= 2
  const candidates: [OffPlay, number][] = []
  for (const play of PLAYBOOK) {
    const isPass = play.kind !== 'run'
    if (isPass !== pass) continue
    let w = 1
    if (play.id === 'sneak') w = short && distance <= 1 && (down >= 3 || goal) ? 3 : 0
    if (play.id === 'diveGoal') w = goal || (short && down >= 3) ? 3 : 0.15
    if (play.tags.includes('goalLine') && !goal && !short) w *= 0.1
    if (short && play.tags.includes('short')) w *= 2.5
    if (distance >= 8 && pass) {
      if (play.tags.includes('deep')) w *= 1.8
      if (play.tags.includes('quick') || play.kind === 'screen') w *= down >= 3 ? 0.6 : 1
    }
    if (goal && play.tags.includes('deep')) w *= 0.2
    if (play.kind === 'screen') w *= 0.55
    if (play.kind === 'pa' && down <= 2 && distance <= 10) w *= 1.5
    if (play.kind === 'pa' && down >= 3) w *= 0.3
    if (mem.includes(play.id)) w *= 0.25
    candidates.push([play, w])
  }
  const play = weighted(rng, candidates.length ? candidates : [[PLAYBOOK[0], 1]])
  mem.push(play.id)
  if (mem.length > 3) mem.shift()
  // Mirror toward the wide side of the field most of the time (more room for the play side).
  const wide: 1 | -1 = s.sit.ballX < FIELD.CENTER_X - 0.5 ? 1 : s.sit.ballX > FIELD.CENTER_X + 0.5 ? -1 : random(rng) < 0.5 ? 1 : -1
  const mirror: 1 | -1 = random(rng) < 0.7 ? wide : (-wide as 1 | -1)
  return { id: play.id, mirror }
}

export function chooseDefense(s: GameState, rng: RngState): string {
  const { down, distance, yardLine, quarter, clock, score, possession } = s.sit
  const w: Record<string, number> = { cover3: 30, cover1: 15, cover2: 12, cover4: 12, tampa2: 8, cover3n: 9, cover2man: 7, fireZone: 5, cover0: 2, goalLine: 0 }
  if (down >= 3 && distance >= 7) {
    w.cover1 += 8
    w.cover2man += 8
    w.fireZone += 6
    w.cover0 += 4
    w.cover4 += 6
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
  return weighted(rng, DEF_CALLS.map((d) => [d.id, w[d.id] ?? 1] as [string, number]))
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
