// Life before the snap (D25): defenders don't stand still. They walk up and back, linebackers "mug" the
// A gaps and bail out, corners show press and back off, safeties show two-high and rotate late, and the
// signal-callers point and shout. When the snap is coming, everyone gets back to his real alignment.
//
// Research (docs/research/SCHEMES.md §7): defenses disguise by showing a two-deep shell and rotating at
// the snap, and by walking both inside linebackers into the A gaps and usually blitzing neither. A hard
// count's job is to make jumpy rushers flinch; a loud road crowd takes it away from the visiting QB.
import { FIELD } from '../constants'
import { faceToward, locomote, maxSpeed } from '../physics/locomotion'
import { moverOf } from './motion'
import { hashGauss, random, type RngState } from '../rng'
import type { GameState, Player } from '../types'
import { emit } from '../events'

/** Gesture kinds (the renderer animates them): 1 point, 2 both arms up (making the call), 3 clap, 4 flinch. */
export const GESTURE = { none: 0, point: 1, call: 2, clap: 3, flinch: 4 } as const

const WALK = 1.5
const r = (rng: RngState, a: number, b: number) => a + random(rng) * (b - a)

function isLb(tag: string) {
  return tag === 'MIKE' || tag === 'SAM' || tag === 'WILL' || tag === 'OLB_L' || tag === 'OLB_R'
}

/**
 * How loud the road crowd is for the offense right now (0 = not at all). The visiting team (team 1) on
 * offense, 3rd or 4th down, in a game that isn't a blowout. Louder late and on 4th down.
 */
export function crowdPressure(s: GameState): number {
  const play = s.play
  if (!play || play.special) return 0
  const off = s.sit.possession
  if (off !== 1 || s.sit.down < 3) return 0
  const margin = Math.abs(s.sit.score[0] - s.sit.score[1])
  if (margin > 16) return 0
  let p = 0.55
  if (s.sit.down === 4) p += 0.2
  if (s.sit.quarter >= 4) p += 0.2
  if (margin <= 8) p += 0.1
  return Math.min(1, p)
}

/** Seconds until the snap if the computer controls it; Infinity when a human QB will hike. */
function snapIn(s: GameState): number {
  const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')
  if (qb?.human) return Infinity
  return s.timer
}

/**
 * ── Pre-snap defense tuning (D37, D42): change these to change how busy the defense is before the snap. ──
 * - moversMin / moversMax: how many "units" may be moving or talking at once (each play picks one in this
 *   range). Every linebacker and DB is a unit; the whole defensive line is ONE unit.
 * - holdMin / holdMax: seconds a unit stays still after it moves.
 * - skipChance: when a unit's turn comes, the chance it passes (so it isn't constant).
 * - firstMoveMax: the latest a unit's first turn can come (seconds into the presnap).
 * - dlShift: yards the whole line slides left or right together (to confuse the blocking calls).
 * - dlShiftChance: on the line's turn (when it's home), the chance it slides; otherwise it just holds.
 */
export const PRESNAP_DEFENSE = {
  moversMin: 3,
  moversMax: 4,
  holdMin: 3,
  holdMax: 6,
  skipChance: 0.2,
  firstMoveMax: 3,
  dlShift: 1.0,
  dlShiftChance: 0.75,
}

