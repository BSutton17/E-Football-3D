// The play-call screen (D13, rebuilt after E-Football-Two's PlayPicker): shown in the huddle when the human
// is the QB (offense) or the Mike linebacker (defense). Three suggested calls with their play art fill the
// screen, the coach's pick first; "All plays" opens the whole book. Everyone else gets the coach's call.
import {
  DEF_BY_ID, DEF_CALLS, FORMATIONS, FRONT_NAME, PLAYBOOK, PLAY_BY_ID, attackDir, defKind, defenseArt, offenseArt, submitCall, callingSide,
  defenseReason, driveLog, offenseReason, type GameState, type PlayArt,
} from '@efb/sim'
import { useEffect, useMemo, useState } from 'react'
import { PlayArtSvg } from './PlayArt'

const KIND_LABEL: Record<string, string> = { run: 'RUN', pass: 'PASS', pa: 'PLAY ACTION', screen: 'SCREEN' }
type Filter = 'all' | 'run' | 'pass' | 'screen' | 'motion' | 'core'

// D130: browse the book by formation (offense) or front (defense), in book order, with counts.
const OFF_FORMS = (() => {
  const n = new Map<string, number>()
  for (const p of PLAYBOOK) if (p.id !== 'kneel') n.set(p.formation, (n.get(p.formation) ?? 0) + 1)
  return [...n].map(([id, count]) => ({ id, count, name: FORMATIONS[id]?.name ?? id })).sort((a, b) => a.name.localeCompare(b.name))
})()
const DEF_FRONTS = (() => {
  const n = new Map<string, number>()
  for (const d of DEF_CALLS) n.set(d.front, (n.get(d.front) ?? 0) + 1)
  return [...n].map(([id, count]) => ({ id, count, name: FRONT_NAME[id as keyof typeof FRONT_NAME] ?? id }))
})()
const BOOK_N = PLAYBOOK.filter((p) => p.id !== 'kneel').length
const RESULT: Record<string, string> = { incomplete: 'inc', td: 'TD', sack: 'sack', int: 'INT', flag: 'flag' }

interface CardInfo {
  id: string
  name: string
  sub: string
  badge: string
  badgeClass: string
  blurb: string
  art: PlayArt
}

function offCard(id: string, mirror: 1 | -1): CardInfo | null {
  const p = PLAY_BY_ID[id]
  if (!p) return null
  return {
    id, name: p.name, sub: FORMATIONS[p.formation]?.name ?? p.formation, badge: KIND_LABEL[p.kind] + (p.motion ? ' · MOTION' : ''), badgeClass: 'k-' + p.kind,
    blurb: p.blurb, art: offenseArt(id, mirror),
  }
}

function defCard(id: string): CardInfo | null {
  const d = DEF_BY_ID[id]
  if (!d) return null
  const k = defKind(d)
  return { id, name: d.name, sub: FRONT_NAME[d.front], badge: k.toUpperCase(), badgeClass: 'k-' + k, blurb: d.blurb, art: defenseArt(id) }
}

