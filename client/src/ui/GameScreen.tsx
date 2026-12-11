// A full game (M3): you play your offensive position when your team has the ball and your defensive
// position when it doesn't. HUD: scoreboard, your assignment, what just happened, the play call.
import { attackDir, newGame, type GameEvent, type GameState, type Player } from '@efb/sim'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GameRunner } from '../game/runner'
import { input } from '../input/InputManager'
import { cameraShake } from '../render/CameraRig'
import { Scene } from '../render/Scene'
import { TEAM_COLORS } from '../render/teamColors'
import { codeLabel, getSettings, isTouchDevice, updateSettings, useSettings } from '../settings'
import { DevOverlay, StaminaBar, useTicker } from './Hud'
import { PlayCall } from './PlayCall'
import { Radar } from './Radar'
import type { GameSetup } from './PositionPicker'
import { SettingsScreen } from './SettingsScreen'
import { TouchControls, type TouchButton } from './TouchControls'

interface Toast {
  id: number
  text: string
  big: boolean
}

function clock(sec: number) {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function ballOn(s: GameState) {
  const y = s.sit.yardLine
  return y === 50 ? '50' : y < 50 ? `OWN ${y}` : `OPP ${100 - y}`
}

function eventText(s: GameState, e: GameEvent): { text: string; big: boolean } | null {
  const me = s.humanId
  const who = (id: number) => (id >= 0 ? `#${s.players[id].num}` : '')
  switch (e.kind) {
    case 'td':
      return { text: e.text || 'Touchdown!', big: true }
    case 'int':
      return { text: `Intercepted by ${who(e.a)}!`, big: true }
    case 'catch':
      return { text: e.a === me ? 'Caught it!' : `Caught by ${who(e.a)}`, big: false }
    case 'deflect':
      return e.text === 'swatted' ? { text: `Knocked away by ${who(e.a)}`, big: false } : e.text === 'tipped' ? { text: 'Tipped!', big: false } : null
    case 'brokenTackle':
      return { text: e.a === me ? 'Broke a tackle!' : `${who(e.a)} breaks a tackle`, big: false }
    case 'firstDown':
    case 'turnover':
    case 'sub':
    case 'message':
    case 'safety':
      return { text: e.text, big: e.kind === 'turnover' || e.kind === 'safety' }
    case 'whistle':
      return { text: e.text, big: false }
    case 'score':
      // The touchdown itself is announced by its 'td' event.
      return e.text.includes('ouchdown') ? null : { text: e.text, big: true }
    case 'timeout':
      return { text: e.text, big: false }
    case 'penalty':
      return { text: e.text === 'FLAG' ? 'FLAG on the play' : e.text, big: e.text !== 'FLAG' }
    default:
      return null
  }
}

const SPECIAL_LABEL: Record<string, string> = { punt: 'Punt', fg: 'Field goal', xp: 'Extra point', kickoff: 'Kickoff', onside: 'Onside kick', two: '2-pt try' }

/** The final box score: the numbers a broadcast shows at the end. */
function BoxScore({ s }: { s: GameState }) {
  const st = s.stats
  const rows: [string, (t: 0 | 1) => string][] = [
    ['First downs', (t) => String(st.firstDowns[t])],
    ['Passing', (t) => `${st.passComp[t]}/${st.passAtt[t]}, ${st.passYds[t]} yd`],
    ['Rushing', (t) => `${st.rushAtt[t]} for ${st.rushYds[t]} yd`],
    ['Total yards', (t) => String(st.passYds[t] + st.rushYds[t])],
    ['Sacks', (t) => String(st.sacks[t])],
    ['Interceptions', (t) => String(st.ints[t])],
    ['Field goals', (t) => `${st.fgMade[t]}/${st.fgAtt[t]}`],
    ['Punts', (t) => String(st.punts[t])],
    ['Penalties', (t) => `${st.penalties[t]}-${st.penaltyYds[t]}`],
  ]
  return (
    <table className="box">
      <thead>
        <tr><th /><th>{TEAM_COLORS[0].name}</th><th>{TEAM_COLORS[1].name}</th></tr>
      </thead>
      <tbody>
        {rows.map(([k, f]) => (
          <tr key={k}><td>{k}</td><td>{f(0)}</td><td>{f(1)}</td></tr>
        ))}
      </tbody>
    </table>
  )
}

function buttonsFor(s: GameState, p: Player | null): TouchButton[] {
  if (!p) return []
  const ball = s.ball
  const hasBall = ball.state === 'held' && ball.carrier === p.id
  const offense = p.team === s.sit.possession
  const sprint: TouchButton = { id: 'sprint', label: 'SPRINT', cls: 'b-sprint' }
  if (s.phase === 'presnap') {
    return p.ai.tag === 'QB' && offense ? [{ id: 'hike', label: 'HIKE', cls: 'b-hike' }] : []
  }
  if (hasBall && p.ai.tag === 'QB' && !s.play?.passThrown && !s.play?.handedOff && (p.z - (s.play?.losZ ?? 0)) * (s.play?.dir ?? 1) <= 0) {
    const n = s.play?.receivers.length ?? 0
    const pass = [1, 2, 3, 4, 5].slice(0, n).map((i) => ({ id: ('pass' + i) as TouchButton['id'], label: String(i), cls: 'b-p' + i }))
    return [...pass, { id: 'action', label: 'THROW', cls: 'b-action' }, sprint]
  }
  if (hasBall) {
    return [
      sprint,
      { id: 'jukeLeft', label: '◀ JUKE', cls: 'b-jl' },
      { id: 'jukeRight', label: 'JUKE ▶', cls: 'b-jr' },
      { id: 'stiffArm', label: 'STIFF', cls: 'b-stiff' },
      { id: 'dive', label: 'DIVE', cls: 'b-dive' },
      { id: 'jump', label: 'JUMP', cls: 'b-jump' },
    ]
  }
  if (offense) {
    return [{ id: 'action', label: 'HANDS', cls: 'b-action' }, sprint, { id: 'jump', label: 'JUMP', cls: 'b-jump' }, { id: 'dive', label: 'DIVE', cls: 'b-dive' }]
  }
  return [
    { id: 'action', label: 'TACKLE / PICK', cls: 'b-action' },
    { id: 'action2', label: 'SWAT', cls: 'b-swat' },
    sprint,
    { id: 'jump', label: 'JUMP', cls: 'b-jump' },
    { id: 'dive', label: 'DIVE', cls: 'b-dive' },
  ]
}

export function GameScreen({ setup, onQuit }: { setup: GameSetup; onQuit: () => void }) {
  const settings = useSettings()
  const touch = useMemo(isTouchDevice, [])
  const runner = useMemo(() => {
    const q = new URLSearchParams(location.search)
    const seed = Number(q.get('seed')) || (Date.now() >>> 0)
    // Dev: ?team=1 puts you on the team that defends first.
    const team = q.get('team') === '1' ? 1 : 0
    return new GameRunner(newGame({
      seed,
      human: { team, offPos: setup.offPos, defPos: setup.defPos },
      // Dev: ?qs=20 makes quarters 20 s long (to reach the final whistle quickly in tests).
      quarterSeconds: Number(q.get('qs')) || Math.round(getSettings().quarterMinutes * 60),
    }))
  }, [setup])
  const s = runner.state
  const [paused, setPaused] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [third, setThird] = useState(settings.thirdPerson)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [locked, setLocked] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const seen = useRef(0)
  const lastPlayKey = useRef('')
  useTicker(10)

  useEffect(() => {
    runner.getInput = () => input.sample()
  }, [runner])

  useEffect(() => {
    if (!canvas) return
    input.attach(canvas)
    input.onUi = (a) => {
      if (a === 'pause') setPaused((v) => !v)
      if (a === 'camera') setThird((v) => !v)
      if (a === 'minimap') updateSettings({ minimap: !getSettings().minimap })
    }
    const onLock = () => {
      const isLocked = document.pointerLockElement === canvas
      setLocked(isLocked)
      if (!isLocked && !touch && !runner.state.awaitingCall) setPaused(true)
    }
    document.addEventListener('pointerlockchange', onLock)
    return () => {
      document.removeEventListener('pointerlockchange', onLock)
      input.detach()
    }
  }, [canvas, touch, runner])

  useEffect(() => {
    input.refreshBindings()
  }, [settings.keybinds])

  // Things that happened: toasts, and a camera shake when you're in a big hit.
  const fresh = s.events.filter((e) => e.seq > seen.current)
  if (fresh.length) {
    seen.current = fresh[fresh.length - 1].seq
    const add: Toast[] = []
    for (const e of fresh) {
      if (e.kind === 'hit' && (e.a === s.humanId || e.b === s.humanId)) cameraShake.trigger(Math.min(1, 0.4 + Number(e.text) * 0.12))
      const t = eventText(s, e)
      if (t) add.push({ id: e.seq, ...t })
    }
    if (add.length) queueMicrotask(() => setToasts((old) => [...old, ...add].slice(-4)))
  }
  useEffect(() => {
    if (!toasts.length) return
    const id = setTimeout(() => setToasts((old) => old.slice(1)), 3200)
    return () => clearTimeout(id)
  }, [toasts])

  // A new play lined up: face downfield.
  const key = `${s.phase === 'presnap' ? 'P' : ''}${s.play?.snapT ?? ''}${s.play?.losZ ?? ''}${s.humanId}`
  if (s.phase === 'presnap' && key !== lastPlayKey.current) {
    lastPlayKey.current = key
    const me = s.humanId >= 0 ? s.players[s.humanId] : null
    if (me) {
      // Both units face the way their team attacks: downfield for offense, at the offense for defense.
      input.yaw = attackDir(s, me.team) === 1 ? 0 : Math.PI
      input.pitch = -0.08
    }
  }

  const calling = !!s.awaitingCall
  useEffect(() => {
    runner.paused = paused || showSettings
    input.enabled = !runner.paused && !calling
    if ((runner.paused || calling) && document.pointerLockElement) document.exitPointerLock()
  }, [paused, showSettings, runner, calling])

  const me = s.humanId >= 0 ? s.players[s.humanId] : null
  const kb = settings.keybinds
  const resume = () => {
    setPaused(false)
    if (!touch) input.requestLock()
  }
  const off = s.sit.possession
  const sit = s.sit
  const ord = ['1st', '2nd', '3rd', '4th'][sit.down - 1] ?? ''
  const special = s.play && (s.phase === 'presnap' || s.phase === 'live') ? s.play.special : ''
  const goal = sit.yardLine + sit.distance >= 100
  const held = input.heldPass()
  const myUnitBenched = s.human && (s.human.team === off ? s.human.benchedOff : s.human.benchedDef)
  const mine = s.human ? s.players.find((p) => p.human && p.unit === (s.human!.team === off ? 'O' : 'D')) : undefined

  return (
    <div className="play">
      <Scene runner={runner} thirdPerson={third} onCanvas={setCanvas} />
      {!third && me && <div className="crosshair" />}
      <div className="scorebug">
        <span className="sb-team" style={{ background: TEAM_COLORS[0].jersey }}>{TEAM_COLORS[0].name}{off === 0 ? ' ●' : ''}</span>
        <b>{sit.score[0]}</b>
        <span className="sb-team" style={{ background: TEAM_COLORS[1].helmet }}>{TEAM_COLORS[1].name}{off === 1 ? ' ●' : ''}</span>
        <b>{sit.score[1]}</b>
        <span className="sb-q">{sit.quarter > 4 ? 'OT' : `Q${sit.quarter}`} {clock(sit.clock)}</span>
        <span className="sb-dd">{special ? SPECIAL_LABEL[special] : `${ord} & ${goal ? 'Goal' : sit.distance}`}</span>
        <span className="sb-on">{special === 'kickoff' || special === 'onside' ? '' : ballOn(s)}</span>
        <span className="sb-to" title="Timeouts left">
          <i>{'●'.repeat(s.timeouts[0])}</i>
          <i>{'●'.repeat(s.timeouts[1])}</i>
        </span>
      </div>
      {me && s.phase !== 'over' && (
        <div className="assignment">
          <span className="as-pos">{me.pos} #{me.num}</span> {me.ai.label || ''}
        </div>
      )}
      {settings.minimap && s.play && <Radar runner={runner} />}
      {!me && s.play && (s.phase === 'presnap' || s.phase === 'live') && !calling && (
        <div className="assignment watching">
          {myUnitBenched && mine ? `On the sideline catching your breath · stamina ${Math.round(mine.stamina)}%` : 'Watching this play'}
        </div>
      )}
      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className={'toast' + (t.big ? ' big' : '')}>{t.text}</div>)}
      </div>
      {s.phase === 'presnap' && me?.ai.tag === 'QB' && me.team === off && (
        <div className="callout">{touch ? 'Tap HIKE' : `Press ${codeLabel(kb.hike[0])} to hike`}</div>
      )}
      {me && me.charge > 0.02 && (
        <div className="power"><div className="power-fill" style={{ width: `${Math.round(me.charge * 100)}%` }} /></div>
      )}
      {held.slot > 0 && <div className="callout small">{held.lob ? 'Lob' : 'Bullet'} to {held.slot}</div>}
      <StaminaBar runner={runner} />
      <DevOverlay runner={runner} showFps={settings.showFps} />
      {!touch && !locked && !paused && !calling && s.phase !== 'over' && (
        <div className="click-to-play">Click to play</div>
      )}
      {!touch && locked && me && (
        <div className="keys-hint">
          {me.ai.tag === 'QB' && me.team === off
            ? `${codeLabel(kb.pass1[0])}-${codeLabel(kb.pass5[0])} pass to a receiver (hold = lob) · hold ${codeLabel(kb.action[0])} to throw where you look · ${codeLabel(kb.hike[0])} hike`
            : me.team === off
              ? `${codeLabel(kb.action[0])} hands up / catch · ${codeLabel(kb.sprint[0])} sprint · ${codeLabel(kb.jukeLeft[0])}/${codeLabel(kb.jukeRight[0])} juke (double-tap spin) · ${codeLabel(kb.stiffArm[0])} stiff arm · ${codeLabel(kb.dive[0])} dive`
              : `${codeLabel(kb.action[0])} tackle / intercept · ${codeLabel(kb.action2[0])} swat · ${codeLabel(kb.dive[0])} dive tackle · ${codeLabel(kb.jump[0])} jump`}
        </div>
      )}
      {touch && !paused && !calling && s.phase !== 'over' && <TouchControls buttons={buttonsFor(s, me)} onPause={() => setPaused(true)} />}
      {calling && <PlayCall state={s} onDone={() => { if (!touch) input.requestLock() }} />}
      {s.phase === 'over' && (
        <div className="overlay">
          <div className="menu-card">
            <h2>Final{sit.quarter > 5 || s.ot ? ' (OT)' : ''}</h2>
            <p className="final">{TEAM_COLORS[0].name} {sit.score[0]} · {TEAM_COLORS[1].name} {sit.score[1]}</p>
            <BoxScore s={s} />
            <div className="menu-buttons">
              <button className="btn primary" onClick={onQuit}>Main menu</button>
            </div>
          </div>
        </div>
      )}
      {paused && !showSettings && (
        <div className="overlay">
          <div className="menu-card">
            <h2>Paused</h2>
            <div className="menu-buttons">
              <button className="btn primary" onClick={resume}>Resume</button>
              <button className="btn" onClick={() => setThird((v) => !v)}>Camera: {third ? 'Third person' : 'First person'}</button>
              <button className="btn" onClick={() => setShowSettings(true)}>Settings</button>
              <button className="btn" onClick={onQuit}>Quit to menu</button>
            </div>
          </div>
        </div>
      )}
      {showSettings && (
        <div className="overlay solid">
          <SettingsScreen onBack={() => setShowSettings(false)} />
        </div>
      )}
    </div>
  )
}
