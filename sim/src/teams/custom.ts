// The player builder (D27, rebuilt in D81): build your own player instead of taking over the team's
// starter. Pick a body (height and weight inside the position's real range), then raise the ratings that
// matter at the position.
// - Overall is the budget: a built player tops out at 95 OVR. The ratings that matter most at the
//   position weigh most in overall, so they cost the most to raise.
// - Every rating has a ceiling for the position, moved by the body: weight costs speed, acceleration,
//   agility and stamina and buys strength, run power, blocking and tackling; height buys a long stride,
//   blocking and press reach and costs agility (docs/research/NUMBERS.md, "Height and weight by position").
import { clamp } from '../math'
import { defaultRatings, type Pos, type Ratings } from '../ratings'
import type { Player } from '../types'

export type RatingKey = keyof Ratings

/** The ratings you can build at each position, most important first (they weigh most in overall). */
export const CREATOR_RATINGS: Partial<Record<Pos, RatingKey[]>> = {
  QB: ['accuracy', 'throwPower', 'awareness', 'vision', 'speed', 'acceleration', 'agility', 'stamina'],
  RB: ['speed', 'acceleration', 'agility', 'vision', 'runPower', 'catching', 'strength', 'stamina'],
  WR: ['speed', 'acceleration', 'catching', 'routeRunning', 'agility', 'strength', 'runPower', 'stamina'],
  TE: ['catching', 'routeRunning', 'runBlock', 'passBlock', 'strength', 'speed', 'acceleration', 'stamina'],
  LB: ['tackling', 'awareness', 'coverage', 'speed', 'acceleration', 'strength', 'passRush', 'stamina'],
  CB: ['coverage', 'speed', 'acceleration', 'press', 'awareness', 'agility', 'catching', 'tackling'],
  S: ['coverage', 'awareness', 'speed', 'tackling', 'acceleration', 'catching', 'press', 'strength'],
  DE: ['passRush', 'strength', 'speed', 'acceleration', 'tackling', 'awareness', 'agility', 'stamina'],
}

/** The highest overall a built player can have (the user's call). */
export const CREATOR_MAX_OVR = 95

export interface SizeRange {
  /** Median height (in) and weight (lb) at the position: the default body. */
  h: number
  w: number
  /** Hard limits: the shortest/tallest and lightest/heaviest on a 2026 roster. */
  hMin: number
  hMax: number
  wMin: number
  wMax: number
  /** Typical: 90% of the league's players at the position are inside (p5–p95). */
  hLo: number
  hHi: number
  wLo: number
  wHi: number
}

const size = (h: [number, number, number, number, number], w: [number, number, number, number, number]): SizeRange => ({
  hMin: h[0], hLo: h[1], h: h[2], hHi: h[3], hMax: h[4], wMin: w[0], wLo: w[1], w: w[2], wHi: w[3], wMax: w[4],
})

/** From the 2026 ESPN rosters, all 32 teams: min / p5 / median / p95 / max (NUMBERS.md). */
export const CREATOR_SIZE: Partial<Record<Pos, SizeRange>> = {
  QB: size([70, 72, 75, 77, 78], [192, 205, 219, 236, 252]),
  RB: size([67, 68, 71, 73, 75], [185, 195, 210, 230, 252]),
  WR: size([67, 68, 73, 76, 78], [155, 171, 197, 222, 235]),
  TE: size([74, 75, 77, 78, 80], [225, 236, 250, 264, 271]),
  LB: size([70, 72, 74, 77, 79], [207, 224, 238, 266, 285]),
  CB: size([68, 69, 72, 74, 77], [170, 179, 192, 205, 215]),
  S: size([68, 70, 72, 75, 76], [180, 190, 203, 216, 232]),
  DE: size([73, 74, 76, 78, 80], [222, 243, 265, 301, 336]),
}

/**
 * Each rating's ceiling for a player of the position's median size: what the best at the position
 * reach. Maxing every one is a little over 95 overall, so a build always gives something up.
 */
