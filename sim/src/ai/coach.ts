// The computer coach: situational play calling (research §3 in CATCHING-TACKLING-PLAYCALLING.md) and
// fourth-down decisions. The defensive coach decides from the situation only, never from the
// offense's call (E-Football-Two lesson 1).
import { FIELD } from '../constants'
import { random, type RngState } from '../rng'
import type { GameState, PlayCall } from '../types'
import { DEF_BY_ID, DEF_CALLS, ZONES, defKind, type DefCall } from '../plays/defense'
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

// ── What a play looks like to the coach (D106) ─────────────────────────────────────────────────────
// The user: "Why are we calling cover four on 1st and goal from the 1. Why are we calling four verts on
// 4th and 1". The old coach nudged weights by a play's tags; a play with no tag for the situation could
// still come up. Now every pass play is judged by the depth of its routes (is anyone near the sticks? is
// every route deep? do they fit in the end zone?) and every defense by its shape (how many deep, how
// many rush, man or zone, heavy or light front). See CATCHING-TACKLING-PLAYCALLING.md §3.

/** Where a route is usually caught, in yards past the line of scrimmage. */
export const ROUTE_DEPTH: Record<string, number> = {
  flat: 2, drag: 4, quick_out: 4.5, return: 3, cross: 9, go: 20, fade: 16, seam: 18, angle: 5, delay: 6,
  swing: 0, check_down: 2, flare: 2, hitch: 5, slant: 6, zig: 5, curl: 10, out: 10, comeback: 12, dig: 12,
  post: 19, corner: 18, wheel: 16, deep_cross: 16, texas: 7, slip: -1, tunnel: 0, bubble: 0,
}

/** The catch depth of each receiver's route in a pass play (blocks left out), primary read first. */
export function routeDepths(play: OffPlay): { primary: number; depths: number[] } {
  const depthOf = (role: string): number | null => {
    const name = play.routes[role as keyof typeof play.routes]
    if (!name || name === 'block') return null
    const path = play.paths?.[role as keyof typeof play.paths]
    if (path?.length) {
      // An authored route: where it breaks, or its far end for a vertical (capped like a go route).
      const deepest = Math.max(...path.map((q) => q[1]))
      return Math.min(20, ROUTE_SETTLES.has(name) ? deepest : Math.max(ROUTE_DEPTH[name] ?? deepest, Math.min(deepest, 20)))
    }
    return ROUTE_DEPTH[name] ?? 8
  }
  const depths: number[] = []
  for (const role of Object.keys(play.routes)) {
    const d = depthOf(role)
    if (d !== null) depths.push(d)
  }
  const first = play.screen ? play.screen.target : play.reads[0]
  return { primary: (first && depthOf(first)) ?? depths[0] ?? 0, depths }
}
const ROUTE_SETTLES = new Set(['curl', 'comeback', 'hitch', 'check_down', 'flat', 'return', 'out', 'quick_out', 'texas', 'angle', 'delay', 'dig', 'drag', 'cross', 'slant'])

/** The situation, as the coach reads it. */
export function situation(s: GameState) {
  const { down, distance, yardLine } = s.sit
  const toGoal = 100 - yardLine
  /** Yards needed for a first down (or the score, goal to go). */
  const need = Math.min(distance, toGoal)
  return {
    down,
    need,
    toGoal,
    goal: toGoal <= 3,
    inside10: toGoal <= 10,
    redZone: toGoal <= 20,
    short: need <= 2,
    long: need >= 8,
    /** A down the offense must convert or give the ball up (3rd, or 4th going for it). */
    money: down >= 3,
    backedUp: yardLine <= 5,
  }
}

const HEAVY = new Set(['goalLine', 'iForm'])
const UNDER_CENTER = new Set(['goalLine', 'iForm', 'singleback'])

