// The ball carrier's brain: vision (which lane to run), with moves. Ported idea from E-Football-Two's
// rbVision.js: better `vision` re-reads the field more often; poor vision commits to a stale lane.
import { FIELD } from '../constants'
import { clamp, hypot2 } from '../math'
import { maxSpeed, startJuke, startSpin, startStiffArm } from '../physics/locomotion'
import { topSpeed } from '../ratings'
import { chance, type RngState } from '../rng'
import type { GameState, Player } from '../types'

/** How often (s) a carrier re-reads the field: 0.15 s at vision 99, 0.7 s at 0. */
export function rereadInterval(vision: number): number {
  return 0.7 - (clamp(vision, 0, 99) / 99) * 0.55
}

/**
 * Score a running direction: how much room is there before a defender can get to the path? Higher is
 * better. Looks at points 2, 4, 7 and 11 yards out along the ray.
 */
function laneScore(s: GameState, c: Player, yaw: number, goalDir: 1 | -1, defenders: Player[], ret = false): number {
  const sp = Math.max(3, topSpeed(c.r.speed))
  const ux = Math.sin(yaw)
  const uz = Math.cos(yaw)
  let worst = 3
  for (const d of [2, 4, 7, 11]) {
    const px = c.x + ux * d
    const pz = c.z + uz * d
    const tc = d / sp
    for (const o of defenders) {
      const dd = hypot2(o.x - px, o.z - pz) - 1.0
      const to = Math.max(0, dd) / Math.max(3, topSpeed(o.r.speed)) + (o.engaged >= 0 ? 0.6 : 0) + (o.downT > 0 ? o.downT : 0)
      worst = Math.min(worst, (to - tc) / (1 + d * 0.06))
    }
    if (px < 0.8 || px > FIELD.WIDTH - 0.8) worst = Math.min(worst, -0.4) // sideline
  }
  const forward = uz * goalDir
  // A kick returner (D109) with the coverage still far off: any lane with a second and a half of cushion is
  // as good as another, so he takes the one that goes upfield instead of drifting toward the emptiest
  // grass (which on a kick return is sideways, and costs him the yards his blockers are buying).
  if (ret) return Math.min(worst, 1.5) + forward * 0.9
  return worst + forward * 0.55
}

export function thinkCarrier(s: GameState, c: Player, dt: number, rng: RngState, aimX: number | null): void {
  const play = s.play!
  // A returner (interception, kick) runs the other way.
  const dir = (c.team === s.sit.possession ? play.dir : -play.dir) as 1 | -1
  c.ai.t -= dt
  const defenders = s.players.filter((p) => p.onField && p.team !== c.team)
  if (c.ai.t <= 0) {
    c.ai.t = rereadInterval(c.r.vision)
    const goalYaw = dir === 1 ? 0 : Math.PI
    let bestYaw = goalYaw
    let best = -Infinity
    // Before the line, the designed hole pulls the back toward it ("press the hole").
    const behind = (c.z - play.losZ) * dir < 0.5
    for (let a = -80; a <= 80; a += 10) {
      const yaw = goalYaw + (a * Math.PI) / 180
      // (Not on a punt: the gunners are on him as he catches it, and dodging is the skill there.)
      let sc = laneScore(s, c, yaw, dir, defenders, c.team !== s.sit.possession && play.special !== 'punt')
      if (behind && aimX !== null) {
        const tx = Math.sin(yaw)
        const want = clamp((aimX - c.x) / 4, -1, 1)
        sc -= Math.abs(tx - want) * 0.5
      }
      if (sc > best) {
        best = sc
        bestYaw = yaw
      }
    }
    c.ai.laneX = bestYaw
  }
  const v = maxSpeed(c, true)
  c.ai.dvx = Math.sin(c.ai.laneX) * v
  c.ai.dvz = Math.cos(c.ai.laneX) * v
  c.ai.sprint = true

  // Moves: a defender closing in front → juke or spin (agility-rated), from the side → stiff arm.
  if (c.moveCd <= 0 && c.move === 'none') {
    for (const o of defenders) {
      if (o.downT > 0 || o.engaged >= 0) continue
      const dx = o.x - c.x
      const dz = o.z - c.z
      const d = hypot2(dx, dz)
      if (d > 2.6 || d < 1.0) continue
      const cs = hypot2(c.vx, c.vz) || 1
      const front = (dx * c.vx + dz * c.vz) / (d * cs)
      if (front > 0.6) {
        const skill = c.r.agility / 99
        if (chance(rng, 0.12 + skill * 0.25)) {
          const side = dx * c.vz - dz * c.vx > 0 ? 1 : -1 // juke away from him
          if (chance(rng, 0.3)) startSpin(c, side)
          else startJuke(c, side)
        }
        break
      } else if (front > -0.2 && chance(rng, 0.15 + (c.r.strength / 99) * 0.2)) {
        startStiffArm(c)
        break
      }
    }
  }
}
