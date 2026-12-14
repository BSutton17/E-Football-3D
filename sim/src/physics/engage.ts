// Blocking engagements. A blocker who gets his body on a defender locks up with him; the pair then moves
// as one, pushed by whoever is winning (strength + technique ratings), until the defender sheds the
// block. Shedding is a random event with a rate λ that grows with the defender's edge in ratings and
// shrinks with each helper (double teams). Ported idea: E-Football-Two systems/blocking.js, but the
// pocket here moves physically rather than by a scripted timer.
import { clamp, hypot2 } from '../math'
import { random, type RngState } from '../rng'
import type { GameState, Player, TeamId } from '../types'
import { PLAY_BY_ID } from '../plays/playbook'
import { FORMATIONS } from '../plays/formations'

/**
 * Holding (tunable): the chance a beaten blocker grabs instead of letting go, which draws a flag.
 * Halved from 0.035 / 0.02 at the user's request (was ~11 flags a game, D45).
 */
export const HOLD_CHANCE = { pass: 0.0175, run: 0.01 }

/** Pass-rush strength (D95, the user: "Pass rushing in this game is too weak, the QB is able to run
 *  around too easily and there is little pressure"): shed rates (per s, for an even match) and how fast
 *  the rush walks the pocket back. Was 0.42 / 0.32 and 0.8 / 0.55. */
export const PASS_RUSH = { shedDL: 0.62, shed: 0.45, pushDL: 1.2, push: 0.8 }

/**
 * A rusher who beats his man with a bull rush or a swim (D102, the user: "over powering or swim moving a
 * OL should stun them, they shouldnt be able to reblock immediately"): the blocker is stunned this long
 * (can't block, staggers at STUN_SPEED), and nobody can pick the rusher up for `free` seconds.
 */
export const RUSH_STUN = { power: 1.6, swim: 1.3, free: 1.2 }

/**
 * The QB left the pocket (D102, the user: "if the qb drops back too far, the DE should automatically be
 * let through, same with rolling out to the left or right"): more than `past` yd deeper than the play's
 * own drop point (and never less than `deep` yd behind the line), or wider than `wide` yd from the
 * ball's spot, a tackle can't keep the end walled off any more, so he lets his defensive end go (both
 * ends on a deep drop; on a rollout the end on that side), and nobody picks him up again while the QB
 * stays out there.
 */
export const ESCAPE_RELEASE = { deep: 8.5, past: 2.5, wide: 7.5, free: 1.5 }

/**
 * Which ends the QB has let through by leaving the pocket: 0 none, 2 both (he dropped too deep), or ±1
 * the side he rolled out to (field x relative to the ball: only the end on that side; the backside end
 * is still blocked, as on a real bootleg, where the play side is the one that gets home).
 */
export function qbEscape(s: GameState): 0 | 1 | -1 | 2 {
  const play = s.play
  if (!play || play.isRun || play.special || play.passThrown || s.ball.state !== 'held') return 0
  const qb = s.players[s.ball.carrier]
  if (!qb || qb.ai.tag !== 'QB' || qb.ai.role === 'runner') return 0
  const behind = (play.losZ - qb.z) * play.dir
  if (behind < 0) return 0
  const call = PLAY_BY_ID[play.call.offense]
  const designed = call ? (FORMATIONS[call.formation]?.qbDepth ?? 5) + call.drop : 6
  if (behind > Math.max(ESCAPE_RELEASE.deep, designed + ESCAPE_RELEASE.past)) return 2
  const wide = qb.x - s.sit.ballX
  return Math.abs(wide) > ESCAPE_RELEASE.wide ? (Math.sign(wide) as 1 | -1) : 0
}

/** Is the passer outside the pocket (too deep or rolled out)? */
export function qbLeftPocket(s: GameState): boolean {
  return qbEscape(s) !== 0
}

/** Is this defender an end the QB has let through? */
function endLoose(s: GameState, esc: 0 | 1 | -1 | 2, d: Player): boolean {
  if (esc === 0 || d.pos !== 'DE') return false
  return esc === 2 || Math.sign(d.x - s.sit.ballX) === esc
}

export const ENGAGE_DIST = 1.0
/** How far a human's block click reaches (yd), to a man roughly in front of him (D50). */
export const HUMAN_BLOCK_REACH = 1.7
const SEP = 0.95

/** Can this offensive player block right now? */
/** How close to the returner (yd) the return team may block while a punt is in the air. */
export const PUNT_WALL_DIST = 14

