// Real NFL teams (D26): put a team from E-Football-Two's rosters (teams/nfl.ts) onto this game's roster.
// Named starters keep their real ratings; any rating E-Football-Two doesn't have (tackling, agility, arm
// strength, …) is the position default nudged by the player's overall. Spots E-Football-Two has no player
// for (the third DE and DT, the fullback when there's no third TE) are generic backups at the team's level.
import { clamp } from '../math'
import { MASS_LB, defaultRatings, type Pos, type Ratings } from '../ratings'
import type { GameState, Player, TeamId } from '../types'
import { NFL_TEAMS, type NflPlayer, type NflTeam } from './nfl'
import { ROSTER_INFO } from './rosterInfo'
import { FULL_ROSTERS, type RosterEntry } from './fullRosters'
import { makePlayer } from '../factory'

export interface TeamInfo {
  id: string
  name: string
  abbr: string
  primary: string
  secondary: string
  ovr: number
  off: number
  def: number
  phrase: string
  /** The uniform set this team wears in this game (teams/uniforms.ts, D84). */
  uniform?: string
  /** Player ids of the team's kick and punt returners in depth order (D99; real teams only). */
  kr?: number[]
  pr?: number[]
}

export const GENERIC_TEAMS: [TeamInfo, TeamInfo] = [
  { id: 'HOME', name: 'Home', abbr: 'HOME', primary: '#1f4fbf', secondary: '#c9ccd4', ovr: 78, off: 78, def: 78, phrase: '' },
  { id: 'AWAY', name: 'Away', abbr: 'AWAY', primary: '#b3262d', secondary: '#f2f2f2', ovr: 78, off: 78, def: 78, phrase: '' },
]

export const NFL_BY_ID: Record<string, NflTeam> = Object.fromEntries(NFL_TEAMS.map((t) => [t.id, t]))

export function teamInfo(t: NflTeam): TeamInfo {
  return { id: t.id, name: t.name, abbr: t.abbr, primary: t.primary, secondary: t.secondary, ovr: t.ovr, off: t.off, def: t.def, phrase: t.phrase }
}

/** Ratings for a named player: his real numbers, the rest from the position default shifted by overall. */
function ratingsFor(pos: Pos, np: NflPlayer): Ratings {
  const r = defaultRatings(pos)
  const shift = (np[2] - 78) * 0.45
  for (const k of Object.keys(r) as (keyof Ratings)[]) {
    if (k === 'kickPower' || k === 'kickAccuracy') continue
    r[k] = clamp(Math.round(r[k] + shift), 20, 99)
  }
  for (const [k, v] of Object.entries(np[3])) if (typeof v === 'number') (r as unknown as Record<string, number>)[k] = clamp(v, 1, 99)
  // E-Football-Two has no agility: quick feet follow acceleration.
  if (np[3].acceleration !== undefined) r.agility = clamp(Math.round((r.agility + np[3].acceleration) / 2), 1, 99)
  return r
}

function generic(pos: Pos, level: number): Ratings {
  const r = defaultRatings(pos)
  const shift = (level - 80) * 0.4 - 5
  for (const k of Object.keys(r) as (keyof Ratings)[]) if (k !== 'kickPower' && k !== 'kickAccuracy') r[k] = clamp(Math.round(r[k] + shift), 20, 99)
  return r
}

