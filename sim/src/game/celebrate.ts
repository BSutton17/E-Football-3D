// Celebration mode (D119). After a touchdown or an interception the play's hero picks one of four
// dances (a human gets 5 seconds; the computer picks after 1 to 3), everyone's camera goes to a third-
// person view of him, and a few teammates jog over and join in. Everyone can still move around.
import { hypot2 } from '../math'
import { faceToward, locomote } from '../physics/locomotion'
import { int, makeRng, range } from '../rng'
import type { Celebration, GameState, Player, TeamId } from '../types'
import type { Inputs } from '../step'

/** The dances, in the order their ids number them (the renderer draws each by its id). */
export const DANCES = [
  'Floss', 'Griddy', 'Billy Bounce', 'Take the L', 'Smooth Moves', 'Orange Justice', 'Twist', 'Groove Jam',
  'Best Mates', 'Fresh', 'The Worm', 'Savage', 'Smeeze', 'Out West', 'Jabba Switchway', 'Hit It', 'Stay Afloat',
  'Scenario',
] as const

/** D133: celebrations (the dances) are switched off for now at the user's request; the code stays for later. */
export const CELEBRATIONS = { on: false }

export const CELEBRATE = {
  /** A human hero's time to pick (s). */
  humanPick: 5,
  /** The computer hero picks after this long (s). */
  aiPickMin: 1,
  aiPickMax: 3,
  /** How long the dance lasts (s). */
  len: 7,
  /** The earliest a dance can be skipped (s into it). */
  skipAfter: 1,
  /** Computer teammates who come over to join: at most this many, from at most this far (m). */
  crewMax: 3,
  crewRange: 20,
  /** Their jog (m/s) and how long each waits before setting off (s). */
  jog: 6,
  delayMin: 0.25,
  delayMax: 1.6,
  /** Close enough to his spot to start dancing (m). */
  arrive: 0.45,
  /** A human who presses Join starts dancing within this distance of his spot (m). */
  humanArrive: 1.2,
} as const

/** Spots around the hero (his frame: x to his left, z ahead): two flanking, one behind, one more. */
const SPOTS: [number, number][] = [[1.9, -0.5], [-1.9, -0.5], [0, -1.9], [3.6, -1.1], [-3.6, -1.1]]

/** The whistle blew on a touchdown or an interception: the hero gets his moment. */
export function startCelebration(s: GameState, starId: number, kind: 'td' | 'int'): void {
  const star = s.players[starId]
  if (!star || !star.onField) return
  // Its own dice, seeded from the game's without rolling them: a celebration never changes the game.
  const rng = makeRng((s.rng.s ^ 0x5bd1e995 ^ (starId * 2654435761)) >>> 0)
  const pool = DANCES.map((_, i) => i)
  const choices: number[] = []
  while (choices.length < 4) choices.push(pool.splice(int(rng, pool.length), 1)[0])
  s.celebration = {
    star: starId, team: star.team as TeamId, kind, choices,
    wait: star.human ? CELEBRATE.humanPick : range(rng, CELEBRATE.aiPickMin, CELEBRATE.aiPickMax),
    dance: -1, t: 0, crew: [], rng,
  }
  // Teammates nearby run over to him straight away; they join the dance once it starts and they're there.
  callCrew(s, s.celebration)
}

/** Dancing right now? (−1 no; else the dance id). For the renderer and the camera. */
export function danceOf(s: GameState, id: number): number {
  const c = s.celebration
  if (!c || c.dance < 0) return -1
  if (id === c.star) return c.dance
  const m = c.crew.find((x) => x.id === id)
  return m && m.at >= 0 ? c.dance : -1
}

/** Where a crew member's spot is around the hero. */
export function crewSpot(s: GameState, c: Celebration, slot: number): { x: number; z: number } {
  const star = s.players[c.star]
  const [lx, lz] = SPOTS[slot % SPOTS.length]
  // His forward is (sin yaw, cos yaw); his left is (cos yaw, −sin yaw) (the rig's +x side).
  const fx = Math.sin(star.yaw)
  const fz = Math.cos(star.yaw)
  return { x: star.x + lx * fz + lz * fx, z: star.z - lx * fx + lz * fz }
}

/**
 * One tick of the celebration (the dead ball waits for it). Returns false once it's over.
 */