export function canBlock(s: GameState, p: Player): boolean {
  if (!p.onField || p.downT > 0 || p.shedT > 0 || (p.stunT ?? 0) > 0 || p.engaged >= 0) return false
  if (s.ball.state === 'held' && s.ball.carrier === p.id) return false
  // A human blocks when he clicks (D50), not by walking into someone.
  if (p.human && !(p.blockT > 0)) return false
  const r = p.ai.role
  if (r === 'passPro' || r === 'runBlock' || r === 'screenBlock') return true
  // Special teams: whoever's turn it is to block (see blockingTeam) — the kicker's protection before
  // the kick, the return team after it. Not the man with the ball, and not a returner going for it.
  if (r === 'special') {
    if (p.ai.tag.startsWith('RET')) return false
    // A punt in the air: the jams end at the kick, and the return team only blocks near the returner
    // (setting up the wall), so the gunners can get down the field to make him fair catch it.
    const play = s.play
    if (play?.special === 'punt' && play.kickT >= 0 && s.ball.state === 'air' && p.team !== s.sit.possession) {
      const ret = s.players.find((q) => q.onField && q.team === p.team && q.ai.tag === 'RET')
      return !!ret && hypot2(ret.x - p.x, ret.z - p.z) < PUNT_WALL_DIST
    }
    return true
  }
  // Receivers block once a teammate has the ball past the line (or on a run).
  const c = s.ball.state === 'held' ? s.players[s.ball.carrier] : null
  return !!c && c.team === p.team && r !== 'qb' && (s.play?.isRun || s.play?.catcher === c.id || c.ai.role === 'screenTarget')
}

function canBeBlocked(d: Player): boolean {
  return d.onField && d.downT <= 0 && d.shedT <= 0 && d.engaged < 0 && d.y < 0.2
}

/**
 * Has the ball carrier already run past this defender? Then a block on him does nothing but hold him
 * (and would be a hold or a block in the back), so blockers let go and don't pick him up (user
 * request). Measured along the way the runner is going, so it works on returns too.
 */
export function runnerPast(s: GameState, team: TeamId, d: Player): boolean {
  if (s.ball.state !== 'held') return false
  const c = s.players[s.ball.carrier]
  if (!c || c.team !== team) return false
  // A passer still behind the line isn't running anywhere yet.
  if (c.ai.tag === 'QB' && c.ai.role === 'qb') return false
  const v = hypot2(c.vx, c.vz)
  if (v < 2) return false
  return ((d.x - c.x) * c.vx + (d.z - c.z) * c.vz) / v < -2.2
}

/** Which team is blocking this play: the offense, except on kick returns (the receiving team). */
export function blockingTeam(s: GameState): TeamId {
  const play = s.play
  if (play && play.special && play.special !== 'two' && play.kickT >= 0 && play.special !== 'fg' && play.special !== 'xp') {
    // The ball is away: the receiving team blocks for its returner (the user saw both teams just
    // chasing the ball carrier on kickoffs, because only the kicking team could ever block).
    return (1 - s.sit.possession) as TeamId
  }
  return play?.blockTeam ?? s.sit.possession
}

/** Start new engagements between blockers and defenders whose bodies meet. */
export function startBlocks(s: GameState): void {
  const play = s.play
  if (!play) return
  const esc = qbEscape(s)
  for (const b of s.players) {
    if (b.team !== blockingTeam(s)) continue
    if (!canBlock(s, b)) continue
    let best: Player | null = null
    let bestD = ENGAGE_DIST
    // Your assigned man first; anyone else only if he runs right into you. (A human's click reaches a
    // little further: whoever's in front of him.)
    const mine = b.ai.target >= 0 && !b.human ? s.players[b.ai.target] : null
    if (mine && mine.team !== b.team && canBeBlocked(mine) && !endLoose(s, esc, mine) && !runnerPast(s, b.team, mine) && hypot2(mine.x - b.x, mine.z - b.z) < ENGAGE_DIST) {
      b.engaged = mine.id
      mine.engaged = b.id
      b.engageT = mine.engageT = 0
      continue
    }
    bestD = b.human ? HUMAN_BLOCK_REACH : mine ? 0.75 : ENGAGE_DIST
    for (const d of s.players) {
      if (d.team === b.team || !canBeBlocked(d) || runnerPast(s, b.team, d) || endLoose(s, esc, d)) continue
      // Don't block a defender standing behind you (no blocks in the back).
      const dd = hypot2(d.x - b.x, d.z - b.z)
      if (dd >= bestD) continue
      const fx = Math.sin(b.yaw)
      const fz = Math.cos(b.yaw)
      if ((d.x - b.x) * fx + (d.z - b.z) * fz < -0.3 && b.ai.role !== 'passPro') continue
      if (b.human && (d.x - b.x) * fx + (d.z - b.z) * fz < 0.2 * dd) continue
      bestD = dd
      best = d
    }
    if (best) {
      b.engaged = best.id
      best.engaged = b.id
      b.engageT = best.engageT = 0
      b.blockT = 0
    }
  }
}

