// Special teams as real plays (M4): punts, field goals / extra points and kickoffs. The ball flies with
// the same physics as a pass; returners catch it with the same hands model; returns are run, blocked and
// tackled by the same engine as any other carry. What's special is the line-up, the brains, and what a
// kicked ball does when it lands.
//
// Rules (docs/research/NFL-RULES.md §7–9), simplified where noted in DECISIONS.md D20:
//   • Kickoff: the 2025 "dynamic kickoff". Kicker at his 35, the other 10 at the receiving 40, 9 receivers
//     in the setup zone (their 30–35), 2 returners deep. Nobody but the kicker and returners moves until
//     the ball lands or is touched. In the end zone in the air → touchback at the 35; lands short of the
//     20 → ball at the 40; out of bounds → the 40; lands in the zone and rolls into the end zone → the 20.
//   • Punt: snapped 14 yd back; gunners release, the rest protect until the kick. Fair catch, touchback
//     (20), out of bounds (spot), downed (spot), muffs (the kicking team may recover but not advance).
//   • Field goal / extra point: holder 7 yd back, kicked ~1.3 s after the snap; good if it passes between
//     the uprights above the crossbar at the end line. A miss gives the ball back at the spot of the kick
//     (or the 20). Blocks happen when a rusher gets to the kick point.
import { setControl, syncHumanIds } from './humans'
import { tagOf as nameTag } from '../teams/apply'
import { FIELD, absZ, relYard } from '../constants'
import { emit } from '../events'
import { clamp, hypot2 } from '../math'
import { findContact, resolveContact } from '../physics/catch'
import { faceToward, faceVelocity, integrate, locomote, tickMoves, tickStamina } from '../physics/locomotion'
import { flyBall, predictArrival, solveLaunch, CATCH_HEIGHT } from '../physics/ball'
import { release, startBlocks, updateBlocks } from '../physics/engage'
import { topSpeed, type Pos } from '../ratings'
import { chance, gauss, range } from '../rng'
import type { GameState, Player, PlayerInput, Special, TeamId, Unit } from '../types'
import { neutralInput } from '../types'
import { applyHumanMovement } from '../human'
import type { Inputs } from '../step'
import { carrierOf, stand, steerTo } from '../ai/common'
import { thinkCarrier } from '../ai/carrier'
import { pursue } from '../ai/defense'
import { STARTERS, attackDir, resetForPlay } from './setup'
import { carryBall, endPlay, separate, tackles, whistles } from './live'

/** Crossbar height and half the distance between the uprights (yards). */
const CROSSBAR = 10 / 3
const UPRIGHT_HALF = 18.5 / 6
const PUNT_SNAP_DEPTH = 14
const HOLD_DEPTH = 7
const PUNT_KICK_T = 2.05
const FG_KICK_T = 1.3
/** The kicker's approach: seconds before the kick that he starts his steps (D60). */
const FG_APPROACH = 0.9
const KICKOFF_KICK_T = 0.9

type KickKind = Exclude<Special, '' | 'two'>

// ── Line-up ────────────────────────────────────────────────────────────────────────────────────────

interface Slot {
  pos: Pos[]
  tag: string
  x: number
  z: number
  /** Take him from this unit instead (the kicker, listed with the offense, kicks off with the defense). */
  unit?: Unit
  /** Backups first (D99): kick coverage and return units are mostly backups, so the starters rest. */
  backup?: boolean
  /** These players first, if fresh (D99: the team's real kick or punt returners). */
  want?: number[]
}

/** Where kickoffs come down (D51): shares of all kicks. The rest (24%) land between the 10 and the 20. */
export const KICKOFF_LANDING = { endZone: 0.2, outside: 0.01, inside10: 0.55, legShift: 0.3 }

/** Depth order for a kick unit: backups first (the first backup, then the next), starters last (D99). */
function stOrder(p: Player): number {
  const d = p.depth ?? 0
  return d < STARTERS[p.pos] ? 99 + d : d
}

/**
 * Pick players for slots. Nobody is a human here (setupKick hands the humans their spots afterwards,
 * D99), so the real returner returns kicks whoever plays him.
 */
function fill(s: GameState, team: TeamId, unit: Unit, slots: Slot[], dirFace: 1 | -1): void {
  const used = new Set<number>()
  for (const sl of slots) {
    let p: Player | undefined
    const u = sl.unit ?? unit
    for (const id of sl.want ?? []) {
      const q = s.players[id]
      if (q && q.team === team && !q.human && !used.has(q.id) && q.stamina >= 35) {
        p = q
        break
      }
    }
    for (const pos of sl.pos) {
      if (p) break
      p = s.players
        .filter((q) => q.team === team && q.unit === u && !q.human && !used.has(q.id) && q.pos === pos)
        .sort((a, b) => (a.stamina < 35 ? 1 : 0) - (b.stamina < 35 ? 1 : 0) || (sl.backup ? stOrder(a) - stOrder(b) : 0) || a.id - b.id)[0]
      if (p) break
    }
    if (!p) p = s.players.find((q) => q.team === team && q.unit === u && !q.human && !used.has(q.id))
    if (!p) continue
    used.add(p.id)
    p.onField = true
    p.x = clamp(sl.x, 1, FIELD.WIDTH - 1)
    p.z = sl.z
    p.yaw = dirFace === 1 ? 0 : Math.PI
    p.lookYaw = p.yaw
    p.ai.tag = sl.tag
  }
}

/**
 * Line up a kick. `kicking` kicks; for a kickoff `yardLine` is the kicking team's own yard line of the
 * tee (35, or 20 after a safety). Sets s.play with special = kind.
 */
