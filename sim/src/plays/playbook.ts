// The offensive playbook. Pass concepts are ported from E-Football-Two (ai/playbook/concepts.js), runs
// follow SCHEMES.md §3, and the screens follow docs/research/CATCHING-TACKLING-PLAYCALLING.md §4.
// Plays are written for the formation as drawn; the coach may MIRROR a play (flip left/right).
import type { SlotRole } from './formations'

export type PlayKind = 'run' | 'pass' | 'screen' | 'pa'
export type RunScheme = 'insideZone' | 'outsideZone' | 'power' | 'counter' | 'draw' | 'dive' | 'sneak'

export interface RunSpec {
  carrier: 'RB' | 'QB'
  scheme: RunScheme
  /** Aiming point, yards from the ball toward the play side (+ = right as drawn). */
  hole: number
  /** Linemen who pull: indexes into OL left→right (0 = LT … 4 = RT). */
  pullers?: number[]
  /** Lead blocker role (FB or TE) and the defender he looks for. */
  lead?: SlotRole
}

export interface OffPlay {
  id: string
  name: string
  formation: string
  kind: PlayKind
  routes: Partial<Record<SlotRole, string>>
  /** The QB's progression (pass plays), first read first. */
  reads: SlotRole[]
  /** Yards the QB drops from his alignment (pass), or the fake depth (pa). */
  drop: number
  run?: RunSpec
  screen?: { target: SlotRole; side: 1 | -1 }
  /** Short label for what it's for, shown on the play-call screen. */
  blurb: string
  tags: ('short' | 'quick' | 'deep' | 'beatsMan' | 'beatsZone' | 'beatsBlitz' | 'goalLine')[]
}