/** One tick of pre-snap life for the computer defenders. Called from the presnap idle. */
export function presnapLife(s: GameState, dt: number): void {
  const play = s.play
  if (!play || play.special) return
  const dir = play.dir
  const losZ = play.losZ
  const rng = s.rng
  const def = 1 - s.sit.possession
  const until = snapIn(s)
  const mover = moverOf(s)
  const getSet = until < 1.4
  const oneHigh = s.players.filter((p) => p.onField && p.team === def && (p.ai.tag === 'FS' || p.ai.tag === 'SS') && Math.abs(p.ai.homeX - FIELD.CENTER_X) < 4).length > 0
  // Only a few units move or talk at a time; the rest stand set (D37, D42). The line is one unit.
  const T = PRESNAP_DEFENSE
  const span = Math.max(0, T.moversMax - T.moversMin)
  // This play's limit, anywhere in [moversMin, moversMax] (a near-uniform pick from the play's seed).
  const u = 0.5 * (1 + Math.tanh(0.8 * hashGauss(play.noise, 4401)))
  const cap = T.moversMin + Math.min(span, Math.floor(u * (span + 1)))
  const isDl = (p: Player) => p.ai.tag.startsWith('DE') || p.ai.tag.startsWith('DT')
  const unsettled = (p: Player) => p.ai.gestT > 0 || Math.hypot(p.x - p.ai.wanderX, p.z - p.ai.wanderZ) > 0.3
  const dls = s.players.filter((p) => p.onField && p.team === def && !p.human && isDl(p))
  const dlLead = dls[0]
  let dlActive = dls.some((p) => p.ai.homeT === play.noise && unsettled(p))
  let active = dlActive ? 1 : 0
  for (const p of s.players) {
    if (!p.onField || p.team !== def || p.human || p.ai.homeT !== play.noise || isDl(p)) continue
    if (unsettled(p)) active++
  }
  for (const p of s.players) {
    if (!p.onField || p.team !== def || p.human) continue
    const ai = p.ai
    if (ai.homeT !== play.noise) {
      // First tick of this presnap: remember the real alignment.
      ai.homeX = p.x
      ai.homeZ = p.z
      ai.homeT = play.noise
      ai.creep = false
      ai.wanderX = p.x
      ai.wanderZ = p.z
      ai.wanderT = r(rng, 0.8, T.firstMoveMax)
      ai.showT = 0
      ai.gest = 0
      ai.gestT = 0
    }
    const depthOf = (z: number) => (z - losZ) * dir
    const zAt = (depth: number) => losZ + dir * depth
    const homeDepth = depthOf(ai.homeZ)
    const tag = ai.tag
    const dl = tag.startsWith('DE') || tag.startsWith('DT')
    ai.gestT -= dt
    if (ai.gestT <= 0) ai.gest = 0
    ai.showT -= dt

    let tx = ai.wanderX
    let tz = ai.wanderZ
    // Far from home (a rotated safety, a bailed corner) means getting set earlier.
    const away = Math.hypot(p.x - ai.homeX, p.z - ai.homeZ)
    const setNow = getSet || until < 1.4 + away / 3.2
    if (setNow && ai.showT <= 0) {
      // The snap is coming: back to the real spot (blitzers keep their creep).
      tx = ai.homeX
      tz = ai.homeZ
      if (ai.role === 'blitz' && !ai.creep && random(rng) < 0.02) ai.creep = true // a late creep, sometimes
      if (ai.creep) tz = zAt(Math.max(1.6, homeDepth - 2))
    } else {
      ai.wanderT -= dt
      // The line moves as one, on its first man's timer; the others just follow.
      const lead = !dl || p === dlLead
      const settled = dl ? !dlActive : !unsettled(p)
      if (!lead) {
        // Following the line's call.
      } else if (ai.wanderT <= 0 && settled && active >= cap) ai.wanderT = r(rng, 0.6, 1.8) // wait for a turn
      else if (ai.wanderT <= 0 && settled && random(rng) < T.skipChance) ai.wanderT = r(rng, 2.5, 5.5) // not this time
      else if (ai.wanderT <= 0 && settled && dl) {
        // The line's turn: slide together one way (or back home), then hold.
        active++
        dlActive = true
        ai.wanderT = r(rng, T.holdMin, T.holdMax)
        const shifted = dls.some((q) => Math.abs(q.ai.wanderX - q.ai.homeX) > 0.3)
        const side = random(rng) < 0.5 ? -1 : 1
        const slide = !shifted && random(rng) < T.dlShiftChance
        for (const q of dls) {
          if (q.ai.homeT !== play.noise) continue
          q.ai.wanderX = slide ? Math.max(1, Math.min(FIELD.WIDTH - 1, q.ai.homeX + side * T.dlShift)) : q.ai.homeX
          q.ai.wanderZ = q.ai.homeZ
        }
      } else if (ai.wanderT <= 0 && settled) {
        // His turn: one move (and maybe a call), then he stays still for a good while.
        active++
        ai.wanderT = r(rng, T.holdMin, T.holdMax)
        const away0 = Math.hypot(ai.wanderX - ai.homeX, ai.wanderZ - ai.homeZ)
        let wx = ai.homeX
        let wd = homeDepth
        const roll = away0 > 0.5 && random(rng) < 0.5 ? 2 : random(rng) // back to his spot
        if (roll >= 1) {
          // Back home (wx, wd are already his real alignment).
        } else if (isLb(tag)) {
          // Walk up into the A gap (the mug) and back out; drift sideways with the Mike's call.
          if (roll < (ai.role === 'blitz' ? 0.4 : 0.22)) {
            wx = s.sit.ballX + (ai.homeX < s.sit.ballX ? -1.2 : 1.2)
            wd = 1.8
          } else {
            wx += r(rng, -1.6, 1.6)
            wd = homeDepth + r(rng, -1.2, 1.0)
          }
          if (random(rng) < (tag === 'MIKE' ? 0.65 : 0.3)) gesture(p, rng, random(rng) < 0.6 ? GESTURE.point : GESTURE.call)
        } else if (tag === 'CB_L' || tag === 'CB_R' || tag === 'NB') {
          // Show press, then bail; or sit off and creep up.
          if (roll < 0.35) wd = homeDepth < 3 ? r(rng, 5, 7) : 1.4
          wx += r(rng, -0.6, 0.6)
          if (random(rng) < 0.15) gesture(p, rng, GESTURE.clap)
        } else if (tag === 'FS' || tag === 'SS') {
          // Disguise: one-high looks show two-high, two-high looks rotate a safety down.
          if (roll < 0.4) {
            if (oneHigh) {
              wx = FIELD.CENTER_X + (tag === 'FS' ? -1 : 1) * 9.5 + (s.sit.ballX - FIELD.CENTER_X) * 0.25
              wd = 12.5
            } else if (tag === 'SS') {
              wx = (ai.homeX + s.sit.ballX) / 2
              wd = 8
            }
          } else {
            wx += r(rng, -1.2, 1.2)
            wd = homeDepth + r(rng, -1.5, 1.5)
          }
          if (random(rng) < 0.4) gesture(p, rng, random(rng) < 0.5 ? GESTURE.point : GESTURE.call)
        }
        ai.wanderX = Math.max(1, Math.min(FIELD.WIDTH - 1, wx))
        ai.wanderZ = zAt(Math.max(dl ? homeDepth : 1.2, wd))
      }
      tx = ai.wanderX
      tz = ai.wanderZ
    }
    // Man coverage runs with the man in motion (D96): the same leverage on him, across the formation.
    // Zone defenders don't follow, which is the tell the offense is looking for.
    const chase = mover && ai.role === 'man' && ai.target === mover.id
    if (chase) {
      tx = mover.x + (ai.homeX - (play.motion!.x0 ?? mover.x))
      // Crossing the formation he goes behind the linebackers, not through the line.
      const inside = Math.abs(mover.x - s.sit.ballX) < 8
      tz = zAt(inside ? Math.max(homeDepth, 4.5) : homeDepth)
    }
    // Walk (jog when getting set late), never into the neutral zone.
    let dx = tx - p.x
    let dz = tz - p.z
    const d = Math.hypot(dx, dz)
    const sp = chase ? maxSpeed(p, true) : setNow ? 4.5 : ai.showT > 0 ? 3 : WALK
    if (d > 0.15) {
      dx = (dx / d) * Math.min(sp, d * (chase ? 4 : 2))
      dz = (dz / d) * Math.min(sp, d * (chase ? 4 : 2))
    } else dx = dz = 0
    if (depthOf(p.z + dz * dt) < (dl ? 0.9 : 1.1) && dz * dir < 0) dz = 0
    locomote(p, dx, dz, !!chase || (setNow && away > 2), dt)
    // Face the offense; a pointing man turns a little toward the teammate he's talking to.
    const face = dir === 1 ? Math.PI : 0
    const turn = ai.gest === GESTURE.point || ai.gest === GESTURE.call ? (ai.homeX < s.sit.ballX ? -0.5 : 0.5) * dir : 0
    faceToward(p, face + turn, dt)
  }
}

