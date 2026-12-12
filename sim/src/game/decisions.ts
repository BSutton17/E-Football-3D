// Decisions a human makes between plays: accept or decline a penalty, and what to do on 4th down.
// The game waits for the answer (the clock is stopped) and the coach answers if time runs out.
//
// Who decides (D23): in single player, the human whenever it's his team's choice. Online, with several
// humans on a team, the first human in this order decides. Offense: QB, then RB, then WR. Defense: the
// Mike linebacker, then any linebacker, then a corner, then a safety.
import { emit } from '../events'
import type { GameState, Player, TeamId } from '../types'

export const OFFENSE_DECIDER_ORDER = ['QB', 'RB', 'WR'] as const
export const DEFENSE_DECIDER_ORDER = ['MIKE', 'LB', 'CB', 'S'] as const

/** Online: which of these human players makes the call for his side (null: nobody, the coach does). */
export function decider(humans: Player[], side: 'offense' | 'defense'): Player | null {
  for (const want of side === 'offense' ? OFFENSE_DECIDER_ORDER : DEFENSE_DECIDER_ORDER) {
    const p = humans.find((h) => (want === 'MIKE' ? h.ai.tag === 'MIKE' : want === 'QB' ? h.pos === 'QB' : h.pos === want))
    if (p) return p
  }
  return null
}

/** Does a human make this team's decisions? (Yes when a human plays for it; online, any of them may
 *  answer.) */
export function humanDecides(s: GameState, team: TeamId): boolean {
  return s.humans.some((h) => h.team === team)
}

/** Seconds the human has to answer before the coach does. */
export const DECISION_TIME = 20

export function askDecision(s: GameState, d: Omit<NonNullable<GameState['decision']>, 'timer'>): void {
  s.decision = { ...d, timer: DECISION_TIME }
  emit(s, 'message', -1, -1, d.title)
}
