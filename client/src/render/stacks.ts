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
  /** The sideline stands. */
  side: Edge[]
  /** The end-zone stands (the straight part behind each end zone). */
  end: Edge[]
  /** Round each corner (from the sideline's lower bowl to the end's). */
  corner: Edge[]
  /** Video boards above the end stands: which end (1 = north, z = 120; −1 = south) and the board's
   *  centre across the field (x, yards from the left sideline). */
  boards?: { end: 1 | -1; x: number }[]
  /** A canopy over each sideline's upper deck. w is out from the front row, y up; `ends` is the front
   *  edge's w at the two ends (a crescent in plan); struts land at `rest` on the top of the stands. */
  canopy?: { front: number; ends: number; back: number; y: number; drop: number; rest: [number, number] }
  /** A city skyline beyond one end (seen over the open end). */
  skyline?: 'north' | 'south'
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
}
