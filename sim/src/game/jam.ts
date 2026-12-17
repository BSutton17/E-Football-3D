// Hand fighting at the line (D61, user request): inside 5 yards a defender may jam a receiver, and a
// receiver may shove a pressing defender off him to get free. Both are a click for the human. Who wins
// comes from the ratings (press and strength against route running, strength and agility), and the
// computer fights back: a jammed receiver works to release, and a corner who's been shoved comes back
// with a jam of his own.
import { clamp, hypot2 } from '../math'
import { emit } from '../events'
import { random, type RngState } from '../rng'
import type { GameState, Player } from '../types'
import { sinceSnap } from '../ai/common'

export const JAM = {
  /** Yards past the line of scrimmage where contact is allowed (the 5-yard rule). */
  zone: 5,
  /** How far a jam reaches (yd), to a man roughly in front. */
  reach: 1.7,
  /** Seconds after the snap the line fight lasts at most. */
  window: 2.6,
  /** Cooldown between tries (s). */
  cd: 0.9,
  /** How long a jam holds a man up (s), from an even fight to a big win. */
  holdMin: 0.35,
  holdMax: 0.95,
  /** Top speed while held up (yd/s). */
  cap: 2.2,
  /** A whiff: the one who missed is off balance this long (s). */
  whiff: 0.32,
}

/** Can anyone fight at the line right now (the ball not out, not too late in the play)? */
function lineFightOn(s: GameState): boolean {
  const play = s.play
  if (!play || play.special || play.passThrown || play.isRun) return false
  if (s.phase !== 'live' || sinceSnap(s) > JAM.window || s.ball.state === 'air') return false
  // Only while the QB still has it (or it's on its way to him).
  if (s.ball.state === 'held' && s.players[s.ball.carrier]?.ai.tag !== 'QB') return false
  return true
}

function depthOf(s: GameState, p: Player): number {
  const play = s.play!
  return (p.z - play.losZ) * play.dir
}

function inZone(s: GameState, p: Player): boolean {
  const d = depthOf(s, p)
  return d > -1.5 && d < JAM.zone
}

function eligibleReceiver(p: Player): boolean {
  return p.pos === 'WR' || p.pos === 'TE' || p.pos === 'RB' || p.pos === 'FB'
}

function eligibleDefender(p: Player): boolean {
  return p.pos === 'CB' || p.pos === 'S' || p.pos === 'LB'
}

/** The man `a` would jam (or shove) with a click right now, if any. */
export function jamTarget(s: GameState, a: Player): Player | null {
  if (!lineFightOn(s) || !a.onField || a.downT > 0 || a.engaged >= 0 || a.jamCd > 0 || !inZone(s, a)) return null
  const offense = a.team === s.sit.possession
  if (offense ? !eligibleReceiver(a) : !eligibleDefender(a)) return null
  let best: Player | null = null
  let bestD = JAM.reach
  const fx = Math.sin(a.yaw)
  const fz = Math.cos(a.yaw)
  for (const v of s.players) {
    if (!v.onField || v.team === a.team || v.downT > 0 || v.engaged >= 0 || !inZone(s, v)) continue
    if (offense ? !eligibleDefender(v) : !eligibleReceiver(v) || v.ai.role === 'passPro' || v.ai.role === 'qb') continue
    const d = hypot2(v.x - a.x, v.z - a.z)
    if (d >= bestD) continue
    // Roughly in front of him (a human's view, a computer player's body).
    if (((v.x - a.x) * fx + (v.z - a.z) * fz) / (d || 1) < -0.2) continue
    best = v
    bestD = d
  }
  return best
}

/** Attack and defense skill in a line fight: `a` is the one trying it. */
function skills(a: Player, v: Player, aOffense: boolean): [number, number] {
  if (!aOffense) {
    // A jam: the press man's hands and strength against the receiver's release.
    return [a.r.press * 0.6 + a.r.strength * 0.4, v.r.routeRunning * 0.45 + v.r.agility * 0.3 + v.r.strength * 0.25]
  }
  // A shove: the receiver's strength and hand work against the corner's anchor.
  return [a.r.strength * 0.5 + a.r.routeRunning * 0.3 + a.r.agility * 0.2, v.r.press * 0.55 + v.r.strength * 0.45]
}

/**
 * `a` tries to jam (defense) or shove (offense) `v`. A win holds `v` up for a moment (slowed, knocked
 * back a step) — longer the bigger the edge; a miss leaves `a` off balance. Returns whether it won.
 */