export const PLAYBOOK: OffPlay[] = [
  // ── Runs ───────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'izSingle', name: 'Inside Zone', formation: 'singleback', kind: 'run', routes: { X: 'block', Z: 'block', SR: 'block', Y: 'block' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'insideZone', hole: 2.4 },
    blurb: 'Everyone steps playside; the back reads the first lineman past the center.', tags: ['short'],
  },
  {
    id: 'ozSingle', name: 'Outside Zone', formation: 'singleback', kind: 'run', routes: { X: 'block', Z: 'block', SR: 'block', Y: 'block' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'outsideZone', hole: 7.5 },
    blurb: 'Stretch to the edge, one cut up the first crease.', tags: [],
  },
  {
    id: 'powerI', name: 'Power O', formation: 'iForm', kind: 'run', routes: { X: 'block', Z: 'block', Y: 'block', FB: 'block' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'power', hole: 3.6, pullers: [1], lead: 'FB' },
    blurb: 'Down blocks, the backside guard pulls through the hole, the fullback kicks out the end.', tags: ['short'],
  },
  {
    id: 'counterGun', name: 'Counter', formation: 'gunSpread', kind: 'run', routes: { X: 'block', SL: 'block', Z: 'block', Y: 'block' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'counter', hole: 3.4, pullers: [1] },
    blurb: 'Step one way, follow the puller back the other way.', tags: [],
  },
  {
    id: 'drawGun', name: 'HB Draw', formation: 'gunDoubles', kind: 'run', routes: { X: 'go', SL: 'seam', SR: 'seam', Z: 'go' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'draw', hole: 0.8 },
    blurb: 'Show pass, invite the rush upfield, late handoff up the middle.', tags: ['beatsBlitz'],
  },
  {
    id: 'diveGoal', name: 'HB Dive', formation: 'goalLine', kind: 'run', routes: { Y: 'block', Y2: 'block', Z: 'block', FB: 'block' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'dive', hole: 1.2, lead: 'FB' },
    blurb: 'Fullback leads straight up the A gap. Short yardage.', tags: ['short', 'goalLine'],
  },
  {
    id: 'sneak', name: 'QB Sneak', formation: 'goalLine', kind: 'run', routes: { Y: 'block', Y2: 'block', Z: 'block', FB: 'block', RB: 'block' },
    reads: [], drop: 0, run: { carrier: 'QB', scheme: 'sneak', hole: 0.4 },
    blurb: 'QB pushes behind the center. Inches.', tags: ['short', 'goalLine'],
  },
  {
    id: 'izPistol', name: 'Pistol Inside Zone', formation: 'pistol', kind: 'run', routes: { X: 'block', SL: 'block', Z: 'block', Y: 'block' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'insideZone', hole: -2.4 },
    blurb: 'Downhill zone from the pistol, either way.', tags: [],
  },
  // ── Passes (E-Football-Two concepts) ───────────────────────────────────────────────────────────
  {
    id: 'slantFlat', name: 'Slant-Flat', formation: 'gunDoubles', kind: 'pass', routes: { X: 'slant', SL: 'flat', SR: 'flat', Z: 'slant', RB: 'check_down' },
    reads: ['Z', 'SR', 'X', 'SL', 'RB'], drop: 1, blurb: 'Read the flat defender: he widens, throw the slant; he sits, throw the flat.', tags: ['quick', 'beatsBlitz'],
  },
  {
    id: 'smash', name: 'Smash', formation: 'gunDoubles', kind: 'pass', routes: { X: 'hitch', SL: 'corner', SR: 'corner', Z: 'hitch', RB: 'check_down' },
    reads: ['SR', 'Z', 'SL', 'X', 'RB'], drop: 3, blurb: 'Hitch under, corner over: the Cover 2 corner can\'t have both.', tags: ['beatsZone'],
  },
  {
    id: 'fourVerts', name: 'Four Verticals', formation: 'gunDoubles', kind: 'pass', routes: { X: 'go', SL: 'seam', SR: 'seam', Z: 'go', RB: 'check_down' },
    reads: ['SL', 'SR', 'Z', 'X', 'RB'], drop: 5, blurb: 'Four deep against three deep defenders. Beats Cover 3.', tags: ['deep', 'beatsZone'],
  },
  {
    id: 'curlFlat', name: 'Curl-Flat', formation: 'singleback', kind: 'pass', routes: { X: 'curl', SR: 'flat', Y: 'seam', Z: 'curl', RB: 'flat' },
    reads: ['Z', 'SR', 'X', 'Y', 'RB'], drop: 5, blurb: 'High-low the flat defender. Beats Cover 3.', tags: ['beatsZone'],
  },
  {
    id: 'mesh', name: 'Mesh', formation: 'gunTrips', kind: 'pass', routes: { X: 'drag', Y: 'drag', SR: 'curl', Z: 'corner', RB: 'check_down' },
    reads: ['Y', 'X', 'SR', 'Z', 'RB'], drop: 3, blurb: 'Two shallow crossers rub past each other. Beats man.', tags: ['beatsMan', 'quick'],
  },
  {
    id: 'flood', name: 'Flood', formation: 'gunTrips', kind: 'pass', routes: { Z: 'go', SR: 'out', Y: 'flat', X: 'dig', RB: 'swing' },
    reads: ['SR', 'Y', 'Z', 'X', 'RB'], drop: 5, blurb: 'Three levels to one side. Beats Cover 3.', tags: ['beatsZone'],
  },
  {
    id: 'stick', name: 'Stick', formation: 'gunSpread', kind: 'pass', routes: { Y: 'hitch', RB: 'flat', X: 'go', Z: 'go', SL: 'slant' },
    reads: ['Y', 'RB', 'SL', 'X', 'Z'], drop: 1, blurb: 'Quick stick-and-flat on the inside linebacker.', tags: ['quick', 'short'],
  },
  {
    id: 'dagger', name: 'Dagger', formation: 'gunDoubles', kind: 'pass', routes: { SL: 'seam', X: 'dig', SR: 'drag', Z: 'go', RB: 'check_down' },
    reads: ['X', 'Z', 'SR', 'RB', 'SL'], drop: 5, blurb: 'The seam clears the middle; the dig sits behind the vacated linebacker.', tags: ['beatsZone'],
  },
  {
    id: 'yCross', name: 'Y-Cross', formation: 'gunSpread', kind: 'pass', routes: { Y: 'deep_cross', X: 'post', Z: 'comeback', SL: 'drag', RB: 'check_down' },
    reads: ['Y', 'Z', 'SL', 'RB', 'X'], drop: 5, blurb: 'The tight end crosses deep under a post. Strong against single-high.', tags: ['deep', 'beatsMan'],
  },
  {
    id: 'paBoot', name: 'PA Shot', formation: 'iForm', kind: 'pa', routes: { X: 'post', Z: 'go', Y: 'deep_cross', FB: 'flat', RB: 'block' },
    reads: ['X', 'Y', 'Z', 'FB'], drop: 6, run: { carrier: 'RB', scheme: 'insideZone', hole: 2.4 },
    blurb: 'Fake the run, linebackers step up, throw behind them.', tags: ['deep'],
  },
  // ── Screens that work (research §4) ────────────────────────────────────────────────────────────
  {
    id: 'rbScreen', name: 'HB Screen', formation: 'gunDoubles', kind: 'screen', routes: { X: 'go', SL: 'block', SR: 'go', Z: 'go', RB: 'slip' },
    reads: ['RB'], drop: 6, screen: { target: 'RB', side: -1 },
    blurb: 'Linemen sell pass, let the rush go, release in front of the back. Beats the blitz.', tags: ['beatsBlitz'],
  },
  {
    id: 'wrTunnel', name: 'WR Tunnel Screen', formation: 'gunTrips', kind: 'screen', routes: { Z: 'tunnel', SR: 'block', Y: 'block', X: 'go', RB: 'check_down' },
    reads: ['Z'], drop: 1, screen: { target: 'Z', side: 1 },
    blurb: 'The outside receiver comes back inside behind a wall of blockers.', tags: ['quick', 'beatsBlitz'],
  },
]

export const PLAY_BY_ID: Record<string, OffPlay> = Object.fromEntries(PLAYBOOK.map((p) => [p.id, p]))
