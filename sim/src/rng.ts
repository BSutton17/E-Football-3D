// Seeded randomness. Every random roll in the sim goes through here, never Math.random, so the same
// seed and the same inputs always give the same game (needed for tests, replays and online play).
//
// mulberry32, ported from E-Football-Two (Server/src/game/utils/rng.js). The whole generator state is
// one uint32 stored in plain data, so a GameState can be copied, serialized and resumed.

export interface RngState {
  s: number
}

const UINT32 = 0x100000000

export function makeRng(seed = 1): RngState {
  // Keep the seed away from 0: mulberry32 starting at 0 spends its first outputs near zero.
  return { s: seed >>> 0 || 0x9e3779b9 }
}

/** Uniform number in [0, 1). Advances the generator. */
export function random(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0
  let t = r.s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / UINT32
}

/** Uniform number in [lo, hi). */
export function range(r: RngState, lo: number, hi: number): number {
  return lo + (hi - lo) * random(r)
}

/** True with probability p. */
export function chance(r: RngState, p: number): boolean {
  return random(r) < p
}

/** Roughly normal (mean 0, sd 1): sum of four uniforms, rescaled. Cheap and bounded (|x| < 3.5). */
export function gauss(r: RngState): number {
  return (random(r) + random(r) + random(r) + random(r) - 2) * 1.7320508
}

/**
 * A repeatable rough-normal number from a list of integer keys (no generator state is advanced). Used
 * for "sticky" noise, e.g. a QB's misread of one receiver that holds for half a second.
 */
export function hashGauss(...keys: number[]): number {
  let h = 0x811c9dc5
  for (const k of keys) {
    h ^= k | 0
    h = Math.imul(h, 0x01000193) >>> 0
    h ^= h >>> 13
  }
  return gauss({ s: h || 1 })
}

/** Random integer in [0, n). */
export function int(r: RngState, n: number): number {
  return Math.floor(random(r) * n)
}

export function pick<T>(r: RngState, items: readonly T[]): T {
  return items[int(r, items.length)]
}