function blockSkill(b: Player, pass: boolean): number {
  return b.r.strength * 0.45 + (pass ? b.r.passBlock : b.r.runBlock) * 0.55
}

/** A linebacker or DB fighting off a block (D76): strength, quick feet, hands, and the tackler's knack
 *  for getting off blocks. */
export const FIGHT = { base: 0.4, cooldown: 0.75 }
export function fightSkill(d: Player): number {
  return d.r.strength * 0.35 + d.r.agility * 0.3 + d.r.press * 0.15 + d.r.tackling * 0.2
}

function defSkill(d: Player, pass: boolean): number {
  return d.r.strength * 0.45 + (pass ? d.r.passRush : Math.max(d.r.tackling, d.r.passRush * 0.8)) * 0.55
}

export function release(s: GameState, b: Player, shedT = 0): void {
  const d = b.engaged >= 0 ? s.players[b.engaged] : null
  b.engaged = -1
  if (d) {
    d.engaged = -1
    d.shedT = shedT
  }
}

/**
 * Move every engaged pair and roll for sheds. Each pair moves in the direction the defender wants to go
 * (his brain's desired velocity) at a speed set by who's winning, and the blocker stays square in front.
 * `humanMove` is a human defender's pass-rush move this tick (power, swim or spin), if he made one.
 */
