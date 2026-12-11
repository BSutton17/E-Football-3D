// Offensive formations: personnel plus spots. Ported in spirit from E-Football-Two
// (ai/playbook/formations.js) and extended with UNDER-CENTER formations (D13).
//
// Spots are offsets: dx yards from the ball's lateral spot (negative = toward x = 0), depth yards BEHIND
// the line of scrimmage (0 = on the line). The five linemen and the QB are placed by `qbDepth`.
import type { Pos } from '../ratings'

export type SlotRole = 'X' | 'Z' | 'SL' | 'SR' | 'Y' | 'Y2' | 'RB' | 'FB'

export interface Spot {
  role: SlotRole
  pos: Pos
  dx: number
  depth: number
}

export interface Formation {
  id: string
  name: string
  /** QB depth: 1 = under center, 4 = pistol, 5 = shotgun. */
  qbDepth: number
  underCenter: boolean
  spots: Spot[]
}

export const OL_SPOTS: { pos: Pos; dx: number }[] = [
  { pos: 'T', dx: -4.6 }, { pos: 'G', dx: -2.3 }, { pos: 'C', dx: 0 }, { pos: 'G', dx: 2.3 }, { pos: 'T', dx: 4.6 },
]

export const FORMATIONS: Record<string, Formation> = {
  gunDoubles: {
    id: 'gunDoubles', name: 'Shotgun Doubles', qbDepth: 5, underCenter: false,
    spots: [
      { role: 'X', pos: 'WR', dx: -19, depth: 0.6 },
      { role: 'SL', pos: 'WR', dx: -10, depth: 1.2 },
      { role: 'SR', pos: 'WR', dx: 10, depth: 1.2 },
      { role: 'Z', pos: 'WR', dx: 19, depth: 0.6 },
      { role: 'RB', pos: 'RB', dx: -1.6, depth: 5 },
    ],
  },
  gunTrips: {
    id: 'gunTrips', name: 'Shotgun Trips', qbDepth: 5, underCenter: false,
    spots: [
      { role: 'X', pos: 'WR', dx: -19, depth: 0.6 },
      { role: 'Y', pos: 'TE', dx: 7, depth: 0.9 },
      { role: 'SR', pos: 'WR', dx: 12, depth: 1.2 },
      { role: 'Z', pos: 'WR', dx: 18, depth: 0.6 },
      { role: 'RB', pos: 'RB', dx: -1.6, depth: 5 },
    ],
  },
  gunSpread: {
    id: 'gunSpread', name: 'Shotgun Spread', qbDepth: 5, underCenter: false,
    spots: [
      { role: 'X', pos: 'WR', dx: -19, depth: 0.6 },
      { role: 'SL', pos: 'WR', dx: -10, depth: 1.2 },
      { role: 'Y', pos: 'TE', dx: 6.6, depth: 0.9 },
      { role: 'Z', pos: 'WR', dx: 18, depth: 0.6 },
      { role: 'RB', pos: 'RB', dx: 1.6, depth: 5 },
    ],
  },
  gunEmpty: {
    id: 'gunEmpty', name: 'Shotgun Empty', qbDepth: 5, underCenter: false,
    spots: [
      { role: 'X', pos: 'WR', dx: -20, depth: 0.6 },
      { role: 'SL', pos: 'WR', dx: -11, depth: 1.2 },
      { role: 'Y', pos: 'TE', dx: 7, depth: 0.9 },
      { role: 'SR', pos: 'WR', dx: 12, depth: 1.2 },
      { role: 'Z', pos: 'WR', dx: 20, depth: 0.6 },
    ],
  },
  pistol: {
    id: 'pistol', name: 'Pistol', qbDepth: 4, underCenter: false,
    spots: [
      { role: 'X', pos: 'WR', dx: -18, depth: 0.6 },
      { role: 'SL', pos: 'WR', dx: -9, depth: 1.2 },
      { role: 'Y', pos: 'TE', dx: 6.6, depth: 0.9 },
      { role: 'Z', pos: 'WR', dx: 18, depth: 0.6 },
      { role: 'RB', pos: 'RB', dx: 0, depth: 7 },
    ],
  },
  singleback: {
    id: 'singleback', name: 'Singleback (under center)', qbDepth: 1, underCenter: true,
    spots: [
      { role: 'X', pos: 'WR', dx: -18, depth: 0.6 },
      { role: 'SR', pos: 'WR', dx: 11, depth: 1.2 },
      { role: 'Y', pos: 'TE', dx: 6.6, depth: 0.9 },
      { role: 'Z', pos: 'WR', dx: 18, depth: 0.6 },
      { role: 'RB', pos: 'RB', dx: 0, depth: 7 },
    ],
  },
  iForm: {
    id: 'iForm', name: 'I-Form (under center)', qbDepth: 1, underCenter: true,
    spots: [
      { role: 'X', pos: 'WR', dx: -18, depth: 0.6 },
      { role: 'Y', pos: 'TE', dx: 6.6, depth: 0.9 },
      { role: 'Z', pos: 'WR', dx: 17, depth: 0.6 },
      { role: 'FB', pos: 'FB', dx: 0, depth: 4.2 },
      { role: 'RB', pos: 'RB', dx: 0, depth: 7.2 },
    ],
  },
  goalLine: {
    id: 'goalLine', name: 'Goal Line (under center)', qbDepth: 1, underCenter: true,
    spots: [
      { role: 'Y2', pos: 'TE', dx: -6.6, depth: 0.9 },
      { role: 'Y', pos: 'TE', dx: 6.6, depth: 0.9 },
      { role: 'Z', pos: 'WR', dx: 13, depth: 0.6 },
      { role: 'FB', pos: 'FB', dx: 0, depth: 4 },
      { role: 'RB', pos: 'RB', dx: 0, depth: 6.8 },
    ],
  },
}