/** D113: the QB claps: the snap, the start of the motion, or a fake (hard) count. */
export function qbClap(s: GameState, len = 0.45): void {
  const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')
  if (!qb) return
  qb.ai.gest = GESTURE.clap
  qb.ai.gestT = len
}

function gesture(p: Player, rng: RngState, kind: number): void {
  p.ai.gest = kind
  p.ai.gestT = r(rng, 0.8, 1.6)
}

/**
 * The human QB's hard count (double-tap hike). Blitzers may give it away by creeping up or flinching:
 * the less aware, the likelier; with a loud road crowd the offense can't use the cadence and nobody bites.
 * Returns 'offside' if a defensive lineman jumped, 'falseStart' if one of the QB's own linemen did.
 */
export function hardCount(s: GameState): 'offside' | 'falseStart' | null {
  const play = s.play
  if (!play || play.special) return null
  play.hardCounts = (play.hardCounts ?? 0) + 1
  qbClap(s)
  const loud = crowdPressure(s)
  const rng = s.rng
  const def = 1 - s.sit.possession
  const dir = play.dir
  emit(s, 'message', -1, -1, loud > 0 ? 'Hard count… the crowd drowns it out' : 'Hard count!')
  for (const p of s.players) {
    if (!p.onField || p.team !== def || p.human) continue
    const ai = p.ai
    const dl = ai.tag.startsWith('DE') || ai.tag.startsWith('DT')
    if (dl && random(rng) < 0.035 * (1 - loud) * (1.3 - p.r.awareness / 100)) return 'offside'
    if (ai.role !== 'blitz') {
      // Non-blitzers sometimes fidget too, so a flinch alone isn't proof.
      if (!dl && random(rng) < 0.08) {
        ai.gest = GESTURE.flinch
        ai.gestT = 0.5
      }
      continue
    }
    const show = (0.62 - p.r.awareness / 250) * (1 - loud * 0.8)
    if (random(rng) < show) {
      ai.gest = GESTURE.flinch
      ai.gestT = 0.7
      ai.showT = 2.5
      ai.wanderX = p.x + (s.sit.ballX - p.x) * 0.25
      ai.wanderZ = play.losZ + dir * 1.5
    }
  }
  if (random(rng) < 0.012 + loud * 0.05) return 'falseStart'
  return null
}