export const POS_CAP: Partial<Record<Pos, Partial<Ratings>>> = {
  QB: { accuracy: 99, throwPower: 99, awareness: 99, vision: 99, speed: 91, acceleration: 92, agility: 92, stamina: 96 },
  RB: { speed: 97, acceleration: 98, agility: 98, vision: 98, runPower: 96, catching: 94, strength: 90, stamina: 96 },
  WR: { speed: 97, acceleration: 97, catching: 99, routeRunning: 99, agility: 97, strength: 88, runPower: 90, stamina: 97 },
  TE: { catching: 99, routeRunning: 98, runBlock: 97, passBlock: 95, strength: 95, speed: 93, acceleration: 93, stamina: 97 },
  LB: { tackling: 99, awareness: 99, coverage: 95, speed: 94, acceleration: 95, strength: 94, passRush: 95, stamina: 97 },
  CB: { coverage: 99, speed: 97, acceleration: 97, press: 96, awareness: 97, agility: 97, catching: 92, tackling: 88 },
  S: { coverage: 98, awareness: 99, speed: 96, tackling: 97, acceleration: 96, catching: 94, press: 93, strength: 90 },
  DE: { passRush: 99, strength: 98, speed: 92, acceleration: 94, tackling: 97, awareness: 98, agility: 91, stamina: 96 },
}

/**
 * How a ceiling moves per inch (`h`) and per pound (`w`) away from the position's median. Weight and
 * speed: +10 lb is about +0.05 s in the 40 (combine fits), about 1.5 speed. Height lengthens the
 * stride (a little faster at the same weight) and the arms (blocking, press), and costs agility.
 */
export const SIZE_EFFECT: Partial<Record<RatingKey, { h: number; w: number }>> = {
  speed: { h: 0.4, w: -0.15 },
  acceleration: { h: 0, w: -0.12 },
  agility: { h: -0.8, w: -0.1 },
  stamina: { h: 0, w: -0.08 },
  strength: { h: 0.3, w: 0.25 },
  runPower: { h: 0, w: 0.2 },
  runBlock: { h: 0.4, w: 0.2 },
  passBlock: { h: 0.4, w: 0.2 },
  tackling: { h: 0, w: 0.1 },
  press: { h: 0.6, w: 0.12 },
  passRush: { h: 0.3, w: 0.08 },
}

export interface CustomPlayer {
  pos: Pos
  name: string
  num: number
  heightIn: number
  weightLb: number
  ratings: Partial<Ratings>
}

const sizeOf = (pos: Pos): SizeRange => CREATOR_SIZE[pos] ?? size([70, 72, 74, 77, 79], [200, 210, 230, 260, 280])

/** A height and weight inside the position's limits. */
export function clampSize(pos: Pos, heightIn: number, weightLb: number): { heightIn: number; weightLb: number } {
  const z = sizeOf(pos)
  return {
    heightIn: clamp(Math.round(heightIn || z.h), z.hMin, z.hMax),
    weightLb: clamp(Math.round(weightLb || z.w), z.wMin, z.wMax),
  }
}

/** Where each rating starts (and the lowest it can go). */
export function creatorBase(pos: Pos): Ratings {
  const r = defaultRatings(pos)
  for (const k of CREATOR_RATINGS[pos] ?? []) r[k] = clamp(r[k] - 14, 35, 90)
  return r
}

/** The most rating `k` can be at this position for this body. Never below where it starts. */
export function ratingCap(pos: Pos, k: RatingKey, heightIn: number, weightLb: number): number {
  const z = sizeOf(pos)
  const e = SIZE_EFFECT[k]
  const base = creatorBase(pos)[k]
  const top = POS_CAP[pos]?.[k] ?? 95
  const { heightIn: h, weightLb: w } = clampSize(pos, heightIn, weightLb)
  const moved = e ? e.h * (h - z.h) + e.w * (w - z.w) : 0
  return clamp(Math.round(top + moved), base, 99)
}

