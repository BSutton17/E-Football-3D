// The character creator (D27): build your own player with a points budget, Madden/2K style, instead of
// taking over the team's starter. Every rating that matters for the position starts at a modest base;
// points raise it, and the top of the scale costs more (2 per point above 80, 3 above 90), so a player
// can be elite at a few things or good at everything, not both. Height and weight trade speed for
// strength.
import { clamp } from '../math'
import { MASS_LB, defaultRatings, type Pos, type Ratings } from '../ratings'
import type { Player } from '../types'

export type RatingKey = keyof Ratings

/** The ratings you can build at each position, most important first. */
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

/** Points to spend. About a 78–82 overall if spread out, 90s in a few ratings if focused. */
export const CREATOR_POINTS = 170

/** Typical height (in) and weight (lb) by position, and how far the creator lets you move from them. */
export const CREATOR_SIZE: Partial<Record<Pos, { h: number; w: number }>> = {
  QB: { h: 75, w: 220 }, RB: { h: 71, w: 215 }, WR: { h: 73, w: 200 }, TE: { h: 77, w: 250 },
  LB: { h: 74, w: 240 }, CB: { h: 72, w: 195 }, S: { h: 72, w: 205 }, DE: { h: 76, w: 265 },
}
export const SIZE_RANGE = { h: 4, w: 30 }

export interface CustomPlayer {
  pos: Pos
  name: string
  num: number
  heightIn: number
  weightLb: number
  ratings: Partial<Ratings>
}

/** Where each creator rating starts. */
export function creatorBase(pos: Pos): Ratings {
  const r = defaultRatings(pos)
  for (const k of CREATOR_RATINGS[pos] ?? []) r[k] = clamp(r[k] - 14, 35, 99)
  return r
}

/** Points it costs to raise one rating from `from` to `to`. */
export function raiseCost(from: number, to: number): number {
  let c = 0
  for (let v = from; v < to; v++) c += v >= 90 ? 3 : v >= 80 ? 2 : 1
  return c
}

export function pointsSpent(c: CustomPlayer): number {
  const base = creatorBase(c.pos)
  let n = 0
  for (const k of CREATOR_RATINGS[c.pos] ?? []) n += raiseCost(base[k], Math.max(base[k], c.ratings[k] ?? base[k]))
  return n
}

/** A position-weighted overall: the first ratings in the list count most. */
export function creatorOverall(pos: Pos, r: Partial<Ratings>): number {
  const keys = CREATOR_RATINGS[pos] ?? []
  const base = creatorBase(pos)
  let sum = 0
  let wsum = 0
  keys.forEach((k, i) => {
    const w = keys.length - i
    sum += (r[k] ?? base[k]) * w
    wsum += w
  })
  return Math.round(sum / Math.max(1, wsum))
}

export function newCustom(pos: Pos): CustomPlayer {
  const size = CREATOR_SIZE[pos] ?? { h: 74, w: 230 }
  const base = creatorBase(pos)
  const ratings: Partial<Ratings> = {}
  for (const k of CREATOR_RATINGS[pos] ?? []) ratings[k] = base[k]
  return { pos, name: 'Rookie', num: pos === 'QB' ? 7 : pos === 'WR' ? 18 : pos === 'RB' ? 26 : pos === 'TE' ? 85 : pos === 'LB' ? 50 : pos === 'CB' ? 23 : pos === 'S' ? 32 : 95, heightIn: size.h, weightLb: size.w, ratings }
}

/** Put a created player in place of `p` (the starter the human would have taken over). */
export function applyCustom(p: Player, c: CustomPlayer): void {
  if (c.pos !== p.pos) return
  const base = creatorBase(p.pos)
  const keys = CREATOR_RATINGS[p.pos] ?? []
  // Never trust the budget from storage: cap spending at the budget, in list order.
  let left = CREATOR_POINTS
  const r: Ratings = { ...defaultRatings(p.pos) }
  for (const k of keys) {
    const want = clamp(Math.round(c.ratings[k] ?? base[k]), base[k], 99)
    let v = base[k]
    while (v < want && raiseCost(v, v + 1) <= left) {
      left -= raiseCost(v, v + 1)
      v++
    }
    r[k] = v
  }
  // Size: heavier = stronger and a step slower; taller = higher hands and a little more reach
  // (physics/catch.ts), seen from a higher eye.
  const size = CREATOR_SIZE[p.pos] ?? { h: 74, w: MASS_LB[p.pos] }
  const dw = clamp(c.weightLb, size.w - SIZE_RANGE.w, size.w + SIZE_RANGE.w) - size.w
  r.strength = clamp(Math.round(r.strength + dw / 6), 1, 99)
  r.speed = clamp(Math.round(r.speed - dw / 10), 1, 99)
  p.r = r
  p.name = c.name.trim().slice(0, 24) || 'Rookie'
  p.num = clamp(Math.round(c.num), 0, 99)
  p.mass = size.w + dw
  p.heightIn = clamp(Math.round(c.heightIn), size.h - SIZE_RANGE.h, size.h + SIZE_RANGE.h)
  p.ovr = creatorOverall(p.pos, r)
}