export function PlayCall({ state, onDone, submit }: { state: GameState; onDone: () => void; submit?: (side: 'offense' | 'defense', id: string, mirror: 1 | -1) => boolean }) {
  // Online, each caller sees only his own side (D82).
  const side = callingSide(state)
  const send = (sd: 'offense' | 'defense', id: string, m: 1 | -1) => (submit ? submit(sd, id, m) : submitCall(state, sd, id, m))
  const [flip, setFlip] = useState<1 | -1>(1)
  const [browse, setBrowse] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [form, setForm] = useState('')
  const coach = state.nextCall
  const offDir = attackDir(state, state.sit.possession)
  // The coach's preferred side for this snap; Flip turns every card over.
  const mirror = ((coach?.mirror ?? 1) * flip) as 1 | -1
  // Offense at the bottom for both sides, like Madden (D43): downfield up, the offense's right on the right.
  const fx = -offDir
  const fy = 1

  const offers = side === 'offense' ? state.offers.offense : side === 'defense' ? state.offers.defense : []
  const offerKey = offers.join(',')
  const suggested = useMemo(
    () => offers.map((id) => (side === 'offense' ? offCard(id, mirror) : defCard(id))).filter((c): c is CardInfo => !!c),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offerKey, side, mirror],
  )
  const all = useMemo((): CardInfo[] => {
    if (!browse) return []
    if (side === 'defense') return DEF_CALLS.filter((d) => !form || d.front === form).map((d) => defCard(d.id)).filter((c): c is CardInfo => !!c)
    return PLAYBOOK.filter((p) =>
      p.id !== 'kneel' && (!form || p.formation === form) &&
      (filter === 'all' ? true : filter === 'motion' ? !!p.motion : filter === 'core' ? p.source !== 'efb2' : filter === 'pass' ? p.kind === 'pass' || p.kind === 'pa' : p.kind === filter),
    )
      .map((p) => offCard(p.id, mirror))
      .filter((c): c is CardInfo => !!c)
  }, [browse, filter, form, side, mirror])

  // Keys too (D44): 1–3 call a suggested play, Enter takes the coach's pick.
  useEffect(() => {
    if (!side) return
    const onKey = (e: KeyboardEvent) => {
      const i = e.code.startsWith('Digit') ? Number(e.code.slice(5)) - 1 : -1
      const id = i >= 0 && i < suggested.length && !browse ? suggested[i].id : e.code === 'Enter' ? (side === 'offense' ? coach?.offense : coach?.defense) : undefined
      if (!id) return
      e.preventDefault()
      if (send(side, id, mirror)) onDone()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [side, suggested, browse, coach, mirror, state, onDone])

  if (!side) return null
  const sit = state.sit
  const ord = ['1st', '2nd', '3rd', '4th'][sit.down - 1] ?? `${sit.down}th`
  const situation = `${ord} & ${sit.yardLine + sit.distance >= 100 ? 'Goal' : sit.distance} · ball on ${sit.yardLine <= 50 ? 'own' : 'opp'} ${sit.yardLine <= 50 ? sit.yardLine : 100 - sit.yardLine}`
  const pick = (id: string) => {
    if (send(side, id, mirror)) onDone()
  }
  const coachId = side === 'offense' ? coach?.offense : coach?.defense
  // D130: why the coach likes his pick, and the drive so far.
  const why = coachId ? (side === 'offense' ? offenseReason(state, coachId) : defenseReason(state, coachId)) : ''
  const drive = driveLog(state).slice(-5)

  const card = (c: CardInfo, big: boolean) => (
    // A div, not a <button> (D98): iPhone Safari left a flex <button>'s children at their content width,
    // so the art (all absolutely positioned) was 0 px wide and the cards showed only their names.
    <div key={c.id} role="button" tabIndex={0} className={'pcard ' + c.badgeClass + (big ? ' big' : '') + (c.id === coachId ? ' coach' : '')}
      onClick={() => pick(c.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(c.id) } }}>
      <div className="pcard-art">
        <PlayArtSvg art={c.art} fx={fx} fy={fy} />
        {c.id === coachId && <span className="pcard-coach">COACH'S PICK</span>}
      </div>
      <div className="pcard-text">
        <span className="pc-kind">{big && <kbd>{suggested.indexOf(c) + 1}</kbd>} {c.badge}</span>
        <b>{c.name}</b>
        <span className="pc-form">{c.sub}</span>
        {big && <span className="pc-blurb">{c.blurb}</span>}
      </div>
    </div>
  )

  return (
    <div className="overlay playcall-wrap">
      <div className={'playcall' + (browse ? ' browsing' : '')}>
        <div className="pc-head">
          <h2>{side === 'offense' ? 'Call the play' : 'Call the defense'}</h2>
          <span className="pc-sit">{situation}</span>
          <span className="pc-timer">{Math.max(0, Math.ceil(state.timer))}s</span>
        </div>
        {!browse && (why || drive.length > 0) && (
          <div className="pc-info">
            {why && <span className="pc-why"><b>Coach:</b> {why}</span>}
            {drive.length > 0 && (
              <span className="pc-drive" title={side === 'offense' ? 'This drive' : 'Their drive'}>
                <i>{side === 'offense' ? 'Drive' : 'Their drive'}</i>
                {drive.map((e, k) => (
                  <span key={k} className={'pc-dp' + (e.success ? ' ok' : e.gain < 0 || e.result === 'int' ? ' bad' : '')}>
                    {PLAY_BY_ID[e.off]?.name ?? e.off} {RESULT[e.result] ?? (e.gain >= 0 ? `+${e.gain}` : `${e.gain}`)}
                  </span>
                ))}
              </span>
            )}
          </div>
        )}
        {browse && (
          <div className="pc-tools">
            {side === 'offense' && (['all', 'run', 'pass', 'screen', 'motion', 'core'] as const).map((f) => (
              <button key={f} className={'tab' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>
                {f === 'all' ? `All (${BOOK_N})` : f === 'run' ? 'Runs' : f === 'pass' ? 'Passes' : f === 'screen' ? 'Screens' : f === 'motion' ? 'Motion' : 'Core book'}
              </button>
            ))}
            <select className="pc-form-pick" value={form} onChange={(e) => setForm(e.target.value)} aria-label={side === 'offense' ? 'Formation' : 'Front'}>
              <option value="">{side === 'offense' ? 'Every formation' : 'Every front'}</option>
              {(side === 'offense' ? OFF_FORMS : DEF_FRONTS).map((f) => (
                <option key={f.id} value={f.id}>{f.name} ({f.count})</option>
              ))}
            </select>
          </div>
        )}
        {browse ? <div className="pc-grid">{all.map((c) => card(c, false))}</div> : <div className="pc-three">{suggested.map((c) => card(c, true))}</div>}
        <div className="pc-foot">
          {side === 'offense' && (
            <button className="btn small" onClick={() => setFlip(flip === 1 ? -1 : 1)}>
              Flip ⇄
            </button>
          )}
          <button className="btn small" onClick={() => setBrowse(!browse)}>
            {browse ? 'Back to suggestions' : side === 'offense' ? `All plays (${BOOK_N})` : `All defenses (${DEF_CALLS.length})`}
          </button>
        </div>
      </div>
    </div>
  )
}