/** A position-weighted overall: the first ratings in the list count most. Unrounded. */
export function overallRaw(pos: Pos, r: Partial<Ratings>): number {
  const keys = CREATOR_RATINGS[pos] ?? []
  const base = creatorBase(pos)
  let sum = 0
  let wsum = 0
  keys.forEach((k, i) => {
    const w = keys.length - i
    sum += (r[k] ?? base[k]) * w
    wsum += w
  })
  return sum / Math.max(1, wsum)
}

export function creatorOverall(pos: Pos, r: Partial<Ratings>): number {
  return Math.round(overallRaw(pos, r))
}

/** How much overall one point of rating `k` is worth (the first rating costs the most). */
export function ovrPerPoint(pos: Pos, k: RatingKey): number {
  const keys = CREATOR_RATINGS[pos] ?? []
  const i = keys.indexOf(k)
  if (i < 0) return 0
  return (keys.length - i) / ((keys.length * (keys.length + 1)) / 2)
}

/** The most rating `k` can be raised to right now: its ceiling, or as far as the 95 overall allows. */
export function roomFor(c: CustomPlayer, k: RatingKey): number {
  const base = creatorBase(c.pos)
  const cap = ratingCap(c.pos, k, c.heightIn, c.weightLb)
  const now = c.ratings[k] ?? base[k]
  const per = ovrPerPoint(c.pos, k)
  // Overall rounds, so anything under 95.5 shows as 95.
  const spare = CREATOR_MAX_OVR + 0.5 - 1e-6 - overallRaw(c.pos, c.ratings)
  const byOvr = per > 0 ? now + Math.floor(spare / per) : 99
  return Math.max(Math.min(now, cap), Math.min(cap, byOvr))
}

/** Set rating `k` as close to `want` as the ceiling and the overall allow. */
export function setRating(c: CustomPlayer, k: RatingKey, want: number): CustomPlayer {
  const base = creatorBase(c.pos)[k]
  const v = clamp(Math.round(want), base, roomFor(c, k))
  return { ...c, ratings: { ...c.ratings, [k]: v } }
}

/**
 * Make a build legal: the body inside the position's limits, every rating between where it starts and
 * its ceiling for that body, and at most 95 overall (trimming the ratings that count least first).
 */
export function legalize(c: CustomPlayer): CustomPlayer {
  const pos = c.pos
  const base = creatorBase(pos)
  const { heightIn, weightLb } = clampSize(pos, c.heightIn, c.weightLb)
  const keys = CREATOR_RATINGS[pos] ?? []
  const ratings: Partial<Ratings> = {}
  for (const k of keys) ratings[k] = clamp(Math.round(Number(c.ratings?.[k] ?? base[k]) || base[k]), base[k], ratingCap(pos, k, heightIn, weightLb))
  for (let guard = 0; guard < 2000 && creatorOverall(pos, ratings) > CREATOR_MAX_OVR; guard++) {
    // Take a point from the least important rating that's above its start.
    const k = [...keys].reverse().find((q) => (ratings[q] ?? 0) > base[q])
    if (!k) break
    ratings[k] = (ratings[k] ?? base[k]) - 1
  }
  return { ...c, heightIn, weightLb, ratings }
}

/** Change the body; ratings above their new ceilings come down. */
export function setSize(c: CustomPlayer, heightIn: number, weightLb: number): CustomPlayer {
  return legalize({ ...c, heightIn, weightLb })
}

export function newCustom(pos: Pos): CustomPlayer {
  const z = sizeOf(pos)
  const base = creatorBase(pos)
  const ratings: Partial<Ratings> = {}
  for (const k of CREATOR_RATINGS[pos] ?? []) ratings[k] = base[k]
  return { pos, name: 'Rookie', num: pos === 'QB' ? 7 : pos === 'WR' ? 18 : pos === 'RB' ? 26 : pos === 'TE' ? 85 : pos === 'LB' ? 50 : pos === 'CB' ? 23 : pos === 'S' ? 32 : 95, heightIn: z.h, weightLb: z.w, ratings }
}

