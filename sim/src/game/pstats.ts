// Per-player stats (D29): the box score's player lines. Recorded where the team stats are recorded
// (throw, catch, interception, end of play), so the two always agree. Keyed by player id; plain data so
// it serializes with the rest of the state for online play.
import type { GameState, Player, TeamId } from '../types'
import { tagOf } from '../teams/apply'

export interface PlayerStats {
  passAtt: number
  passComp: number
  passYds: number
  passTd: number
  intThrown: number
  sacked: number
  rushAtt: number
  rushYds: number
  rushTd: number
  targets: number
  rec: number
  recYds: number
  recTd: number
  tackles: number
  sacks: number
  ints: number
  pbu: number
}

export function emptyPlayerStats(): PlayerStats {
  return {
    passAtt: 0, passComp: 0, passYds: 0, passTd: 0, intThrown: 0, sacked: 0, rushAtt: 0, rushYds: 0, rushTd: 0,
    targets: 0, rec: 0, recYds: 0, recTd: 0, tackles: 0, sacks: 0, ints: 0, pbu: 0,
  }
}

/** A player's line, created on first use. */
export function pstat(s: GameState, id: number): PlayerStats {
  let st = s.pstats[id]
  if (!st) {
    st = emptyPlayerStats()
    s.pstats[id] = st
  }
  return st
}

/** One short line for a player's game, the parts that apply to him. */
export function statLine(st: PlayerStats | undefined): string {
  if (!st) return 'No stats yet'
  const parts: string[] = []
  if (st.passAtt) parts.push(`${st.passComp}/${st.passAtt}, ${st.passYds} yds${st.passTd ? `, ${st.passTd} TD` : ''}${st.intThrown ? `, ${st.intThrown} INT` : ''}`)
  if (st.rushAtt) parts.push(`${st.rushAtt} rush, ${st.rushYds} yds${st.rushTd ? `, ${st.rushTd} TD` : ''}`)
  if (st.targets || st.rec) parts.push(`${st.rec} rec (${st.targets} tgt), ${st.recYds} yds${st.recTd ? `, ${st.recTd} TD` : ''}`)
  const d: string[] = []
  if (st.tackles) d.push(`${st.tackles} tkl`)
  if (st.sacks) d.push(`${st.sacks} sack${st.sacks > 1 ? 's' : ''}`)
  if (st.ints) d.push(`${st.ints} INT`)
  if (st.pbu) d.push(`${st.pbu} PD`)
  if (d.length) parts.push(d.join(', '))
  return parts.length ? parts.join(' · ') : 'No stats yet'
}

export interface Leader {
  player: Player
  label: string
  line: string
}

/** A team's leaders: passing, rushing, receiving, tackles, and anyone with a sack or an interception. */
export function leaders(s: GameState, team: TeamId): Leader[] {
  const mine = s.players.filter((p) => p.team === team && s.pstats[p.id])
  const best = (f: (st: PlayerStats) => number) => {
    let top: Player | null = null
    let v = 0
    for (const p of mine) {
      const x = f(s.pstats[p.id]!)
      if (x > v) {
        v = x
        top = p
      }
    }
    return top
  }
  const out: Leader[] = []
  const name = (p: Player) => tagOf(p)
  const pass = best((st) => st.passAtt)
  if (pass) {
    const st = s.pstats[pass.id]!
    out.push({ player: pass, label: 'Passing', line: `${name(pass)}: ${st.passComp}/${st.passAtt}, ${st.passYds} yds, ${st.passTd} TD, ${st.intThrown} INT` })
  }
  const rush = best((st) => st.rushAtt)
  if (rush) {
    const st = s.pstats[rush.id]!
    out.push({ player: rush, label: 'Rushing', line: `${name(rush)}: ${st.rushAtt} car, ${st.rushYds} yds${st.rushTd ? `, ${st.rushTd} TD` : ''}` })
  }
  const rec = best((st) => st.recYds + st.rec * 0.01)
  if (rec) {
    const st = s.pstats[rec.id]!
    out.push({ player: rec, label: 'Receiving', line: `${name(rec)}: ${st.rec} rec, ${st.recYds} yds${st.recTd ? `, ${st.recTd} TD` : ''}` })
  }
  const tkl = best((st) => st.tackles + st.sacks * 0.5)
  if (tkl) {
    const st = s.pstats[tkl.id]!
    out.push({ player: tkl, label: 'Tackles', line: `${name(tkl)}: ${st.tackles} tkl${st.sacks ? `, ${st.sacks} sk` : ''}` })
  }
  const big = mine.filter((p) => p !== tkl && (s.pstats[p.id]!.sacks || s.pstats[p.id]!.ints))
  for (const p of big.slice(0, 2)) {
    const st = s.pstats[p.id]!
    out.push({ player: p, label: st.ints ? 'Interception' : 'Sack', line: `${name(p)}: ${[st.sacks ? `${st.sacks} sk` : '', st.ints ? `${st.ints} INT` : ''].filter(Boolean).join(', ')}` })
  }
  return out
}