export function setupKick(s: GameState, kind: KickKind, kicking: TeamId): void {
  const recv = (1 - kicking) as TeamId
  s.sit.possession = kicking
  const dir = attackDir(s, kicking)
  const yl = s.sit.yardLine
  const losZ = absZ(yl, dir)
  const bx = kind === 'kickoff' || kind === 'onside' ? FIELD.CENTER_X : clamp(s.sit.ballX, FIELD.HASH_LEFT, FIELD.HASH_RIGHT)
  s.sit.ballX = bx
  for (const p of s.players) resetForPlay(p)
  const Z = (depth: number) => losZ - dir * depth // depth behind the ball for the kicking team
  // The human on kickoffs and punts: the returner when receiving, a gunner or a cover man when kicking
  // (D23). He plays whoever really lines up there (D99: the team's kick returner, not its QB), so the
  // units are filled with nobody human, then handed over. Field goals and extra points he watches.
  // Online, one human a team plays the kick (the first seat); the rest watch it.
  for (const h of s.humans) setControl(s, h, -1)
  const hRecv = 'RET'
  const hKick = kind === 'punt' ? 'GUN_L' : kind === 'kickoff' || kind === 'onside' ? 'COV3' : ''
  const kr = s.teams[recv].kr ?? []
  const pr = s.teams[recv].pr ?? []

  if (kind === 'punt') {
    const recvRoom = 100 - yl
    fill(s, kicking, 'O', [
      { pos: ['T'], tag: 'OL0', x: bx - 2.6, z: Z(0.85) }, { pos: ['G'], tag: 'OL1', x: bx - 1.3, z: Z(0.85) },
      { pos: ['C'], tag: 'OL2', x: bx, z: Z(0.55) }, { pos: ['G'], tag: 'OL3', x: bx + 1.3, z: Z(0.85) },
      { pos: ['T'], tag: 'OL4', x: bx + 2.6, z: Z(0.85) },
      { pos: ['TE'], tag: 'WING_L', x: bx - 3.7, z: Z(1.6), backup: true }, { pos: ['TE'], tag: 'WING_R', x: bx + 3.7, z: Z(1.6), backup: true },
      { pos: ['WR'], tag: 'GUN_L', x: 5, z: Z(0.9), backup: true }, { pos: ['WR'], tag: 'GUN_R', x: FIELD.WIDTH - 5, z: Z(0.9), backup: true },
      { pos: ['FB', 'RB'], tag: 'PP', x: bx, z: Z(5.5), backup: true },
      { pos: ['P'], tag: 'P', x: bx, z: Z(PUNT_SNAP_DEPTH) },
    ], dir)
    const back = Math.min(43, recvRoom - 4)
    fill(s, recv, 'D', [
      { pos: ['DE'], tag: 'R1', x: bx - 4, z: Z(-1), backup: true }, { pos: ['DT'], tag: 'R2', x: bx - 1.4, z: Z(-1), backup: true },
      { pos: ['DT'], tag: 'R3', x: bx + 1.4, z: Z(-1), backup: true }, { pos: ['DE'], tag: 'R4', x: bx + 4, z: Z(-1), backup: true },
      { pos: ['LB'], tag: 'R5', x: bx - 6.5, z: Z(-1.2), backup: true }, { pos: ['LB'], tag: 'R6', x: bx + 6.5, z: Z(-1.2), backup: true },
      { pos: ['CB'], tag: 'JAM_L', x: 5, z: Z(-1.5), backup: true }, { pos: ['CB'], tag: 'JAM_R', x: FIELD.WIDTH - 5, z: Z(-1.5), backup: true },
      { pos: ['LB'], tag: 'MID_L', x: bx - 6, z: Z(-12), backup: true }, { pos: ['S'], tag: 'MID_R', x: bx + 6, z: Z(-12), backup: true },
      { pos: ['S', 'CB'], tag: 'RET', x: bx, z: Z(-back), want: pr },
    ], (-dir) as 1 | -1)
  } else if (kind === 'fg' || kind === 'xp') {
    fill(s, kicking, 'O', [
      { pos: ['T'], tag: 'OL0', x: bx - 2.6, z: Z(0.85) }, { pos: ['G'], tag: 'OL1', x: bx - 1.3, z: Z(0.85) },
      { pos: ['C'], tag: 'OL2', x: bx, z: Z(0.55) }, { pos: ['G'], tag: 'OL3', x: bx + 1.3, z: Z(0.85) },
      { pos: ['T'], tag: 'OL4', x: bx + 2.6, z: Z(0.85) },
      { pos: ['TE'], tag: 'WING_L', x: bx - 3.7, z: Z(1.0) }, { pos: ['TE'], tag: 'WING_R', x: bx + 3.7, z: Z(1.0) },
      { pos: ['FB', 'RB'], tag: 'EDGE_L', x: bx - 4.6, z: Z(1.8) }, { pos: ['RB', 'WR'], tag: 'EDGE_R', x: bx + 4.6, z: Z(1.8) },
      { pos: ['QB'], tag: 'HOLD', x: bx, z: Z(HOLD_DEPTH) },
      { pos: ['K'], tag: 'K', x: bx - 1.6, z: Z(HOLD_DEPTH + 2.2) },
    ], dir)
    fill(s, recv, 'D', [
      { pos: ['DE'], tag: 'R1', x: bx - 5.2, z: Z(-1) }, { pos: ['DE'], tag: 'R2', x: bx - 3.2, z: Z(-1) },
      { pos: ['DT'], tag: 'R3', x: bx - 1.2, z: Z(-1) }, { pos: ['DT'], tag: 'R4', x: bx + 1.2, z: Z(-1) },
      { pos: ['DE', 'DT'], tag: 'R5', x: bx + 3.2, z: Z(-1) }, { pos: ['LB'], tag: 'R6', x: bx + 5.2, z: Z(-1) },
      { pos: ['LB'], tag: 'R7', x: bx - 7, z: Z(-1.2) }, { pos: ['LB'], tag: 'R8', x: bx + 7, z: Z(-1.2) },
      { pos: ['CB'], tag: 'C1', x: bx - 9, z: Z(-6) }, { pos: ['CB'], tag: 'C2', x: bx + 9, z: Z(-6) },
      { pos: ['S'], tag: 'S1', x: bx, z: Z(-9) },
    ], (-dir) as 1 | -1)
  } else {
    // Kickoff (dynamic) and onside kick (traditional onside alignment: everyone near the ball).
    const onside = kind === 'onside'
    // The kicker is listed with the offense; before this fix a defender kicked off (kick power 30).
    const kickers: Slot[] = [{ pos: ['K'], tag: 'K', x: bx, z: Z(5), unit: 'O' }]
    const cov: Pos[][] = [['CB'], ['S'], ['LB'], ['CB'], ['S'], ['LB'], ['CB'], ['LB'], ['S'], ['CB']]
    for (let i = 0; i < 10; i++) {
      const x = 4 + (i < 5 ? i : i + 1) * ((FIELD.WIDTH - 8) / 10)
      kickers.push({ pos: [...cov[i], 'LB', 'S', 'CB'], tag: 'COV' + i, x, z: onside ? Z(1) : losZ + dir * 25, backup: true })
    }
    fill(s, kicking, 'D', kickers, dir)
    const setupZ = losZ + dir * (onside ? 11 : 31) // receiving 34
    const blockers: Slot[] = []
    const bpos: Pos[][] = [['G'], ['T'], ['TE'], ['C'], ['FB'], ['TE'], ['G'], ['T'], ['WR']]
    for (let i = 0; i < 9; i++) blockers.push({ pos: [...bpos[i], 'TE', 'WR', 'FB'], tag: 'BLK' + i, x: 6 + i * ((FIELD.WIDTH - 12) / 8), z: setupZ + dir * (i % 2) * 2.5, backup: true })
    const deep = losZ + dir * (100 - yl - 6) // receiving 6
    // The returners go in first (D99: the team's real kick returners, who may be blockers' positions).
    const rets: Slot[] = [
      { pos: ['RB'], tag: 'RET', x: FIELD.CENTER_X - 5, z: onside ? setupZ + dir * 12 : deep, want: kr.slice(0, 1) },
      { pos: ['RB', 'WR'], tag: 'RET2', x: FIELD.CENTER_X + 5, z: onside ? setupZ + dir * 12 : deep, want: kr.slice(1), backup: true },
    ]
    fill(s, recv, 'O', [...rets, ...blockers], (-dir) as 1 | -1)
  }

  const b = s.ball
  b.state = 'dead'
  b.carrier = -1
  b.x = bx
  b.y = kind === 'kickoff' || kind === 'onside' ? 0.2 : 0.12
  b.z = losZ
  b.vx = b.vy = b.vz = 0
  b.forwardPass = false
  b.batted = false
  b.thrower = -1
  b.touchedBy = -1
  b.intended = -1
  b.tips = 0
  s.play = {
    call: { offense: 'izSingle', defense: 'cover3', mirror: 1 }, losZ, dir, snapT: -1, progressZ: losZ, passThrown: false, result: '',
    yards: 0, isRun: false, isScreen: false, receivers: [], carrier: -1, handedOff: false, sackT: 0, endZ: losZ, endX: bx, reason: '',
    throwT: -1, catcher: -1, firstDown: false, turnover: false, tacklers: 0, lastHitT: -9, scramble: false, noise: 0,
    special: kind, blockTeam: kicking, kickT: -1, kickOutcome: '', fairCatch: false, flags: [],
  }
  for (const p of s.players) if (p.onField) p.ai.role = 'special'
  // Each team's first human plays whoever is in his spot (D99); the rest watch.
  for (const team of [kicking, recv]) {
    const h = s.humans.filter((q) => q.team === team).sort((a, b) => a.seat - b.seat)[0]
    const tag = team === recv ? hRecv : hKick
    const p = h && tag ? s.players.find((q) => q.onField && q.team === team && q.ai.tag === tag) : undefined
    if (h && p) setControl(s, h, p.id)
  }
  syncHumanIds(s)
  for (const me of s.players) if (me.human && me.onField) me.ai.label = kind === 'onside' ? (me.team === recv ? 'Hands team: the onside kick is coming, get on the ball' : 'Onside kick: go get the ball once it has gone 10 yards') : me.ai.tag === 'RET' ? 'Returner: catch it and go (Enter = fair catch on a punt)' : me.ai.tag.startsWith('GUN') ? 'Gunner: get down the field and make the tackle' : (kind === 'kickoff' ? 'Hold until the ball lands or is caught, then ' : '') + (kind === 'kickoff' ? 'cover your lane and make the tackle' : 'Cover the kick: stay in your lane, make the tackle')
}