export type HumanRush = { kind: 'power' | 'swim' | 'spin'; side: number } | null
export function updateBlocks(s: GameState, dt: number, rng: RngState, humanMove: (d: Player) => HumanRush): void {
  const play = s.play
  if (!play) return
  const pass = !play.isRun && !(s.ball.state === 'held' && s.players[s.ball.carrier]?.ai.tag !== 'QB')
  const carrier = s.ball.state === 'held' ? s.players[s.ball.carrier] : null
  const esc = qbEscape(s)
  for (const b of s.players) {
    if (b.engaged < 0 || b.team !== blockingTeam(s)) continue
    const d = s.players[b.engaged]
    if (!d || d.team === b.team) continue
    if (!d.onField || d.downT > 0 || b.downT > 0) {
      release(s, b)
      continue
    }
    // The QB is out of the pocket: the ends are let through.
    if (endLoose(s, esc, d)) {
      release(s, b, ESCAPE_RELEASE.free)
      continue
    }
    // The runner is by him: let go (no holding a man who can't make the play any more).
    if (runnerPast(s, b.team, d)) {
      release(s, b, 0.25)
      continue
    }
    b.engageT += dt
    d.engageT = b.engageT
    // Helpers: other blockers on him (double team).
    let help = 0
    for (const h of s.players) {
      if (h === b || !h.onField || h.team !== b.team || h.engaged >= 0 || h.downT > 0) continue
      if ((h.ai.role === 'passPro' || h.ai.role === 'runBlock') && h.ai.target === d.id && hypot2(h.x - d.x, h.z - d.z) < 1.4) help++
    }
    const bs = blockSkill(b, pass) * (1 + 0.55 * help)
    const ds = defSkill(d, pass) * (d.ai.role === 'blitz' ? 0.95 : 1)
    const edge = ds / Math.max(20, bs)
    // Shed rate: about one shed every 3 s for an even pass-rush match; run defenders shed faster when
    // the ball carrier comes near (they're reading him and fighting to the ball).
    // A pass-rush win takes setup (a hand fight, a counter move), so the chance builds over the first
    // ~1.5 s in the block instead of being as likely in the first instant as later.
    const setup = pass ? clamp((b.engageT - 0.35) / 1.2, 0, 1) * 1.4 : clamp((b.engageT - 0.2) / 0.8, 0, 1) * 1.25
    // Defensive linemen are pass-rush specialists: they win more often than a linebacker or DB would.
    const dl = d.pos === 'DE' || d.pos === 'DT'
    let lambda = (pass ? (dl ? PASS_RUSH.shedDL : PASS_RUSH.shed) : 0.28) * edge * edge * setup
    if (carrier && carrier.team === b.team && hypot2(carrier.x - d.x, carrier.z - d.z) < 2.2) lambda *= 1.7
    if (help) lambda *= 0.5
    // A human rusher wins with moves, not by waiting: each try has a chance from his ratings, then a
    // short cooldown. Power also drives the blocker back; a failed spin costs a moment.
    let won = false
    let wonSide = 0
    const mv = d.human && d.rushCd <= 0 ? humanMove(d) : null
    if (mv) {
      // A linebacker's or DB's click is a fight through the block (D76): hands, leverage and quick feet
      // to get off it, not a lineman's bull rush (a corner never out-muscles anyone, so power lost).
      const fight = mv.kind === 'power' && !dl
      const skill = fight
        ? fightSkill(d) - blockSkill(b, pass)
        : mv.kind === 'power' ? d.r.strength - b.r.strength : mv.kind === 'swim' ? d.r.passRush - blockSkill(b, pass) : d.r.agility - b.r.agility * 0.8
      const base = fight ? FIGHT.base : mv.kind === 'spin' ? 0.42 : mv.kind === 'swim' ? 0.36 : 0.3
      const p = clamp(base + skill / 120 + Math.min(0.15, b.engageT * 0.1) - help * 0.15, 0.08, 0.8)
      d.rushCd = fight ? FIGHT.cooldown : mv.kind === 'spin' ? 1.4 : 1.0
      if (random(rng) < p) {
        won = true
        wonSide = mv.side
        const text = fight ? 'Off the block!' : mv.kind === 'spin' ? 'Spin move!' : mv.kind === 'swim' ? 'Swim move!' : 'Bull rush!'
        s.events.push({ seq: ++s.eventSeq, tick: s.tick, kind: 'message', a: d.id, b: b.id, text })
      } else if (mv.kind === 'spin') d.rushCd = 1.8
      if (mv.kind === 'power' && !fight) {
        // Bull rush: drive the blocker back toward the passer win or lose.
        const back = won ? 0.9 : 0.35
        b.x -= Math.sin(b.yaw) * back
        b.z -= Math.cos(b.yaw) * back
        d.x -= Math.sin(b.yaw) * back * 0.8
        d.z -= Math.cos(b.yaw) * back * 0.8
      }
    }
    if (won || random(rng) < lambda * dt) {
      // Beaten: some blockers grab instead of letting go (holding). The flag flies; the defender stays held.
      if (!play.special && play.flags.every((f) => f.kind !== 'hold') && random(rng) < (pass ? HOLD_CHANCE.pass : HOLD_CHANCE.run)) {
        play.flags.push({ kind: 'hold', team: b.team, spotZ: b.z, by: b.id })
        s.events.push({ seq: ++s.eventSeq, tick: s.tick, kind: 'penalty', a: b.id, b: b.team, text: 'FLAG' })
        continue
      }
      // Shed: the defender slips off to one side.
      const side = wonSide !== 0 ? wonSide * -play.dir : (b.x - d.x) * play.dir >= 0 ? -1 : 1
      d.x += side * (won ? 0.6 : 0.35)
      // A bull rush or a swim leaves the blocker stunned (D102); he can't just turn and grab him again.
      const stun = won && mv && (mv.kind === 'power' || mv.kind === 'swim') && dl
      release(s, b, stun ? RUSH_STUN.free : 0.7)
      if (stun) b.stunT = mv.kind === 'power' ? RUSH_STUN.power : RUSH_STUN.swim
      b.vx *= 0.5
      b.vz *= 0.5
      continue
    }
    // Push: along the defender's desired direction; positive = defender gaining ground.
    const want = hypot2(d.ai.dvx, d.ai.dvz)
    const ux = want > 0.1 ? d.ai.dvx / want : 0
    const uz = want > 0.1 ? d.ai.dvz / want : 0
    // Pass: the rush gains slowly (the pocket shrinks). Run: blockers have the first step and drive.
    const push = clamp((edge - 1) * 3 + (pass ? (dl ? PASS_RUSH.pushDL : PASS_RUSH.push) : -0.5), -1.6, 2.2)
    // The blocker steers the fight sideways (run blocks wash defenders out of the hole).
    const bwx = b.ai.dvx
    const bwz = b.ai.dvz
    const lat = (bwx * uz - bwz * ux) * 0.12
    const vx = ux * push + uz * lat
    const vz = uz * push - ux * lat
    d.vx = d.vx * 0.7 + vx * 0.3
    d.vz = d.vz * 0.7 + vz * 0.3
    // Keep the blocker square in front of him (between him and where he's going).
    const tx = d.x + (ux || (b.x - d.x)) * SEP
    const tz = d.z + (uz || (b.z - d.z)) * SEP
    b.vx = (tx - b.x) * 6 + d.vx
    b.vz = (tz - b.z) * 6 + d.vz
    const sp = hypot2(b.vx, b.vz)
    if (sp > 5) {
      b.vx *= 5 / sp
      b.vz *= 5 / sp
    }
  }
}
