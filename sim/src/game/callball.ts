// A human receiver calls for the ball (D75): the click before the throw, when there's no man in front of
// him to fight with at the line. The computer QB answers by how open he is: covered 50%, open 75%, wide
// open 95%. One call every 0.75 s. An answered call is a throw to him as soon as the QB can make it.
import { emit } from '../events'
import { clamp, hypot2 } from '../math'
import { PLAY_BY_ID } from '../plays/playbook'
import { chance, type RngState } from '../rng'
import { tagOf } from '../teams/apply'
import type { GameState, Player } from '../types'
import { sinceSnap } from '../ai/common'
import { planThrow, predictReceiver, type ThrowPlan } from '../ai/qb'
import { FIELD } from '../constants'

export const CALL = {
  /** Seconds between calls. */
  cooldown: 0.75,
  /** How long an answered call stands (from when the QB is first free to throw). */
  answer: 0.75,
  /** The QB is free to throw from here (s after the snap); after a play-action fake, later. */
  earliest: 0.6,
  earliestPa: 1.0,
  /** Throw-window margin (s: the nearest defender's arrival minus the ball's) for "open" and "wide open". */
  open: -0.25,
  wideOpen: 0.25,
  /** The chance the QB answers: covered, open, wide open. */
  odds: [0.5, 0.75, 0.95] as const,
}

/** The QB with the ball, if he's a computer QB who can still throw a forward pass. */
function passer(s: GameState): Player | null {
  const play = s.play
  if (!play || s.ball.state !== 'held' || play.passThrown || play.handedOff) return null
  const qb = s.players[s.ball.carrier]
  if (!qb || qb.ai.tag !== 'QB' || qb.human || qb.downT > 0) return null
  if ((qb.z - play.losZ) * play.dir > 0) return null
  return qb
}

/** Can this player call for the ball right now? (The client shows CALL on the action button.) */
export function canCallForBall(s: GameState, p: Player): boolean {
  const play = s.play
  if (s.phase !== 'live' || !play || play.special || p.team !== s.sit.possession) return false
  if (p.ai.role !== 'route' || !p.onField || p.downT > 0) return false
  const kind = PLAY_BY_ID[play.call.offense]?.kind
  if (kind !== 'pass' && kind !== 'pa') return false
  return !!passer(s) && play.receivers.includes(p.id)
}

/** The QB's best throw to him (bullet, or a lob when it's deep and the lob has the better window), or
 *  null when no arm speed gets it there or the throw would lead him out of bounds. The throw's speed and
 *  arc adjust to the distance (D94), so only coverage decides whether the QB answers. */
export function throwTo(s: GameState, qb: Player, r: Player): ThrowPlan | null {
  let plan = planThrow(s, qb, r, false)
  if (hypot2(r.x - qb.x, r.z - qb.z) > 14) {
    const lob = planThrow(s, qb, r, true)
    if (lob.margin > plan.margin) plan = lob
  }
  const { x, z } = predictReceiver(r, plan.T)
  if (!plan.reach) return null
  if (x < 0.9 || x > FIELD.WIDTH - 0.9 || z < 0.5 || z > FIELD.LENGTH - 0.5) return null
  return plan
}

/** 0 covered, 1 open, 2 wide open. */
export function openness(margin: number): 0 | 1 | 2 {
  return margin >= CALL.wideOpen ? 2 : margin >= CALL.open ? 1 : 0
}

/** The click: call for it. Returns false when a call doesn't apply here (the click means something else). */
export function callForBall(s: GameState, p: Player, rng: RngState): boolean {
  if (!canCallForBall(s, p)) return false
  const play = s.play!
  const t = sinceSnap(s)
  if (play.lastCall !== undefined && t - play.lastCall < CALL.cooldown) return true
  play.lastCall = t
  const qb = passer(s)!
  const plan = throwTo(s, qb, p)
  const tier = plan ? openness(plan.margin) : 0
  const heard = !!plan && chance(rng, CALL.odds[tier])
  if (heard) {
    const pa = PLAY_BY_ID[play.call.offense]?.kind === 'pa'
    play.called = { id: p.id, until: clamp(Math.max(t, pa ? CALL.earliestPa : CALL.earliest), 0, 99) + CALL.answer }
  }
  const qbName = tagOf(qb)
  emit(s, 'message', p.id, qb.id, heard ? `${qbName}: coming your way` : `${qbName} looks elsewhere`)
  return true
}