// ── The kick play, tick by tick ────────────────────────────────────────────────────────────────────

const tagOf = (s: GameState, tag: string, team: TeamId) => s.players.find((p) => p.onField && p.team === team && p.ai.tag === tag)

export function snapKick(s: GameState): void {
  const play = s.play!
  play.snapT = s.time
  const b = s.ball
  if (play.special === 'kickoff' || play.special === 'onside') return
  b.state = 'snap'
  emit(s, 'snap')
}

function receivingTeam(s: GameState): TeamId {
  return (1 - s.sit.possession) as TeamId
}

/** Launch the kick from player k. */
function kick(s: GameState, k: Player): void {
  const play = s.play!
  const b = s.ball
  const rng = s.rng
  const dir = play.dir
  const pw = clamp(k.r.kickPower, 0, 99) / 99
  const acc = clamp(k.r.kickAccuracy, 0, 99) / 99
  const from = { x: b.x, y: play.special === 'punt' ? 1.0 : 0.25, z: b.z }
  let target: { x: number; y: number; z: number }
  let T: number
  const yl = relYard(from.z, dir)
  if (play.special === 'punt') {
    // Gross distance is measured from the line of scrimmage, like the NFL's (≈ 45–48 yd average), not
    // from the punter 15 yd behind it.
    const room = 100 - relYard(play.losZ, dir)
    let dist = 36 + pw * 12 + gauss(rng) * 4.5
    // Near midfield the punter aims to pin them inside the 10 instead of booming a touchback.
    if (dist > room - 6) dist = room - 8 + gauss(rng) * 4
    target = { x: clamp(from.x + gauss(rng) * 5, 6, FIELD.WIDTH - 6), y: 0, z: play.losZ + dir * dist }
    T = 3.7 + pw * 0.9 + gauss(rng) * 0.25
  } else if (play.special === 'fg' || play.special === 'xp') {
    const endLine = dir === 1 ? FIELD.LENGTH : 0
    const dist = Math.abs(endLine - from.z)
    // Aim between the uprights; error grows with distance, shrinks with accuracy.
    // Tuned to NFL make rates: ~94% extra points, ~80% from 40–49, ~65% from 50+ (NUMBERS.md).
    const sd = (0.03 + (1 - acc) * 0.1) * (1 + Math.max(0, dist - 30) / 60)
    const aimX = FIELD.CENTER_X + Math.tan(gauss(rng) * sd) * dist
    target = { x: aimX, y: 6.5, z: endLine }
    T = dist / (21 + pw * 4)
  } else if (play.special === 'onside') {
    // A hop kick (D115): driven into the turf a few yards out so it pops up high and comes down past
    // the 10, where both teams fight for it. Off to one side, away from the middle of the hands team.
    target = { x: from.x + (chance(rng, 0.5) ? 1 : -1) * range(rng, 2, 6), y: 0, z: from.z + dir * range(rng, ONSIDE.hitMin, ONSIDE.hitMax) }
    T = 0.3
    play.hops = 0
  } else {
    // Kickoff (D51, the user's numbers): 20% into the end zone, 1% outside the landing zone (short of
    // the 20 or out of bounds), and of the rest most between the goal line and the 10 rather than
    // the 10 and the 20. A big leg shifts a few more into the end zone.
    const toGoal = 100 - yl
    const K = KICKOFF_LANDING
    const ez = clamp(K.endZone + (pw - 0.8) * K.legShift, 0.05, 0.5)
    const r = range(rng, 0, 1)
    let recvYl: number // the receiving team's yard line where it lands (negative = in the end zone)
    let x = FIELD.CENTER_X + gauss(rng) * 7
    if (r < ez) recvYl = -range(rng, 0.5, 8)
    else if (r < ez + K.outside) {
      // A miss: short of the landing zone, or hooked out of bounds.
      if (chance(rng, 0.5)) recvYl = range(rng, 21.5, 27)
      else {
        recvYl = range(rng, 3, 15)
        x = chance(rng, 0.5) ? -2 : FIELD.WIDTH + 2
      }
    } else if (range(rng, 0, 1) < K.inside10 / (1 - K.endZone - K.outside)) recvYl = range(rng, 0.5, 10)
    else recvYl = range(rng, 10, 19.5)
    target = { x, y: 0, z: from.z + dir * (toGoal - recvYl) }
    T = 3.8 + gauss(rng) * 0.25
  }
  let v = solveLaunch(from.x, from.y, from.z, target.x, target.y, target.z, T)
  // A leg has a limit: a long field goal beyond range falls short.
  const vmax = 27 + pw * 7
  const sp = Math.hypot(v.vx, v.vy, v.vz)
  if (sp > vmax) v = { vx: (v.vx * vmax) / sp, vy: (v.vy * vmax) / sp, vz: (v.vz * vmax) / sp }
  b.state = 'air'
  b.carrier = -1
  b.x = from.x
  b.y = from.y
  b.z = from.z
  b.vx = v.vx
  b.vy = v.vy
  b.vz = v.vz
  b.airT = 0
  b.thrower = k.id
  b.forwardPass = false
  b.touchedBy = -1
  b.tips = 0
  b.wobble = play.special === 'punt' ? 0.3 : 0
  play.kickT = s.time - play.snapT
  emit(s, 'kick', k.id, -1, play.special)
  // Blocked? A rusher at the kick point gets a hand on it.
  if (play.special !== 'kickoff' && play.special !== 'onside') {
    for (const d of s.players) {
      if (!d.onField || d.team === k.team || d.engaged >= 0 || d.downT > 0) continue
      const dd = hypot2(d.x - (b.x + dir * 1.2 * 0), d.z - (b.z + dir * 1.0))
      if (dd < 1.15 && chance(rng, 0.55)) {
        b.vx *= 0.15
        b.vz = dir * range(rng, -3, 4)
        b.vy = range(rng, 2, 5)
        b.batted = true
        emit(s, 'message', d.id, -1, 'BLOCKED!')
        play.kickOutcome = 'blocked'
        break
      }
    }
  }
  // After the kick the receiving team blocks for the return.
  if (play.special !== 'fg' && play.special !== 'xp') {
    for (const p of s.players) if (p.engaged >= 0 && p.team === k.team) release(s, p)
    play.blockTeam = receivingTeam(s)
  }
}

