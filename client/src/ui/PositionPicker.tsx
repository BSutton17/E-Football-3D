// Before kickoff: pick the teams (D26), then your two positions, one on offense and one on defense
// (VISION.md). The QB calls the offense and the middle linebacker calls the defense (D13). You take
// over that team's starter at each position (his name and overall are shown), or play as a player you
// built in the character creator (D27). Between the two, the uniforms (D84).
import { NFL_BY_ID, clashes, creatorOverall, pickUniforms, teamInfo, uniformsFor, type NflPlayer, type NflTeam, type Pos } from '@efb/sim'
import { useState } from 'react'
import { CharacterCreator, hasCustom, loadCustom } from './CharacterCreator'
import { TeamSelect } from './TeamSelect'
import { MenuBackdrop } from '../render/MenuBackdrop'
import { Kit } from './Kit'

export interface GameSetup {
  offPos: Pos
  defPos: Pos
  /** NFL team ids. */
  mine: string
  opp: string
  /** Is your team the home team? */
  home: boolean
  /** Play as your created player instead of the starter, per side. */
  createOff: boolean
  createDef: boolean
  /** D84: the uniform set picked for a team (team id → set id); a team not here wears its default. */
  uni?: Record<string, string>
}

const SAVED = 'efb3d.setup'
export function savedSetup(): GameSetup {
  const d: GameSetup = { offPos: 'WR', defPos: 'CB', mine: 'BUF', opp: 'KC', home: true, createOff: false, createDef: false }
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
  const [step, setStep] = useState<'teams' | 'uniforms' | 'positions'>('teams')
  const [editing, setEditing] = useState<{ pos: Pos; label: string; side: 'off' | 'def' } | null>(null)
  const team = NFL_BY_ID[setup.mine]
  const set = (v: Partial<GameSetup>) => setSetup((s) => ({ ...s, ...v }))
  const start = () => {
    localStorage.setItem(SAVED, JSON.stringify(setup))
    onStart(setup)
  }
  const mineOn = (pos: Pos) => (OFF.some((o) => o.pos === pos) ? setup.createOff && setup.offPos === pos : setup.createDef && setup.defPos === pos)
  const who = (pos: Pos) => {
    if (mineOn(pos)) {
      const c = loadCustom(pos)
      return <span className="pick-who mine">{c.name} #{c.num} · {creatorOverall(pos, c.ratings)} OVR · your player</span>
    }
    const p = starterAt(team, pos)
    return p ? <span className="pick-who">{p[0]} · {p[2]} OVR</span> : null
  }
  /** Starter or your own player, for the chosen position on one side. */
  const whoSwitch = (side: 'off' | 'def') => {
    const pos = side === 'off' ? setup.offPos : setup.defPos
    const label = (side === 'off' ? OFF : DEF).find((o) => o.pos === pos)?.label ?? pos
    const on = side === 'off' ? setup.createOff : setup.createDef
    const flag = side === 'off' ? 'createOff' : 'createDef'
    const starter = starterAt(team, pos)
    return (
      <div className="who-switch">
        <button className={on ? '' : 'on'} onClick={() => set({ [flag]: false })}>Take over {starter ? starter[0].split(' ').slice(-1)[0] : 'starter'}</button>
        <button className={on ? 'on' : ''} onClick={() => (on || !hasCustom(pos) ? setEditing({ pos, label, side }) : set({ [flag]: true }))}>{on ? 'Edit my player' : 'My player'}</button>
        {on ? null : (
          <button className="who-create" onClick={() => setEditing({ pos, label, side })}>Create…</button>
        )}
      </div>
    )
  }
  if (editing) {
    return (
      <CharacterCreator
        pos={editing.pos}
        label={editing.label}
        team={team ? { abbr: team.abbr, primary: team.primary, secondary: team.secondary } : undefined}
        onDone={(saved) => {
          if (saved) set(editing.side === 'off' ? { createOff: true } : { createDef: true })
          setEditing(null)
        }}
      />
    )
  }
  if (step === 'teams') {
    return (
      <div className="screen menu over3d">
        <MenuBackdrop home={setup.home ? setup.mine : setup.opp} away={setup.home ? setup.opp : setup.mine} />
        <div className="title-shade even" />
        <div className="menu-card picker wide">
          <h2>Pick the teams</h2>
          <TeamSelect mine={setup.mine} opp={setup.opp} home={setup.home} onChange={(v) => set(v)} />
          <div className="pick-foot">
            <button className="btn" onClick={onBack}>Back</button>
            <button className="btn primary" onClick={() => setStep('uniforms')}>Next: uniforms</button>
          </div>
        </div>
      </div>
    )
  }
  if (step === 'uniforms') {
    const homeId = setup.home ? setup.mine : setup.opp
    const awayId = setup.home ? setup.opp : setup.mine
    const hi = NFL_BY_ID[homeId] ? teamInfo(NFL_BY_ID[homeId]) : undefined
    const ai = NFL_BY_ID[awayId] ? teamInfo(NFL_BY_ID[awayId]) : undefined
    if (!hi || !ai) return null
    const [hu, au] = pickUniforms(hi, ai, [setup.uni?.[homeId], setup.uni?.[awayId]])
    const sets: [typeof hi, string, string][] = [[hi, hu, 'Home'], [ai, au, 'Away']]
    const hs = uniformsFor(hi).find((u) => u.id === hu)!
    const as = uniformsFor(ai).find((u) => u.id === au)!
    return (
      <div className="screen menu over3d">
        <MenuBackdrop home={homeId} away={awayId} />
        <div className="title-shade even" />
        <div className="menu-card picker wide">
          <h2>Pick the uniforms</h2>
          {sets.map(([t, on, side]) => (
            <div key={t.id} className="uni-row">
              <h3>
                {t.name} <small>{side}{t.id === setup.mine ? ' · your team' : ''}</small>
              </h3>
              <div className="uni-list">
                {uniformsFor(t).map((u) => (
                  <button key={u.id} className={'uni' + (u.id === on ? ' on' : '')} onClick={() => set({ uni: { ...setup.uni, [t.id]: u.id } })}>
                    <Kit u={u} size={58} />
                    <span>{u.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className={'uni-note' + (clashes(hs, as) ? ' warn' : '')}>
            {clashes(hs, as) ? 'These two look alike on the field: pick a different set for one team.' : 'The away team starts in whichever of its sets reads apart from the home jersey.'}
          </p>
          <div className="pick-foot">
            <button className="btn" onClick={() => setStep('teams')}>Back</button>
            <button className="btn primary" onClick={() => setStep('positions')}>Next: positions</button>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="screen menu over3d">
      <MenuBackdrop home={setup.home ? setup.mine : setup.opp} away={setup.home ? setup.opp : setup.mine} />
      <div className="title-shade even" />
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
            {whoSwitch('off')}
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
            {whoSwitch('def')}
          </div>
        </div>
        <div className="pick-foot">
          <button className="btn" onClick={() => setStep('uniforms')}>Back</button>
          <button className="btn primary" onClick={start}>Kick off</button>
        </div>
      </div>
    </div>
  )
}
