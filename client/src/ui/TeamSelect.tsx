// Team select (D26): your team, the opponent, home or away. All 32 NFL teams from E-Football-Two, shown as
// badges (the real logo on a light tile in the team's colors, D103; the abbreviation if there's no logo)
// with their overall, offense and defense.
import { NFL_TEAMS, rosterOf, type NflTeam, type RosterRow } from '@efb/sim'
import { useMemo, useState } from 'react'
import { logoUrl } from '../render/logos'

export function TeamBadge({ t, size = 44 }: { t: NflTeam; size?: number }) {
  const url = logoUrl(t.abbr)
  if (url) {
    return (
      <span className="team-badge logo" title={t.name} style={{ borderColor: t.primary, width: size, height: size, padding: Math.max(2, Math.round(size * 0.08)) }}>
        <img src={url} alt={t.abbr} draggable={false} />
      </span>
    )
  }
  return (
    <span className="team-badge" style={{ background: t.primary, borderColor: t.secondary, width: size, height: size, fontSize: size * 0.32 }}>
      {t.abbr}
    </span>
  )
}

const DIVS = ['East', 'North', 'South', 'West']

export function TeamSelect({ mine, opp, home, onChange }: {
  mine: string
  opp: string
  home: boolean
  onChange: (v: { mine: string; opp: string; home: boolean }) => void
}) {
  const [picking, setPicking] = useState<'mine' | 'opp'>('mine')
  const [roster, setRoster] = useState('')
  const me = NFL_TEAMS.find((t) => t.id === mine)!
  const them = NFL_TEAMS.find((t) => t.id === opp)!
  const pick = (id: string) => {
    if (picking === 'mine') {
      const o = id === opp ? NFL_TEAMS.find((t) => t.id !== id)!.id : opp
      onChange({ mine: id, opp: o, home })
      setPicking('opp')
    } else if (id !== mine) onChange({ mine, opp: id, home })
  }
  return (
    <div className="team-select">
      <div className="ts-matchup">
        <button className={'ts-side' + (picking === 'mine' ? ' on' : '')} onClick={() => setPicking('mine')}>
          <TeamBadge t={me} size={52} />
          <span><small>YOU · {home ? 'HOME' : 'AWAY'}</small><b>{me.name}</b><em>OVR {me.ovr} · OFF {me.off} · DEF {me.def}</em></span>
        </button>
        <button className="ts-vs" onClick={() => onChange({ mine, opp, home: !home })} title="Swap home and away">
          {home ? 'vs' : '@'}
          <small>⇄ {home ? 'home' : 'away'}</small>
        </button>
        <button className={'ts-side' + (picking === 'opp' ? ' on' : '')} onClick={() => setPicking('opp')}>
          <TeamBadge t={them} size={52} />
          <span><small>OPPONENT</small><b>{them.name}</b><em>OVR {them.ovr} · OFF {them.off} · DEF {them.def}</em></span>
        </button>
        <button className="btn small" onClick={() => {
          const pool = NFL_TEAMS.filter((t) => t.id !== mine)
          onChange({ mine, opp: pool[Math.floor(Math.random() * pool.length)].id, home })
        }}>Random opponent</button>
        <button className="btn small" onClick={() => setRoster(mine)}>{me.abbr} roster</button>
        <button className="btn small" onClick={() => setRoster(opp)}>{them.abbr} roster</button>
      </div>
      {roster && <RosterView id={roster} onClose={() => setRoster('')} />}
      <div className="ts-hint">{picking === 'mine' ? 'Pick your team' : 'Pick the opponent'}</div>
      <div className="ts-grid">
        {(['AFC', 'NFC'] as const).map((conf) => (
          <div key={conf} className="ts-conf">
            <h4>{conf}</h4>
            {DIVS.map((div) => (
              <div key={div} className="ts-div">
                <span className="ts-divname">{div}</span>
                {NFL_TEAMS.filter((t) => t.conf === conf && t.div === div).map((t) => (
                  <button
                    key={t.id}
                    className={'ts-team' + (t.id === mine ? ' mine' : '') + (t.id === opp ? ' opp' : '')}
                    onClick={() => pick(t.id)}
                    title={t.name}
                  >
                    <TeamBadge t={t} size={36} />
                    <span className="ts-ovr">{t.ovr}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

const GROUPS: { title: string; pos: RosterRow['pos'][] }[] = [
  { title: 'Offense', pos: ['QB', 'RB', 'FB', 'WR', 'TE', 'T', 'G', 'C'] },
  { title: 'Defense', pos: ['DE', 'DT', 'LB', 'CB', 'S'] },
  { title: 'Specialists', pos: ['K', 'P'] },
]
const POS_NAME: Record<string, string> = {
  QB: 'Quarterbacks', RB: 'Running backs', FB: 'Fullback', WR: 'Wide receivers', TE: 'Tight ends', T: 'Tackles', G: 'Guards', C: 'Centers',
  DE: 'Edge', DT: 'Interior line', LB: 'Linebackers', CB: 'Cornerbacks', S: 'Safeties', K: 'Kicker', P: 'Punter',
}

/** The whole roster (D99): every position in depth order, the returners marked. */
function RosterView({ id, onClose }: { id: string; onClose: () => void }) {
  const t = NFL_TEAMS.find((q) => q.id === id)!
  const rows = useMemo(() => rosterOf(id), [id])
  const krs = rows.filter((r) => r.kr).sort((a, b) => a.kr - b.kr)
  const prs = rows.filter((r) => r.pr).sort((a, b) => a.pr - b.pr)
  const line = (r: RosterRow, k: number) => (
    <li key={k} className={r.starter ? 'starter' : ''}>
      <span className="rv-num">{r.num}</span>
      <span className="rv-name">{r.name || '—'}</span>
      <span className="rv-ovr">{r.ovr}</span>
    </li>
  )
  return (
    <div className="overlay roster-wrap" onClick={onClose}>
      <div className="roster-view" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <TeamBadge t={t} size={40} />
          <b>{t.name}</b>
          <span className="rv-count">{rows.length} players</span>
          <button className="btn small" onClick={onClose}>Close</button>
        </div>
        <div className="rv-body">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h4>{g.title}</h4>
              {g.pos.map((pos) => {
                const ps = rows.filter((r) => r.pos === pos).sort((a, b) => a.depth - b.depth)
                if (!ps.length) return null
                return (
                  <div key={pos} className="rv-pos">
                    <h5>{POS_NAME[pos]}</h5>
                    <ul>{ps.map(line)}</ul>
                  </div>
                )
              })}
              {g.title === 'Specialists' && (
                <>
                  <div className="rv-pos"><h5>Kick returners</h5><ul>{krs.map(line)}</ul></div>
                  <div className="rv-pos"><h5>Punt returner</h5><ul>{prs.map(line)}</ul></div>
                </>
              )}
            </section>
          ))}
        </div>
        <p className="rv-note">Starters in bold, then the backups in depth-chart order. Kick and punt units use the backups and the real returners; on a kick you play whoever is in your spot.</p>
      </div>
    </div>
  )
}
