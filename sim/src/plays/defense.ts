// Defensive calls: a front + a coverage. Zone landmarks are SHARES OF THE FIELD measured from the middle
// of the 53.33-yd field, never offsets from the ball (E-Football-Two lesson 2), and the deep structure
// shifts toward the ball as ONE body, at most 2 yd. SCHEMES.md §5.
import { FIELD } from '../constants'
import type { Pos } from '../ratings'

export type DefRole =
  | 'DE_L' | 'DT_L' | 'DT_R' | 'DE_R' | 'SAM' | 'MIKE' | 'WILL' | 'NB' | 'CB_L' | 'CB_R' | 'FS' | 'SS'
  // D107: the nose tackle, 3-4 outside linebackers, the dime back and a third safety.
  | 'NT' | 'OLB_L' | 'OLB_R' | 'DB' | 'S3'

/** D107: more fronts. Named the usual way: linemen-linebackers(-backs), or the package's name. */
export type Front = '43' | 'nickel' | '34' | 'dime' | 'goal' | '46' | '335' | 'bigNickel' | 'quarter'

/** The front's name on a play card. */
export const FRONT_NAME: Record<Front, string> = {
  '43': '4-3', nickel: 'Nickel 4-2-5', '34': '3-4', dime: 'Dime 4-1-6', goal: 'Goal Line 5-3', '46': '46 Bear',
  '335': '3-3-5 Stack', bigNickel: 'Big Nickel', quarter: 'Quarter 3-1-7',
}