/** Replace team `team`'s roster ratings and names with NFL team `t`. */
export function applyNflTeam(s: GameState, team: TeamId, t: NflTeam): void {
  const mine = (unit: 'O' | 'D', pos: Pos) => s.players.filter((p) => p.team === team && p.unit === unit && p.pos === pos)
  const put = (p: Player | undefined, np: NflPlayer | null | undefined, level: number) => {
    if (!p) return
    if (np) {
      p.r = ratingsFor(p.pos, np)
      p.name = np[0]
      p.ovr = np[2]
    } else {
      p.r = generic(p.pos, level)
      p.name = ''
      p.ovr = Math.round(level - 8)
    }
  }
  const wr = t.offense.filter((q) => q?.[1] === 'WR')
  const te = t.offense.filter((q) => q?.[1] === 'TE')
  const rb = t.offense.filter((q) => q?.[1] === 'RB')
  put(mine('O', 'QB')[0], t.qb, t.off)
  mine('O', 'WR').forEach((p, i) => put(p, wr[i], t.off))
  mine('O', 'TE').forEach((p, i) => put(p, te[i], t.off))
  mine('O', 'RB').forEach((p, i) => put(p, rb[i], t.off))
  // The third tight end plays fullback (an H-back).
  put(mine('O', 'FB')[0], te[2], t.off)
  // Line, left to right as the roster lists it: LT, LG, C, RG, RT.
  const ol = s.players.filter((p) => p.team === team && p.unit === 'O' && (p.pos === 'T' || p.pos === 'G' || p.pos === 'C'))
  ol.forEach((p, i) => put(p, t.oline[i], t.off))
  const k = mine('O', 'K')[0]
  if (k && t.k) {
    k.name = t.k[0]
    k.r.kickPower = t.k[1]
    k.r.kickAccuracy = t.k[2]
  }
  const pt = mine('O', 'P')[0]
  if (pt && t.p) {
    pt.name = t.p[0]
    pt.r.kickPower = t.p[1]
    pt.r.kickAccuracy = t.p[2]
  }
  // Defense: ends are the outside two of the four-man line, tackles the inside two.
  const de = mine('D', 'DE')
  const dt = mine('D', 'DT')
  put(de[0], t.dline[0], t.def)
  put(de[1], t.dline[3], t.def)
  put(de[2], null, t.def)
  put(dt[0], t.dline[1], t.def)
  put(dt[1], t.dline[2], t.def)
  put(dt[2], null, t.def)
  const cb = t.defense.filter((q) => q?.[1] === 'CB')
  const sf = t.defense.filter((q) => q?.[1] === 'S')
  const lb = t.defense.filter((q) => q?.[1] === 'LB')
  mine('D', 'CB').forEach((p, i) => put(p, cb[i], t.def))
  mine('D', 'S').forEach((p, i) => put(p, sf[i], t.def))
  mine('D', 'LB').forEach((p, i) => put(p, lb[i], t.def))
  const extra = fullRoster(s, team, t)
  numberTeam(s, team, t.abbr, extra)
  s.teams[team] = { ...teamInfo(t), ...returners(s, team, t) }
}

/** A full roster is 53; the game has no long snapper, so the extra spot stays open. */
export const ROSTER_SIZE = 53
const OFFENSE: Pos[] = ['QB', 'RB', 'FB', 'WR', 'TE', 'T', 'G', 'C', 'K', 'P']
/** Speed, quickness and agility for a team's listed returners: teams pick fast men for it (D99). */
const RETURNER_BONUS = 6

/** A player E-Football-Two doesn't rate (D99): the position default, a little below the starters by depth. */
function reserveRatings(pos: Pos, unitLevel: number, rank: number): { r: Ratings; ovr: number } {
  const level = unitLevel - (rank >= 9 ? 14 : 4 + rank * 2.5)
  return { r: generic(pos, level), ovr: clamp(Math.round(level - 8), 40, 90) }
}

/**
 * The rest of the real active roster (D99, teams/fullRosters.ts): the slots E-Football-Two leaves empty
 * get real players, then the reserves join up to 53. Depth (0 = starter) follows the order a position's
 * players are listed in. Returns each added player's number, height and weight by name.
 */
function fullRoster(s: GameState, team: TeamId, t: NflTeam): Record<string, readonly [number, number, number]> {
  const full = FULL_ROSTERS[t.abbr]
  const info: Record<string, readonly [number, number, number]> = {}
  if (full) {
    const left: RosterEntry[] = [...full.players]
    const take = (pos: Pos) => {
      const i = left.findIndex((e) => e[1] === pos || (pos === 'FB' && e[1] === 'TE'))
      return i >= 0 ? left.splice(i, 1)[0] : undefined
    }
    const level = (pos: Pos) => (OFFENSE.includes(pos) ? t.off : t.def)
    const name = (p: Player, e: RosterEntry, rank = e[5]) => {
      const { r, ovr } = reserveRatings(p.pos, level(p.pos), rank)
      p.r = r
      p.ovr = ovr
      p.name = e[0]
      info[e[0]] = [e[2], e[3], e[4]]
    }
    // The empty slots first (the third DE and DT, a missing fullback): a real backup, rated as one.
    for (const p of s.players) {
      if (p.team !== team || p.name || p.pos === 'K' || p.pos === 'P') continue
      const e = take(p.pos)
      if (e) name(p, e, Math.max(2, e[5]))
    }
    // Then the reserves.
    for (const e of left) {
      if (s.players.filter((q) => q.team === team).length >= ROSTER_SIZE) break
      const pos = e[1] as Pos
      const p = makePlayer(s.players.length, team, OFFENSE.includes(pos) ? 'O' : 'D', pos, 0)
      name(p, e)
      s.players.push(p)
    }
    // A returner E-Football-Two rates keeps his own numbers; a reserve gets the returner's legs.
    for (const n of new Set([...full.kr, ...full.pr])) {
      if (!(n in info)) continue
      const p = s.players.find((q) => q.team === team && q.name === n)
      if (!p) continue
      p.r.speed = clamp(p.r.speed + RETURNER_BONUS, 1, 99)
      p.r.acceleration = clamp(p.r.acceleration + RETURNER_BONUS, 1, 99)
      p.r.agility = clamp(p.r.agility + RETURNER_BONUS, 1, 99)
    }
  }
  // Depth by the order each position is listed (starters first; the fullback slot counts on its own).
  const seen: Record<string, number> = {}
  for (const p of s.players) {
    if (p.team !== team) continue
    p.depth = seen[p.pos] ?? 0
    seen[p.pos] = p.depth + 1
  }
  return info
}

