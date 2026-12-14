// Each team's home stadium (D39, D53, D55, D85): not a replica, but the things you notice first. Is
// there a roof (fixed dome, a translucent one, a retractable roof shown open, or canopies over the
// seats)? How many decks, split by suite levels, and does the bowl run round the corners or leave
// them open? Which end is open (a horseshoe), and what's there (a city, a ship, a lighthouse)? What
// color are the seats? Where are the video boards? These are public facts about each venue as of the
// 2026 season; only shapes and colors (real logos are allowed since D103; none here yet).

import { CIN_STACK, profile, type Deck, type Stack } from './stacks'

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
  // ── D85 ──
  /** Two teams share the building: the seats take the home team's color. */
  shared?: boolean
  /** A retractable roof's opening: a long slot over the field (default) or a round oculus. */
  opening?: 'slot' | 'round'
  /** A video board hung over the field: a four-sided box, a ring round the oculus, or a long oval. */
  hung?: 'box' | 'halo' | 'oval'
  /** Something you'd know the place by, beyond an end. */
  landmark?: 'ship' | 'lighthouse' | 'colonnade' | 'spires' | 'torch'
  // ── D90 ──
  /** The steel under a roof: dark (the default, D87) or painted white and lit (Dallas). */
  steel?: 'dark' | 'light'
  /** A canopy of light steel and translucent panels: its underside isn't in shade (Miami). */
  canopyLight?: boolean
  /** D94: one flat canopy ring over the whole bowl, separate from the stands (Miami): its inner edge
   *  `reach` yd in from the back of the stands, `h` yd above the top row. Video boards hang under its
   *  corners. */
  ring?: { reach: number; h: number }
  /** A wall of glass at one end of a roofed stadium (or both). */
  glassEnd?: 'north' | 'south' | 'both'
  // ── D93 (photos from several angles) ──
  /** The floodlights on tall steel lattice rigs above the top of the stands ('towers', in `color`:
   *  Tennessee, Baltimore, Washington), or none at all. Without it an open stadium has the light bar
   *  along the top of its sidelines. `n`: rigs a sideline; `ends`: two on each end too; `h`: height. */
  lights?: { kind: 'towers' | 'none'; color?: string; ends?: boolean; n?: number; h?: number }
}

const S = (roof: Roof, tiers: 1 | 2 | 3, bright = false): StadiumStyle => ({ roof, tiers, bright })

// Deck shorthands: the lower bowl (its front 8 rows are 3D fans), a club deck with suites below it, and
// an upper deck with suites (or a plain concourse) below it. Rows are real counts, roughly.
const low = (rows = 26, rise = 0.5): Deck => ({ rows, rise })
const club = (rows = 12, suites = 1): Deck => ({ rows, suites, ribbon: true, over: 4, rise: 0.5 })
const up = (rows = 26, suites = 1, over = 3, rise = 0.62): Deck => ({ rows, suites, ribbon: true, over, rise })
const P = profile

/** A full stack: sides, ends and corners (each a profile), plus options. */
function venue(side: Deck[], end: Deck[], corner: Deck[] | null, extra: Partial<Stack> = {}): Stack {
  return { side: P(side), end: P(end), corner: corner ? P(corner) : [], ...extra }
}