export const FRONT_ROLES: Record<Front, { role: DefRole; pos: Pos }[]> = {
  '43': [
    { role: 'DE_L', pos: 'DE' }, { role: 'DT_L', pos: 'DT' }, { role: 'DT_R', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'SAM', pos: 'LB' }, { role: 'MIKE', pos: 'LB' }, { role: 'WILL', pos: 'LB' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
  nickel: [
    { role: 'DE_L', pos: 'DE' }, { role: 'DT_L', pos: 'DT' }, { role: 'DT_R', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'MIKE', pos: 'LB' }, { role: 'WILL', pos: 'LB' }, { role: 'NB', pos: 'CB' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
  // Two ends over the tackles, a nose on the center, two standing outside linebackers on the edges.
  '34': [
    { role: 'DE_L', pos: 'DE' }, { role: 'NT', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'OLB_L', pos: 'LB' }, { role: 'MIKE', pos: 'LB' }, { role: 'WILL', pos: 'LB' }, { role: 'OLB_R', pos: 'LB' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
  // Six defensive backs: the nickel to the strength, the dime back to the weak side, one linebacker.
  dime: [
    { role: 'DE_L', pos: 'DE' }, { role: 'DT_L', pos: 'DT' }, { role: 'DT_R', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'MIKE', pos: 'LB' }, { role: 'NB', pos: 'CB' }, { role: 'DB', pos: 'CB' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
  // Goal line: five down linemen, three linebackers, two corners and one safety.
  goal: [
    { role: 'DE_L', pos: 'DE' }, { role: 'DT_L', pos: 'DT' }, { role: 'NT', pos: 'DT' }, { role: 'DT_R', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'SAM', pos: 'LB' }, { role: 'MIKE', pos: 'LB' }, { role: 'WILL', pos: 'LB' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'SS', pos: 'S' },
  ],
  // The 46 "Bear": the center and both guards covered, the weak linebacker on the line, the strong safety
  // down in the box, one safety deep.
  '46': [
    { role: 'DE_L', pos: 'DE' }, { role: 'DT_L', pos: 'DT' }, { role: 'NT', pos: 'DT' }, { role: 'DT_R', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'WILL', pos: 'LB' }, { role: 'MIKE', pos: 'LB' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
  // 3-3-5 stack: three linemen, three linebackers stacked behind them, five backs.
  '335': [
    { role: 'DE_L', pos: 'DE' }, { role: 'NT', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'SAM', pos: 'LB' }, { role: 'MIKE', pos: 'LB' }, { role: 'WILL', pos: 'LB' }, { role: 'NB', pos: 'CB' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
  // Big nickel: the nickel spot is a third safety (bigger against the run, still five backs).
  bigNickel: [
    { role: 'DE_L', pos: 'DE' }, { role: 'DT_L', pos: 'DT' }, { role: 'DT_R', pos: 'DT' }, { role: 'DE_R', pos: 'DE' },
    { role: 'MIKE', pos: 'LB' }, { role: 'WILL', pos: 'LB' }, { role: 'NB', pos: 'S' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
  // Quarter (prevent): three rush, one linebacker, seven backs.
  quarter: [
    { role: 'DE_L', pos: 'DE' }, { role: 'NT', pos: 'DT' }, { role: 'DE_R', pos: 'DE' }, { role: 'MIKE', pos: 'LB' },
    { role: 'NB', pos: 'CB' }, { role: 'DB', pos: 'CB' }, { role: 'S3', pos: 'S' },
    { role: 'CB_L', pos: 'CB' }, { role: 'CB_R', pos: 'CB' }, { role: 'FS', pos: 'S' }, { role: 'SS', pos: 'S' },
  ],
}

/** What a defender lines up against (absolute x, field yards). */
export interface AlignCtx {
  /** The ball's x. */
  bx: number
  /** The field's middle (safeties line up by field share, not by the ball). */
  mid: number
  /** The offense's strength: +1 more receivers right, −1 left. */
  strong: 1 | -1
  /** Eligible receivers' x on each side, outside-in. */
  left: number[]
  right: number[]
  teLeft?: number
  teRight?: number
  twoHigh: boolean
  /** The deep safeties' slide toward the ball. */
  slide: number
  cbDepthL: number
  cbDepthR: number
}

/** Where a role lines up in a front: absolute x and depth past the ball (D107). */
export function alignRole(front: Front, role: DefRole, c: AlignCtx): { x: number; depth: number } {
  const { bx, strong } = c
  const three = front === '34' || front === '335' || front === 'quarter'
  const heavy = front === 'goal' || front === '46'
  const dl = heavy ? 0.9 : 1.0
  switch (role) {
    case 'DE_L': return three ? { x: bx - 3.1, depth: 1.1 } : { x: c.teLeft !== undefined ? c.teLeft - 1.3 : bx - (heavy ? 5 : 6), depth: 1.1 }
    case 'DE_R': return three ? { x: bx + 3.1, depth: 1.1 } : { x: c.teRight !== undefined ? c.teRight + 1.3 : bx + (heavy ? 5 : 6), depth: 1.1 }
    case 'DT_L': return { x: bx - (heavy ? 2.4 : 1.5), depth: dl }
    case 'DT_R': return { x: bx + (heavy ? 2.4 : 1.5), depth: dl }
    case 'NT': return { x: bx, depth: dl }
    case 'OLB_L': return { x: c.teLeft !== undefined ? c.teLeft - 1.6 : bx - 6.6, depth: 1.4 }
    case 'OLB_R': return { x: c.teRight !== undefined ? c.teRight + 1.6 : bx + 6.6, depth: 1.4 }
    case 'MIKE':
      if (front === 'nickel' || front === 'bigNickel') return { x: bx - 2.2 * strong, depth: 4.6 }
      if (front === '34') return { x: bx + 2.3 * strong, depth: 4.5 }
      if (front === 'dime') return { x: bx, depth: 5.5 }
      if (front === 'goal') return { x: bx, depth: 2.6 }
      if (front === 'quarter') return { x: bx, depth: 7 }
      if (front === '46') return { x: bx - 1.2 * strong, depth: 4.2 }
      return { x: bx, depth: 4.6 }
    case 'SAM':
      if (front === '335') return { x: bx + strong * 3.4, depth: 4.6 }
      if (front === 'goal') return { x: bx + strong * 3.8, depth: 2.6 }
      return { x: bx + strong * 4.6, depth: 4.4 }
    case 'WILL':
      if (front === 'nickel' || front === 'bigNickel') return { x: bx - strong * 2.6 + strong * 5, depth: 4.6 }
      if (front === '34') return { x: bx - 2.3 * strong, depth: 4.5 }
      if (front === '335') return { x: bx - strong * 3.4, depth: 4.6 }
      if (front === 'goal') return { x: bx - strong * 3.8, depth: 2.6 }
      if (front === '46') return { x: bx - strong * 5.6, depth: 1.4 } // on the line, weak side
      return { x: bx - strong * 4.6, depth: 4.6 }
    case 'CB_L': return { x: (c.left[0] ?? bx - 17) - 0.8, depth: c.cbDepthL }
    case 'CB_R': return { x: (c.right[0] ?? bx + 17) + 0.8, depth: c.cbDepthR }
    case 'NB': {
      const side = strong === 1 ? c.right : c.left
      const r = side[1] ?? side[0]
      return { x: r !== undefined ? r + strong * 0.5 : bx + strong * 9, depth: front === 'bigNickel' ? 6 : 5.5 }
    }
    case 'DB': {
      const side = strong === 1 ? c.left : c.right
      const r = side[1] ?? side[0]
      return { x: r !== undefined ? r - strong * 0.5 : bx - strong * 9, depth: 6 }
    }
    case 'S3': return { x: c.mid + c.slide, depth: 20 }
    case 'FS':
      if (front === 'quarter') return { x: c.mid - 12 + c.slide, depth: 16 }
      return { x: c.twoHigh ? c.mid - 9.5 + c.slide : c.mid + c.slide, depth: 13 }
    case 'SS':
      if (front === 'quarter') return { x: c.mid + 12 + c.slide, depth: 16 }
      if (front === 'goal') return { x: bx, depth: 5 }
      if (front === '46') return { x: bx + strong * 3.2, depth: 3.8 }
      return { x: c.twoHigh ? c.mid + 9.5 + c.slide : bx + strong * 7, depth: c.twoHigh ? 13 : 8 }
  }
}

/** What a defender does on a pass play. Zones name a landmark. */
export type DefJob =
  | { kind: 'rush' }
  /** Man coverage. `target` (D126, the playbook): who he takes, counted the way coaches count
   *  receivers: from the sideline in on each side (L1 the widest on the left as drawn, L2 the next one
   *  in, ...), or RB the back. Missing, or no such receiver in the formation: matched automatically. */
  | { kind: 'man'; target?: ManTarget }
  /** A zone: its landmark, or (edited in the playbook, D121) a spot of its own: x from the field's
   *  middle (+ = the defense's right as drawn) and depth past the LOS. `zone` is then the nearest kind. */
  | { kind: 'zone'; zone: ZoneId; x?: number; depth?: number }
  | { kind: 'spy' }

export type ManTarget = 'L1' | 'L2' | 'L3' | 'R1' | 'R2' | 'R3' | 'RB'
export const MAN_TARGETS: ManTarget[] = ['L1', 'L2', 'L3', 'R3', 'R2', 'R1', 'RB']
const MIRROR_TARGET: Record<ManTarget, ManTarget> = { L1: 'R1', L2: 'R2', L3: 'R3', R1: 'L1', R2: 'L2', R3: 'L3', RB: 'RB' }

/** D126: a defender's own spot at the snap, set in the playbook: x from the ball (+ = the defense's
 *  right as drawn) and depth past the line. */
export interface DefSpot {
  x: number
  depth: number
}

export type ZoneId =
  | 'deepHalfL' | 'deepHalfR' | 'deepThirdL' | 'deepMiddle' | 'deepThirdR' | 'quarter1' | 'quarter2' | 'quarter3' | 'quarter4'
  | 'flatL' | 'flatR' | 'curlFlatL' | 'curlFlatR' | 'hookL' | 'hookR' | 'middleHook' | 'tampaMiddle' | 'robber'

/** Landmark x (absolute, field share) and depth past the LOS. */
export const ZONES: Record<ZoneId, { x: number; depth: number; deep: boolean; label: string }> = {
  deepHalfL: { x: FIELD.CENTER_X - 13.3, depth: 15, deep: true, label: 'Deep half' },
  deepHalfR: { x: FIELD.CENTER_X + 13.3, depth: 15, deep: true, label: 'Deep half' },
  deepThirdL: { x: FIELD.CENTER_X - 17.8, depth: 15, deep: true, label: 'Deep third' },
  deepMiddle: { x: FIELD.CENTER_X, depth: 16, deep: true, label: 'Deep middle' },
  deepThirdR: { x: FIELD.CENTER_X + 17.8, depth: 15, deep: true, label: 'Deep third' },
  quarter1: { x: FIELD.CENTER_X - 20, depth: 13, deep: true, label: 'Deep quarter' },
  quarter2: { x: FIELD.CENTER_X - 6.7, depth: 14, deep: true, label: 'Deep quarter' },
  quarter3: { x: FIELD.CENTER_X + 6.7, depth: 14, deep: true, label: 'Deep quarter' },
  quarter4: { x: FIELD.CENTER_X + 20, depth: 13, deep: true, label: 'Deep quarter' },
  flatL: { x: 6, depth: 5, deep: false, label: 'Flat' },
  flatR: { x: FIELD.WIDTH - 6, depth: 5, deep: false, label: 'Flat' },
  curlFlatL: { x: 11, depth: 8, deep: false, label: 'Curl/flat' },
  curlFlatR: { x: FIELD.WIDTH - 11, depth: 8, deep: false, label: 'Curl/flat' },
  hookL: { x: FIELD.CENTER_X - 7.5, depth: 9.5, deep: false, label: 'Hook' },
  hookR: { x: FIELD.CENTER_X + 7.5, depth: 9.5, deep: false, label: 'Hook' },
  middleHook: { x: FIELD.CENTER_X, depth: 10, deep: false, label: 'Middle hook' },
  tampaMiddle: { x: FIELD.CENTER_X, depth: 17, deep: true, label: 'Tampa deep middle' },
  robber: { x: FIELD.CENTER_X, depth: 9, deep: false, label: 'Robber (middle)' },
}

export interface DefCall {
  id: string
  name: string
  front: Front
  /** Per role: the job. Roles missing from the front are ignored. */
  jobs: Partial<Record<DefRole, DefJob>>
  /** Corners press (1 yd) instead of off (7 yd). */
  press: boolean
  blurb: string
  tags: ('blitz' | 'man' | 'zone' | 'twoHigh' | 'oneHigh' | 'prevent' | 'goalLine')[]
  /** How often the coach calls it in an ordinary situation (D106); the situation scales it. */
  freq?: number
  /** The jobs are written with the offense's strength (more receivers) on the right, and mirror when
   *  it's on the left (D89: split-field coverages, Cover 6 and Cover 9). */
  strongRight?: boolean
  /** D126: defenders the player moved in the playbook line up here instead of their usual spot. */
  align?: Partial<Record<DefRole, DefSpot>>
}

const R: DefJob = { kind: 'rush' }
const M: DefJob = { kind: 'man' }
const Z = (zone: ZoneId): DefJob => ({ kind: 'zone', zone })

const DL = { DE_L: R, DT_L: R, DT_R: R, DE_R: R } as const

export const DEF_CALLS: DefCall[] = [
  {
    id: 'cover1', name: 'Cover 1 Man', freq: 13, front: 'nickel', press: true, tags: ['man', 'oneHigh'],
    jobs: { ...DL, MIKE: M, WILL: Z('robber'), NB: M, CB_L: M, CB_R: M, FS: Z('deepMiddle'), SS: M },
    blurb: 'Man everywhere, one deep safety, a robber in the middle.',
  },
  {
    id: 'cover2', name: 'Cover 2 Zone', freq: 11, front: 'nickel', press: true, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('middleHook'), CB_L: Z('flatL'), CB_R: Z('flatR'), FS: Z('deepHalfL'), SS: Z('deepHalfR') },
    blurb: 'Two deep halves, corners sink in the flats, three underneath.',
  },
  {
    id: 'tampa2', name: 'Tampa 2', freq: 7, front: '43', press: true, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, SAM: Z('hookR'), MIKE: Z('tampaMiddle'), WILL: Z('hookL'), CB_L: Z('flatL'), CB_R: Z('flatR'), FS: Z('deepHalfL'), SS: Z('deepHalfR') },
    blurb: 'Cover 2 with the middle linebacker running the deep middle.',
  },
  {
    id: 'cover3', name: 'Cover 3 Sky', freq: 26, front: '43', press: false, tags: ['zone', 'oneHigh'],
    jobs: { ...DL, SAM: Z('hookR'), MIKE: Z('hookL'), WILL: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'Three deep, four under. The base zone.',
  },
  {
    id: 'cover3n', name: 'Nickel Cover 3', freq: 8, front: 'nickel', press: false, tags: ['zone', 'oneHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('curlFlatR'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatL') },
    blurb: 'Cover 3 with a nickel corner in the curl/flat.',
  },
  {
    id: 'cover4', name: 'Cover 4 Quarters', freq: 11, front: 'nickel', press: false, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('middleHook'), CB_L: Z('quarter1'), CB_R: Z('quarter4'), FS: Z('quarter2'), SS: Z('quarter3') },
    blurb: 'Four deep quarters. Strong against verticals, can rally to the run.',
  },
  {
    id: 'cover2man', name: '2-Man', freq: 6, front: 'nickel', press: true, tags: ['man', 'twoHigh'],
    jobs: { ...DL, MIKE: M, WILL: M, NB: M, CB_L: M, CB_R: M, FS: Z('deepHalfL'), SS: Z('deepHalfR') },
    blurb: 'Man underneath with two deep safeties over the top.',
  },
  {
    id: 'cover0', name: 'Cover 0 Blitz', freq: 2, front: '43', press: true, tags: ['man', 'blitz'],
    jobs: { ...DL, SAM: M, MIKE: R, WILL: R, CB_L: M, CB_R: M, FS: M, SS: M },
    blurb: 'Six rush, man everywhere, nobody deep. All or nothing.',
  },
  {
    id: 'fireZone', name: 'Fire Zone Blitz', freq: 4, front: '43', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { DE_L: Z('curlFlatL'), DT_L: R, DT_R: R, DE_R: R, SAM: R, MIKE: R, WILL: Z('hookL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'Five rush with a lineman dropping: pressure, three deep, three under.',
  },
  // ── More pressure and looks, named after E-Football-Two's shells (authored.json) ─────────────────
  // Split-field coverages (D89), written with the strength on the right and mirrored to the strength.
  // Cover 6: quarters to the strength (the corner and the strong safety, the nickel in the curl/flat),
  // Cover 2 to the weak side (a cloud corner in the flat, the free safety on the deep half).
  {
    id: 'cover6', name: 'Cover 6', freq: 6, front: 'nickel', press: false, tags: ['zone', 'twoHigh'], strongRight: true,
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('curlFlatR'), CB_R: Z('quarter4'), SS: Z('quarter3'), FS: Z('deepHalfL'), CB_L: Z('flatL') },
    blurb: 'Quarters to the strength, Cover 2 to the weak side. Two-high, sturdy against the pass.',
  },
  // Cover 9: the mirror image. Cover 2 to the strength (the cloud corner in the flat, the strong safety
  // on the half), quarters to the weak side (the linebacker carries the weak curl/flat).
  {
    id: 'cover9', name: 'Cover 9', freq: 5, front: 'nickel', press: false, tags: ['zone', 'twoHigh'], strongRight: true,
    jobs: { ...DL, MIKE: Z('curlFlatL'), WILL: Z('middleHook'), NB: Z('hookR'), CB_R: Z('flatR'), SS: Z('deepHalfR'), FS: Z('quarter2'), CB_L: Z('quarter1') },
    blurb: 'Cover 2 to the strength, quarters to the weak side. A cloud corner sits on the strong flat.',
  },
  {
    id: 'samBlitz', name: 'Sam Blitz', freq: 3, front: '43', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { ...DL, SAM: R, MIKE: Z('middleHook'), WILL: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'The strong-side linebacker comes off the edge; Cover 3 behind it.',
  },
  {
    id: 'midBlitz', name: 'Mid Blitz', freq: 3, front: '43', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { ...DL, MIKE: R, SAM: Z('hookR'), WILL: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'The Mike shoots the A gap. Five rush, three deep, three under.',
  },
  {
    id: 'willBlitz', name: 'Will Blitz 1', freq: 3, front: 'nickel', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { ...DL, WILL: R, MIKE: M, NB: M, CB_L: M, CB_R: M, FS: Z('deepMiddle'), SS: M },
    blurb: 'Weak-side linebacker blitzes, man behind it with one safety deep.',
  },
  {
    id: 'safetyBlitz', name: 'Safety Blitz', freq: 2, front: '43', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { ...DL, SS: R, SAM: M, MIKE: M, WILL: Z('robber'), CB_L: M, CB_R: M, FS: Z('deepMiddle') },
    blurb: 'The strong safety walks down late and comes. Man coverage, a robber underneath.',
  },
  {
    id: 'nickelBlitz', name: 'Nickel Blitz', freq: 2, front: 'nickel', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { ...DL, NB: R, MIKE: M, WILL: M, CB_L: M, CB_R: M, SS: M, FS: Z('deepMiddle') },
    blurb: 'The slot corner blitzes from the edge. Fast pressure, man everywhere.',
  },
  {
    id: 'creeper', name: 'Creeper', freq: 3, front: 'nickel', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { DE_L: Z('curlFlatL'), DT_L: R, DT_R: R, DE_R: R, WILL: R, MIKE: Z('middleHook'), NB: Z('curlFlatR'), SS: Z('hookL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Simulated pressure: a linebacker comes, an end drops. Still only four rush.',
  },
  {
    id: 'goalLine', name: 'Goal Line', freq: 1, front: '43', press: true, tags: ['man', 'goalLine'],
    jobs: { ...DL, SAM: M, MIKE: R, WILL: M, CB_L: M, CB_R: M, FS: M, SS: M },
    blurb: 'Everyone tight to the line. Stop the run.',
  },
  // ── D107: more fronts and the calls out of them ────────────────────────────────────────────────
  // 3-4 (base): two ends and a nose, four linebackers, the outside ones on the edges.
  {
    id: 'c34cover3', name: '3-4 Cover 3', freq: 6, front: '34', press: false, tags: ['zone', 'oneHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, OLB_R: R, OLB_L: Z('curlFlatL'), MIKE: Z('hookR'), WILL: Z('hookL'), SS: Z('curlFlatR'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'The strong-side backer rushes, the weak one drops to the flat. Three deep, four under.',
  },
  {
    id: 'c34cover1', name: '3-4 Cover 1', freq: 5, front: '34', press: true, tags: ['man', 'oneHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, OLB_L: R, OLB_R: M, MIKE: M, WILL: Z('robber'), CB_L: M, CB_R: M, SS: M, FS: Z('deepMiddle') },
    blurb: 'Four rush with the weak edge backer; man behind, a robber and one deep safety.',
  },
  {
    id: 'c34quarters', name: '3-4 Quarters', freq: 4, front: '34', press: false, tags: ['zone', 'twoHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, OLB_R: R, OLB_L: Z('curlFlatL'), MIKE: Z('hookR'), WILL: Z('hookL'), CB_L: Z('quarter1'), FS: Z('quarter2'), SS: Z('quarter3'), CB_R: Z('quarter4') },
    blurb: 'Four deep quarters out of the 3-4; the safeties can fit the run.',
  },
  {
    id: 'c34olbFire', name: '3-4 Edge Fire', freq: 3, front: '34', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, OLB_L: R, OLB_R: R, MIKE: Z('middleHook'), WILL: Z('curlFlatL'), SS: Z('curlFlatR'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Both edge backers come: five rush, three deep, three under.',
  },
  {
    id: 'c34doubleA', name: '3-4 Double A Gap', freq: 2, front: '34', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, MIKE: R, WILL: R, OLB_L: M, OLB_R: M, CB_L: M, CB_R: M, SS: M, FS: Z('deepMiddle') },
    blurb: 'Both inside backers shoot the A gaps. Man everywhere with one safety deep.',
  },
  // Dime: six defensive backs for passing downs.
  {
    id: 'dimeCover3', name: 'Dime Cover 3', freq: 4, front: 'dime', press: false, tags: ['zone', 'oneHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), SS: Z('hookR'), NB: Z('curlFlatR'), DB: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Cover 3 with six backs: faster underneath on passing downs.',
  },
  {
    id: 'dimeQuarters', name: 'Dime Quarters', freq: 4, front: 'dime', press: false, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, MIKE: Z('middleHook'), NB: Z('curlFlatR'), DB: Z('curlFlatL'), CB_L: Z('quarter1'), FS: Z('quarter2'), SS: Z('quarter3'), CB_R: Z('quarter4') },
    blurb: 'Four deep and three under. Keeps everything in front on 3rd & long.',
  },
  {
    id: 'dime2Man', name: 'Dime 2-Man', freq: 3, front: 'dime', press: true, tags: ['man', 'twoHigh'],
    jobs: { ...DL, MIKE: M, NB: M, DB: M, CB_L: M, CB_R: M, FS: Z('deepHalfL'), SS: Z('deepHalfR') },
    blurb: 'Five in man, two safeties over the top. The sticks-defense.',
  },
  {
    id: 'dimeBlitz', name: 'Dime Blitz', freq: 2, front: 'dime', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { ...DL, DB: R, MIKE: M, NB: M, CB_L: M, CB_R: M, SS: M, FS: Z('deepMiddle') },
    blurb: 'The dime back blitzes off the weak edge; man with one deep.',
  },
  {
    id: 'dimeSim', name: 'Dime Sim Pressure', freq: 2, front: 'dime', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { DE_L: Z('hookL'), DT_L: R, DT_R: R, DE_R: R, NB: R, MIKE: Z('middleHook'), DB: Z('curlFlatL'), SS: Z('curlFlatR'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'The nickel comes, an end drops: still four rush, from where the line doesn\'t expect.',
  },
  // Goal line 5-3: five down, three backers, one safety.
  {
    id: 'goalZero', name: 'Goal Line Zero', freq: 2, front: 'goal', press: true, tags: ['man', 'blitz', 'goalLine'],
    jobs: { DE_L: R, DT_L: R, NT: R, DT_R: R, DE_R: R, MIKE: R, SAM: M, WILL: M, CB_L: M, CB_R: M, SS: M },
    blurb: 'Six rush, man everywhere. Nobody gets in standing up.',
  },
  {
    id: 'goalZone', name: 'Goal Line Zone', freq: 2, front: 'goal', press: false, tags: ['zone', 'goalLine'],
    jobs: { DE_L: R, DT_L: R, NT: R, DT_R: R, DE_R: R, SAM: Z('flatR'), WILL: Z('flatL'), MIKE: Z('middleHook'), CB_L: Z('curlFlatL'), CB_R: Z('curlFlatR'), SS: Z('robber') },
    blurb: 'Five rush; the backers take the flats, the corners and safety sit in the end zone windows.',
  },
  {
    id: 'goalMan', name: 'Goal Line Man', freq: 2, front: 'goal', press: true, tags: ['man', 'goalLine'],
    jobs: { DE_L: R, DT_L: R, NT: R, DT_R: R, DE_R: R, MIKE: { kind: 'spy' }, SAM: M, WILL: M, CB_L: M, CB_R: M, SS: M },
    blurb: 'Five rush, man coverage, the middle backer spies the quarterback.',
  },
  // 46 Bear: center and guards covered, the weak backer on the line, the strong safety in the box.
  {
    id: 'bear46Blitz', name: '46 Bear Blitz', freq: 2, front: '46', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { DE_L: R, DT_L: R, NT: R, DT_R: R, DE_R: R, WILL: R, MIKE: M, SS: M, CB_L: M, CB_R: M, FS: Z('deepMiddle') },
    blurb: 'Six rush from a loaded front; man behind it with one safety deep.',
  },
  {
    id: 'bear46Cover3', name: '46 Bear Cover 3', freq: 2, front: '46', press: false, tags: ['zone', 'oneHigh'],
    jobs: { DE_L: R, DT_L: R, NT: R, DT_R: R, DE_R: R, WILL: Z('curlFlatL'), MIKE: Z('middleHook'), SS: Z('curlFlatR'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Eight near the line against the run; three deep behind it.',
  },
  // 3-3-5 stack.
  {
    id: 'stackCover3', name: '3-3-5 Cover 3', freq: 3, front: '335', press: false, tags: ['zone', 'oneHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, MIKE: R, SAM: Z('hookR'), WILL: Z('hookL'), NB: Z('curlFlatR'), SS: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'The middle backer comes out of the stack; Cover 3 behind.',
  },
  {
    id: 'stackFire', name: '3-3-5 Stack Fire', freq: 2, front: '335', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, SAM: R, WILL: R, MIKE: Z('middleHook'), NB: Z('curlFlatR'), SS: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Both outside backers fire from the stack: five rush, three deep, three under.',
  },
  {
    id: 'stackCover1', name: '3-3-5 Cover 1', freq: 2, front: '335', press: true, tags: ['man', 'oneHigh'],
    jobs: { DE_L: R, NT: R, DE_R: R, MIKE: R, SAM: M, WILL: Z('robber'), NB: M, CB_L: M, CB_R: M, SS: M, FS: Z('deepMiddle') },
    blurb: 'Four rush, man across, a robber and one deep safety.',
  },
  // Big nickel: a third safety at nickel.
  {
    id: 'bigNickelCover3', name: 'Big Nickel Cover 3', freq: 4, front: 'bigNickel', press: false, tags: ['zone', 'oneHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('curlFlatR'), SS: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Cover 3 with a safety at nickel: sturdier against the run than a corner there.',
  },
  {
    id: 'bigNickelQuarters', name: 'Big Nickel Quarters', freq: 3, front: 'bigNickel', press: false, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('curlFlatR'), CB_L: Z('quarter1'), FS: Z('quarter2'), SS: Z('quarter3'), CB_R: Z('quarter4') },
    blurb: 'Quarters with three safeties on the field.',
  },
  {
    id: 'bigNickelFire', name: 'Big Nickel Fire', freq: 2, front: 'bigNickel', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { ...DL, NB: R, MIKE: Z('hookL'), WILL: Z('curlFlatR'), SS: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'The safety at nickel blitzes; three deep, three under.',
  },
  // Quarter (prevent): only to protect a lead late or on very long yardage.
  {
    id: 'prevent', name: 'Prevent', freq: 0.3, front: 'quarter', press: false, tags: ['zone', 'twoHigh', 'prevent'],
    jobs: { DE_L: R, NT: R, DE_R: R, MIKE: Z('middleHook'), NB: Z('curlFlatR'), DB: Z('curlFlatL'), CB_L: Z('quarter1'), FS: Z('quarter2'), SS: Z('quarter3'), CB_R: Z('quarter4'), S3: Z('deepMiddle') },
    blurb: 'Three rush, five deep. Give up the short stuff, never the long one.',
  },
  {
    id: 'quarterCover3', name: 'Quarter Cover 3', freq: 0.3, front: 'quarter', press: false, tags: ['zone', 'oneHigh', 'prevent'],
    jobs: { DE_L: R, NT: R, DE_R: R, MIKE: Z('hookL'), NB: Z('curlFlatR'), DB: Z('curlFlatL'), S3: Z('hookR'), SS: Z('robber'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Seven backs, three deep and four under, against the last-play shot.',
  },
]

const MIRROR_ZONE: Partial<Record<ZoneId, ZoneId>> = {
  deepHalfL: 'deepHalfR', deepHalfR: 'deepHalfL', deepThirdL: 'deepThirdR', deepThirdR: 'deepThirdL',
  quarter1: 'quarter4', quarter4: 'quarter1', quarter2: 'quarter3', quarter3: 'quarter2',
  flatL: 'flatR', flatR: 'flatL', curlFlatL: 'curlFlatR', curlFlatR: 'curlFlatL', hookL: 'hookR', hookR: 'hookL',
}
const MIRROR_ROLE: Partial<Record<DefRole, DefRole>> = { CB_L: 'CB_R', CB_R: 'CB_L', DE_L: 'DE_R', DE_R: 'DE_L', DT_L: 'DT_R', DT_R: 'DT_L', FS: 'SS', SS: 'FS', OLB_L: 'OLB_R', OLB_R: 'OLB_L' }

/** A call's jobs for where the offense's strength is (1: right, −1: left). Only a `strongRight` call
 *  changes: left and right swap, for the zones and for the players who line up left and right. The
 *  linebackers and the nickel already line up by strength, so they keep their jobs, mirrored. */
export function jobsFor(d: DefCall, strong: 1 | -1): Partial<Record<DefRole, DefJob>> {
  if (!d.strongRight || strong === 1) return d.jobs
  const out: Partial<Record<DefRole, DefJob>> = {}
  for (const [role, job] of Object.entries(d.jobs) as [DefRole, DefJob][]) {
    out[MIRROR_ROLE[role] ?? role] = job.kind === 'zone'
      ? { ...Z(MIRROR_ZONE[job.zone] ?? job.zone), ...(job.x !== undefined ? { x: -job.x, depth: job.depth } : {}) }
      : job.kind === 'man' && job.target ? { kind: 'man', target: MIRROR_TARGET[job.target] }
      : job
  }
  return out
}

/** D126: the moved defenders' spots, mirrored like the jobs when the strength is on the left. */
export function alignFor(d: DefCall, strong: 1 | -1): Partial<Record<DefRole, DefSpot>> {
  const a = d.align ?? {}
  if (!d.strongRight || strong === 1) return a
  const out: Partial<Record<DefRole, DefSpot>> = {}
  for (const [role, sp] of Object.entries(a) as [DefRole, DefSpot][]) out[MIRROR_ROLE[role] ?? role] = { x: -sp.x, depth: sp.depth }
  return out
}

/** D126: which receiver a man target names, from receivers' x (offsets from the ball) and which is the back. */
export function pickTarget<T extends { x: number; back: boolean }>(t: ManTarget, recs: T[]): T | null {
  if (t === 'RB') return recs.find((r) => r.back) ?? null
  const side = t[0] === 'L' ? -1 : 1
  const n = Number(t[1])
  const row = recs.filter((r) => !r.back && Math.sign(r.x || 0.001) === side).sort((a, b) => Math.abs(b.x) - Math.abs(a.x))
  return row[n - 1] ?? null
}

/** The badge on a defensive call: does it bring pressure, and is it man or zone? */
export function defKind(d: DefCall): 'blitz' | 'man' | 'zone' {
  return d.tags.includes('blitz') ? 'blitz' : d.tags.includes('man') ? 'man' : 'zone'
}

export const DEF_BY_ID: Record<string, DefCall> = Object.fromEntries(DEF_CALLS.map((d) => [d.id, d]))

/** The deep structure slides toward the ball as one body, ≤ 2 yd. */
export function deepSlide(ballX: number): number {
  return Math.max(-2, Math.min(2, (ballX - FIELD.CENTER_X) * 0.25))
}

/** Where a zone job sits: x from the field's middle and depth past the LOS (its own spot if edited). */
export function zoneSpot(job: { zone: ZoneId; x?: number; depth?: number }): { x: number; depth: number; deep: boolean } {
  const z = ZONES[job.zone]
  const depth = job.depth ?? z.depth
  return { x: job.x ?? z.x - FIELD.CENTER_X, depth, deep: job.depth !== undefined ? depth >= 12 : z.deep }
}

/** The nearest named zone to a spot (x from the middle, depth): an edited zone takes its kind and label. */
export function nearestZone(x: number, depth: number): ZoneId {
  let best: ZoneId = 'middleHook'
  let bd = Infinity
  for (const [id, z] of Object.entries(ZONES) as [ZoneId, (typeof ZONES)[ZoneId]][]) {
    if (id === 'tampaMiddle' || id === 'robber') continue
    const d = Math.hypot(z.x - FIELD.CENTER_X - x, (z.depth - depth) * 1.3)
    if (d < bd) {
      bd = d
      best = id
    }
  }
  return best
}

// ── Playbook edits (D121) ─────────────────────────────────────────────────────────────────────────
// The player can change any defender's job in any call (rush, man, spy, or a zone anywhere). The edits
// replace those roles' jobs in DEF_CALLS itself, so the game, the coach and the play cards all use them.
const ORIGINAL = Object.fromEntries(DEF_CALLS.map((d) => [d.id, { jobs: d.jobs, tags: d.tags, align: d.align }]))
export type DefEdits = Record<string, Partial<Record<DefRole, DefJob>>>
/** D126: the defenders the player moved, per call. */
export type DefAligns = Record<string, Partial<Record<DefRole, DefSpot>>>

/** The call as written, before any edits. */
export function originalJobs(id: string): Partial<Record<DefRole, DefJob>> {
  return ORIGINAL[id]?.jobs ?? {}
}

/** Apply the player's edits (all of them; a call not in `edits` goes back to as written). */
export function customizeDefense(edits: DefEdits, aligns: DefAligns = {}): void {
  for (const d of DEF_CALLS) {
    const o = ORIGINAL[d.id]
    const al = aligns[d.id]
    d.align = al && Object.keys(al).length ? { ...(o.align ?? {}), ...al } : o.align
    const e = edits[d.id]
    if (!e || !Object.keys(e).length) {
      d.jobs = o.jobs
      d.tags = o.tags
      continue
    }
    d.jobs = { ...o.jobs, ...e }
    d.tags = retag(d, o.tags)
  }
}

/** The badges after an edit: man or zone by what most cover men do, blitz past four rushers, one or two
 *  high by the deep zones. Prevent and goal line stay. */
function retag(d: DefCall, was: DefCall['tags']): DefCall['tags'] {
  const roles = FRONT_ROLES[d.front].map((f) => f.role)
  let rush = 0
  let man = 0
  let zone = 0
  let deep = 0
  for (const r of roles) {
    const j = d.jobs[r] ?? { kind: 'rush' }
    if (j.kind === 'rush') rush++
    else if (j.kind === 'man') man++
    else if (j.kind === 'zone') {
      zone++
      if (zoneSpot(j).deep) deep++
    }
  }
  const tags: DefCall['tags'] = [man > zone ? 'man' : 'zone']
  if (rush > 4) tags.push('blitz')
  if (deep >= 2) tags.push('twoHigh')
  else if (deep === 1) tags.push('oneHigh')
  for (const t of ['prevent', 'goalLine'] as const) if (was.includes(t)) tags.push(t)
  return tags
}
