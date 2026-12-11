// After the whistle (D68): nobody freezes. Players ease off from full speed (no hard stop), then walk to
// their huddle, the offense behind the new spot and the defense on its side of the ball, each at his own
// pace and starting time, and stand there facing in until the next line-up.
import { absZ, FIELD } from '../constants'
import { hypot2 } from '../math'
import { faceToward, faceVelocity, locomote } from '../physics/locomotion'
import type { GameState, Player } from '../types'
import { attackDir } from './setup'

/** Per-player habit in [0, 1), fixed by id (the same man is always a quick or a slow walker). */
function habit(p: Player, k: number): number {
  const v = Math.sin(p.id * 12.9898 + k * 78.233) * 43758.5453
  return v - Math.floor(v)
}

/** Where this player's huddle spot is now: a ring around his unit's huddle. */
export function huddleSpot(s: GameState, p: Player): { x: number; z: number; cx: number; cz: number } {
  const off = p.team === s.sit.possession
  const dir = attackDir(s, s.sit.possession)
  const losZ = absZ(Math.min(99, Math.max(1, s.sit.yardLine)), dir)
  const cx = Math.min(FIELD.WIDTH - 6, Math.max(6, s.sit.ballX))
  const cz = Math.min(FIELD.LENGTH - 2, Math.max(2, losZ + (off ? -dir * 7 : dir * 6)))
  const mates = s.players.filter((q) => q.onField && q.team === p.team)
  const i = Math.max(0, mates.indexOf(p))
  const a = (i / Math.max(1, mates.length)) * Math.PI * 2 + (off ? 0 : 0.3)
  const r = 2.1 + habit(p, 3) * 0.4
  return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, cx, cz }
}

/**
 * One tick for a computer player after the whistle. `since` is seconds since the whistle.
 * Returns true when it has moved him (the caller skips its own locomotion).
 */
export function afterWhistle(s: GameState, p: Player, since: number, dt: number): boolean {
  const speed = hypot2(p.vx, p.vz)
  const walk = 1.3 + habit(p, 1) * 0.6
  // 1. Ease off: from a run he coasts down (a human-style "let go"), not a computer's plant.
  if (speed > walk + 0.4 || since < 0.5 + habit(p, 2) * 1.1) {
    locomote(p, 0, 0, false, dt, true)
    faceVelocity(p, dt)
    return true
  }
  const h = huddleSpot(s, p)
  const dx = h.x - p.x
  const dz = h.z - p.z
  const d = hypot2(dx, dz)
  if (d > 0.9) {
    // 2. Walk there (a slower man ambles, a quick one walks with purpose), slowing on arrival.
    const v = Math.min(walk, 0.6 + d * 0.8)
    locomote(p, (dx / d) * v, (dz / d) * v, false, dt, true)
    faceToward(p, Math.atan2(dx, dz), dt)
    return true
  }
  // 3. In the huddle: stop and face in.
  locomote(p, 0, 0, false, dt, true)
  if (speed < 0.6) faceToward(p, Math.atan2(h.cx - p.x, h.cz - p.z), dt)
  return true
}
