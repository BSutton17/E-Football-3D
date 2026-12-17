// The offensive playbook. Pass concepts are ported from E-Football-Two (ai/playbook/concepts.js), runs
// follow SCHEMES.md §3, and the screens follow docs/research/CATCHING-TACKLING-PLAYCALLING.md §4.
// Plays are written for the formation as drawn; the coach may MIRROR a play (flip left/right).
import { AUTH_FORMATIONS, AUTH_PLAYS } from './authored'
import { FORMATIONS, type SlotRole } from './formations'
import { ROUTE_READY, classifyPath } from './routes'

export type RouteColor = 'red' | 'blue' | 'wheel'

export type PlayKind = 'run' | 'pass' | 'screen' | 'pa'
export type RunScheme = 'insideZone' | 'outsideZone' | 'power' | 'counter' | 'draw' | 'dive' | 'sneak' | 'kneel' | 'jetSweep'

export interface RunSpec {
  /** Who carries: the back, the QB, or (a jet sweep, D97) the man in jet motion. */
  carrier: SlotRole | 'QB'
  scheme: RunScheme
  /** Aiming point, yards from the ball toward the play side (+ = right as drawn). */
  hole: number
  /** Linemen who pull: indexes into OL left→right (0 = LT … 4 = RT). */
  pullers?: number[]
  /** Lead blocker role (FB or TE) and the defender he looks for. */
  lead?: SlotRole
}

/**
 * Pre-snap motion (D96): one man moves before the snap. The hike starts it and the ball is snapped
 * automatically when he gets to the end of it (a second hike snaps it early). `pts` are [dx right as
 * drawn, depth behind the line] from his alignment's frame (the ball's spot), the last one his spot at
 * the snap; his route is drawn from there. A jet motion goes at a sprint and he's still flying at the
 * snap; a regular motion is a jog. Motion is always across or backward, never toward the line.
 */
export interface MotionSpec {
  role: SlotRole
  pts: readonly (readonly [number, number])[]
  jet?: boolean
}