/** How well a pass play fits the situation (a multiplier). */
export function passFit(play: OffPlay, s: GameState): number {
  const st = situation(s)
  const { primary, depths } = routeDepths(play)
  if (!depths.length) return 1
  const min = Math.min(...depths)
  const room = st.toGoal + 10 // past this, a route runs out of the back of the end zone
  let w = 1
  // Routes that reach the sticks without running far past them.
  const converts = depths.filter((d) => d >= st.need - 0.5 && d <= Math.max(st.need + 14, 18) && d <= room).length
  if (st.money) {
    if (converts === 0) w *= st.need >= 5 ? 0.02 : 0.1
    else w *= 1 + 0.45 * Math.min(converts, 3)
    if (primary >= st.need - 0.5 && primary <= room) w *= 1.8
    else if (st.need >= 6 && primary < st.need - 2) w *= 0.35
    // A short yard to go needs a quick throw: nothing but deep routes is the wrong call (Four Verts on
    // 4th & 1).
    if (st.short && min >= 10) w *= 0.01
    if (st.short && depths.filter((d) => d >= 15).length >= 3) w *= 0.02
    if (st.short && primary > 12) w *= 0.15
  } else if (st.short) {
    // 1st / 2nd & short: a shot down the field is fine now and then, not the rule.
    if (min >= 10) w *= 0.45
  }
  if (st.long && !st.money && primary < 4) w *= 0.6
  // Near the goal line the field is short: routes that can't fit are dead.
  if (st.inside10) {
    const usable = depths.filter((d) => d <= room).length
    if (usable === 0) w *= 0.02
    else if (min > room) w *= 0.05
    if (play.tags.includes('deep') && st.goal) w *= 0.15
  }
  if (st.goal) {
    if (play.kind === 'pa') w *= 2
    if (play.kind === 'screen') w *= 0.3
  }
  // Backed up at your own goal line: no long-developing drop-backs.
  if (st.backedUp && min >= 10) w *= 0.3
  return w
}

/** How well a run fits the situation (a multiplier). */
export function runFit(play: OffPlay, s: GameState): number {
  const st = situation(s)
  const scheme = play.run?.scheme
  let w = 1
  if (st.short && (st.money || st.goal)) {
    w *= ({ sneak: 1, dive: 3, power: 3, insideZone: 2.2, counter: 1.1, outsideZone: 0.5, jetSweep: 0.35, draw: 0.15 } as Record<string, number>)[scheme ?? ''] ?? 1
    if (HEAVY.has(play.formation)) w *= 2.2
    else if (UNDER_CENTER.has(play.formation)) w *= 1.4
    else w *= 0.6
  } else if (st.short) {
    if (scheme === 'draw') w *= 0.4
    if (HEAVY.has(play.formation)) w *= 1.5
  }
  if (st.long && st.money) w *= scheme === 'draw' ? 3 : 0.5
  else if (st.long) w *= scheme === 'draw' ? 1.8 : scheme === 'counter' ? 1.2 : 1
  if (st.goal && scheme === 'jetSweep') w *= 0.6
  if (st.goal && !HEAVY.has(play.formation)) w *= 0.6
  return w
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
      if (play.tags.includes('deep')) w *= 1.4
      if (play.tags.includes('quick') || play.kind === 'screen') w *= down >= 3 ? 0.6 : 1
    }
    // Authored routes can't run through the back of the end zone (E-Football-Two recommend.js).
    if (play.paths && toGoal < 20) {
      const deepest = Math.max(...Object.values(play.paths).flatMap((p) => p!.map((q) => q[1])))
      if (deepest > toGoal + 8) w *= 0.15
    }
    if (play.kind === 'screen') w *= 0.55
    if (play.kind === 'pa' && down <= 2 && distance <= 10) w *= 1.5
    if (play.kind === 'pa' && down >= 3) w *= 0.3
    w *= pass ? passFit(play, s) : runFit(play, s)
    // The core book is hand-tuned for this engine; keep it in the mix next to the 150 ported plays.
    if (play.source !== 'efb2') w *= pass ? 5 : 2
    // Motion plays (D96): a little more often, so they show up on the menu and in the coach's calls.
    // (D114: 15 of them now, so only a little.)
    if (play.motion) w *= 1.15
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

/** A defensive call's shape, for the coach. */
export function defShape(d: DefCall) {
  let deep = 0
  let rush = 0
  for (const j of Object.values(d.jobs)) {
    if (j?.kind === 'zone' && ZONES[j.zone].deep) deep++
    if (j?.kind === 'rush') rush++
  }
  // Safeties high at the snap: two (halves, quarters, split-field) or one (Cover 1 / Cover 3) or none.
  const high = d.tags.includes('twoHigh') ? 2 : d.tags.includes('oneHigh') ? 1 : deep >= 2 ? 2 : deep
  return { deep, high, rush, man: d.tags.includes('man'), blitz: d.tags.includes('blitz'), heavy: HEAVY_FRONTS.has(d.front), light: LIGHT_FRONTS.has(d.front) }
}
const HEAVY_FRONTS = new Set<string>(['goal', '46', '43', '34'])
const LIGHT_FRONTS = new Set<string>(['dime', 'quarter'])