/** The team's kick and punt returners as player ids, in depth order (D99). */
function returners(s: GameState, team: TeamId, t: NflTeam): { kr?: number[]; pr?: number[] } {
  const full = FULL_ROSTERS[t.abbr]
  if (!full) return {}
  const ids = (names: string[]) => names.map((n) => s.players.find((q) => q.team === team && q.name === n)?.id ?? -1).filter((id) => id >= 0)
  return { kr: ids(full.kr), pr: ids(full.pr) }
}

/** Where a player without a known number looks for a free one, in order (the NFL's ranges by position). */
const NUM_RANGES: Record<Pos, [number, number][]> = {
  QB: [[1, 19]], K: [[1, 19]], P: [[1, 19]],
  WR: [[10, 19], [80, 89], [1, 9]], RB: [[20, 39], [1, 9]], FB: [[40, 49], [30, 39]], TE: [[80, 89], [40, 49]],
  T: [[60, 79], [50, 59]], G: [[60, 79], [50, 59]], C: [[60, 79], [50, 59]],
  DE: [[90, 99], [50, 79]], DT: [[90, 99], [50, 79]], LB: [[50, 59], [40, 49], [90, 99]],
  CB: [[20, 39], [1, 9]], S: [[20, 49], [1, 9]],
}

/** Real jersey numbers, heights and weights (D64), and no two teammates in the same number. */
function numberTeam(s: GameState, team: TeamId, abbr: string, extra: Record<string, readonly [number, number, number]> = {}): void {
  const info = { ...extra, ...(ROSTER_INFO[abbr] ?? {}) }
  const used = new Set<number>()
  const later: Player[] = []
  for (const p of s.players.filter((q) => q.team === team)) {
    const r = p.name ? info[p.name] : undefined
    p.heightIn = r && r[1] ? r[1] : 0
    p.mass = r && r[2] ? r[2] : MASS_LB[p.pos]
    if (r && r[0] >= 0 && !used.has(r[0])) {
      p.num = r[0]
      used.add(r[0])
    } else later.push(p)
  }
  for (const p of later) {
    const ranges = NUM_RANGES[p.pos] ?? [[1, 99]]
    let n = -1
    for (const [lo, hi] of ranges) {
      // Start partway into the range so the generic backups don't all wear the lowest numbers.
      for (let i = 0; i <= hi - lo && n < 0; i++) {
        const c = lo + ((i + p.id * 3) % (hi - lo + 1))
        if (!used.has(c)) n = c
      }
      if (n >= 0) break
    }
    // Every number in his ranges taken (a full roster, D99): any free one.
    for (let c = 1; n < 0 && c <= 99; c++) if (!used.has(c)) n = c
    p.num = n >= 0 ? n : p.num
    used.add(p.num)
  }
}

/** "#22 Cook" for play-by-play text, or just "#22" for an unnamed player. */
export function tagOf(p: { num: number; name: string }): string {
  const parts = p.name.trim().split(/\s+/).filter(Boolean)
  while (parts.length > 1 && /^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(parts[parts.length - 1]!)) parts.pop()
  const last = parts[parts.length - 1]
  return last ? `#${p.num} ${last}` : `#${p.num}`
}
