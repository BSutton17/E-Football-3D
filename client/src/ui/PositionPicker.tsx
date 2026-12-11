// Pick your two positions before kickoff: one on offense, one on defense (VISION.md). The QB calls the
// offense and the middle linebacker calls the defense (D13).
import type { Pos } from '@efb/sim'
import { useState } from 'react'

export interface GameSetup {
  offPos: Pos
  defPos: Pos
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
  const [off, setOff] = useState<Pos>('WR')
  const [def, setDef] = useState<Pos>('CB')
  return (
    <div className="screen menu">
      <div className="menu-card picker">
        <h2>Pick your positions</h2>
        <div className="pick-cols">
          <div>
            <h3>Offense</h3>
            {OFF.map((o) => (
              <button key={o.pos} className={'pick' + (off === o.pos ? ' on' : '')} onClick={() => setOff(o.pos)}>
                <b>{o.label}{o.pos === 'QB' ? ' · calls plays' : ''}</b>
                <small>{o.note}</small>
              </button>
            ))}
          </div>
          <div>
            <h3>Defense</h3>
            {DEF.map((o) => (
              <button key={o.pos} className={'pick' + (def === o.pos ? ' on' : '')} onClick={() => setDef(o.pos)}>
                <b>{o.label}{o.pos === 'LB' ? ' · calls defense' : ''}</b>
                <small>{o.note}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="pick-foot">
          <button className="btn" onClick={onBack}>Back</button>
          <button className="btn primary" onClick={() => onStart({ offPos: off, defPos: def })}>Kick off</button>
        </div>
      </div>
    </div>
  )
}