/** How well a defense fits the situation (a multiplier). Situation only, never the offense's call. */
export function defFit(d: DefCall, s: GameState): number {
  const st = situation(s)
  const sh = defShape(d)
  const { quarter, clock, score, possession } = s.sit
  const goalCall = d.tags.includes('goalLine')
  let w = 1
  if (st.goal) {
    // At the goal line there's no deep part of the field to protect: stack the box, play tight man.
    if (sh.deep >= 2) w *= 0
    else if (sh.deep === 1) w *= 0.4
    if (goalCall) w *= 12
    if (sh.man) w *= 1.6
    if (sh.blitz) w *= 1.5
    if (sh.light) w *= 0
  } else if (st.inside10) {
    if (sh.high >= 2 && sh.deep >= 4) w *= 0.25
    if (goalCall) w *= st.short ? 6 : 0.3
    if (sh.man) w *= 1.5
    if (sh.light) w *= 0.2
  } else if (goalCall) {
    // The goal-line front only on a yard or less to go.
    w *= st.short && st.money && st.need <= 1 ? 2.5 : 0
  }
  if (st.short && st.money) {
    // 3rd / 4th & short: load up against the run and the quick throw.
    if (sh.high >= 2) w *= 0.06
    else if (sh.deep >= 3) w *= 0.5
    if (sh.man) w *= 1.6
    if (sh.blitz) w *= 1.5
    if (sh.heavy) w *= 1.6
    if (sh.light) w *= 0.05
  } else if (st.short) {
    if (sh.high >= 2) w *= 0.4
    if (sh.light) w *= 0.3
  }
  if (st.long && st.money) {
    // 3rd / 4th & long: keep everything in front of the sticks.
    if (sh.deep >= 2) w *= 1.8
    if (sh.deep === 0) w *= 0.3
    if (sh.light) w *= 3
    if (sh.heavy && !sh.blitz) w *= 0.6
  } else if (st.long) {
    if (sh.deep >= 2) w *= 1.3
    if (sh.light) w *= 1.3
  } else if (!st.short && st.money) {
    // 3rd & medium: tight coverage on the sticks, some pressure.
    if (sh.man) w *= 1.3
    if (sh.blitz) w *= 1.2
  }
  if (st.redZone && !st.inside10 && sh.man) w *= 1.3
  // Prevent (seven backs) only on very long yardage or to protect a lead late (below).
  const prevent = d.tags.includes('prevent')
  if (prevent) w *= st.money && st.need >= 15 && !st.redZone ? 3 : 0.05
  // Defending a lead late: deep zones, no all-out pressure.
  const defMargin = score[1 - possession] - score[possession]
  if (quarter >= 4 && clock < 150 && defMargin > 0 && !st.inside10) {
    if (prevent) w *= defMargin <= 8 ? 1500 : 500
    if (sh.deep >= 2) w *= 2.5
    if (sh.deep === 0) w *= 0
    if (sh.blitz) w *= 0.4
  }
  return w
}

function defenseWeights(s: GameState): Record<string, number> {
  const w: Record<string, number> = {}
  for (const d of DEF_CALLS) w[d.id] = (d.freq ?? 3) * defFit(d, s)
  // A human corner on this defense (D94): lean toward man coverage, so he gets a receiver of his own
  // to cover. Man calls (any call with the man tag, blitzes included) go from about 1 in 5 to about 2
  // in 5.
  if (s.players.some((p) => p.human && p.team !== s.sit.possession && p.pos === 'CB')) {
    for (const d of DEF_CALLS) if (d.tags.includes('man') && (w[d.id] ?? 0) > 0) w[d.id] *= MAN_FOR_HUMAN_CB
  }
  return w
}

/** How much more often the computer calls man when a human plays corner (D94). */
export const MAN_FOR_HUMAN_CB = 2.5

export function chooseDefense(s: GameState, rng: RngState): string {
  const w = defenseWeights(s)
  return weighted(rng, DEF_CALLS.map((d) => [d.id, w[d.id] ?? 0] as [string, number]))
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
    const pool = DEF_CALLS.filter((d) => defKind(d) === kind && (w[d.id] ?? 0) > 0).map((d) => [d.id, w[d.id] ?? 0] as [string, number])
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
