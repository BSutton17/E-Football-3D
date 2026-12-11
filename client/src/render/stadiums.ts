// Each team's home stadium, as a style for the procedural bowl (D39): not a replica, but the things you
// notice first. Is there a roof (fixed dome, retractable roof shown open, or a canopy over the stands)?
// How many decks, split by suite levels? What color are the seats? Roof types and deck counts are public
// facts about each venue as of the 2026 season; no names, logos or art are used.

export type Roof = 'open' | 'canopy' | 'dome' | 'retract'

export interface StadiumStyle {
  roof: Roof
  /** Decks of seating: 1 (one bowl), 2 or 3 (suite levels between them). */
  tiers: 1 | 2 | 3
  /** A light, see-through roof (a translucent fixed roof) instead of a solid one. */
  bright?: boolean
}

const S = (roof: Roof, tiers: 1 | 2 | 3, bright = false): StadiumStyle => ({ roof, tiers, bright })

const STADIUMS: Record<string, StadiumStyle> = {
  ARI: S('retract', 2),
  ATL: S('retract', 3),
  BAL: S('open', 3),
  BUF: S('canopy', 3), // the new stadium (2026): a canopy over most of the seats
  CAR: S('open', 2),
  CHI: S('open', 2),
  CIN: S('open', 2),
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
