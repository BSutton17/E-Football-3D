// Stacked stands (D55): a stadium drawn from its real cross-section instead of the generic slope. Each side
// is a profile, a line in (w, y) from the front of the stands at the ground (w = 0, out from the field
// wall; y up, in yards) over the seats, fascias, suites and overhangs, to the back wall. The profile is
// swept along the sidelines, or along the end zones and around the corners, and every edge is drawn in
// its own material. Numbers are read from the user's photos and real stadium measurements (seat rows
// about 0.9–1 yd deep, rising 0.35 yd near the field to 0.62 yd in an upper deck).

export type Tag =
  | 'concrete' // fascias, parapets, the ends of each deck
  | 'under' // the shadowed undersides of the overhangs and the concourse behind
  | 'seat' // a seating section (rows of seats, with fans)
  | 'glass' // suite windows
  | 'white' // the outside of the building
  | 'ribbon' // an LED ribbon board along a deck's front
  | 'honor' // an orange band across the suites
  | 'roof' // a canopy roof slab (D85)

export interface Edge {
  /** The point this edge goes to, from the end of the one before (the first starts at (0, 0)). */
  to: [number, number]
  tag: Tag
  /** Seats: how many rows. */
  rows?: number
  /** Seats: draw these rows as 3D fans (near the field) instead of a painted crowd. */
  fans?: boolean
}

export interface Stack {
  /** The sideline stands (the left sideline, x < 0, and the right one unless side2 is given). */
  side: Edge[]
  /** The right sideline (x > 53.3), when it differs (a suite tower on one side, D85). */
  side2?: Edge[]
  /** The end-zone stands (the straight part behind each end zone): the north end (z > 120), and the
   *  south end unless end2 is given. */
  end: Edge[]
  /** The south end (z < 0), when it differs (an open end, a horseshoe, D85). */
  end2?: Edge[]
  /** Round each corner (from the sideline's lower bowl to the end's): the north corners, and the
   *  south ones unless corner2 is given. Empty: no stands in the corners. */
  corner: Edge[]
  corner2?: Edge[]
  /** Video boards above the end stands: which end (1 = north, z = 120; −1 = south) and the board's
   *  centre across the field (x, yards from the left sideline), and its width (default 40 yd). */
  boards?: { end: 1 | -1; x: number; w?: number }[]
  /** A canopy over each sideline's upper deck. w is out from the front row, y up; `ends` is the front
   *  edge's w at the two ends (a crescent in plan); struts land at `rest` on the top of the stands. */
  canopy?: { front: number; ends: number; back: number; y: number; drop: number; rest: [number, number] }
  /** A city skyline beyond one end (seen over the open end). */
  skyline?: 'north' | 'south'
  /** D105: the city on every side, not only beyond the open end (Cincinnati: downtown, the riverfront,
   *  the Ohio River to the south and Covington across it). */
  cityRing?: boolean
  /** D93: the top deck's rim waves: highest at the middle of each side and end, lower toward the
   *  corners by this fraction of the top deck's height (Arrowhead's crown, Denver's). */
  crest?: number
}

// ── Profiles from a few numbers (D85) ───────────────────────────────────────────────────────────────
// Every other stadium is described by its decks, not drawn edge by edge: how many rows each deck has,
// how steep it is, what sits between it and the deck below (suite glass, a ribbon board), and how far
// it hangs out over the deck below. Rows are about 0.95 yd deep (real seat rows run 33–36 in).

export interface Deck {
  rows: number
  /** Rise per row, yd (0.34 near the field, 0.5 in a lower bowl's back half, 0.6 in an upper deck). */
  rise?: number
  /** Suite levels below this deck (glass, about 2.7 yd a level). 0 for a plain concourse. */
  suites?: number
  /** An LED ribbon board on this deck's front. */
  ribbon?: boolean
  /** How far this deck's front reaches out over the deck below, yd. */
  over?: number
}

export interface ProfileOpts {
  /** A roof over these seats from the back of the stands: its height above the top row, how far it
   *  reaches toward the field, and how much its front edge rises (negative: drops). */
  roof?: { h: number; reach: number; lift?: number }
}

const ROW_D = 0.95

/** The cross-section of one side of the stands, front row to the back wall. */
export function profile(decks: Deck[], opts: ProfileOpts = {}): Edge[] {
  const out: Edge[] = [{ to: [0, 1.2], tag: 'concrete' }]
  let w = 0
  let y = 1.2
  const go = (dw: number, dy: number, tag: Tag, rows?: number, fans?: boolean) => {
    w += dw
    y += dy
    out.push({ to: [+w.toFixed(2), +y.toFixed(2)], tag, ...(rows ? { rows } : {}), ...(fans ? { fans } : {}) })
  }
  decks.forEach((d, i) => {
    if (i > 0) {
      go(0, 0.5, 'concrete')
      const levels = d.suites ?? 0
      if (levels > 0) {
        for (let k = 0; k < levels; k++) go(0, 2.7, 'glass')
        go(0, 0.8, 'honor')
      } else go(0, 2.2, 'under')
      const over = Math.min(d.over ?? 3, w - 1)
      go(-over, 0, 'under')
      go(0, 0.5, 'concrete')
      if (d.ribbon) go(0, 1.2, 'ribbon')
      go(0, 0.8, 'concrete')
      go(0.7, 0, 'concrete')
    }
    if (i === 0) {
      // The front rows are 3D fans and climb gently; the rest of the bowl steepens.
      const near = Math.min(8, d.rows)
      go(near * ROW_D, near * 0.34, 'seat', near, true)
      const rest = d.rows - near
      if (rest > 0) go(rest * ROW_D, rest * (d.rise ?? 0.5), 'seat', rest)
    } else go(d.rows * ROW_D, d.rows * (d.rise ?? 0.6), 'seat', d.rows)
  })
  go(0, 1.1, 'concrete')
  go(1.2, 0, 'concrete')
  if (opts.roof) {
    // Up the back wall, out over the seats, and back: a slab roof (canopy) on the back of the stands.
    const { h, reach, lift = 0 } = opts.roof
    go(0, h, 'white')
    go(-reach, lift, 'roof')
    go(0, 0.9, 'roof')
    go(reach + 1, -lift, 'roof')
    go(0, -(y), 'white')
  } else go(0, -y, 'white')
  return out
}