const STADIUMS: Record<string, StadiumStyle> = {
  // A translucent fabric roof that opens over the field; burgundy seats; a lower bowl, a club level and
  // an upper deck; video boards at both ends.
  ARI: { ...S('retract', 3, true), seats: '#7d2433', stack: venue([low(28), club(10), up(24)], [low(28), up(22, 1)], [low(28), up(22, 1)], { boards: [{ end: 1, x: 26.7, w: 52 }, { end: -1, x: 26.7, w: 52 }] }) },
  // A round opening in the roof (the "pinwheel" panels shown open) and a ring-shaped video board hung
  // round it; three decks all the way round; dark seats; the great window at one end with downtown
  // beyond it (D93, the photos).
  ATL: { ...S('retract', 3), opening: 'round', hung: 'halo', glassEnd: 'north', seats: '#2b2b30', stack: venue([low(28), club(12, 2), up(28)], [low(28), club(10), up(26)], [low(28), club(10), up(26)], { skyline: 'north' }) },
  // Purple seats, three decks on the sidelines, two at the ends, open corners above the lower bowl; the
  // tall white light rigs along the top of every side (D93, the photos).
  BAL: { ...S('open', 3), seats: '#4b2e83', lights: { kind: 'towers', color: '#dfe2e5', n: 4, h: 11, ends: true }, stack: venue([low(26), club(12), up(24)], [low(26), up(22, 0)], [low(26)], { boards: [{ end: 1, x: 26.7, w: 48 }, { end: -1, x: 26.7, w: 48 }] }) },
  // The new stadium (2026): steep stands close to the field, a canopy over most of the seats on all four
  // sides, blue seats.
  BUF: {
    ...S('canopy', 3), seats: '#1d3f8a',
    stack: {
      side: P([low(24), club(10), up(26, 1, 4, 0.66)], { roof: { h: 6, reach: 24, lift: -1 } }),
      end: P([low(24), up(24, 0, 3, 0.66)], { roof: { h: 6, reach: 20, lift: -1 } }),
      corner: P([low(24), up(24, 0, 3, 0.66)], { roof: { h: 6, reach: 20, lift: -1 } }),
      boards: [{ end: 1, x: 26.7, w: 44 }, { end: -1, x: 26.7, w: 44 }],
    },
  },
  // Black-and-blue seats, a club level on the sidelines, two-deck ends, open corners; uptown's towers
  // beyond the north end (the photos).
  CAR: { ...S('open', 3), seats: '#1e2a3a', stack: venue([low(26), club(12), up(24)], [low(26), up(20, 0)], [low(26)], { boards: [{ end: 1, x: 26.7, w: 46 }, { end: -1, x: 26.7, w: 46 }], skyline: 'north' }) },
  // Tall, steep sidelines (suites stacked on one side, a club deck on the other) with the upper decks
  // cantilevered out over the lower bowl; short one-deck ends; the old colonnades outside; navy seats.
  CHI: {
    ...S('open', 2), seats: '#1b2a4a', landmark: 'colonnade',
    stack: {
      side: P([low(24), up(18, 3, 7, 0.7)]),
      side2: P([low(24), club(8, 1), up(18, 1, 7, 0.7)]),
      end: P([low(24, 0.45)]),
      corner: P([low(20, 0.45)]),
      boards: [{ end: 1, x: 26.7, w: 36 }, { end: -1, x: 26.7, w: 36 }],
    },
  },
  // From the user's photos: three stacked sideline decks with ribbon boards and a suite level, white
  // crescent canopies just over the upper decks, a lower bowl wrapping the corners and the open ends,
  // grey-green seats, a video board over the north end, striped end zones, a black tiger-striped field
  // wall, and the city beyond the north end (D53, D55).
  CIN: { roof: 'canopy', tiers: 3, canopy: 'crescent', seats: '#4a6656', endRows: 15, corners: true, board: 'north', stripes: true, wall: '#141414', stack: CIN_STACK },
  // Orange seats on the lakefront, a full two-deck bowl round the corners.
  CLE: { ...S('open', 2), seats: '#c2551f', stack: venue([low(28), club(10), up(24, 0)], [low(28), up(20, 0)], [low(28), up(20, 0)], { boards: [{ end: 1, x: 26.7, w: 46 }, { end: -1, x: 26.7, w: 46 }] }) },
  // A huge building: a retractable roof between two arches, glass walls at both ends, and the long
  // four-sided video board hung over the field between the 20s.
  DAL: { ...S('retract', 3), hung: 'box', steel: 'light', glassEnd: 'both', seats: '#3c4f6b', stack: venue([low(30), club(12, 2), up(30)], [low(28), club(10), up(24, 0)], [low(28), club(10), up(24, 0)]) },
  // Orange seats; three decks that run round the corners; the upper rim's wave; boards at both ends.
  DEN: { ...S('open', 3), seats: '#d0622a', stack: venue([low(26), club(14), up(28)], [low(26), club(10), up(24, 0)], [low(26), club(10), up(24, 0)], { boards: [{ end: -1, x: 26.7, w: 50 }, { end: 1, x: 26.7, w: 40 }], crest: 0.22 }) },
  // A fixed dome; Honolulu-blue seats; the old warehouse's windows along one end, the city through them.
  DET: { ...S('dome', 2), glassEnd: 'south', seats: '#1f6fa8', stack: venue([low(28), up(26, 2)], [low(28), up(22, 1)], [low(28), up(22, 1)], { boards: [{ end: 1, x: 26.7, w: 48 }, { end: -1, x: 26.7, w: 48 }], skyline: 'south' }) },
  // One great bowl of aluminum benches round the whole field, a green wall, suites and seats stacked
  // above the bowl on both sidelines, and the newer upper deck over the south end.
  GB: {
    ...S('open', 1), seats: '#a9aeb2', wall: '#203731',
    stack: {
      side: P([low(44, 0.42), { rows: 10, suites: 2, over: 0, rise: 0.55, ribbon: true }]),
      end: P([low(44, 0.42)]),
      end2: P([low(44, 0.42), { rows: 14, suites: 1, over: 0, rise: 0.6, ribbon: true }]),
      corner: P([low(44, 0.42)]),
      boards: [{ end: 1, x: 26.7, w: 40 }, { end: -1, x: 26.7, w: 40 }],
    },
  },
  // A retractable roof of white translucent fabric (bright inside, D93: the photos), red seats, three
  // decks, and end-zone boards nearly as wide as the ends.
  HOU: { ...S('retract', 3, true), seats: '#a6192e', stack: venue([low(28), club(12), up(28)], [low(28), up(26)], [low(28), up(26)], { boards: [{ end: 1, x: 26.7, w: 66 }, { end: -1, x: 26.7, w: 66 }] }) },
  // A retractable roof and the great window at the north end (a short end below it); blue seats.
  IND: {
    ...S('retract', 3), glassEnd: 'north', seats: '#1f4a9a',
    stack: {
      side: P([low(28), club(12), up(28)]),
      end: P([low(26), up(14, 0)]),
      end2: P([low(28), club(10), up(24)]),
      corner: P([low(26), up(14, 0)]),
      corner2: P([low(28), club(10), up(24)]),
      boards: [{ end: -1, x: 26.7, w: 48 }],
      skyline: 'north',
    },
  },
  // Teal seats, a club deck on the sidelines, a low north end (the party deck), huge boards, tall light
  // rigs over the sidelines (D93).
  JAX: {
    ...S('open', 2), seats: '#1d6f78', lights: { kind: 'towers', color: '#a3a8ad', n: 3, h: 12 },
    stack: {
      side: P([low(30), club(10), up(22, 0)]),
      end: P([low(18)]),
      end2: P([low(26), up(16, 0)]),
      corner: P([low(18)]),
      corner2: P([low(26)]),
      boards: [{ end: 1, x: 26.7, w: 62 }, { end: -1, x: 26.7, w: 62 }],
    },
  },
  // Red seats in a steep two-deck bowl, a ring of suites between the decks, all the way round, and the
  // upper deck's rim rising and falling round the bowl: high at the 50 and behind each end zone, low in
  // the corners (D93, the photos).
  KC: { ...S('open', 2), seats: '#c8102e', stack: venue([low(30), up(30, 1, 2, 0.66)], [low(30), up(30, 1, 2, 0.66)], [low(30), up(30, 1, 2, 0.66)], { boards: [{ end: 1, x: 26.7, w: 40 }, { end: -1, x: 26.7, w: 40 }], crest: 0.38 }) },
  // A translucent fixed roof, black seats, the tall glass doors at the north end over a short end, and
  // the torch standing in front of them (D93).
  LV: {
    ...S('dome', 3, true), glassEnd: 'north', seats: '#1d1d1f', landmark: 'torch',
    stack: {
      side: P([low(28), club(10), up(26)]),
      end: P([low(28), up(12, 0)]),
      end2: P([low(28), up(24)]),
      corner: P([low(28), up(12, 0)]),
      corner2: P([low(28), up(24)]),
      boards: [{ end: -1, x: 26.7, w: 50 }],
      skyline: 'north',
    },
  },
  // Shared (with LAR): a translucent canopy over the whole building and the long oval video board hung
  // over the field. The seats take the home team's color.
  LAC: { ...S('dome', 3, true), shared: true, hung: 'oval', stack: venue([low(30), club(12, 2), up(26)], [low(28), up(22)], [low(28), up(22)]) },
  LAR: { ...S('dome', 3, true), shared: true, hung: 'oval', stack: venue([low(30), club(12, 2), up(26)], [low(28), up(22)], [low(28), up(22)]) },
  // One flat canopy ring of white steel and translucent panels over the whole bowl, sides and corners
  // alike, held up by a spire at each corner, open over the field; a video board hung under each corner
  // of the ring; aqua seats (D90, redone as one ring in D94).
  MIA: {
    ...S('canopy', 2), seats: '#1a8e94', canopyLight: true, landmark: 'spires', ring: { reach: 30, h: 8 },
    stack: {
      side: P([low(28), club(10), up(24)]),
      end: P([low(28), up(24, 0)]),
      corner: P([low(28), up(24, 0)]),
    },
  },
  // A fixed roof, half of it translucent; giant glass doors at one end; purple seats.
  MIN: {
    ...S('dome', 3, true), glassEnd: 'north', seats: '#4f2683',
    stack: {
      side: P([low(28), club(10), up(26)]),
      end: P([low(26), up(16, 0)]),
      end2: P([low(28), up(24)]),
      corner: P([low(26), up(16, 0)]),
      corner2: P([low(28), up(24)]),
      boards: [{ end: 1, x: 26.7, w: 46 }, { end: -1, x: 26.7, w: 46 }],
      skyline: 'north',
    },
  },
  // Navy seats, two decks with suites on the sidelines under a short canopy carrying the lights (D93,
  // the photos), a low north end under the lighthouse and its bridge, the giant north board.
  NE: {
    ...S('open', 2), seats: '#22355b', landmark: 'lighthouse',
    stack: {
      side: P([low(26), club(10, 2), up(24)], { roof: { h: 4, reach: 11, lift: 0.5 } }),
      end: P([low(20)]),
      end2: P([low(26), up(16, 0)]),
      corner: P([low(20)]),
      corner2: P([low(26)]),
      boards: [{ end: 1, x: 26.7, w: 64 }, { end: -1, x: 26.7, w: 44 }],
    },
  },
  // The great round dome; dark seats; two big decks round the whole bowl.
  NO: { ...S('dome', 3), seats: '#2e2c28', stack: venue([low(28), club(8), up(30)], [low(28), club(8), up(28)], [low(28), club(8), up(28)], { boards: [{ end: 1, x: 26.7, w: 56 }, { end: -1, x: 26.7, w: 56 }] }) },
  // Shared (NYG, NYJ): three decks all the way round, a board in each corner; the seats take the home
  // team's color.
  NYG: { ...S('open', 3), shared: true, stack: metlife() },
  NYJ: { ...S('open', 3), shared: true, stack: metlife() },
  // Canopies over the sideline upper decks only; open corners; midnight-green seats.
  PHI: {
    ...S('canopy', 3), seats: '#1e4d4f',
    stack: {
      side: P([low(26), club(12), up(26)], { roof: { h: 5, reach: 22, lift: 1.5 } }),
      end: P([low(26), up(20, 0)]),
      corner: P([low(26)]),
      boards: [{ end: 1, x: 26.7, w: 46 }, { end: -1, x: 26.7, w: 46 }],
    },
  },
  // A horseshoe of gold seats, open at the north end toward the rivers and downtown.
  PIT: {
    ...S('open', 2), seats: '#e2b324',
    stack: {
      side: P([low(26), club(10), up(24)]),
      end: P([low(14, 0.45)]),
      end2: P([low(26), up(22, 0)]),
      corner: P([low(14, 0.45)]),
      corner2: P([low(26), up(22, 0)]),
      boards: [{ end: 1, x: 26.7, w: 40 }],
      skyline: 'north',
    },
  },
  // The suite tower over one sideline (much taller than the other side); red seats; open corners.
  SF: {
    ...S('open', 3), seats: '#a8202a',
    stack: {
      side: P([low(26), club(10, 3), up(26)]),
      side2: P([low(26), up(24)]),
      end: P([low(26), up(16, 0)]),
      corner: P([low(26)]),
      boards: [{ end: 1, x: 26.7, w: 60 }, { end: -1, x: 26.7, w: 60 }],
    },
  },
  // Canopies arching over both sidelines. The north end (D90, the user's photo): a lower bowl across the
  // end, and behind it the steep bleachers of the north stand under the tall board, a board each side,
  // downtown beyond. The south end with its board; navy seats.
  SEA: {
    ...S('canopy', 3), seats: '#1f3a5a',
    stack: {
      side: P([low(26), club(8), up(24)], { roof: { h: 6, reach: 28, lift: 4 } }),
      end: P([low(24), up(24, 1, 1, 0.74)]),
      end2: P([low(26), up(22)]),
      corner: P([low(24)]),
      corner2: P([low(26)]),
      boards: [{ end: -1, x: 26.7, w: 50 }, { end: 1, x: 26.7, w: 26 }, { end: 1, x: 6, w: 22 }, { end: 1, x: 47.3, w: 22 }],
      skyline: 'north',
    },
  },
  // The pirate ship over the north end; red seats; two decks on the sidelines with white light rigs on
  // top (D93).
  TB: {
    ...S('open', 2), seats: '#a92a2a', landmark: 'ship', lights: { kind: 'towers', color: '#d9dbdd', n: 3, h: 7 },
    stack: {
      side: P([low(26), club(10), up(26, 0)]),
      end: P([low(26)]),
      end2: P([low(26), up(20, 0)]),
      corner: P([low(26)]),
      boards: [{ end: -1, x: 26.7, w: 50 }, { end: 1, x: 6, w: 30 }],
    },
  },
  // Navy and light-blue seats, two decks, open corners, and the red lattice light towers over both
  // sidelines that you know the place by (D93, the photos).
  TEN: { ...S('open', 2), seats: '#2d5b8a', lights: { kind: 'towers', color: '#b3202c', n: 4, h: 15 }, stack: venue([low(26), club(10), up(24, 0)], [low(26), up(18, 0)], [low(26)], { boards: [{ end: 1, x: 26.7, w: 44 }, { end: -1, x: 26.7, w: 44 }] }) },
  // Burgundy seats, three decks on the sidelines, a two-deck bowl round the corners, white steel light
  // frames all round the top (D93).
  WAS: { ...S('open', 3), seats: '#6b1a22', lights: { kind: 'towers', color: '#e6e8ea', n: 5, h: 8, ends: true }, stack: venue([low(28), club(12), up(26)], [low(28), up(22, 0)], [low(28), up(22, 0)], { boards: [{ end: 1, x: 26.7, w: 48 }, { end: -1, x: 26.7, w: 48 }] }) },
}

// MetLife (D93, the photos): a lip of steel all round the top of the bowl, carrying the lights.
function metlife(): Stack {
  const lip = { roof: { h: 3.5, reach: 8, lift: 0.4 } }
  return {
    side: P([low(28), club(12), up(28)], lip),
    end: P([low(28), up(26)], lip),
    corner: P([low(28), up(26)], lip),
    boards: [{ end: 1, x: 2, w: 34 }, { end: 1, x: 51.3, w: 34 }, { end: -1, x: 2, w: 34 }, { end: -1, x: 51.3, w: 34 }],
  }
}

const DEFAULT: StadiumStyle = S('open', 2)

/** The home team's stadium style (custom and unknown teams get an open two-deck bowl). */
export function stadiumFor(abbr: string): StadiumStyle {
  return STADIUMS[abbr] ?? DEFAULT
}

/** Every team with its own stadium (for tests). */
export const STADIUM_TEAMS = Object.keys(STADIUMS)
