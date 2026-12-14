// The humans in a game (D82): one in single player (seat 0), up to three a team online. Each has a seat;
// his two players (offense and defense) carry that seat, and `pid` is whichever of them is on the field
// this play.
import type { GameState, HumanSetup, Player, TeamId } from '../types'

/** The human this copy of the game is seen through (single player: the only one). */
export function viewHuman(s: GameState): HumanSetup | null {
  return s.humans.find((h) => h.seat === s.viewSeat) ?? null
}

export function humanOfSeat(s: GameState, seat: number): HumanSetup | undefined {
  return s.humans.find((h) => h.seat === seat)
}

/** The setup of the human driving `p` (undefined for a computer player). */
export function humanFor(s: GameState, p: Player): HumanSetup | undefined {
  return p.human ? s.humans.find((h) => h.seat === p.seat) : undefined
}

export function humansOnTeam(s: GameState, team: TeamId): HumanSetup[] {
  return s.humans.filter((h) => h.team === team)
}

/** Humans' players on the field right now. */
export function humansOnField(s: GameState): Player[] {
  return s.players.filter((p) => p.human && p.onField)
}

/** After a line-up: which player each human drives this play, and the viewer's. */
export function syncHumanIds(s: GameState): void {
  for (const h of s.humans) h.pid = s.players.find((p) => p.human && p.seat === h.seat && p.onField)?.id ?? -1
  s.humanId = viewHuman(s)?.pid ?? -1
}

/**
 * Who a human drives (D99). `stId` undefined: his own two players (a scrimmage play). On a kick, the
 * player who really lines up in his spot (`stId`), or nobody (−1, watching). His own players keep his
 * seat so they're still his; only the one he drives is `human`. A seat whose human has dropped (online:
 * not in s.humans) is left alone; the room calls this again when he comes back.
 */
export function setControl(s: GameState, h: HumanSetup, stId: number | undefined): void {
  const own = [h.offId, h.defId]
  for (const p of s.players) {
    if (p.seat !== h.seat) continue
    p.human = false
    if (!own.includes(p.id)) p.seat = -1
  }
  h.stId = stId
  for (const id of own) {
    const p = s.players[id]
    if (!p) continue
    p.seat = h.seat
    p.human = stId === undefined
  }
  if (stId !== undefined && stId >= 0) {
    const p = s.players[stId]
    p.seat = h.seat
    p.human = true
  }
}

/** Every human back on his own players (before a scrimmage play). */
export function restoreControl(s: GameState): void {
  for (const h of s.humans) if (h.stId !== undefined) setControl(s, h, undefined)
}