/**
 * A wavy rim (D93): the top deck squeezed toward its front by f (1 = as drawn). Points from the top deck's
 * seats on are pulled toward the deck's front row; the foot of the back wall stays on the ground.
 * Returns the profile's points (each edge's `to`) for that f.
 */
export function crestPoints(edges: Edge[], f: number): [number, number][] {
  let last = -1
  edges.forEach((e, i) => {
    if (e.tag === 'seat') last = i
  })
  if (f >= 0.999 || last < 1) return edges.map((e) => e.to)
  // The top deck starts after the last structure under it: walk back over its seat edges.
  let first = last
  while (first > 0 && edges[first - 1].tag === 'seat') first--
  const pv = edges[first - 1].to
  return edges.map((e, i) => (i < first ? e.to : [pv[0] + (e.to[0] - pv[0]) * f, e.to[1] === 0 ? 0 : pv[1] + (e.to[1] - pv[1]) * f]))
}

/** How much of the top deck stands at t (0..1) along a side or an end, for a crest. */
export function crestAt(crest: number, t: number): number {
  return 1 - crest * (1 - Math.sin(Math.PI * Math.min(1, Math.max(0, t))))
}

/** The highest point of a profile and how far out its back is. */
export function extent(edges: Edge[]): { back: number; top: number } {
  let back = 0
  let top = 0
  for (const e of edges) {
    back = Math.max(back, e.to[0])
    top = Math.max(top, e.to[1])
  }
  return { back, top }
}

// The lower bowl, the same all the way round: 26 rows, flatter near the field, steeper at the back.
const LOWER: Edge[] = [
  { to: [0, 1.2], tag: 'concrete' },
  { to: [7.6, 3.92], tag: 'seat', rows: 8, fans: true },
  { to: [13.3, 6.2], tag: 'seat', rows: 6 },
  { to: [24.7, 12.2], tag: 'seat', rows: 12 },
]

// From the user's photos (seats at the goal line and in an end zone, views from both upper decks, two
// aerials): on the sidelines a deep lower bowl, an LED ribbon on the club deck's front, club seats, a
// band of suite glass with an orange stripe, a second ribbon on the upper deck's front, a steep upper
// deck, and the white canopy just above it. The lower bowl wraps the corners; each end has a second deck
// and a video board up in a corner; the city stands close behind.
export const CIN_STACK: Stack = {
  side: [
    ...LOWER,
    { to: [24.7, 14.0], tag: 'under' },
    { to: [20.5, 14.0], tag: 'under' },
    { to: [20.5, 14.6], tag: 'concrete' },
    { to: [20.5, 15.9], tag: 'ribbon' },
    { to: [20.5, 17.2], tag: 'concrete' },
    { to: [21.2, 17.2], tag: 'concrete' },
    { to: [32.6, 23.5], tag: 'seat', rows: 12 },
    { to: [32.6, 24.0], tag: 'concrete' },
    { to: [32.6, 27.3], tag: 'glass' },
    { to: [32.6, 28.2], tag: 'honor' },
    { to: [29.9, 28.2], tag: 'under' },
    { to: [29.9, 28.8], tag: 'concrete' },
    { to: [29.9, 30.0], tag: 'ribbon' },
    { to: [29.9, 31.0], tag: 'concrete' },
    { to: [30.6, 31.0], tag: 'concrete' },
    { to: [54.0, 47.1], tag: 'seat', rows: 26 },
    { to: [54.0, 48.3], tag: 'concrete' },
    { to: [55.2, 48.3], tag: 'concrete' },
    { to: [55.2, 0], tag: 'white' },
  ],
  // Behind each end zone: the lower bowl at the sidelines' depth, then a second deck set back above it
  // with its own ribbon board.
  end: [
    ...LOWER,
    { to: [24.7, 13.0], tag: 'concrete' },
    { to: [23.2, 13.0], tag: 'under' },
    { to: [23.2, 13.5], tag: 'concrete' },
    { to: [23.2, 14.7], tag: 'ribbon' },
    { to: [23.2, 15.6], tag: 'concrete' },
    { to: [23.9, 15.6], tag: 'concrete' },
    { to: [36.5, 23.8], tag: 'seat', rows: 14 },
    { to: [36.5, 25.0], tag: 'concrete' },
    { to: [37.5, 25.0], tag: 'concrete' },
    { to: [37.5, 0], tag: 'white' },
  ],
  // The corners: the lower bowl only, so the city shows between the decks.
  corner: [
    ...LOWER,
    { to: [24.7, 13.4], tag: 'concrete' },
    { to: [25.6, 13.4], tag: 'concrete' },
    { to: [25.6, 0], tag: 'white' },
  ],
  // One board at each end, up in a corner (the left corner seen from the other end zone).
  boards: [{ end: 1, x: 47 }, { end: -1, x: 6.3 }],
  canopy: { front: 31, ends: 39, back: 57.5, y: 52.5, drop: 2.6, rest: [54.6, 48.3] },
  skyline: 'north',
  cityRing: true,
}
