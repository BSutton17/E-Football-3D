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

  // ── Before a room: name, create or join ──
  if (!me || !lobby) {
    return (
      <div className="screen menu">
        <div className="menu-card picker online">
          <h2>Play online</h2>
          <p className={'net-status' + (online ? ' ok' : '')}>{status}</p>
          <label className="net-field">
            <span>Your name</span>
            <input value={name} maxLength={16} placeholder="Name" onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="net-actions">
            <button className="btn primary" disabled={!online} onClick={create}>Create a room</button>
            <span className="net-or">or</span>
            <input className="net-code" value={code} maxLength={4} placeholder="CODE" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && join()} />
            <button className="btn" disabled={!online || code.length !== 4} onClick={join}>Join</button>
          </div>
          {error && <p className="net-error">{error}</p>}
          <p className="hint">Up to 3 players a team; the computer plays everyone else. On a man call, a defender lined up across from another player covers him; on a zone call he plays his zone.</p>
          <div className="pick-foot">
            <button className="btn" onClick={onBack}>Back</button>
          </div>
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

  return (
    <div className="screen menu">
      <div className="menu-card picker wide online">
        <div className="net-head">
          <h2>Room <span className="net-room">{lobby.code}</span></h2>
          <span className="hint">Share the code. {host ? 'You are the host.' : 'The host starts the game.'}</span>
        </div>
        <div className="net-teams">
          {([0, 1] as TeamId[]).map((t) => {
            const team = NFL_BY_ID[t === 0 ? lobby.home : lobby.away]
            return (
              <div key={t} className="net-team" style={{ borderColor: team?.primary }}>
                <div className="net-team-head" style={{ background: team?.primary }}>
                  <b>{teamName(t)}</b>
                  <small>{t === 0 ? 'Home' : 'Away'} · {teamSeats(t).length}/{ONLINE.maxPerTeam}</small>
                  {host ? (
                    <select
                      value={t === 0 ? lobby.home : lobby.away}
                      onChange={(e) => (t === 0 ? settings(e.target.value, lobby.away, lobby.quarterMinutes) : settings(lobby.home, e.target.value, lobby.quarterMinutes))}
                      aria-label={`${t === 0 ? 'Home' : 'Away'} team`}
                    >
                      {NFL_TEAMS.map((n) => (
                        <option key={n.id} value={n.id} disabled={n.id === (t === 0 ? lobby.away : lobby.home)}>{n.name}</option>
                      ))}
                    </select>
                  ) : null}
                </div>
                {team ? (() => {
                  // D84: the uniform set; the host picks, everyone sees it.
                  const ti = teamInfo(team)
                  const other = NFL_BY_ID[t === 0 ? lobby.away : lobby.home]
                  const want = lobby.uniforms ?? ['', '']
                  const picked = other ? pickUniforms(t === 0 ? ti : teamInfo(other), t === 0 ? teamInfo(other) : ti, [want[0] || undefined, want[1] || undefined])[t] : uniformsFor(ti)[0].id
                  const u = uniformsFor(ti).find((x) => x.id === picked) ?? uniformsFor(ti)[0]
                  return (
                    <div className="net-uni">
                      <Kit u={u} size={22} />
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
                <ul className="net-seats">
                  {teamSeats(t).map((q) => (
                    <li key={q.seat} className={q.seat === me.seat ? 'me' : ''}>
                      <b>{q.name}{q.host ? ' ★' : ''}{q.seat === me.seat ? ' (you)' : ''}</b>
                      <span>{q.offPos} / {q.defPos}</span>
                      {!q.connected && <em>away</em>}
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
        </div>
        {mine && (
          <div className="net-mine">
            <div className="net-pos">
              <span>Offense</span>
              {ONLINE.offense.map((p) => (
                <button key={p} className={'chip' + (mine.offPos === p ? ' on' : '')} disabled={taken(mine.team, p, 'off')} onClick={() => pick(mine.team, p, mine.defPos)} title={POS_LABEL[p]}>{p}</button>
              ))}
            </div>
            <div className="net-pos">
              <span>Defense</span>
              {ONLINE.defense.map((p) => (
                <button key={p} className={'chip' + (mine.defPos === p ? ' on' : '')} disabled={taken(mine.team, p, 'def')} onClick={() => pick(mine.team, mine.offPos, p)} title={POS_LABEL[p]}>{p}</button>
              ))}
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
        <div className="pick-foot">
          <button className="btn" onClick={leave}>Leave room</button>
          {host ? (
            <>
              <label className="net-qm">
                Quarters
                <select value={lobby.quarterMinutes} onChange={(e) => settings(lobby.home, lobby.away, Number(e.target.value))}>
                  {ONLINE.quarterMinutes.map((m) => (
                    <option key={m} value={m}>{m} min</option>
                  ))}
                </select>
              </label>
              <button className="btn primary" onClick={() => s?.emit('start', {}, (ok: boolean) => !ok && setError('Could not start.'))}>Start game</button>
            </>
          ) : (
            <span className="hint">Waiting for the host to start · {lobby.quarterMinutes}-minute quarters</span>
          )}
        </div>
      </div>
    </div>
  )
}