// ── Archetypes: a body and an order to fill the ratings in, to start a build from ─────────────────────
export interface Archetype {
  id: string
  name: string
  blurb: string
  heightIn: number
  weightLb: number
  /** Filled in this order, each to its ceiling, until the overall is 95. */
  order: RatingKey[]
}

export const ARCHETYPES: Partial<Record<Pos, Archetype[]>> = {
  QB: [
    { id: 'pocket', name: 'Pocket passer', blurb: 'Tall, big arm, reads the field', heightIn: 77, weightLb: 230, order: ['accuracy', 'throwPower', 'awareness', 'vision', 'stamina', 'acceleration', 'speed', 'agility'] },
    { id: 'scrambler', name: 'Scrambler', blurb: 'Quick feet, extends plays', heightIn: 73, weightLb: 210, order: ['speed', 'acceleration', 'agility', 'accuracy', 'throwPower', 'vision', 'awareness', 'stamina'] },
    { id: 'field', name: 'Field general', blurb: 'Accurate and smart over strong', heightIn: 75, weightLb: 219, order: ['accuracy', 'awareness', 'vision', 'throwPower', 'agility', 'acceleration', 'speed', 'stamina'] },
  ],
  RB: [
    { id: 'power', name: 'Power back', blurb: 'Runs through arm tackles', heightIn: 72, weightLb: 232, order: ['runPower', 'strength', 'vision', 'acceleration', 'speed', 'stamina', 'agility', 'catching'] },
    { id: 'speed', name: 'Speed back', blurb: 'Light, gone if he gets the edge', heightIn: 69, weightLb: 195, order: ['speed', 'acceleration', 'agility', 'vision', 'catching', 'stamina', 'runPower', 'strength'] },
    { id: 'receiving', name: 'Receiving back', blurb: 'A third-down weapon out of the backfield', heightIn: 71, weightLb: 205, order: ['catching', 'agility', 'acceleration', 'speed', 'vision', 'stamina', 'runPower', 'strength'] },
  ],
  WR: [
    { id: 'deep', name: 'Deep threat', blurb: 'Speed to take the top off', heightIn: 72, weightLb: 182, order: ['speed', 'acceleration', 'catching', 'routeRunning', 'agility', 'stamina', 'runPower', 'strength'] },
    { id: 'possession', name: 'Possession', blurb: 'Big body, sure hands', heightIn: 76, weightLb: 220, order: ['catching', 'routeRunning', 'strength', 'runPower', 'speed', 'acceleration', 'stamina', 'agility'] },
    { id: 'slot', name: 'Slot', blurb: 'Quick in and out of breaks', heightIn: 69, weightLb: 180, order: ['agility', 'acceleration', 'routeRunning', 'catching', 'speed', 'stamina', 'runPower', 'strength'] },
  ],
  TE: [
    { id: 'vertical', name: 'Vertical threat', blurb: 'A big receiver who can block a little', heightIn: 77, weightLb: 240, order: ['catching', 'routeRunning', 'speed', 'acceleration', 'stamina', 'strength', 'passBlock', 'runBlock'] },
    { id: 'blocking', name: 'Blocking', blurb: 'A sixth lineman who can catch', heightIn: 78, weightLb: 266, order: ['runBlock', 'passBlock', 'strength', 'catching', 'stamina', 'routeRunning', 'acceleration', 'speed'] },
    { id: 'balanced', name: 'Two-way', blurb: 'Does both', heightIn: 77, weightLb: 252, order: ['catching', 'runBlock', 'routeRunning', 'passBlock', 'strength', 'speed', 'acceleration', 'stamina'] },
  ],
  LB: [
    { id: 'thumper', name: 'Run stopper', blurb: 'Downhill, fills the hole', heightIn: 74, weightLb: 252, order: ['tackling', 'strength', 'awareness', 'acceleration', 'speed', 'passRush', 'stamina', 'coverage'] },
    { id: 'coverage', name: 'Coverage', blurb: 'Runs with backs and tight ends', heightIn: 73, weightLb: 228, order: ['coverage', 'speed', 'awareness', 'acceleration', 'tackling', 'stamina', 'strength', 'passRush'] },
    { id: 'rusher', name: 'Pass rusher', blurb: 'Off the edge on third down', heightIn: 75, weightLb: 245, order: ['passRush', 'speed', 'acceleration', 'strength', 'tackling', 'awareness', 'stamina', 'coverage'] },
  ],
  CB: [
    { id: 'press', name: 'Press man', blurb: 'Long and physical at the line', heightIn: 74, weightLb: 198, order: ['press', 'coverage', 'speed', 'acceleration', 'awareness', 'tackling', 'agility', 'catching'] },
    { id: 'zone', name: 'Zone', blurb: 'Reads the quarterback, breaks on the ball', heightIn: 72, weightLb: 192, order: ['awareness', 'coverage', 'catching', 'acceleration', 'speed', 'agility', 'tackling', 'press'] },
    { id: 'slot', name: 'Nickel', blurb: 'Quick enough for the slot', heightIn: 70, weightLb: 185, order: ['agility', 'acceleration', 'coverage', 'speed', 'awareness', 'tackling', 'catching', 'press'] },
  ],
  S: [
    { id: 'centerfield', name: 'Center fielder', blurb: 'Range over the top', heightIn: 72, weightLb: 198, order: ['speed', 'coverage', 'awareness', 'acceleration', 'catching', 'tackling', 'press', 'strength'] },
    { id: 'box', name: 'Box safety', blurb: 'An extra linebacker', heightIn: 73, weightLb: 214, order: ['tackling', 'strength', 'awareness', 'press', 'acceleration', 'speed', 'coverage', 'catching'] },
    { id: 'hybrid', name: 'Hybrid', blurb: 'Covers the slot, plays the run', heightIn: 72, weightLb: 205, order: ['coverage', 'tackling', 'awareness', 'speed', 'acceleration', 'press', 'catching', 'strength'] },
  ],
  DE: [
    { id: 'speed', name: 'Speed rusher', blurb: 'Bends the edge', heightIn: 76, weightLb: 248, order: ['passRush', 'speed', 'acceleration', 'agility', 'awareness', 'tackling', 'stamina', 'strength'] },
    { id: 'power', name: 'Power rusher', blurb: 'Bull rush through the tackle', heightIn: 77, weightLb: 290, order: ['strength', 'passRush', 'tackling', 'awareness', 'stamina', 'acceleration', 'speed', 'agility'] },
    { id: 'edge', name: 'Edge setter', blurb: 'Holds the edge against the run', heightIn: 76, weightLb: 270, order: ['tackling', 'strength', 'awareness', 'passRush', 'acceleration', 'speed', 'stamina', 'agility'] },
  ],
}

/** Start a build from an archetype: its body, then its ratings filled in order up to 95 overall. */
export function fromArchetype(c: CustomPlayer, a: Archetype): CustomPlayer {
  let out = legalize({ ...c, heightIn: a.heightIn, weightLb: a.weightLb, ratings: newCustom(c.pos).ratings })
  for (const k of a.order) out = setRating(out, k, 99)
  return out
}

/** Put a created player in place of `p` (the starter the human would have taken over). */
export function applyCustom(p: Player, c: CustomPlayer): void {
  if (c.pos !== p.pos) return
  // Never trust a build from storage: make it legal again.
  const b = legalize(c)
  const r: Ratings = { ...defaultRatings(p.pos), ...b.ratings }
  p.r = r
  p.name = (b.name ?? '').trim().slice(0, 24) || 'Rookie'
  p.num = clamp(Math.round(b.num), 0, 99)
  // Size: heavier = more mass in every collision; taller = higher hands, a little more reach
  // (physics/catch.ts), and a higher eye.
  p.mass = b.weightLb
  p.heightIn = b.heightIn
  p.ovr = creatorOverall(p.pos, r)
}
