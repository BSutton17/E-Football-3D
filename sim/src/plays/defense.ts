// Defensive calls: a front + a coverage. Zone landmarks are SHARES OF THE FIELD measured from the middle
// of the 53.33-yd field, never offsets from the ball (E-Football-Two lesson 2), and the deep structure
// shifts toward the ball as ONE body, at most 2 yd. SCHEMES.md §5.
import { FIELD } from '../constants'
import type { Pos } from '../ratings'

export type DefRole = 'DE_L' | 'DT_L' | 'DT_R' | 'DE_R' | 'SAM' | 'MIKE' | 'WILL' | 'NB' | 'CB_L' | 'CB_R' | 'FS' | 'SS'

export type Front = '43' | 'nickel'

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
}

/** What a defender does on a pass play. Zones name a landmark. */
export type DefJob =
  | { kind: 'rush' }
  | { kind: 'man' }
  | { kind: 'zone'; zone: ZoneId }
  | { kind: 'spy' }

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
  tags: ('blitz' | 'man' | 'zone' | 'twoHigh' | 'oneHigh' | 'prevent')[]
}

const R: DefJob = { kind: 'rush' }
const M: DefJob = { kind: 'man' }
const Z = (zone: ZoneId): DefJob => ({ kind: 'zone', zone })

const DL = { DE_L: R, DT_L: R, DT_R: R, DE_R: R } as const

