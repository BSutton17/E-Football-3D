// Offensive formations: personnel plus spots. Ported in spirit from E-Football-Two
// (ai/playbook/formations.js) and extended with UNDER-CENTER formations (D13).
//
// Spots are offsets: dx yards from the ball's lateral spot (negative = toward x = 0), depth yards BEHIND
// the line of scrimmage (0 = on the line). The five linemen and the QB are placed by `qbDepth`.
import type { Pos } from '../ratings'
import { AUTH_FORMATIONS } from './authored'

export type SlotRole = 'X' | 'Z' | 'SL' | 'SR' | 'S3' | 'Y' | 'Y2' | 'RB' | 'FB'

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
  /** Authored formations: E-Football-Two slot name (WR1, TE2, …) → this game's role. */
  slots?: Record<string, SlotRole>
  /** Short group for the play browser. */
  group?: string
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

/**
 * Roles for an authored formation's slots. Tight ends and the back keep fixed roles; wide receivers are
 * named by where they stand: outermost left X, outermost right Z, then the slots inside them.
 */
export function authoredRoles(spots: readonly (readonly [string, number, number])[]): Record<string, SlotRole> {
  const roles: Record<string, SlotRole> = {}
  const free = new Set<SlotRole>(['X', 'Z', 'SL', 'SR', 'S3'])
  const take = (want: SlotRole[]): SlotRole => {
    for (const r of want) if (free.has(r)) { free.delete(r); return r }
    const r = [...free][0]
    free.delete(r)
    return r
  }
  for (const [slot] of spots) {
    if (slot === 'TE1') roles[slot] = 'Y'
    else if (slot === 'TE2') roles[slot] = 'Y2'
    else if (slot === 'RB1') roles[slot] = 'RB'
    else if (slot === 'RB2') roles[slot] = 'FB'
  }
  const wrs = spots.filter(([slot]) => slot.startsWith('WR'))
  const left = wrs.filter(([, dx]) => dx < 0).sort((a, b) => a[1] - b[1])
  const right = wrs.filter(([, dx]) => dx >= 0).sort((a, b) => b[1] - a[1])
  left.forEach(([slot], i) => (roles[slot] = take(i === 0 ? ['X', 'SL', 'S3'] : ['SL', 'S3', 'X'])))
  right.forEach(([slot], i) => (roles[slot] = take(i === 0 ? ['Z', 'SR', 'S3'] : ['SR', 'S3', 'Z'])))
  return roles
}

/** 'GUN TRIPS TE OFFSET' → 'Gun Trips TE Offset'. Short words (TE, HB, Y) stay capitals. */
function titleCase(name: string): string {
  return name
    .split(' ')
    .map((w) => (w === 'WK' ? 'Weak' : w.length <= 2 ? w : w.split('-').map((q) => (q.length <= 2 ? q : q[0] + q.slice(1).toLowerCase())).join('-')))
    .join(' ')
}

const POS_OF: Record<string, Pos> = { WR: 'WR', TE: 'TE', RB: 'RB' }

for (const [id, af] of Object.entries(AUTH_FORMATIONS)) {
  const slots = authoredRoles(af.spots)
  FORMATIONS[id] = {
    id,
    name: titleCase(af.name),
    qbDepth: af.category === 'pistol' ? 4 : 5,
    underCenter: false,
    group: af.category === 'pistol' ? 'Pistol' : 'Shotgun',
    slots,
    spots: af.spots.map(([slot, dx, depth]) => {
      // A gun back offset from the QB stands where the core shotgun sets put him (1.6 yd beside the QB,
      // level with him): E-Football-Two drew him ~3 yd wide and a yard deeper, which made every handoff
      // late (D30). Pistol backs (straight behind) and backs split out wide keep their spot.
      const backfield = slot === 'RB1' && depth >= 3 && Math.abs(dx) < 5 && Math.abs(dx) > 0.6
      return backfield
        ? { role: slots[slot], pos: 'RB' as Pos, dx: Math.sign(dx) * 1.6, depth: af.category === 'pistol' ? 4 : 5 }
        : { role: slots[slot], pos: POS_OF[slot.slice(0, 2)] ?? 'WR', dx, depth }
    }),
  }
}