export function stepCelebration(s: GameState, inputs: Inputs, dt: number): boolean {
  const c = s.celebration
  if (!c) return false
  const star = s.players[c.star]
  for (const m of c.crew) if (m.delay > 0) m.delay -= dt
  if (c.dance < 0) {
    // Picking. He gets up first if he went down in the end zone.
    const pick = star.human ? inputs[star.id]?.dance ?? 0 : 0
    if (pick >= 1 && pick <= 4) c.dance = c.choices[pick - 1]
    else {
      c.wait -= dt
      if (c.wait <= 0 && star.downT <= 0) c.dance = c.choices[int(c.rng, 4)]
    }
    return true
  }
  c.t += dt
  // Human teammates join with the same button (any of the four), and jog over on their own.
  for (const p of s.players) {
    if (!p.human || !p.onField || p.team !== c.team || p.id === c.star) continue
    if ((inputs[p.id]?.dance ?? 0) > 0 && !c.crew.some((m) => m.id === p.id)) c.crew.push({ id: p.id, slot: freeSlot(c), delay: 0, at: -1 })
  }
  // Skipping: the hero (a human) once it's going; when the hero is the computer's, any human.
  const skip = s.humans.some((h) => {
    const ids = [h.pid, h.offId].filter((id) => id >= 0)
    const mine = ids.includes(c.star)
    return (mine || !star.human) && ids.some((id) => !!inputs[id]?.hike)
  })
  if (c.t >= CELEBRATE.len || (skip && c.t >= CELEBRATE.skipAfter)) {
    s.celebration = null
    return false
  }
  return true
}

function freeSlot(c: Celebration): number {
  for (let i = 0; ; i++) if (!c.crew.some((m) => m.slot === i)) return i
}

/** One to three teammates nearby come over. */
function callCrew(s: GameState, c: Celebration): void {
  const star = s.players[c.star]
  const near = s.players
    .filter((p) => p.onField && !p.human && p.team === c.team && p.id !== c.star && hypot2(p.x - star.x, p.z - star.z) < CELEBRATE.crewRange)
    .sort((a, b) => hypot2(a.x - star.x, a.z - star.z) - hypot2(b.x - star.x, b.z - star.z))
  const n = Math.min(near.length, 1 + int(c.rng, CELEBRATE.crewMax))
  for (let i = 0; i < n; i++) c.crew.push({ id: near[i].id, slot: freeSlot(c), delay: range(c.rng, CELEBRATE.delayMin, CELEBRATE.delayMax), at: -1 })
}

/**
 * Between-play movement for the hero and his crew (flow.ts idle). Returns true if it moved `p` (the
 * caller then skips the usual after-the-whistle walk). Humans move themselves: their input is used here.
 */
export function celebrateMove(s: GameState, p: Player, inputs: Inputs, dt: number): boolean {
  const c = s.celebration
  if (!c || p.downT > 0) return false
  const inp = p.human ? inputs[p.id] : undefined
  const push = inp ? hypot2(inp.moveX, inp.moveZ) : 0
  if (p.human && push > 0.1) {
    // Anyone may walk (or run) about during a celebration.
    const sp = inp!.sprint ? 7 : 3.2
    locomote(p, inp!.moveX * sp, inp!.moveZ * sp, inp!.sprint, dt, true)
    faceToward(p, p.lookYaw, dt)
    return true
  }
  const star = s.players[c.star]
  if (p.id === c.star) {
    // Stops where he is and faces the way he was going.
    locomote(p, 0, 0, false, dt, p.human)
    if (p.human) faceToward(p, p.lookYaw, dt)
    return true
  }
  const m = c.crew.find((x) => x.id === p.id)
  if (!m) {
    if (!p.human) return false
    locomote(p, 0, 0, false, dt, true)
    faceToward(p, p.lookYaw, dt)
    return true
  }
  if (m.delay > 0) {
    // Seen it: turns to look, then sets off.
    locomote(p, 0, 0, false, dt)
    faceToward(p, Math.atan2(star.x - p.x, star.z - p.z), dt)
    return true
  }
  const spot = crewSpot(s, c, m.slot)
  const dx = spot.x - p.x
  const dz = spot.z - p.z
  const d = hypot2(dx, dz)
  const arrive = p.human ? CELEBRATE.humanArrive : CELEBRATE.arrive
  if (m.at < 0 && d < arrive && c.dance >= 0) m.at = c.t
  if (d > 0.15) {
    // Jog over (slowing into the spot), facing the way he goes.
    const v = Math.min(CELEBRATE.jog, d * 2.2)
    locomote(p, (dx / d) * v, (dz / d) * v, false, dt)
    if (d > 0.6) faceToward(p, Math.atan2(dx, dz), dt)
    else faceToward(p, star.yaw, dt)
  } else {
    locomote(p, 0, 0, false, dt)
    faceToward(p, star.yaw, dt)
  }
  return true
}
