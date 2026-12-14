// Play online (D82): create a room or join one with its 4-letter code, pick your team and your two
// positions, and the host picks the matchup and starts. Up to 3 humans a team; the computer plays
// everyone else. When the game starts, the server's first snapshot becomes a NetRunner.
import { NFL_BY_ID, NFL_TEAMS, ONLINE, pickUniforms, teamInfo, uniformsFor, type GameState, type LobbyInfo, type Pos, type Snapshot, type TeamId } from '@efb/sim'
import { useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { NetRunner } from '../net/NetRunner'
import { ask, clearSession, connect, disconnect, myToken, savedName, saveName, savedSession, saveSession, serverUrl } from '../net/connection'
import { paintTeams } from '../render/teamColors'
import { hasCustom, loadCustom } from './CharacterCreator'
import { Kit } from './Kit'
import { savedSetup } from './PositionPicker'
import { TeamBadge } from './TeamSelect'
import { MenuBackdrop } from '../render/MenuBackdrop'

const POS_LABEL: Record<string, string> = {
  QB: 'Quarterback', RB: 'Running back', WR: 'Receiver', TE: 'Tight end', LB: 'Linebacker', CB: 'Cornerback', S: 'Safety', DE: 'Defensive end',
}

/** How long a failed connection is shown as the server waking up. */
const WAKE_MS = 45_000

type Joined = { code: string; seat: number; token: string; lobby: LobbyInfo }

export function OnlineLobby({ onBack, onStart }: { onBack: () => void; onStart: (runner: NetRunner) => void }) {
  const [name, setName] = useState(savedName())
  const [code, setCode] = useState('')
  const [status, setStatus] = useState('Connecting…')
  const [online, setOnline] = useState(false)
  const [error, setError] = useState('')
  const [me, setMe] = useState<{ seat: number; code: string } | null>(null)
  const [lobby, setLobby] = useState<LobbyInfo | null>(null)
  const [useMine, setUseMine] = useState(true)
  const [copied, setCopied] = useState(false)
  const sock = useRef<Socket | null>(null)
  const seatRef = useRef(-1)
  const started = useRef(false)

  useEffect(() => {
    const s = connect()
    sock.current = s
    const up = () => {
      setOnline(true)
      setStatus(`Connected to ${serverUrl()}`)
      // Back after a refresh or a dropped connection: take the seat back.
      const back = savedSession()
      if (back) void enter(ask<Joined>(s, 'join', { code: back.code, name: savedName(), token: myToken(), rejoin: back.token }), true)
    }
    // A sleeping server (Heroku eco) takes up to about 30 s to wake; the socket keeps retrying meanwhile.
    const opened = Date.now()
    const down = () => {
      setOnline(false)
      setStatus(
        Date.now() - opened < WAKE_MS
          ? 'Waking the server… this can take up to 30 seconds.'
          : `Can't reach the server at ${serverUrl()}. Is it running? (npm run server)`,
      )
    }
    if (s.connected) up()
    s.on('connect', up)
    s.on('connect_error', down)
    s.on('disconnect', down)
    s.on('lobby', (l: LobbyInfo) => setLobby(l))
    // The game started: wait for the first full snapshot, then hand over to the game screen.
    const onSnap = (m: Snapshot) => {
      if (started.current || !m.full || seatRef.current < 0) return
      started.current = true
      s.off('snap', onSnap)
      const g = structuredClone(m.full) as GameState
      paintTeams(g.teams)
      onStart(new NetRunner(s, seatRef.current, g))
    }
    s.on('snap', onSnap)
    return () => {
      s.off('connect', up)
      s.off('connect_error', down)
      s.off('disconnect', down)
      s.off('lobby')
      s.off('snap', onSnap)
      if (!started.current) disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function enter(p: Promise<Joined | { error: string }>, quiet = false) {
    setError('')
    const r = await p
    if ('error' in r) {
      if (!quiet) setError(r.error)
      clearSession()
      return
    }
    seatRef.current = r.seat
    setMe({ seat: r.seat, code: r.code })
    setLobby(r.lobby)
    saveSession(r.code, r.token)
  }

  const s = sock.current
  const named = name.trim().slice(0, 16)
  const create = () => {
    if (!s) return
    saveName(named)
    void enter(ask<Joined>(s, 'create', { name: named, token: myToken() }))
  }
  const join = () => {
    if (!s || code.trim().length !== 4) return
    saveName(named)
    void enter(ask<Joined>(s, 'join', { code: code.trim().toUpperCase(), name: named, token: myToken() }))
  }
  const leave = () => {
    s?.emit('leave')
    clearSession()
    setMe(null)
    setLobby(null)
    seatRef.current = -1
  }

  // ── Before a room: name, create or join (D105: a match-lobby look) ──
  if (!me || !lobby) {
    const pre = savedSetup()
    const conn = online ? 'ok' : status.startsWith('Waking') ? 'wake' : 'off'
    return (
      <div className="screen title net-screen">
        <MenuBackdrop home={pre.home ? pre.mine : pre.opp} away={pre.home ? pre.opp : pre.mine} />
        <div className="title-shade net-shade" />
        <div className="net-shell">
          <header className="net-bar">
            <button className="net-back" onClick={onBack} aria-label="Back">‹ <span>Back</span></button>
            <div className="net-title">
              <small>E-Football 3D</small>
              <h2>Online</h2>
            </div>
            <span className={'net-status net-pill ' + conn} title={status}>
              <i />
              {conn === 'ok' ? 'Online' : conn === 'wake' ? 'Waking server' : 'Offline'}
            </span>
          </header>
          {conn !== 'ok' && <p className="net-note">{status}</p>}
          <div className="net-profile">
            <span className="net-avatar big">{initials(named || 'Player')}</span>
            <label className="net-field">
              <span>Player name</span>
              <input value={name} maxLength={16} placeholder="Enter your name" onChange={(e) => setName(e.target.value)} />
            </label>
          </div>
          <div className="net-modes">
            <section className="net-mode create">
              <span className="net-mode-kicker">Host</span>
              <h3>Create a private room</h3>
              <p>Pick the teams and the quarter length, then share the 4-letter code.</p>
              <button className="btn primary big" disabled={!online} onClick={create}>Create a room</button>
            </section>
            <section className="net-mode join">
              <span className="net-mode-kicker">Join</span>
              <h3>Enter a room code</h3>
              <div className="net-code-wrap" onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
                {[0, 1, 2, 3].map((k) => (
                  <span key={k} className={'net-cell' + (code[k] ? ' filled' : '') + (k === Math.min(code.length, 3) ? ' at' : '')}>{code[k] ?? ''}</span>
                ))}
                <input
                  className="net-code"
                  value={code}
                  maxLength={4}
                  aria-label="Room code"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                  onKeyDown={(e) => e.key === 'Enter' && join()}
                />
              </div>
              <button className="btn big" disabled={!online || code.length !== 4} onClick={join}>Join</button>
            </section>
          </div>
          {error && <p className="net-error">{error}</p>}
          <ul className="net-facts">
            <li><b>{ONLINE.maxPerTeam}</b> players a team</li>
            <li><b>CPU</b> plays every open spot</li>
            <li><b>Man</b> coverage: the defender across from you covers you</li>
          </ul>
        </div>
      </div>
    )
  }

  // ── In the lobby ──
  const mine = lobby.seats.find((q) => q.seat === me.seat)
  const host = !!mine?.host
  const teamSeats = (t: TeamId) => lobby.seats.filter((q) => q.team === t)
  const taken = (t: TeamId, pos: Pos, unit: 'off' | 'def') =>
    lobby.seats.filter((q) => q.team === t && q.seat !== me.seat && (unit === 'off' ? q.offPos : q.defPos) === pos).length >= (ONLINE.posLimit[pos] ?? 1)
  const pick = (team: TeamId, offPos: Pos, defPos: Pos, mineToo = useMine) => {
    const custom = mineToo ? [offPos, defPos].filter((p) => hasCustom(p)).map((p) => loadCustom(p)) : []
    s?.emit('pick', { team, offPos, defPos, custom }, (ok: boolean) => !ok && setError('That spot is taken.'))
  }
  const settings = (home: string, away: string, qm: number, uniforms?: [string, string]) => s?.emit('settings', { home, away, quarterMinutes: qm, uniforms })
  const teamName = (t: TeamId) => NFL_BY_ID[t === 0 ? lobby.home : lobby.away]?.name ?? (t === 0 ? 'Home' : 'Away')
  const full = (t: TeamId) => teamSeats(t).filter((q) => q.seat !== me.seat).length >= ONLINE.maxPerTeam
  const copy = () => {
    void navigator.clipboard?.writeText(lobby.code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }).catch(() => {})
  }
  const players = lobby.seats.length

  return (
    <div className="screen title net-screen">
      <MenuBackdrop key={lobby.home + lobby.away} home={lobby.home} away={lobby.away} />
      <div className="title-shade net-shade" />
      <div className="net-shell lobby">
        <header className="net-bar">
          <button className="net-back" onClick={leave} aria-label="Leave room">‹ <span>Leave room</span></button>
          <div className="net-title">
            <small>Private match · {host ? 'you are the host' : 'the host starts the game'}</small>
            <h2>Lobby</h2>
          </div>
          <button className="net-codechip" onClick={copy} title="Copy the room code">
            <small>{copied ? 'Copied!' : 'Room code'}</small>
            <span className="net-room">{lobby.code}</span>
          </button>
        </header>
        <div className="net-teams">
          {([0, 1] as TeamId[]).map((t) => {
            const team = NFL_BY_ID[t === 0 ? lobby.home : lobby.away]
            const seats = teamSeats(t)
            const open = Math.max(0, ONLINE.maxPerTeam - seats.length)
            return (
              <div key={t} className={'net-team' + (mine?.team === t ? ' mine' : '')} style={{ ['--tc' as string]: team?.primary ?? '#1f4fbf', ['--ts' as string]: team?.secondary ?? '#f2c81d' }}>
                <div className="net-team-head">
                  {team && <TeamBadge t={team} size={52} />}
                  <div className="net-team-name">
                    <small>{t === 0 ? 'Home' : 'Away'} · {seats.length}/{ONLINE.maxPerTeam}</small>
                    <b>{teamName(t)}</b>
                    {host && (
                      <select
                        value={t === 0 ? lobby.home : lobby.away}
                        onChange={(e) => (t === 0 ? settings(e.target.value, lobby.away, lobby.quarterMinutes) : settings(lobby.home, e.target.value, lobby.quarterMinutes))}
                        aria-label={`${t === 0 ? 'Home' : 'Away'} team`}
                      >
                        {NFL_TEAMS.map((n) => (
                          <option key={n.id} value={n.id} disabled={n.id === (t === 0 ? lobby.away : lobby.home)}>{n.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  {team ? (() => {
                    // D84: the uniform set; the host picks, everyone sees it.
                    const ti = teamInfo(team)
                    const other = NFL_BY_ID[t === 0 ? lobby.away : lobby.home]
                    const want = lobby.uniforms ?? ['', '']
                    const picked = other ? pickUniforms(t === 0 ? ti : teamInfo(other), t === 0 ? teamInfo(other) : ti, [want[0] || undefined, want[1] || undefined])[t] : uniformsFor(ti)[0].id
                    const u = uniformsFor(ti).find((x) => x.id === picked) ?? uniformsFor(ti)[0]
                    return (
                      <div className="net-uni" title="Uniform">
                        <Kit u={u} size={26} />
                        {host ? (
                          <select
                            value={picked}
                            onChange={(e) => settings(lobby.home, lobby.away, lobby.quarterMinutes, (t === 0 ? [e.target.value, want[1]] : [want[0], e.target.value]) as [string, string])}
                            aria-label={`${t === 0 ? 'Home' : 'Away'} uniform`}
                          >
                            {uniformsFor(ti).map((x) => (
                              <option key={x.id} value={x.id}>{x.label}</option>
                            ))}
                          </select>
                        ) : (
                          <span>{u.label}</span>
                        )}
                      </div>
                    )
                  })() : null}
                </div>
                <ul className="net-seats">
                  {seats.map((q) => (
                    <li key={q.seat} className={(q.seat === me.seat ? 'me' : '') + (q.connected ? '' : ' gone')}>
                      <span className="net-avatar">{initials(q.name)}</span>
                      <b>{q.name}</b>
                      {q.host && <em className="tag host">Host</em>}
                      {q.seat === me.seat && <em className="tag you">You</em>}
                      {!q.connected && <em className="tag away">Reconnecting</em>}
                      <span className="net-posn"><i>{q.offPos}</i><i>{q.defPos}</i></span>
                    </li>
                  ))}
                  {Array.from({ length: open }, (_, k) => (
                    <li key={'open' + k} className="open">
                      <span className="net-avatar">CPU</span>
                      <b>Open spot</b>
                      <span className="net-posn"><small>Computer plays</small></span>
                    </li>
                  ))}
                  {mine && mine.team !== t && (
                    <li className="net-move">
                      <button className="btn small" disabled={full(t)} onClick={() => pick(t, mine.offPos, mine.defPos)}>{full(t) ? 'Team full' : 'Join this team'}</button>
                    </li>
                  )}
                </ul>
              </div>
            )
          })}
          <span className="net-vs">VS</span>
        </div>
        {mine && (
          <div className="net-mine">
            <div className="net-pos">
              <span>Offense</span>
              <div className="seg">
                {ONLINE.offense.map((p) => (
                  <button key={p} className={'chip' + (mine.offPos === p ? ' on' : '')} disabled={taken(mine.team, p, 'off')} onClick={() => pick(mine.team, p, mine.defPos)} title={POS_LABEL[p]}>{p}</button>
                ))}
              </div>
            </div>
            <div className="net-pos">
              <span>Defense</span>
              <div className="seg">
                {ONLINE.defense.map((p) => (
                  <button key={p} className={'chip' + (mine.defPos === p ? ' on' : '')} disabled={taken(mine.team, p, 'def')} onClick={() => pick(mine.team, mine.offPos, p)} title={POS_LABEL[p]}>{p}</button>
                ))}
              </div>
            </div>
            {(hasCustom(mine.offPos) || hasCustom(mine.defPos)) && (
              <label className="net-check">
                <input
                  type="checkbox"
                  checked={useMine}
                  onChange={(e) => {
                    setUseMine(e.target.checked)
                    pick(mine.team, mine.offPos, mine.defPos, e.target.checked)
                  }}
                />
                Play as my created player
              </label>
            )}
          </div>
        )}
        {error && <p className="net-error">{error}</p>}
        <footer className="net-foot">
          <div className="net-qm">
            <span>Quarter length</span>
            {host ? (
              <select value={lobby.quarterMinutes} onChange={(e) => settings(lobby.home, lobby.away, Number(e.target.value))} aria-label="Quarter length">
                {ONLINE.quarterMinutes.map((m) => (
                  <option key={m} value={m}>{m} min</option>
                ))}
              </select>
            ) : (
              <b>{lobby.quarterMinutes} min</b>
            )}
          </div>
          <span className="net-count">{players} {players === 1 ? 'player' : 'players'} in the room</span>
          {host ? (
            <button className="btn primary big net-start" onClick={() => s?.emit('start', {}, (ok: boolean) => !ok && setError('Could not start.'))}>Start game</button>
          ) : (
            <span className="net-wait"><i />Waiting for the host to start</span>
          )}
        </footer>
      </div>
    </div>
  )
}

/** Up to two letters for a player's badge. */
function initials(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean)
  if (!w.length) return '?'
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase()
}