/** The onside hop kick (D115): where it first hits the turf (yd past the ball), the pop it takes, and
 *  the chance a man trying to scoop the bouncing ball muffs it (less with good hands). */
export const ONSIDE = { hitMin: 3, hitMax: 4.5, popMin: 7.5, popMax: 10, carryMin: 4, carryMax: 5.5, muff: 0.15, muffFast: 2.5 }

/**
 * The dynamic kickoff's rule: nobody but the kicker and the returners may move until the ball hits the
 * ground or a player (a catch included). The human obeys it too (D60).
 */
export function kickoffHold(s: GameState): boolean {
  const play = s.play
  if (!play) return false
  const sp = play.special
  if (sp !== 'kickoff' && sp !== 'onside') return false
  const b = s.ball
  const kicked = play.kickT >= 0
  // The onside alignment (D115): everyone goes at the kick.
  if (sp === 'onside') return !kicked
  const landed = b.state === 'loose' || (kicked && b.state === 'dead')
  return !landed && b.touchedBy < 0 && !carrierOf(s)
}

/** Kick-play brains. */
function brain(s: GameState, p: Player, dt: number): void {
  const play = s.play!
  const b = s.ball
  const t = s.time - play.snapT
  const dir = play.dir
  const kicking = p.team === s.sit.possession
  const c = carrierOf(s)
  p.catchIntent = 'none'
  p.handsUp = false
  p.tracking = false
  const sp = play.special
  const kicked = play.kickT >= 0
  // The hold and the kick (D60): the holder stays down on one knee with the ball on the spot (he used to
  // take off with it like a ball carrier), and the kicker steps into it, timed to the kick.
  if ((sp === 'fg' || sp === 'xp') && (p.ai.tag === 'HOLD' || p.ai.tag === 'K')) {
    if (p.ai.tag === 'HOLD' && (!kicked || c !== p)) return stand(p)
    if (p.ai.tag === 'K') {
      const spotZ = play.losZ - dir * HOLD_DEPTH
      if (kicked) return t - play.kickT < 0.5 ? steerTo(p, b.x - 0.3, spotZ + dir * 1.6, false, 3) : stand(p)
      const left = FG_KICK_T - t
      if (left > FG_APPROACH) return stand(p)
      // Plant beside the ball (left foot), kicking foot through it, arriving as the ball is kicked.
      const px = s.sit.ballX - 0.3
      const pz = spotZ - dir * 0.25
      const d = hypot2(px - p.x, pz - p.z)
      const v = Math.min(7, (1.35 * d) / Math.max(0.05, left))
      p.ai.dvx = d > 0.05 ? ((px - p.x) / d) * v : 0
      p.ai.dvz = d > 0.05 ? ((pz - p.z) / d) * v : 0
      p.ai.sprint = false
      return
    }
  }
  // The punter: catch, a step and a half forward, then the kick (no running with it before the kick).
  if (sp === 'punt' && p.ai.tag === 'P' && !kicked && c === p) return steerTo(p, p.x, play.losZ - dir * (PUNT_SNAP_DEPTH - 1.5), false, 2)
  if (c === p) {
    // A returner with the ball. In his own end zone on a kick he can't return: down it.
    return thinkCarrier(s, p, dt, s.rng, null)
  }
  // Kickoffs: nobody but the kicker and the returners moves until the ball lands or is touched.
  if (kickoffHold(s)) {
    if (p.ai.tag === 'K' && !kicked) return steerTo(p, b.x, b.z - dir * 0.4, true, 1)
    if (!p.ai.tag.startsWith('RET') || sp === 'onside') return stand(p)
  }
  if (c) {
    // A return is on: the carrier's team blocks, the other team tackles.
    if (c.team === p.team) return blockForReturn(s, p, c)
    return pursue(s, p, c)
  }
  if (kicking) {
    if (!kicked) {
      if (p.ai.tag.startsWith('GUN')) return steerTo(p, p.x, p.z + dir * 30, true)
      return stand(p) // protect: engagements happen when rushers arrive
    }
    if (sp === 'fg' || sp === 'xp') return stand(p)
    // Cover: run to where it comes down, keeping your lane, and down a rolling punt.
    const arr = b.state === 'air' ? predictArrival(b, 0.3) : { x: b.x, z: b.z, t: 0 }
    if (!arr) return stand(p)
    const lane = clamp((p.x - b.x) * 0.25, -6, 6)
    const near = hypot2(arr.x - p.x, arr.z - p.z)
    const gx = arr.x + lane * clamp(near / 25, 0, 1)
    // Stop short of a returner who is about to catch it (don't interfere with the catch).
    if (sp === 'onside') {
      // Onside (D115): go and get it. Past 10 yards it's anyone's ball, in the air or on the ground.
      if (b.state === 'air' && (play.hops ?? 0) >= 1 && (arr.z - play.losZ) * dir >= 10) {
        p.catchIntent = 'catch'
        p.handsUp = arr.t < 0.6
      }
      return steerTo(p, arr.x, arr.z, true, 4)
    }
    const ret = s.players.find((q) => q.onField && q.team !== p.team && q.ai.tag === 'RET')
    const stopShort = b.state === 'air' && ret && hypot2(ret.x - arr.x, ret.z - arr.z) < 2.5 ? 2.0 : 0
    return steerTo(p, gx - Math.sign(gx - p.x) * 0, arr.z - dir * stopShort, true, 4)
  }
  // Receiving team.
  if (sp === 'fg' || sp === 'xp') {
    if (p.ai.tag.startsWith('R')) {
      // Rush the kick point.
      return steerTo(p, b.x + (p.x - b.x) * 0.2, play.losZ - dir * (HOLD_DEPTH - 0.5), true, 1)
    }
    return stand(p)
  }
  if (sp === 'onside' && kicked) {
    // The hands team (D115): the two nearest go for the ball; the others block whoever is coming.
    const fielders = onsideFielders(s)
    if (fielders.includes(p)) {
      if (b.state === 'loose') return steerTo(p, b.x, b.z, true, 8)
      const arr = b.state === 'air' ? predictArrival(b, CATCH_HEIGHT) : null
      if (!arr) return stand(p)
      p.tracking = true
      p.catchIntent = 'catch'
      p.handsUp = arr.t < 0.6
      return steerTo(p, arr.x, arr.z, true, 4)
    }
    return blockForReturn(s, p, fielders[0] ?? p)
  }
  if (p.ai.tag === 'RET' || (p.ai.tag === 'RET2' && returnerFor(s) === p)) return returner(s, p)
  if (!kicked && sp === 'punt') {
    if (p.ai.tag === 'R2' || p.ai.tag === 'R3') return steerTo(p, b.x, play.losZ - dir * 12, true, 1) // two come after the punter
    if (p.ai.tag.startsWith('JAM')) {
      // Mirror the gunner, staying in front of him.
      const g = tagOf(s, p.ai.tag === 'JAM_L' ? 'GUN_L' : 'GUN_R', s.sit.possession)
      if (g) return steerTo(p, g.x, g.z + dir * 1.4, true, 1)
    }
    if (t > 0.5) {
      // Peel back to form the return.
      const r = tagOf(s, 'RET', p.team)
      if (r) return steerTo(p, (p.x + r.x) / 2, play.losZ + dir * 18, true)
    }
    return stand(p)
  }
  // The ball is kicked: set up blocks for the returner.
  const r = returnerFor(s)
  if (r && kicked) return blockForReturn(s, p, r)
  return stand(p)
}

