// Team select (D26): your team, the opponent, home or away. All 32 NFL teams from E-Football-Two, shown as
// color badges (the abbreviation in team colors, no logos) with their overall, offense and defense.
import { NFL_TEAMS, type NflTeam } from '@efb/sim'
import { useState } from 'react'

export function TeamBadge({ t, size = 44 }: { t: NflTeam; size?: number }) {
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
      </div>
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