export const DEF_CALLS: DefCall[] = [
  {
    id: 'cover1', name: 'Cover 1 Man', front: 'nickel', press: true, tags: ['man', 'oneHigh'],
    jobs: { ...DL, MIKE: M, WILL: Z('robber'), NB: M, CB_L: M, CB_R: M, FS: Z('deepMiddle'), SS: M },
    blurb: 'Man everywhere, one deep safety, a robber in the middle.',
  },
  {
    id: 'cover2', name: 'Cover 2 Zone', front: 'nickel', press: true, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('middleHook'), CB_L: Z('flatL'), CB_R: Z('flatR'), FS: Z('deepHalfL'), SS: Z('deepHalfR') },
    blurb: 'Two deep halves, corners sink in the flats, three underneath.',
  },
  {
    id: 'tampa2', name: 'Tampa 2', front: '43', press: true, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, SAM: Z('hookR'), MIKE: Z('tampaMiddle'), WILL: Z('hookL'), CB_L: Z('flatL'), CB_R: Z('flatR'), FS: Z('deepHalfL'), SS: Z('deepHalfR') },
    blurb: 'Cover 2 with the middle linebacker running the deep middle.',
  },
  {
    id: 'cover3', name: 'Cover 3 Sky', front: '43', press: false, tags: ['zone', 'oneHigh'],
    jobs: { ...DL, SAM: Z('hookR'), MIKE: Z('hookL'), WILL: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'Three deep, four under. The base zone.',
  },
  {
    id: 'cover3n', name: 'Nickel Cover 3', front: 'nickel', press: false, tags: ['zone', 'oneHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('curlFlatR'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatL') },
    blurb: 'Cover 3 with a nickel corner in the curl/flat.',
  },
  {
    id: 'cover4', name: 'Cover 4 Quarters', front: 'nickel', press: false, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('middleHook'), CB_L: Z('quarter1'), CB_R: Z('quarter4'), FS: Z('quarter2'), SS: Z('quarter3') },
    blurb: 'Four deep quarters. Strong against verticals, can rally to the run.',
  },
  {
    id: 'cover2man', name: '2-Man', front: 'nickel', press: true, tags: ['man', 'twoHigh'],
    jobs: { ...DL, MIKE: M, WILL: M, NB: M, CB_L: M, CB_R: M, FS: Z('deepHalfL'), SS: Z('deepHalfR') },
    blurb: 'Man underneath with two deep safeties over the top.',
  },
  {
    id: 'cover0', name: 'Cover 0 Blitz', front: '43', press: true, tags: ['man', 'blitz'],
    jobs: { ...DL, SAM: M, MIKE: R, WILL: R, CB_L: M, CB_R: M, FS: M, SS: M },
    blurb: 'Six rush, man everywhere, nobody deep. All or nothing.',
  },
  {
    id: 'fireZone', name: 'Fire Zone Blitz', front: '43', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { DE_L: Z('curlFlatL'), DT_L: R, DT_R: R, DE_R: R, SAM: R, MIKE: R, WILL: Z('hookL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'Five rush with a lineman dropping: pressure, three deep, three under.',
  },
  // ── More pressure and looks, named after E-Football-Two's shells (authored.json) ─────────────────
  {
    id: 'cover6', name: 'Cover 6', front: 'nickel', press: false, tags: ['zone', 'twoHigh'],
    jobs: { ...DL, MIKE: Z('hookL'), WILL: Z('hookR'), NB: Z('curlFlatR'), CB_L: Z('quarter1'), FS: Z('quarter2'), SS: Z('deepHalfR'), CB_R: Z('flatR') },
    blurb: 'Quarters to one side, Cover 2 to the other. Two-high, sturdy against the pass.',
  },
  {
    id: 'samBlitz', name: 'Sam Blitz', front: '43', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { ...DL, SAM: R, MIKE: Z('middleHook'), WILL: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'The strong-side linebacker comes off the edge; Cover 3 behind it.',
  },
  {
    id: 'midBlitz', name: 'Mid Blitz', front: '43', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { ...DL, MIKE: R, SAM: Z('hookR'), WILL: Z('curlFlatL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle'), SS: Z('curlFlatR') },
    blurb: 'The Mike shoots the A gap. Five rush, three deep, three under.',
  },
  {
    id: 'willBlitz', name: 'Will Blitz 1', front: 'nickel', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { ...DL, WILL: R, MIKE: M, NB: M, CB_L: M, CB_R: M, FS: Z('deepMiddle'), SS: M },
    blurb: 'Weak-side linebacker blitzes, man behind it with one safety deep.',
  },
  {
    id: 'safetyBlitz', name: 'Safety Blitz', front: '43', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { ...DL, SS: R, SAM: M, MIKE: M, WILL: Z('robber'), CB_L: M, CB_R: M, FS: Z('deepMiddle') },
    blurb: 'The strong safety walks down late and comes. Man coverage, a robber underneath.',
  },
  {
    id: 'nickelBlitz', name: 'Nickel Blitz', front: 'nickel', press: true, tags: ['man', 'blitz', 'oneHigh'],
    jobs: { ...DL, NB: R, MIKE: M, WILL: M, CB_L: M, CB_R: M, SS: M, FS: Z('deepMiddle') },
    blurb: 'The slot corner blitzes from the edge. Fast pressure, man everywhere.',
  },
  {
    id: 'creeper', name: 'Creeper', front: 'nickel', press: false, tags: ['zone', 'blitz', 'oneHigh'],
    jobs: { DE_L: Z('curlFlatL'), DT_L: R, DT_R: R, DE_R: R, WILL: R, MIKE: Z('middleHook'), NB: Z('curlFlatR'), SS: Z('hookL'), CB_L: Z('deepThirdL'), CB_R: Z('deepThirdR'), FS: Z('deepMiddle') },
    blurb: 'Simulated pressure: a linebacker comes, an end drops. Still only four rush.',
  },
  {
    id: 'goalLine', name: 'Goal Line', front: '43', press: true, tags: ['man'],
    jobs: { ...DL, SAM: M, MIKE: R, WILL: M, CB_L: M, CB_R: M, FS: M, SS: M },
    blurb: 'Everyone tight to the line. Stop the run.',
  },
]

/** The badge on a defensive call: does it bring pressure, and is it man or zone? */
export function defKind(d: DefCall): 'blitz' | 'man' | 'zone' {
  return d.tags.includes('blitz') ? 'blitz' : d.tags.includes('man') ? 'man' : 'zone'
}

export const DEF_BY_ID: Record<string, DefCall> = Object.fromEntries(DEF_CALLS.map((d) => [d.id, d]))

/** The deep structure slides toward the ball as one body, ≤ 2 yd. */
export function deepSlide(ballX: number): number {
  return Math.max(-2, Math.min(2, (ballX - FIELD.CENTER_X) * 0.25))
}