/** Onside (D115): the two receiving players nearest where the ball will be. */
function onsideFielders(s: GameState): Player[] {
  const b = s.ball
  const arr = b.state === 'air' ? predictArrival(b, CATCH_HEIGHT) ?? b : b
  const team = receivingTeam(s)
  return s.players
    .filter((q) => q.onField && q.team === team && !q.human && q.downT <= 0)
    .sort((a, c) => hypot2(a.x - arr.x, a.z - arr.z) - hypot2(c.x - arr.x, c.z - arr.z))
    .slice(0, 2)
}

/** The receiving player going for the ball: the deep returner, or whoever is nearest a loose ball. */
function returnerFor(s: GameState): Player | null {
  const b = s.ball
  const team = receivingTeam(s)
  const rets = s.players.filter((p) => p.onField && p.team === team && p.ai.tag.startsWith('RET'))
  if (!rets.length) return null
  const arr = b.state === 'air' ? predictArrival(b, CATCH_HEIGHT) : { x: b.x, z: b.z, t: 0 }
  if (!arr) return rets[0]
  // A human returner is THE return man: the other deep man leaves it to him unless he's well away.
  // But a loose ball he isn't going after (standing still) is anyone's: never leave it lying there.
  const h = rets.find((q) => q.human)
  const idle = h && b.state === 'loose' && hypot2(h.vx, h.vz) < 0.8
  if (h && !idle && hypot2(h.x - arr.x, h.z - arr.z) < 9) return h
  if (idle) {
    const ai = rets.filter((q) => !q.human)
    if (ai.length) return ai.reduce((a, q) => (hypot2(q.x - arr.x, q.z - arr.z) < hypot2(a.x - arr.x, a.z - arr.z) ? q : a))
  }
  return rets.reduce((a, q) => (hypot2(q.x - arr.x, q.z - arr.z) < hypot2(a.x - arr.x, a.z - arr.z) ? q : a))
}

function returner(s: GameState, p: Player): void {
  const play = s.play!
  const b = s.ball
  const dir = play.dir
  if (b.state === 'loose') {
    // Pick it up (kickoff), or leave a bouncing punt alone unless it was muffed.
    if (play.special === 'punt' && b.touchedBy < 0) return steerTo(p, b.x + 3, b.z + dir * 3, false)
    // Scoop it at a run (D109: the gain was 0.5, so he crept up on a ball at the goal line at 1 yd/s
    // while the coverage arrived).
    return steerTo(p, b.x, b.z, true, 8)
  }
  if (b.state !== 'air') return stand(p)
  const arr = predictArrival(b, CATCH_HEIGHT)
  if (!arr) return stand(p)
  p.tracking = true
  p.lookYaw = Math.atan2(b.x - p.x, b.z - p.z)
  const ownYl = relYard(arr.z, (-dir) as 1 | -1) // receiving team's yard line of the landing spot
  if (play.special === 'punt') {
    // Inside the 10, let it go (hoping for a touchback); keep clear.
    if (ownYl < 9) {
      return steerTo(p, arr.x + 4, arr.z + dir * 4, true)
    }
    // Fair catch if the coverage will be on me as it arrives.
    if (!play.fairCatch && arr.t < 1.1) {
      let threat = Infinity
      for (const q of s.players) {
        if (!q.onField || q.team === p.team || q.downT > 0) continue
        threat = Math.min(threat, hypot2(q.x - arr.x, q.z - arr.z) - topSpeed(q.r.speed) * arr.t)
      }
      if (threat < RETURN_BLOCK.fairCatchRoom) {
        play.fairCatch = true
        emit(s, 'message', p.id, -1, 'Fair catch signal')
      }
    }
  }
  p.catchIntent = 'catch'
  p.handsUp = arr.t < 0.6
  // A kick returner (D109) catches it on the move: he sets up a few yards behind the spot, then comes
  // forward through the catch so he's already running when it's in his hands. Standing under it means
  // a standing start with the coverage on its way. A punt returner just gets under it (a punt's flight
  // is too fickle to time a run-up, and a fair catch must be made where it comes down).
  const rdir = -dir
  if (play.special === 'kickoff' && !play.fairCatch) {
    const runUp = 3
    const sp = Math.max(4, topSpeed(p.r.speed) * 0.55)
    if (arr.t > runUp / sp + 0.35) return steerTo(p, arr.x, arr.z - rdir * runUp, true, 1)
    // Come forward to arrive at the spot as the ball does, aiming a little past it.
    p.ai.dvx = clamp((arr.x - p.x) / Math.max(0.15, arr.t), -sp, sp)
    p.ai.dvz = rdir * sp
    p.ai.sprint = true
    return
  }
  steerTo(p, arr.x, arr.z, true, 1)
}

