// The play-call screen (D13): shown in the huddle when the human is the QB (offense) or the Mike
// linebacker (defense). Everyone else gets the coach's call. The coach's own choice is preselected.
import { DEF_CALLS, FORMATIONS, PLAYBOOK, submitCall, type GameState } from '@efb/sim'
import { useState } from 'react'

const KIND_LABEL: Record<string, string> = { run: 'RUN', pass: 'PASS', pa: 'PLAY ACTION', screen: 'SCREEN' }

export function PlayCall({ state, onDone }: { state: GameState; onDone: () => void }) {
  const side = state.awaitingCall
  const [mirror, setMirror] = useState<1 | -1>(1)
  const [filter, setFilter] = useState<'all' | 'run' | 'pass' | 'screen'>('all')
  if (!side) return null
  const sit = state.sit
  const ord = ['1st', '2nd', '3rd', '4th'][sit.down - 1] ?? `${sit.down}th`
  const situation = `${ord} & ${sit.yardLine + sit.distance >= 100 ? 'Goal' : sit.distance} · ball on ${sit.yardLine <= 50 ? 'own' : 'opp'} ${sit.yardLine <= 50 ? sit.yardLine : 100 - sit.yardLine}`
  const pick = (id: string) => {
    if (submitCall(state, side, id, mirror)) onDone()
  }
  const coach = state.nextCall
  return (
    <div className="overlay playcall-wrap">
      <div className="playcall">
        <div className="pc-head">
          <h2>{side === 'offense' ? 'Call the play' : 'Call the defense'}</h2>
          <span className="pc-sit">{situation}</span>
          <span className="pc-timer">{Math.max(0, Math.ceil(state.timer))}s</span>
        </div>
        {side === 'offense' && (
          <div className="pc-tools">
            {(['all', 'run', 'pass', 'screen'] as const).map((f) => (
              <button key={f} className={'tab' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : f === 'run' ? 'Runs' : f === 'pass' ? 'Passes' : 'Screens'}</button>
            ))}
            <button className={'tab' + (mirror === -1 ? ' on' : '')} onClick={() => setMirror(mirror === 1 ? -1 : 1)}>
              Flip {mirror === -1 ? '◀' : '▶'}
            </button>
          </div>
        )}
        <div className="pc-grid">
          {side === 'offense'
            ? PLAYBOOK.filter((p) => filter === 'all' || (filter === 'pass' ? p.kind === 'pass' || p.kind === 'pa' : p.kind === filter)).map((p) => (
                <button key={p.id} className={'pc-card k-' + p.kind + (coach?.offense === p.id ? ' coach' : '')} onClick={() => pick(p.id)}>
                  <span className="pc-kind">{KIND_LABEL[p.kind]}</span>
                  <b>{p.name}</b>
                  <span className="pc-form">{FORMATIONS[p.formation]?.name}</span>
                  <span className="pc-blurb">{p.blurb}</span>
                </button>
              ))
            : DEF_CALLS.map((d) => (
                <button key={d.id} className={'pc-card k-def' + (coach?.defense === d.id ? ' coach' : '')} onClick={() => pick(d.id)}>
                  <span className="pc-kind">{d.tags.includes('blitz') ? 'BLITZ' : d.tags.includes('man') ? 'MAN' : 'ZONE'}</span>
                  <b>{d.name}</b>
                  <span className="pc-form">{d.front === 'nickel' ? 'Nickel' : '4-3'}</span>
                  <span className="pc-blurb">{d.blurb}</span>
                </button>
              ))}
        </div>
        <div className="pc-foot">
          <button className="btn small" onClick={() => coach && pick(side === 'offense' ? coach.offense : coach.defense)}>
            Coach's call{coach ? `: ${side === 'offense' ? PLAYBOOK.find((p) => p.id === coach.offense)?.name : DEF_CALLS.find((d) => d.id === coach.defense)?.name}` : ''}
          </button>
        </div>
      </div>
    </div>
  )
}