export interface OffPlay {
  id: string
  name: string
  formation: string
  kind: PlayKind
  routes: Partial<Record<SlotRole, string>>
  /** Authored point routes ([dx right as drawn, dd downfield] from the man's alignment); the matching
   *  `routes` entry then only names the route (label, timing, settle-or-keep-running). */
  paths?: Partial<Record<SlotRole, readonly (readonly [number, number])[]>>
  /** Route colour in the play art: red = primary read, blue = the back / check-down, wheel = a wheel
   *  route, blue the whole way like its motion (D104). Every passing play has a red primary (D104). */
  colors?: Partial<Record<SlotRole, RouteColor>>
  /** Where the play came from, for the play browser. */
  source?: 'core' | 'efb2'
  /** The QB's progression (pass plays), first read first. */
  reads: SlotRole[]
  /** Yards the QB drops from his alignment (pass), or the fake depth (pa). */
  drop: number
  run?: RunSpec
  screen?: { target: SlotRole; side: 1 | -1 }
  motion?: MotionSpec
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
    // Victory formation (D79): called by the coach's clock management only, never from the menu.
    id: 'kneel', name: 'Victory (Kneel)', formation: 'goalLine', kind: 'run', routes: { Y: 'block', Y2: 'block', Z: 'block', FB: 'block', RB: 'block' },
    reads: [], drop: 0, run: { carrier: 'QB', scheme: 'kneel', hole: 0 },
    blurb: 'Take the snap and take a knee. The clock runs.', tags: [],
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
  // ── Pre-snap motion (D96) ──────────────────────────────────────────────────────────────────────
  {
    id: 'jetFlat', name: 'Jet Flat', formation: 'singleback', kind: 'pass',
    motion: { role: 'Z', pts: [[-4, 2.2]], jet: true },
    routes: { X: 'go', SR: 'dig', Y: 'seam', Z: 'flat', RB: 'check_down' },
    reads: ['Z', 'Y', 'SR', 'RB', 'X'], drop: 3,
    blurb: 'Z flies across in jet motion; the snap comes as he passes the QB and he keeps going to the flat. In man, his defender has to chase him across.', tags: ['quick', 'beatsMan'],
  },
  {
    id: 'jetZone', name: 'Jet Fake Inside Zone', formation: 'gunDoubles', kind: 'run',
    motion: { role: 'Z', pts: [[-2, 3.2]], jet: true },
    routes: { X: 'block', SL: 'block', SR: 'block', Z: 'flat' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'insideZone', hole: 2.4 },
    blurb: 'Jet motion one way pulls the linebackers; the back runs inside zone the other way.', tags: ['short'],
  },
  // Jet sweeps (D97): the man in jet motion takes the handoff at full speed as he passes the QB and
  // races for the edge; everyone else seals the defense inside.
  {
    id: 'jetSweep', name: 'Jet Sweep', formation: 'gunDoubles', kind: 'run',
    motion: { role: 'Z', pts: [[4.2, 4.3]], jet: true },
    routes: { X: 'block', SL: 'block', SR: 'block', RB: 'block' },
    reads: [], drop: 0, run: { carrier: 'Z', scheme: 'jetSweep', hole: -8, lead: 'RB' },
    blurb: 'Z in jet motion takes the handoff at full speed as he passes the QB and races for the far edge; the back leads.', tags: [],
  },
  {
    id: 'jetSweepSingle', name: 'Jet Sweep (under center)', formation: 'singleback', kind: 'run',
    motion: { role: 'Z', pts: [[3.8, 1.8]], jet: true },
    routes: { X: 'block', SR: 'block', Y: 'block', RB: 'block' },
    reads: [], drop: 0, run: { carrier: 'Z', scheme: 'jetSweep', hole: -13, lead: 'RB' },
    blurb: 'Z flies across behind the QB, who turns and hands it to him on the run; the tight end and the back seal the edge.', tags: [],
  },
  {
    id: 'motionFlood', name: 'Motion Flood', formation: 'gunDoubles', kind: 'pass',
    motion: { role: 'SL', pts: [[-6, 2.6], [3, 2.6], [5, 1.4]] },
    routes: { Z: 'corner', SR: 'out', SL: 'flat', X: 'dig', RB: 'check_down' },
    reads: ['SR', 'SL', 'Z', 'X', 'RB'], drop: 3,
    blurb: 'The left slot motions across to make trips: corner, out and flat, three levels to the right. A defender following him means man.', tags: ['beatsZone'],
  },
  {
    id: 'hbMotionWheel', name: 'HB Motion Wheel', formation: 'gunSpread', kind: 'pass',
    motion: { role: 'RB', pts: [[6, 3.5], [12, 1.2]] },
    routes: { X: 'curl', SL: 'drag', Y: 'seam', Z: 'post', RB: 'wheel' },
    reads: ['Y', 'RB', 'SL', 'Z', 'X'], drop: 3,
    blurb: 'The back motions out wide and runs a wheel up the sideline. A linebacker chasing him out there is a mismatch.', tags: ['deep', 'beatsMan'],
  },
  // More motion (D114, the user: "add more plays with pre snap motions"). Original plays on the motions
  // every NFL offense uses: zip (a receiver closes his split), return (in, then back out), across (a
  // tight end changes sides), empty (the back leaves the backfield), a jet fake, a fullback to the flat.
  {
    id: 'zipSnag', name: 'Zip Snag', formation: 'gunTrips', kind: 'pass',
    motion: { role: 'Z', pts: [[9.5, 1.6]] },
    routes: { Z: 'corner', SR: 'hitch', Y: 'flat', X: 'post', RB: 'check_down' },
    reads: ['SR', 'Y', 'Z', 'X', 'RB'], drop: 3,
    blurb: 'Z zips in to make a tight bunch: corner, snag and flat in a triangle. Bunched receivers rub man coverage.', tags: ['beatsMan', 'quick'],
  },
  {
    id: 'returnOut', name: 'Return Motion Out', formation: 'gunDoubles', kind: 'pass',
    motion: { role: 'SR', pts: [[4.5, 1.8], [10, 1.2]] },
    routes: { SR: 'out', Z: 'slant', SL: 'slant', X: 'hitch', RB: 'check_down' },
    reads: ['SR', 'Z', 'SL', 'X', 'RB'], drop: 2,
    blurb: 'The slot motions in, then turns back to where he started and runs the out. A man defender who chased him in is late getting back.', tags: ['quick', 'beatsMan'],
  },
  {
    id: 'zipMesh', name: 'Zip Mesh', formation: 'gunTrips', kind: 'pass',
    motion: { role: 'X', pts: [[-8, 1.5]] },
    routes: { X: 'drag', Y: 'drag', SR: 'curl', Z: 'corner', RB: 'check_down' },
    reads: ['X', 'Y', 'SR', 'Z', 'RB'], drop: 3,
    blurb: 'X zips in tight so the two shallow crossers meet sooner. Beats man.', tags: ['beatsMan', 'quick'],
  },
  {
    id: 'emptyStick', name: 'Empty Motion Stick', formation: 'gunSpread', kind: 'pass',
    motion: { role: 'RB', pts: [[-5, 4], [-14, 1.4]] },
    routes: { Y: 'hitch', RB: 'flat', SL: 'slant', X: 'go', Z: 'go' },
    reads: ['Y', 'RB', 'SL', 'Z', 'X'], drop: 1,
    blurb: 'The back motions out to empty the backfield: a linebacker who follows him means man. Stick and flat underneath.', tags: ['quick', 'short'],
  },
  {
    id: 'jetPaPost', name: 'Jet PA Post', formation: 'singleback', kind: 'pa',
    motion: { role: 'Z', pts: [[-3, 2.2]], jet: true },
    routes: { Z: 'flat', X: 'post', Y: 'deep_cross', SR: 'go', RB: 'block' },
    reads: ['X', 'Y', 'SR', 'Z'], drop: 6, run: { carrier: 'RB', scheme: 'insideZone', hole: 2.4 },
    blurb: 'Jet motion one way, a run fake the other: the linebackers freeze and the post opens behind them.', tags: ['deep'],
  },
  {
    id: 'jetCounter', name: 'Jet Fake Counter', formation: 'gunDoubles', kind: 'run',
    motion: { role: 'Z', pts: [[-2, 3.2]], jet: true },
    routes: { X: 'block', SL: 'block', SR: 'block', Z: 'flat' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'counter', hole: 3.4, pullers: [1] },
    blurb: 'The jet pulls the defense left; the back follows the pulling guard back to the right.', tags: [],
  },
  {
    id: 'yAcrossPower', name: 'Y Across Power', formation: 'singleback', kind: 'run',
    motion: { role: 'Y', pts: [[3, 2.2], [-3, 2.2], [-6.6, 1.0]] },
    routes: { X: 'block', SR: 'block', Z: 'block', Y: 'block' },
    reads: [], drop: 0, run: { carrier: 'RB', scheme: 'power', hole: -3.6, pullers: [3], lead: 'Y' },
    blurb: 'The tight end motions across to the left; the right guard pulls and the run follows them both.', tags: ['short'],
  },
  {
    id: 'fbFlatBoot', name: 'FB Motion PA Flat', formation: 'iForm', kind: 'pa',
    motion: { role: 'FB', pts: [[4.5, 4.2]] },
    routes: { FB: 'flat', Y: 'corner', Z: 'dig', X: 'post', RB: 'block' },
    reads: ['Y', 'FB', 'Z', 'X'], drop: 5, run: { carrier: 'RB', scheme: 'insideZone', hole: -2.4 },
    blurb: 'The fullback motions to the right; fake the run left and find the corner over the fullback in the flat.', tags: [],
  },
  {
    id: 'orbitWheel', name: 'Slot Return Wheel', formation: 'gunSpread', kind: 'pass',
    motion: { role: 'SL', pts: [[-4, 2.4], [-9, 1.4]] },
    routes: { SL: 'wheel', X: 'slant', Y: 'seam', Z: 'dig', RB: 'check_down' },
    reads: ['Y', 'SL', 'X', 'Z', 'RB'], drop: 3,
    blurb: 'The slot comes in toward the ball, then back out and up the sideline on a wheel behind the slant.', tags: ['deep', 'beatsMan'],
  },
  // ── Screens that work (research §4) ────────────────────────────────────────────────────────────
  {
    id: 'rbScreen', name: 'HB Screen', formation: 'gunDoubles', kind: 'screen', routes: { X: 'go', SL: 'block', SR: 'go', Z: 'go', RB: 'slip' },
    reads: ['RB'], drop: 3, screen: { target: 'RB', side: -1 },
    blurb: 'Linemen sell pass, let the rush go, release in front of the back. Beats the blitz.', tags: ['beatsBlitz'],
  },
  {
    id: 'wrTunnel', name: 'WR Tunnel Screen', formation: 'gunTrips', kind: 'screen', routes: { Z: 'tunnel', SR: 'block', Y: 'block', X: 'go', RB: 'check_down' },
    reads: ['Z'], drop: 1, screen: { target: 'Z', side: 1 },
    blurb: 'The outside receiver comes back inside behind a wall of blockers.', tags: ['quick', 'beatsBlitz'],
  },
]