/**
 * Return blocking: pick the most dangerous tackler nobody has, and go AT him, meeting him a yard or two
 * on the returner's side of where he is (the blocker stays between them by attacking, not by running
 * back to the returner). A tackler who's already past him is someone else's problem unless there's
 * nobody else. The blocker faces his man (see stepKickLive).
 */
export const RETURN_BLOCK = { meet: 0.06, meetMin: 0.5, meetMax: 1.2, pastPenalty: 10, faceWithin: 14, wall: 10, backpedalMax: 4.5, fairCatchRoom: 7 }
/**
 * Lane assignments for a return (D109): the coverage men nearest the returner, one per blocker, matched
 * left to right with the blockers (the outside blocker takes the outside man, and so on), the way a
 * return unit is taught. The men left over (the kicker, a backside cover man) are the returner's to
 * beat. Made once, when the ball is kicked; a blocker keeps his man unless he's beaten or taken.
 */
function assignReturnBlocks(s: GameState, team: TeamId, r: Player): void {
  const blockers = s.players.filter((q) => q.onField && q.team === team && q.id !== r.id && !q.human && !q.ai.tag.startsWith('RET'))
  const cover = s.players
    .filter((q) => q.onField && q.team !== team && q.downT <= 0)
    .sort((a, b) => hypot2(a.x - r.x, a.z - r.z) - hypot2(b.x - r.x, b.z - r.z))
    .slice(0, blockers.length)
  blockers.sort((a, b) => a.x - b.x)
  cover.sort((a, b) => a.x - b.x)
  // Fewer men than blockers (rare): the extra blockers double the middle.
  for (let i = 0; i < blockers.length; i++) {
    const j = cover.length < blockers.length ? Math.round((i * (cover.length - 1)) / Math.max(1, blockers.length - 1)) : i
    blockers[i].ai.target = cover[j] ? cover[j].id : -1
  }
}

/** Is this blocker's man still his to block? */
function stillMine(s: GameState, p: Player, r: Player): Player | null {
  const m = p.ai.target >= 0 ? s.players[p.ai.target] : null
  if (!m || !m.onField || m.team === p.team || m.downT > 0) return null
  if (m.engaged >= 0 && m.engaged !== p.id) return null // a teammate has him
  // He's behind the returner now (beaten): nothing to block.
  const rdir = r.team === s.sit.possession ? s.play!.dir : -s.play!.dir
  if ((r.z - m.z) * rdir > 2) return null
  return m
}

export const PUNT_MEET = { meet: 0.12, meetMin: 0.7, meetMax: 1.8 }
function blockForReturn(s: GameState, p: Player, r: Player): void {
  if (p.engaged >= 0) return
  const play = s.play!
  if (!play.retAssigned && play.kickT >= 0) {
    play.retAssigned = true
    assignReturnBlocks(s, p.team, r)
  }
  const kept = stillMine(s, p, r)
  if (kept) return blockMan(s, p, r, kept)
  let best: Player | null = null
  let bestD = Infinity
  const taken = new Set<number>()
  for (const q of s.players) if (q.onField && q.team === p.team && q.id !== p.id && q.ai.target >= 0) taken.add(q.ai.target)
  const myR = hypot2(p.x - r.x, p.z - r.z)
  for (const d of s.players) {
    if (!d.onField || d.team === p.team || d.downT > 0 || d.engaged >= 0) continue
    const dr = hypot2(d.x - r.x, d.z - r.z)
    const past = dr < myR - 2 ? RETURN_BLOCK.pastPenalty : 0
    const dd = hypot2(d.x - p.x, d.z - p.z) * 0.6 + dr * 0.4 + (taken.has(d.id) ? 6 : 0) + past
    if (dd < bestD) {
      bestD = dd
      best = d
    }
  }
  if (!best) {
    p.ai.target = -1
    return steerTo(p, r.x, r.z + s.play!.dir * -5, true)
  }
  p.ai.target = best.id
  blockMan(s, p, r, best)
}

function blockMan(s: GameState, p: Player, r: Player, best: Player): void {
  const ex = r.x - best.x
  const ez = r.z - best.z
  const e = hypot2(ex, ez) || 1
  if (carrierOf(s) !== r) {
    // The ball isn't caught yet (a punt in the air): run with the coverage and set up the wall between
    // him and the catch, no more than ~10 yd in front of it. (Engaging far downfield is how you get a
    // block in the back, and it leaves the returner nobody in front of him.)
    const k = Math.max(0.5, Math.min(e - 0.9, e * 0.5, RETURN_BLOCK.wall)) / e
    return steerTo(p, r.x - ex * k, r.z - ez * k, true, 3)
  }
  // The return is on: go and hit him, where he's going to be (lead him by the time it takes to get
  // there, D109: aiming where he is now leaves the blocker trailing a man who's flowing to the ball).
  // Punt return blockers have less time to set up than kickoff blockers (the gunners are on them as the
  // ball comes down), so they meet their men a little further back (PUNT_MEET).
  const mt = s.play!.special === 'punt' ? PUNT_MEET : RETURN_BLOCK
  const m = clamp(e * mt.meet, mt.meetMin, mt.meetMax) / e
  const gap = hypot2(best.x - p.x, best.z - p.z)
  const lead = clamp(gap / Math.max(4, topSpeed(p.r.speed)), 0, 0.7)
  steerTo(p, best.x + best.vx * lead + ex * m, best.z + best.vz * lead + ez * m, true, 3)
}

/** A receiving-team player blocking for a return (has a man, isn't the returner or carrier). */
function returnBlocker(s: GameState, p: Player): boolean {
  const play = s.play!
  if (p.team === s.sit.possession || play.kickT < 0 || p.ai.target < 0) return false
  if (play.special === 'fg' || play.special === 'xp') return false
  if (carrierOf(s) === p || p.ai.tag === 'RET' || p.ai.tag === 'RET2') return false
  const m = s.players[p.ai.target]
  return !!m && m.onField && m.team !== p.team
}

