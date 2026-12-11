// Before kickoff: pick the teams (D26), then your two positions, one on offense and one on defense
// (VISION.md). The QB calls the offense and the middle linebacker calls the defense (D13). You take
// over that team's starter at each position; his name and overall are shown.
import { NFL_BY_ID, type NflPlayer, type NflTeam, type Pos } from '@efb/sim'
import { useState } from 'react'
import { TeamSelect } from './TeamSelect'

export interface GameSetup {
  offPos: Pos
  defPos: Pos
  /** NFL team ids. */
  mine: string
  opp: string
  /** Is your team the home team? */
  home: boolean
}

const SAVED = 'efb3d.setup'
export function savedSetup(): GameSetup {
  const d: GameSetup = { offPos: 'WR', defPos: 'CB', mine: 'BUF', opp: 'KC', home: true }
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Partial<GameSetup>
    return { ...d, ...v, mine: v.mine && NFL_BY_ID[v.mine] ? v.mine : d.mine, opp: v.opp && NFL_BY_ID[v.opp] ? v.opp : d.opp }
  } catch {
    return d
  }
}

/** The starter you'd take over at a position. */
export function starterAt(t: NflTeam | undefined, pos: Pos): NflPlayer | null {
  if (!t) return null
  const first = (list: (NflPlayer | null)[], p: string) => list.find((q) => q?.[1] === p) ?? null
  if (pos === 'QB') return t.qb
  if (pos === 'RB' || pos === 'WR' || pos === 'TE') return first(t.offense, pos)
  if (pos === 'LB' || pos === 'CB' || pos === 'S') return first(t.defense, pos)
  if (pos === 'DE') return t.dline[0]
  return null
}

const OFF: { pos: Pos; label: string; note: string }[] = [
  { pos: 'QB', label: 'Quarterback', note: 'Call the plays, read the defense, throw it.' },
  { pos: 'RB', label: 'Running back', note: 'Take the handoff, find the hole.' },
  { pos: 'WR', label: 'Wide receiver', note: 'Run your route, beat your man, catch it.' },
  { pos: 'TE', label: 'Tight end', note: 'Block, or slip out and catch.' },
]
const DEF: { pos: Pos; label: string; note: string }[] = [
  { pos: 'LB', label: 'Middle linebacker', note: 'Call the defense, fill the hole, cover the middle.' },
  { pos: 'CB', label: 'Cornerback', note: 'Cover the receiver, break on the ball.' },
  { pos: 'S', label: 'Safety', note: 'Last line: read, rally, tackle.' },
  { pos: 'DE', label: 'Defensive end', note: 'Beat the tackle, get the quarterback.' },
]

export function PositionPicker({ onStart, onBack }: { onStart: (s: GameSetup) => void; onBack: () => void }) {
  const [setup, setSetup] = useState<GameSetup>(savedSetup)
  const [step, setStep] = useState<'teams' | 'positions'>('teams')
  const team = NFL_BY_ID[setup.mine]
  const set = (v: Partial<GameSetup>) => setSetup((s) => ({ ...s, ...v }))
  const start = () => {
    localStorage.setItem(SAVED, JSON.stringify(setup))
    onStart(setup)
  }
  const who = (pos: Pos) => {
    const p = starterAt(team, pos)
    return p ? <span className="pick-who">{p[0]} · {p[2]} OVR</span> : null
  }
  if (step === 'teams') {
    return (
      <div className="screen menu">
        <div className="menu-card picker wide">
          <h2>Pick the teams</h2>
          <TeamSelect mine={setup.mine} opp={setup.opp} home={setup.home} onChange={(v) => set(v)} />
          <div className="pick-foot">
            <button className="btn" onClick={onBack}>Back</button>
            <button className="btn primary" onClick={() => setStep('positions')}>Next: positions</button>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="screen menu">
      <div className="menu-card picker">
        <h2>Pick your positions · {team?.name}</h2>
        <div className="pick-cols">
          <div>
            <h3>Offense</h3>
            {OFF.map((o) => (
              <button key={o.pos} className={'pick' + (setup.offPos === o.pos ? ' on' : '')} onClick={() => set({ offPos: o.pos })}>
                <b>{o.label}{o.pos === 'QB' ? ' · calls plays' : ''}</b>
                {who(o.pos)}
                <small>{o.note}</small>
              </button>
            ))}
          </div>
          <div>
            <h3>Defense</h3>
            {DEF.map((o) => (
              <button key={o.pos} className={'pick' + (setup.defPos === o.pos ? ' on' : '')} onClick={() => set({ defPos: o.pos })}>
                <b>{o.label}{o.pos === 'LB' ? ' · calls defense' : ''}</b>
                {who(o.pos)}
                <small>{o.note}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="pick-foot">
          <button className="btn" onClick={() => setStep('teams')}>Back</button>
          <button className="btn primary" onClick={start}>Kick off</button>
        </div>
      </div>
    </div>
  )
}