// ── E-Football-Two's authored pass plays (131), plus a run from each of its formations ───────────────
const RUN_SCHEMES: { scheme: 'insideZone' | 'outsideZone' | 'counter' | 'draw'; name: string; hole: number; blurb: string; pullers?: number[] }[] = [
  { scheme: 'insideZone', name: 'Inside Zone', hole: 2.4, blurb: 'Zone step playside; the back reads the first down lineman past the center.' },
  // From the gun the back starts beside the QB, so the stretch aims just outside the tackle (5.5), not
  // at the under-center 7.5 he'd never reach in time.
  { scheme: 'outsideZone', name: 'Outside Zone', hole: 5.5, blurb: 'Stretch to the edge, one cut up the first crease.' },
  { scheme: 'draw', name: 'HB Draw', hole: 0.8, blurb: 'Show pass, let the rush run upfield, late handoff up the middle.' },
  { scheme: 'counter', name: 'Counter', hole: 3.4, pullers: [1], blurb: 'Step one way, follow the pulling guard back the other.' },
]

function authoredPlays(): OffPlay[] {
  const out: OffPlay[] = []
  for (const ap of AUTH_PLAYS) {
    const f = FORMATIONS[ap.f]
    const af = AUTH_FORMATIONS[ap.f]
    if (!f?.slots || !af) continue
    const routes: Partial<Record<SlotRole, string>> = {}
    const paths: Partial<Record<SlotRole, readonly (readonly [number, number])[]>> = {}
    const colors: Partial<Record<SlotRole, RouteColor>> = {}
    let deepest = 0
    for (const [slot, , ] of af.spots) {
      const role = f.slots[slot]
      const a = ap.a[slot]
      if (!a || a === 'block' || !a.pts.length) {
        routes[role] = 'block'
        continue
      }
      const dx = af.spots.find((q) => q[0] === slot)![1]
      routes[role] = classifyPath(a.pts, dx >= 0 ? 1 : -1)
      paths[role] = a.pts
      if (a.c) colors[role] = a.c
      deepest = Math.max(deepest, ...a.pts.map((q) => q[1]))
    }
    // Progression: red routes, then the others by how soon they're open, the blue check-down last.
    const rank = (r: SlotRole) => (colors[r] === 'red' ? 0 : colors[r] === 'blue' ? 2 : 1)
    const reads = (Object.keys(paths) as SlotRole[]).sort((a, b) => rank(a) - rank(b) || (ROUTE_READY[routes[a]!] ?? 2) - (ROUTE_READY[routes[b]!] ?? 2))
    const quick = deepest <= 7
    const deep = deepest >= 17
    out.push({
      // E-Football-Two's play-action plays (PA …, boots) get the run fake (D73).
      id: 'a_' + ap.id, name: titleCasePlay(ap.name), formation: ap.f, kind: /(^|[^A-Z])PA([^A-Z]|$)|BOOT/.test(ap.name.toUpperCase()) ? 'pa' : 'pass', routes, paths, colors, reads, source: 'efb2',
      drop: quick ? 1 : deep ? 3 : 2, // from the gun: 1-, 3- and 5-step drops are ~1, 2 and 3 yards
      blurb: quick ? 'Ball out fast: quick timing, yards after the catch.' : deep ? `Takes a shot ${Math.round(deepest)} yards down the field. Needs time.` : `Works the middle levels, deepest route ${Math.round(deepest)} yards.`,
      tags: quick ? ['quick', 'short', 'beatsBlitz'] : deep ? ['deep'] : [],
    })
  }
  let i = 0
  for (const [id, af] of Object.entries(AUTH_FORMATIONS)) {
    const f = FORMATIONS[id]
    // Only formations with a real backfield back: an "empty" RB1 split out wide can't take a handoff.
    if (!f?.slots || !af.spots.some((q) => q[0] === 'RB1' && q[2] >= 3 && Math.abs(q[1]) < 5)) continue
    const sch = RUN_SCHEMES[i++ % RUN_SCHEMES.length]
    const routes: Partial<Record<SlotRole, string>> = {}
    for (const [slot] of af.spots) if (slot !== 'RB1') routes[f.slots[slot]] = sch.scheme === 'draw' && slot.startsWith('WR') ? 'go' : 'block'
    // Run to the side the back is NOT offset to (a gun back takes the handoff across the quarterback).
    const rb = af.spots.find((q) => q[0] === 'RB1')!
    const side = rb[1] > 0.5 ? -1 : 1
    out.push({
      id: 'a_run_' + id, name: sch.name, formation: id, kind: 'run', routes, reads: [], drop: 0, source: 'efb2',
      run: { carrier: 'RB', scheme: sch.scheme, hole: sch.hole * side, ...(sch.pullers ? { pullers: side === 1 ? [1] : [3] } : {}) },
      blurb: sch.blurb, tags: sch.scheme === 'draw' ? ['beatsBlitz'] : sch.scheme === 'insideZone' ? ['short'] : [],
    })
  }
  return out
}