/** The ball during a kick play. */
function updateKickBall(s: GameState, dt: number): void {
  const play = s.play!
  const b = s.ball
  const dir = play.dir
  const t = s.time - play.snapT
  const sp = play.special
  const kicking = s.sit.possession
  if (b.state === 'snap') {
    const catcher = tagOf(s, sp === 'punt' ? 'P' : 'HOLD', kicking)
    const T = sp === 'punt' ? 0.75 : 0.4
    const u = t / T
    if (!catcher || u >= 1) {
      b.state = 'held'
      b.carrier = catcher ? catcher.id : -1
      if (sp === 'fg' || sp === 'xp') {
        // The hold: ball on the ground at the spot.
        b.x = catcher ? catcher.x : b.x
        b.z = play.losZ - dir * HOLD_DEPTH
        b.y = 0.25
      }
      return
    }
    const sx = s.sit.ballX
    b.x = sx + ((catcher.x) - sx) * u
    b.z = play.losZ + (catcher.z - play.losZ) * u
    b.y = 0.3 + 0.7 * u + Math.sin(u * Math.PI) * 0.6
    return
  }
  if (b.state === 'held') {
    const c = s.players[b.carrier]
    if (!c) return
    const holding = c.ai.tag === 'HOLD' || c.ai.tag === 'P'
    if (holding && play.kickT < 0) {
      if (c.ai.tag === 'P') carryBall(s, c)
      const kt = sp === 'punt' ? PUNT_KICK_T : FG_KICK_T
      if (t >= kt) {
        const k = sp === 'punt' ? c : tagOf(s, 'K', kicking)
        if (k) kick(s, k)
      }
      return
    }
    carryBall(s, c)
    // Caught in his own end zone: take the knee (touchback). A computer returner takes it whenever he
    // catches it in there (D109: the touchback puts it at the 35, better than an average return from the
    // goal line); a human decides for himself unless he's well back in it.
    const kneelAt = c.human ? -2.5 : -0.3
    if (c.team !== kicking && relYard(c.z, (-dir) as 1 | -1) <= kneelAt && hypot2(c.vx, c.vz) < 9 && c.ai.flag !== 9) {
      c.ai.flag = 9
      return endKick(s, 'touchback', 'Touchback')
    }
    return
  }
  if (sp === 'kickoff' || sp === 'onside') {
    if (b.state === 'dead' && play.kickT < 0 && t >= KICKOFF_KICK_T) {
      const k = tagOf(s, 'K', kicking)
      if (k) kick(s, k)
      return
    }
  }
  if (b.state === 'air') {
    const p0 = { x: b.x, y: b.y, z: b.z }
    flyBall(b, dt)
    if (sp === 'fg' || sp === 'xp') {
      const endLine = dir === 1 ? FIELD.LENGTH : 0
      if ((p0.z - endLine) * dir < 0 && (b.z - endLine) * dir >= 0) {
        const u = (endLine - p0.z) / (b.z - p0.z)
        const x = p0.x + (b.x - p0.x) * u
        const y = p0.y + (b.y - p0.y) * u
        const good = !b.batted && Math.abs(x - FIELD.CENTER_X) <= UPRIGHT_HALF && y >= CROSSBAR
        return endKick(s, good ? 'good' : 'noGood', good ? 'good' : Math.abs(x - FIELD.CENTER_X) > UPRIGHT_HALF ? `wide ${x - FIELD.CENTER_X > 0 === (dir === 1) ? 'right' : 'left'}` : 'short')
      }
      if (b.y <= 0.1) return endKick(s, play.kickOutcome === 'blocked' ? 'blocked' : 'noGood', play.kickOutcome === 'blocked' ? 'blocked' : 'short')
      return
    }
    // Catch?
    const onField = s.players.filter((p) => p.onField)
    const cands = onField.filter((p) => p.catchIntent === 'catch')
    // On a phone the punt returner's hands reach further (D102): judging a punt's flight on a small
    // screen with a thumbstick is much harder than with a mouse and keys.
    const c = findContact(b, p0, cands, sp === 'punt' ? (p) => (p.human && p.touchHands ? PUNT_TOUCH_REACH : 0) : undefined)
    if (c) {
      const out = resolveContact(b, c, onField, s.rng)
      if (out === 'caught' && sp === 'onside' && c.p.team === kicking) {
        b.state = 'held'
        b.carrier = c.p.id
        return endKick(s, 'kickingRecovers', `Caught by ${nameTag(c.p)}!`)
      }
      if (out === 'caught') {
        b.state = 'held'
        b.carrier = c.p.id
        play.carrier = c.p.id
        emit(s, 'catch', c.p.id)
        if (play.fairCatch) return endKick(s, 'fairCatch', `Fair catch by ${nameTag(c.p)}`)
        // The coverage may now hit him; the clock of the return starts.
        return
      }
      emit(s, 'deflect', c.p.id, -1, 'muffed')
    }
    // Lands.
    if (b.y <= 0.12) {
      b.y = 0.12
      const out = b.x < 0 || b.x > FIELD.WIDTH
      if (out) return endKick(s, 'outOfBounds', 'Out of bounds')
      const recvYl = relYard(b.z, (-dir) as 1 | -1)
      if ((sp === 'kickoff') && recvYl <= 0 && b.touchedBy < 0) return endKick(s, 'touchback', 'Touchback')
      if (sp === 'punt' && recvYl <= 0) return endKick(s, 'touchback', 'Touchback')
      if (sp === 'kickoff' && recvYl > 20 && b.touchedBy < 0) return endKick(s, 'short', 'Kick short of the landing zone')
      if (play.kickOutcome === 'blocked') return endKick(s, 'blocked', 'Blocked punt')
      if (sp === 'onside' && (play.hops ?? 0) === 0) {
        // The hop: it kicks up off the turf, high and end over end.
        play.hops = 1
        b.vy = range(s.rng, ONSIDE.popMin, ONSIDE.popMax)
        b.vz = dir * range(s.rng, ONSIDE.carryMin, ONSIDE.carryMax)
        b.vx = b.vx * 0.3 + gauss(s.rng) * 1.2
        emit(s, 'bounce', -1, -1)
        return
      }
      if (sp === 'onside') play.hops = (play.hops ?? 0) + 1
      // Bounce and roll.
      b.state = 'loose'
      b.vy = 0
      b.vx = b.vx * 0.4 + gauss(s.rng) * (sp === 'onside' ? 2.2 : 1.2)
      b.vz = b.vz * (sp === 'punt' ? 0.45 : sp === 'onside' ? 0.5 : 0.35)
      emit(s, 'bounce', -1, -1)
    }
    return
  }
  if (b.state === 'loose') {
    // Roll to a stop.
    const v = hypot2(b.vx, b.vz)
    const nv = Math.max(0, v - 7 * dt)
    if (v > 0) {
      b.vx *= nv / v
      b.vz *= nv / v
    }
    b.x += b.vx * dt
    b.z += b.vz * dt
    b.y = 0.12
    if (b.x < 0 || b.x > FIELD.WIDTH) return endKick(s, 'outOfBounds', 'Out of bounds')
    const recvYl = relYard(b.z, (-dir) as 1 | -1)
    if (recvYl <= 0 && sp === 'punt') return endKick(s, 'touchback', 'Touchback')
    // Who gets it?
    const muffed = b.touchedBy >= 0 && s.players[b.touchedBy].team !== kicking
    const tenYards = (b.z - play.losZ) * dir >= 10
    const scoopOk = sp !== 'onside' || s.time - (play.muffT ?? -9) > 0.35
    for (const p of s.players) {
      if (!scoopOk || !p.onField || p.downT > 0 || hypot2(p.x - b.x, p.z - b.z) > 0.9) continue
      if (sp === 'onside' && (p.team !== kicking || tenYards) && v > ONSIDE.muffFast && chance(s.rng, ONSIDE.muff * (1.25 - p.r.catching / 100))) {
        // A bouncing onside kick is hard to field: it squirts away and it's anyone's ball.
        play.muffT = s.time
        b.touchedBy = p.id
        b.vx = gauss(s.rng) * 3
        b.vz = b.vz * 0.5 + gauss(s.rng) * 2.5
        emit(s, 'deflect', p.id, -1, 'muffed')
        return
      }
      if (p.team === kicking) {
        if (sp === 'punt' && !muffed) return endKick(s, 'downed', `Downed by ${nameTag(p)}`)
        if ((sp === 'punt' && muffed) || (sp === 'onside' && tenYards)) return endKick(s, 'kickingRecovers', `Recovered by ${nameTag(p)}!`)
        continue
      }
      if (sp === 'punt' && !muffed) continue
      // The receiving team picks it up and can return it.
      if (sp === 'kickoff' && recvYl <= 0) return endKick(s, 'touchback', 'Downed in the end zone')
      b.state = 'held'
      b.carrier = p.id
      play.carrier = p.id
      emit(s, 'catch', p.id)
      return
    }
    if (nv <= 0.05 && sp === 'punt') return endKick(s, 'downed', 'Downed')
  }
}