export function tryJam(s: GameState, a: Player, v: Player, rng: RngState): boolean {
  const aOffense = a.team === s.sit.possession
  const [A, V] = skills(a, v, aOffense)
  const p = clamp(0.52 + (A - V) / 70, 0.15, 0.88)
  a.jamCd = JAM.cd
  a.jamFoe = v.id
  v.jamFoe = a.id
  const d = hypot2(v.x - a.x, v.z - a.z) || 1
  const ux = (v.x - a.x) / d
  const uz = (v.z - a.z) / d
  const human = a.human || v.human
  if (random(rng) < p) {
    const edge = clamp(0.5 + (A - V) / 60 + (random(rng) - 0.5) * 0.3, 0, 1)
    v.jamT = Math.max(v.jamT, JAM.holdMin + (JAM.holdMax - JAM.holdMin) * edge)
    // Knocked back a step, the momentum gone.
    const push = aOffense ? 0.45 : 0.3
    v.x += ux * push
    v.z += uz * push
    v.vx *= 0.3
    v.vz *= 0.3
    a.vx *= 0.6
    a.vz *= 0.6
    if (human) emit(s, 'message', a.id, v.id, aOffense ? (a.human ? 'Shoved him off!' : 'Shoved off at the line') : a.human ? 'Jammed him!' : 'Jammed at the line!')
    return true
  }
  a.jamT = Math.max(a.jamT, JAM.whiff)
  if (human) emit(s, 'message', a.id, v.id, a.human ? 'Missed the jam' : aOffense ? 'Got your hands on him first' : 'Slipped the jam')
  return false
}

/**
 * Once a tick: timers, the speed cap on whoever is held up, and the computer fighting back. A jammed
 * computer receiver works to release (sooner the better he is); a computer player who just lost a
 * fight to the human comes back at him with his own try.
 */
export function stepJams(s: GameState, dt: number, rng: RngState): void {
  const on = lineFightOn(s)
  for (const p of s.players) {
    if (!p.onField) continue
    if (p.jamCd > 0) p.jamCd = Math.max(0, p.jamCd - dt)
    if (p.jamT <= 0) continue
    if (!on) {
      p.jamT = 0
      continue
    }
    p.jamT = Math.max(0, p.jamT - dt)
    // Held up: no more than a shuffle.
    const sp = hypot2(p.vx, p.vz)
    if (sp > JAM.cap) {
      p.vx *= JAM.cap / sp
      p.vz *= JAM.cap / sp
    }
    // The computer fights to get free: swipes and rips, each tick a chance from his release.
    const foe = p.jamFoe >= 0 ? s.players[p.jamFoe] : null
    if (!p.human && foe) {
      const offense = p.team === s.sit.possession
      const mine = offense ? p.r.routeRunning * 0.5 + p.r.agility * 0.5 : p.r.press * 0.5 + p.r.agility * 0.5
      const theirs = offense ? foe.r.press * 0.5 + foe.r.strength * 0.5 : foe.r.strength * 0.5 + foe.r.routeRunning * 0.5
      const rate = clamp(1.1 + (mine - theirs) / 40, 0.4, 2.6)
      if (random(rng) < rate * dt) p.jamT = 0
    }
  }
  if (!on) return
  // Fighting back against a human: the man he just fought, once free and in reach, tries his own.
  for (const h of s.players) {
    if (!h.human || !h.onField) continue
    for (const p of s.players) {
      if (!p.onField || p.human || p.jamFoe !== h.id || p.jamT > 0 || p.jamCd > 0) continue
      if (jamTarget(s, p) !== h) continue
      // Not every time: a better press man (or a stronger receiver) is quicker to answer.
      const offense = p.team === s.sit.possession
      const will = offense ? (p.r.strength + p.r.routeRunning) / 2 : p.r.press
      if (random(rng) < clamp(0.6 + (will - 60) / 80, 0.25, 0.95) * dt * 4) tryJam(s, p, h, rng)
    }
  }
}

/**
 * The human's click at the line: jam / shove the man in front of him, or, if he's the one held up,
 * fight off the hands. Returns true if the click was used here.
 */
export function humanJamClick(s: GameState, h: Player, rng: RngState): boolean {
  if (!lineFightOn(s)) return false
  if (h.jamT > 0 && h.jamFoe >= 0 && h.jamCd <= 0) {
    // Held up: rip free (a chance from his strength and agility against the man on him).
    const foe = s.players[h.jamFoe]
    const offense = h.team === s.sit.possession
    const mine = offense ? h.r.strength * 0.5 + h.r.agility * 0.5 : h.r.strength * 0.5 + h.r.press * 0.5
    const theirs = foe ? (offense ? foe.r.press * 0.5 + foe.r.strength * 0.5 : foe.r.strength * 0.5 + foe.r.routeRunning * 0.5) : 50
    h.jamCd = 0.5
    if (random(rng) < clamp(0.5 + (mine - theirs) / 70, 0.15, 0.85)) {
      h.jamT = 0
      emit(s, 'message', h.id, foe?.id ?? -1, 'Broke free!')
    }
    return true
  }
  const v = jamTarget(s, h)
  if (v) {
    tryJam(s, h, v, rng)
    return true
  }
  // D125 (the user: hand fighting was taken for calling for the ball): still in the fight (held up, or
  // a jam or rip just tried and cooling down), a click is a fight click that does nothing yet, never a
  // call for the ball.
  return h.jamT > 0 || h.jamCd > 0
}