function titleCasePlay(name: string): string {
  return name
    .split(' ')
    .map((w) => (w.length <= 2 || /^[A-Z]{1,2}-?$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()))
    .join(' ')
}

PLAYBOOK.push(...authoredPlays())

/**
 * Play-art colours for every play (D104, the user: "Routes that are wheel routes should be blue the entire
 * way, also every play on offense should have a primary route, this only modify plays with current primary
 * red routes"):
 * - a wheel route is drawn blue from his spot to the end of it (the same blue as a motion arrow);
 * - a passing play (pass, play action, screen) with no red route gets one: the QB's first read (the screen's
 *   target), skipping a wheel, which stays blue. A play that already has a red primary keeps it.
 * Runs have no routes to colour: the carrier's path is the run line.
 */
export function colorPlays(plays: OffPlay[]): void {
  for (const p of plays) {
    if (p.kind === 'run') continue
    const colors: Partial<Record<SlotRole, RouteColor>> = { ...(p.colors ?? {}) }
    for (const [role, r] of Object.entries(p.routes) as [SlotRole, string][]) if (r === 'wheel') colors[role] = 'wheel'
    if (!Object.values(colors).includes('red')) {
      const order: SlotRole[] = p.screen ? [p.screen.target, ...p.reads] : [...p.reads]
      const first = order.find((r) => p.routes[r] && p.routes[r] !== 'block' && colors[r] !== 'wheel')
      if (first) colors[first] = 'red'
    }
    p.colors = colors
  }
}
colorPlays(PLAYBOOK)

export const PLAY_BY_ID: Record<string, OffPlay> = Object.fromEntries(PLAYBOOK.map((p) => [p.id, p]))