function endKick(s: GameState, outcome: NonNullable<GameState['play']>['kickOutcome'], reason: string): void {
  const play = s.play!
  if (play.result) return
  play.kickOutcome = outcome
  endPlay(s, 'kick', s.ball.z, clamp(s.ball.x, 0, FIELD.WIDTH), reason)
}

export function stepKickLive(s: GameState, inputs: Inputs, dt: number): void {
  const play = s.play!
  for (const p of s.players) if (p.onField) tickMoves(p, dt)
  for (const p of s.players) {
    if (!p.onField || p.downT > 0) continue
    if (p.human) {
      const inp = inputs[p.id] ?? neutralInput(p.lookYaw)
      humanKickTick(s, p, inp, dt)
      continue
    }
    brain(s, p, dt)
  }
  for (const p of s.players) {
    if (!p.onField || p.engaged >= 0 || p.downT > 0 || p.human) continue
    locomote(p, p.ai.dvx, p.ai.dvz, p.ai.sprint, dt)
    p.sprinting = p.ai.sprint
    // A return blocker squares up to his man (shuffles and backpedals rather than turning his back).
    const man = returnBlocker(s, p) ? s.players[p.ai.target] : null
    const manD = man ? hypot2(man.x - p.x, man.z - p.z) : Infinity
    if (p.tracking && s.ball.state === 'air') faceToward(p, p.lookYaw, dt)
    else if (man && manD < RETURN_BLOCK.faceWithin && (hypot2(p.vx, p.vz) < RETURN_BLOCK.backpedalMax || p.vx * (man.x - p.x) + p.vz * (man.z - p.z) > 0)) {
      // Square to him when closing or shuffling; a long run back is run facing the way he goes.
      faceToward(p, Math.atan2(man.x - p.x, man.z - p.z), dt * 1.5)
    }
    else if (hypot2(p.vx, p.vz) > 0.6) faceVelocity(p, dt)
    if (!p.tracking) p.lookYaw = p.yaw
  }
  startBlocks(s)
  updateBlocks(s, dt, s.rng, () => null)
  for (const p of s.players) {
    if (!p.onField) continue
    integrate(p, dt, true)
    tickStamina(p, dt)
  }
  separate(s)
  const c = carrierOf(s)
  if (c && c.engaged >= 0) {
    const o = s.players[c.engaged]
    if (o.team === c.team) release(s, o)
    else release(s, c)
  }
  updateKickBall(s, dt)
  if (play.result) return
  // Returns: tackles, out of bounds and touchdowns work like any other carry.
  const car = carrierOf(s)
  if (car && car.team !== s.sit.possession) {
    tackles(s, inputs, s.rng)
    if (play.result) return
    whistles(s)
  }
}

/** The human on a kick: runs with his own input; a returner's hands come up for the ball (click or auto
 *  hands), and Enter (the hike key) signals a fair catch on a punt. */
/**
 * Extra hand reach (yd) for a human catching a punt on a touch screen (D102, the user: "On mobile during
 * punts, the catch radius of punts should be larger"). Normal reach is about 0.75 yd with hands up.
 */
export const PUNT_TOUCH_REACH = 0.9

function humanKickTick(s: GameState, p: Player, input: PlayerInput, dt: number): void {
  const play = s.play!
  const b = s.ball
  p.touchHands = !!input.touch
  p.handsT = Math.max(0, p.handsT - dt)
  if (input.click && b.state === 'air') p.handsT = 0.8
  p.ai.dvx = input.moveX * 6
  p.ai.dvz = input.moveZ * 6
  const hasBall = b.state === 'held' && b.carrier === p.id
  // Click (D50): block for your returner, or dive at theirs when he's in reach. E is a plain dive.
  p.blockT = Math.max(0, p.blockT - dt)
  const c = carrierOf(s)
  let dive = input.dive
  if (input.click && b.state !== 'air' && !hasBall && c) {
    if (c.team === p.team) p.blockT = 0.45
    else if (hypot2(c.x - p.x, c.z - p.z) < 3.2) dive = true
  }
  // Kickoff: hold your spot until the ball lands or someone touches it (returners excepted).
  const hold = kickoffHold(s) && !(p.ai.tag.startsWith('RET') && play.special !== 'onside')
  if (p.engaged < 0) applyHumanMovement(p, dive === input.dive ? input : { ...input, dive }, dt, hold)
  else {
    p.lookYaw = input.lookYaw
    p.lookPitch = input.lookPitch
  }
  const receiving = p.team !== s.sit.possession
  if (receiving && b.state === 'air') {
    p.tracking = true
    const arr = predictArrival(b, CATCH_HEIGHT)
    const near = !!arr && hypot2(arr.x - p.x, arr.z - p.z) < 3.2 && arr.t < 0.9
    const on = p.handsT > 0 || input.action || (input.autoHands && near)
    p.catchIntent = on ? 'catch' : 'none'
    p.handsUp = on
    if (input.hike && play.special === 'punt' && !play.fairCatch) {
      play.fairCatch = true
      emit(s, 'message', p.id, -1, 'Fair catch signal')
    }
  } else if (receiving && b.state === 'loose') {
    // A loose kickoff: run onto it to pick it up.
    p.catchIntent = 'catch'
    p.handsUp = false
  } else {
    p.catchIntent = 'none'
    p.handsUp = false
    p.tracking = false
  }
}
