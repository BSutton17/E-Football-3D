// Each team's home stadium, as a style for the procedural bowl (D39, D53): not a replica, but the things you
// notice first. Is there a roof (fixed dome, retractable roof shown open, or a canopy over the stands)?
// How many decks, split by suite levels? What color are the seats? Roof types and deck counts are public
// facts about each venue as of the 2026 season; no names, logos or art are used.

import { CIN_STACK, type Stack } from './stacks'

export type Roof = 'open' | 'canopy' | 'dome' | 'retract'

export interface StadiumStyle {
  roof: Roof
  /** Decks of seating: 1 (one bowl), 2 or 3 (suite levels between them). */
  tiers: 1 | 2 | 3
  /** A light, see-through roof (a translucent fixed roof) instead of a solid one. */
  bright?: boolean
  // ── Signature details (from the user's photos, D53). All optional: a stadium without them is the
  //    generic bowl in its style.
  /** Seat color, when it isn't the home color (Cincinnati's are dark green). */
  seats?: string
  /** How a canopy roof looks: a flat slab over each sideline (default), or a crescent of white fabric on
   *  exposed white steel ribs, high over each sideline's upper deck, lights along its front edge. */
  canopy?: 'slab' | 'crescent'
  /** Rows in the end-zone stands (default: as many as the sidelines). Shorter ends = open ends. */
  endRows?: number
  /** The lower bowl wraps around the corners. */
  corners?: boolean
  /** A big video board above the end-zone stands: at the z=120 end ('north'), z=0 ('south') or both. */
  board?: 'north' | 'south' | 'both'
  /** End zones painted in diagonal stripes of the team's two colors (instead of one solid color). */
  stripes?: boolean
  /** The wall around the field (default: the seat color). */
  wall?: string
  /** Built from the stadium's real cross-section (stacked decks, overhangs, fascias, D55) instead of the
   *  generic slope. The fields above still say what the generic builder would draw. */
  stack?: Stack
}

const S = (roof: Roof, tiers: 1 | 2 | 3, bright = false): StadiumStyle => ({ roof, tiers, bright })

const STADIUMS: Record<string, StadiumStyle> = {
  ARI: S('retract', 2),
  ATL: S('retract', 3),
  BAL: S('open', 3),
  BUF: S('canopy', 3), // the new stadium (2026): a canopy over most of the seats
  CAR: S('open', 2),
  CHI: S('open', 2),
  // From the user's photos: three stacked sideline decks with ribbon boards and a suite level, white
  // crescent canopies just over the upper decks, a lower bowl wrapping the corners and the open ends,
  // grey-green seats, a video board over the north end, striped end zones, a black tiger-striped field
  // wall, and the city beyond the north end (D53, D55).
  CIN: { roof: 'canopy', tiers: 3, canopy: 'crescent', seats: '#4a6656', endRows: 15, corners: true, board: 'north', stripes: true, wall: '#141414', stack: CIN_STACK },
  CLE: S('open', 2),
  DAL: S('retract', 3),
  DEN: S('open', 3),
  DET: S('dome', 2),
  GB: S('open', 1),
  HOU: S('retract', 3),
  IND: S('retract', 3),
  JAX: S('open', 2),
  KC: S('open', 2),
  LV: S('dome', 3),
  LAC: S('dome', 3, true),
  LAR: S('dome', 3, true),
  MIA: S('canopy', 2),
  MIN: S('dome', 3, true),
  NE: S('open', 2),
  NO: S('dome', 3),
  NYG: S('open', 3),
  NYJ: S('open', 3),
  PHI: S('open', 3),
  PIT: S('open', 2),
  SF: S('open', 2),
  SEA: S('canopy', 3),
  TB: S('open', 2),
  TEN: S('open', 2),
  WAS: S('open', 3),
}

const DEFAULT: StadiumStyle = S('open', 2)

/** The home team's stadium style (custom and unknown teams get an open two-deck bowl). */
export function stadiumFor(abbr: string): StadiumStyle {
  return STADIUMS[abbr] ?? DEFAULT
}
