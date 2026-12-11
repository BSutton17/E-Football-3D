import type { GameEvent, GameState } from './types'

const MAX_EVENTS = 64

/** Record something that happened (for the HUD, sounds and stats). Keeps the last 64. */
export function emit(s: GameState, kind: GameEvent['kind'], a = -1, b = -1, text = ''): void {
  s.events.push({ seq: ++s.eventSeq, tick: s.tick, kind, a, b, text })
  if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS)
}
