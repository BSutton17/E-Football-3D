// A full game (M3): you play your offensive position when your team has the ball and your defensive
// position when it doesn't. HUD: scoreboard, your assignment, what just happened, the play call.
import { useFoldState } from '../device/foldable'
import { attackDir, callingSide, devRecall, startCelebration, submitCall, canCallForBall, PERIOD_BREAK, PLAY_CLOCK, crowdPressure, jamTarget, newGame, PLAY_BY_ID, tagOf, leaders, statLine, viewHuman, type GameEvent, type GameState, type Player } from '@efb/sim'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GameRunner } from '../game/runner'
import { input } from '../input/InputManager'
import { cameraShake } from '../render/CameraRig'
import { Scene } from '../render/Scene'
import { paintTeams, TEAM_COLORS, textOn } from '../render/teamColors'
import { logoUrl } from '../render/logos'
import { codeLabel, getSettings, useTouch, updateSettings, useSettings } from '../settings'
import { BallIndicator, CelebrationOverlay, DevOverlay, ReplayOverlay, StaminaBar, useTicker } from './Hud'
import { loadCustom } from './CharacterCreator'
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

/** Results worth a toast when nobody in particular is told (D95): a kick's outcome, a missed kick or
 *  try, overtime, the end of the game. Everything else of that kind (hard counts, the play clock, the
 *  two-minute warning, quarter ends with their own screen) stays off the screen. */
const RESULT_MESSAGE = /^(Return to the|Touchback|Punt out of bounds|Kick (short|out of bounds)|Fair catch at|Punt downed|Blocked kick|BLOCKED|Two-point try fails|Overtime|Final)|NO GOOD/

/**
 * What a toast says (D95, the user: "You don't have to say every thing that happened. Mostly just who
 * caught the ball, and the result of the play."): the catch, an interception, a touchdown, a turnover,
 * a score, a penalty's result, a kick's result, and answers to your own actions (a call for the ball,
 * a jam, keeping a back in, being subbed). Gains, sacks and first downs are on the result banner.
 */
function eventText(s: GameState, e: GameEvent): { text: string; big: boolean } | null {
  const me = s.humanId
  const who = (id: number) => (id >= 0 ? tagOf(s.players[id]) : '')
  switch (e.kind) {
    case 'td':
      return { text: e.text || 'Touchdown!', big: true }
    case 'int':
      return { text: `Intercepted by ${who(e.a)}!`, big: true }
    case 'catch':
      return { text: e.a === me ? 'Caught it!' : `Caught by ${who(e.a)}`, big: false }
    case 'turnover':
      // An interception already has its own toast.
      return e.text === 'Interception' ? null : { text: e.text, big: true }
    case 'safety':
      return { text: e.text, big: true }
    case 'message':
    case 'sub':
      if (me >= 0 && e.a === me) return { text: e.text, big: false }
      return RESULT_MESSAGE.test(e.text) ? { text: e.text, big: false } : null
    case 'score':
      // The touchdown itself is announced by its 'td' event.
      return e.text.includes('ouchdown') ? null : { text: e.text, big: true }
    case 'penalty':
      return e.text === 'FLAG' ? null : { text: e.text, big: true }
    default:
      return null
  }
}

/** The big, easy-to-read result of the play that just ended (the user's request). `offTeam` is the team
 *  that had the ball at the snap (possession may have changed by the time this is shown). */
function resultBanner(s: GameState, offTeam: number): { main: string; sub: string; tone: 'good' | 'bad' | 'neutral' } | null {
  const play = s.play
  if (!play || !play.result || (play.special && play.special !== 'two')) return null
  const firstDown = s.events.some((e) => e.kind === 'firstDown' && e.tick >= s.tick - 3)
  const y = play.yards
  let main: string
  let goodForOffense: boolean
  if (play.turnover) {
    main = 'TURNOVER'
    goodForOffense = false
  } else {
    switch (play.result) {
      case 'td': main = 'TOUCHDOWN'; goodForOffense = true; break
      case 'safety': main = 'SAFETY'; goodForOffense = false; break
      case 'incomplete': main = 'INCOMPLETE'; goodForOffense = false; break
      case 'sack': main = `SACK, LOSS OF ${Math.abs(y)}`; goodForOffense = false; break
      default:
        main = y > 0 ? `GAIN OF ${y}` : y < 0 ? `LOSS OF ${-y}` : 'NO GAIN'
        goodForOffense = y > 0
    }
  }
  const vh = viewHuman(s)
  const tone = !vh ? 'neutral' : goodForOffense === (vh.team === offTeam) ? 'good' : 'bad'
  const sub = firstDown && play.result !== 'td' && !play.turnover ? 'FIRST DOWN' : ''
  return { main, sub, tone }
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

/** Your two players' games (offense and defense), one line each. */
function MyGame({ s }: { s: GameState }) {
  const mine = s.players.filter((p) => p.human)
  if (!mine.length) return null
  return (
    <div className="mygame">
      {mine.map((p) => (
        <div key={p.id}>
          <b>{p.pos} {tagOf(p)}</b>
          <span>{statLine(s.pstats[p.id])}</span>
        </div>
      ))}
    </div>
  )
}

/** Between periods (D78): END OF Q1 / HALFTIME / OVERTIME over the field. Halftime has the score, each
 *  team's leaders and your own line, and you can skip it; a quarter break is a five-second breather. */
function PeriodBreak({ s, touch }: { s: GameState; touch: boolean }) {
  const b = s.periodBreak!
  const half = b.kind === 'halftime'
  const canSkip = half && b.age > PERIOD_BREAK.skipAfter
  const skip = () => {
    if (!canSkip) return
    input.press('hike')
    input.release('hike')
  }
  const title = half ? 'Halftime' : b.kind === 'overtime' ? 'Overtime' : `End of Q${b.ended}`
  return (
    <div className={'period-break' + (half ? ' half' : '')} onPointerDown={skip}>
      <div className="pb-title">{title}</div>
      <div className="pb-score">
        <span>{TEAM_COLORS[0].name} {s.sit.score[0]}</span>
        <span className="pb-dash">–</span>
        <span>{s.sit.score[1]} {TEAM_COLORS[1].name}</span>
      </div>
      {half && (
        <div className="pb-stats">
          <Leaders s={s} top={3} />
          <MyGame s={s} />
        </div>
      )}
      <div className="pb-foot">
        {canSkip ? (touch ? 'Tap to continue' : 'Click to continue') : ''} {half ? `· second half in ${Math.ceil(b.t)}s` : ''}
      </div>
    </div>
  )
}

/** Each team's leaders: passing, rushing, receiving, tackles, and big defensive plays. */
function Leaders({ s, top }: { s: GameState; top?: number }) {
  return (
    <div className="leaders">
      {([0, 1] as const).map((t) => (
        <div key={t}>
          <h3>{TEAM_COLORS[t].name}</h3>
          {leaders(s, t).slice(0, top ?? 99).map((l) => (
            <div key={l.label + l.player.id} className={l.player.human ? 'ld me' : 'ld'}>
              <small>{l.label}</small>
              <span>{l.line}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function buttonsFor(s: GameState, p: Player | null): TouchButton[] {
  if (!p) return []
  const ball = s.ball
  const hasBall = ball.state === 'held' && ball.carrier === p.id
  const offense = p.team === s.sit.possession
  const sprint: TouchButton = { id: 'sprint', label: 'SPRINT', cls: 'b-sprint' }
  if (s.phase === 'presnap') {
    if (p.ai.tag === 'QB' && offense) {
      // The receivers' numbers too: double-tap a back's or tight end's to keep him in to block (D74).
      const n = s.play && !s.play.special ? s.play.receivers.length : 0
      const nums = [1, 2, 3, 4, 5].slice(0, n).map((i) => ({ id: ('pass' + i) as TouchButton['id'], label: String(i), cls: 'b-p' + i + ' b-q' + i }))
      // With motion running (D96) the button snaps it early.
      const moving = !!s.play?.motion && s.play.motion.t >= 0
      return [{ id: 'hike', label: moving ? 'SNAP' : 'HIKE', cls: 'b-hike' }, ...nums]
    }
    // Defenders can move before the snap, sprinting too (D67).
    return !offense && s.play && !s.play.special ? [sprint] : []
  }
  // Between plays there's nothing to press (D68).
  if (s.phase !== 'live') return []
  if (hasBall && p.ai.tag === 'QB' && !s.play?.passThrown && !s.play?.handedOff && (p.z - (s.play?.losZ ?? 0)) * (s.play?.dir ?? 1) <= 0) {
    const n = s.play?.receivers.length ?? 0
    const pass = [1, 2, 3, 4, 5].slice(0, n).map((i) => ({ id: ('pass' + i) as TouchButton['id'], label: String(i), cls: 'b-p' + i }))
    return [...pass, { id: 'action', label: 'THROW', cls: 'b-action' }, sprint]
  }
  if (p.engaged >= 0 && !offense) {
    return [
      { id: 'action', label: p.pos === 'DE' || p.pos === 'DT' ? 'POWER' : 'FIGHT', cls: 'b-action' },
      { id: 'jukeLeft', label: '◀ SWIM', cls: 'b-jl' },
      { id: 'jukeRight', label: 'SWIM ▶', cls: 'b-jr' },
    ]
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
  // Kicks: the receiving team (not "offense" until it has the ball) catches the kick.
  const kick = s.play?.special === 'kickoff' || s.play?.special === 'punt' || s.play?.special === 'onside'
  if (kick && !offense && ball.state !== 'held') {
    return [{ id: 'action', label: 'CATCH', cls: 'b-action' }, sprint, { id: 'jump', label: 'JUMP', cls: 'b-jump' }]
  }
  // A teammate is returning it: block for him (tap BLOCK with a man in front of you, D50).
  if (kick && ball.state === 'held' && ball.carrier >= 0 && s.players[ball.carrier]?.team === p.team) return [{ id: 'action', label: 'BLOCK', cls: 'b-action' }, sprint]
  // Free look toggle (D44) for route runners and cover men; on a phone it's the ball cam (D124).
  const look: TouchButton = { id: 'freeLook', label: 'BALL CAM', cls: 'b-look' }
  // Hand fighting at the line (D61): jam / shove the man in front, or rip free when held up.
  const fight = p.jamT > 0 ? 'RIP' : jamTarget(s, p) ? (offense ? 'SHOVE' : 'JAM') : ''
  if (offense) {
    return [{ id: 'action', label: fight || (blockingNow(s, p) ? 'BLOCK' : canCallForBall(s, p) ? 'CALL' : 'HANDS'), cls: 'b-action' }, sprint, { id: 'jump', label: 'JUMP', cls: 'b-jump' }, { id: 'dive', label: 'DIVE', cls: 'b-dive' }, ...(p.ai.role === 'route' ? [look] : [])]
  }
  return [
    ...(p.ai.role === 'man' || p.ai.role === 'zone' ? [look] : []),
    { id: 'action', label: fight || (ball.state === 'air' ? 'PICK' : 'TACKLE'), cls: 'b-action' },
    { id: 'action2', label: 'SWAT', cls: 'b-swat' },
    sprint,
    { id: 'jump', label: 'JUMP', cls: 'b-jump' },
    { id: 'dive', label: 'DIVE', cls: 'b-dive' },
  ]
}

/** On offense with a block to make (D50): a blocking assignment, or a teammate has the ball. */
function blockingNow(s: GameState, p: Player): boolean {
  if (s.ball.state === 'air') return false
  const r = p.ai.role
  if (r === 'passPro' || r === 'runBlock' || r === 'screenBlock') return true
  const c = s.ball.state === 'held' ? s.players[s.ball.carrier] : null
  return !!c && c.team === p.team && c.id !== p.id && (c.ai.tag !== 'QB' || !!s.play?.scramble)
}

/** The team's logo on the scoreboard (D103), on a small white disc so it reads on any team color. */
function SbLogo({ abbr }: { abbr: string }) {
  const url = logoUrl(abbr)
  return url ? <img className="sb-logo" src={url} alt="" draggable={false} /> : null
}

export function GameScreen({ setup, net, onQuit: quit }: { setup: GameSetup; net?: GameRunner; onQuit: () => void }) {
  const settings = useSettings()
  const touch = useTouch()
  const runner = useMemo(() => {
    // Online (D82): the lobby made the runner from the server's first snapshot.
    if (net) return net
    const q = new URLSearchParams(location.search)
    const seed = Number(q.get('seed')) || (Date.now() >>> 0)
    // Your team is the home team (index 0) or the away team (1). Dev: ?team=1 forces the away side.
    const team = q.get('team') === '1' ? 1 : q.get('team') === '0' ? 0 : setup.home ? 0 : 1
    const teams: [string, string] = team === 0 ? [setup.mine, setup.opp] : [setup.opp, setup.mine]
    const g = newGame({
      seed,
      teams,
      uniforms: [setup.uni?.[teams[0]], setup.uni?.[teams[1]]],
      human: {
        team, offPos: setup.offPos, defPos: setup.defPos,
        custom: [...(setup.createOff ? [loadCustom(setup.offPos)] : []), ...(setup.createDef ? [loadCustom(setup.defPos)] : [])],
      },
      // Dev: ?qs=20 makes quarters 20 s long (to reach the final whistle quickly in tests).
      quarterSeconds: Number(q.get('qs')) || Math.round(getSettings().quarterMinutes * 60),
    })
    // Repaint before the scene mounts: uniforms, end zones and the crowd read TEAM_COLORS.
    paintTeams(g.teams)
    return new GameRunner(g)
  }, [setup, net])
  const onQuit = () => {
    runner.leave()
    quit()
  }
  const s = runner.state
  const [paused, setPaused] = useState(false)
  // iPhone Duo (D100): folding it pauses the game, like leaving the page; the unfold screen covers it.
  const fold = useFoldState(settings.foldable)
  useEffect(() => {
    if (fold.duo && !fold.unfolded && runner.state.phase !== 'over') {
      input.releaseLock()
      setPaused(true)
    }
  }, [fold.duo, fold.unfolded, runner])
  const [finalTab, setFinalTab] = useState<'team' | 'players'>('team')
  const [showSettings, setShowSettings] = useState(false)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [locked, setLocked] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const seen = useRef(0)
  const lastPlayKey = useRef('')
  // Online (D92): pausing pauses the game for everyone (the server holds it); clicking away or hiding
  // the page only opens this screen's menu, as before.
  const np = runner.online ? s.netPause : null
  const netPaused = !!np && np.resumeIn <= 0
  const togglePause = useRef(() => {})
  togglePause.current = () => {
    if (!runner.online) return setPaused((v) => !v)
    const p = runner.state.netPause
    if (p && p.resumeIn <= 0) {
      runner.resumeAll()
      setPaused(false)
    } else if (!p) {
      runner.pauseAll()
      setPaused(true)
    }
  }
  // Someone else resumed (or the pause ran out): close the menu here too.
  const wasNetPaused = useRef(false)
  useEffect(() => {
    if (wasNetPaused.current && !netPaused) setPaused(false)
    wasNetPaused.current = netPaused
  }, [netPaused])
  useTicker(10)

  useEffect(() => {
    runner.getInput = () => input.sample()
    // Dev builds and ?dev=1: expose the runner for debugging and the Playwright checks.
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('dev')) Object.assign(window as unknown as Record<string, unknown>, { __runner: runner, __input: input, __recall: () => devRecall(runner.state), __call: (side: 'offense' | 'defense', id: string) => submitCall(runner.state, side, id), __celebrate: (id: number) => startCelebration(runner.state, id, 'td') })
  }, [runner])

  useEffect(() => {
    if (!canvas) return
    input.attach(canvas)
    input.onUi = (a) => {
      if (a === 'pause') togglePause.current()
      if (a === 'minimap') updateSettings({ minimap: !getSettings().minimap })
      if (a === 'timeout') runner.timeout()
    }
    const onLock = () => {
      const isLocked = document.pointerLockElement === canvas
      setLocked(isLocked)
      // Lost the lock without asking for it (Esc) during a play: pause. Letting go on purpose
      // (pre-snap, menus) is not a pause.
      if (!isLocked && !input.takeReleasing() && !touch && input.wantLock) setPaused(true)
    }
    // Clicking away to another window pauses the game (and lets go of the mouse).
    input.onWindowBlur = () => {
      if (!touch && runner.state.phase !== 'over') setPaused(true)
    }
    document.addEventListener('pointerlockchange', onLock)
    const onHidden = () => {
      if (document.visibilityState !== 'visible') {
        input.releaseLock()
        if (runner.state.phase !== 'over') setPaused(true)
      }
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      document.removeEventListener('pointerlockchange', onLock)
      document.removeEventListener('visibilitychange', onHidden)
      input.onWindowBlur = () => {}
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
  // (Keyed on the play's own seed: an incompletion lines up on the same spot, and the view must still reset.)
  const key = `${s.phase === 'presnap' ? 'P' : ''}${s.play?.noise ?? ''}:${s.humanId}`
  if (s.phase === 'presnap' && key !== lastPlayKey.current) {
    lastPlayKey.current = key
    const me = s.humanId >= 0 ? s.players[s.humanId] : null
    if (me) {
      // Both units face the way their team attacks: downfield for offense, at the offense for defense.
      input.yaw = attackDir(s, me.team) === 1 ? 0 : Math.PI
      input.pitch = -0.08
    }
  }

  // The result banner: the offense at the snap, then the banner for the dead-ball time after the play.
  const offAtSnap = useRef(0)
  if (s.phase === 'live') offAtSnap.current = s.sit.possession
  const banner = s.phase === 'dead' && s.phaseT < 2.4 ? resultBanner(s, offAtSnap.current) : null

  const calling = !!callingSide(s)
  const viewer = viewHuman(s)
  const deciding = !!s.decision && !!viewer && s.decision.team === viewer.team
  // A 4th-down call by keyboard too (1, 2… or Enter for the coach's call), so no mouse is needed.
  useEffect(() => {
    if (!deciding) return
    const onKey = (e: KeyboardEvent) => {
      const d = runner.state.decision
      if (!d) return
      const i = e.code.startsWith('Digit') ? Number(e.code.slice(5)) - 1 : -1
      if (i >= 0 && i < d.options.length) runner.decide(d.options[i].id)
      else if (e.code === 'Enter') runner.decide(d.coach)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [deciding, runner])
  useEffect(() => {
    runner.paused = paused || showSettings
    input.enabled = !runner.paused && !np && !calling && !deciding
  }, [paused, showSettings, runner, calling, deciding, np])

  const me = s.humanId >= 0 ? s.players[s.humanId] : null
  // The mouse (D44, D54): every position, the QB too, stays locked to the view the whole game; the QB
  // hikes with a click (twice: hard count) and sets power with the wheel or keys. Escape pauses and
  // gives the mouse back; menus (the play call, a 4th-down call) free it too, and keys work there as well.
  const wantLock = !touch && !!me && !paused && !netPaused && !showSettings && !calling && !deciding && s.phase !== 'over'
  useEffect(() => {
    input.wantLock = wantLock
    if (wantLock) input.requestLock()
    else input.releaseLock()
  }, [wantLock])
  // Receivers' free look: WASD follows the heading at the snap while running a route.
  const snapYaw = useRef({ snapT: -1, yaw: 0 })
  if (s.phase === 'live' && s.play && snapYaw.current.snapT !== s.play.snapT) {
    snapYaw.current = { snapT: s.play.snapT, yaw: input.yaw }
    input.freeLookOn = settings.freeLookAtSnap
    input.freeLookYaw = input.yaw
    // Phones: every play starts at full speed (SPRINT is a toggle there, D38).
    if (touch) input.touchSprint = true
  }
  // Receivers on a route and DBs in coverage (D23): until someone has the ball after the throw.
  const covering = !!me && me.team !== s.sit.possession && (me.ai.role === 'man' || me.ai.role === 'zone')
  const runningRoute = !!me && me.ai.role === 'route' && me.team === s.sit.possession
  const carrierNow = s.ball.state === 'held' ? s.players[s.ball.carrier] : null
  const routing = s.phase === 'live' && !!me && (runningRoute || covering) &&
    !(carrierNow && (carrierNow.id === me.id || (covering && carrierNow.ai.tag !== 'QB')))
  // Free look (E): keep running the way you were going when you turned it on; the mouse just looks.
  input.moveYaw = routing && input.freeLookOn ? input.freeLookYaw : null
  // Phone assists (D91): the view follows the ball and the carrier, forward runs to the catch spot.
  input.touch = touch
  input.assist = touch && settings.phoneAssist
  input.assistLook = settings.assistLook
  input.assistCatchSpot = settings.assistCatchSpot
  input.assistSteer = settings.assistSteer
  input.assistSteerRoute = settings.assistSteerRoute
  runner.replaysOn = settings.replays
  const freeLooking = routing && input.freeLookOn
  // The ball cam acts the frame the button is tapped (assist.ts reads freeLookOn itself).
  input.ballCam = touch && routing
  // The human QB before the snap: a single hike waits a moment in case it's a double-tap hard count.
  input.hikeGate = s.phase === 'presnap' && !!me && me.ai.tag === 'QB' && me.team === s.sit.possession && !s.play?.special
  const kb = settings.keybinds
  const resume = () => {
    if (netPaused) runner.resumeAll()
    setPaused(false)
    if (!touch && wantLock) input.requestLock()
  }
  const off = s.sit.possession
  const sit = s.sit
  const ord = ['1st', '2nd', '3rd', '4th'][sit.down - 1] ?? ''
  const special = s.play && (s.phase === 'presnap' || s.phase === 'live') ? s.play.special : ''
  const goal = sit.yardLine + sit.distance >= 100
  const held = input.heldPass()
  const myUnitBenched = viewer && (viewer.team === off ? viewer.benchedOff : viewer.benchedDef)
  const mine = viewer ? s.players.find((p) => p.human && p.seat === viewer.seat && p.unit === (viewer.team === off ? 'O' : 'D')) : undefined

  return (
    <div className={"play" + (runner.replaying ? " replaying" : "") + ((runner.state.celebration?.dance ?? -1) >= 0 ? " celebrating" : "")}>
      <Scene runner={runner} onCanvas={setCanvas} />
      {me && <div className="crosshair" />}
      <div className="scorebug">
        <span className="sb-team" style={{ background: TEAM_COLORS[0].jersey, color: textOn(TEAM_COLORS[0].jersey), textShadow: textOn(TEAM_COLORS[0].jersey) === '#111111' ? 'none' : undefined }}><SbLogo abbr={TEAM_COLORS[0].name} />{TEAM_COLORS[0].name}{off === 0 ? ' ●' : ''}</span>
        <b>{sit.score[0]}</b>
        <span className="sb-team" style={{ background: TEAM_COLORS[1].helmet, color: textOn(TEAM_COLORS[1].helmet), textShadow: textOn(TEAM_COLORS[1].helmet) === '#111111' ? 'none' : undefined }}><SbLogo abbr={TEAM_COLORS[1].name} />{TEAM_COLORS[1].name}{off === 1 ? ' ●' : ''}</span>
        <b>{sit.score[1]}</b>
        <span className="sb-q">{sit.quarter > 4 ? 'OT' : `Q${sit.quarter}`} {clock(s.clockShow ?? sit.clock)}</span>
        {s.pcRun && s.phase !== 'live' && s.phase !== 'over' && !s.periodBreak && (
          <span className={"sb-pc" + (sit.playClock <= PLAY_CLOCK.red ? ' red' : '')} title="Play clock">{Math.ceil(sit.playClock)}</span>
        )}
        <span className="sb-dd">{special ? SPECIAL_LABEL[special] : `${ord} & ${goal ? 'Goal' : sit.distance}`}</span>
        <span className="sb-on">{special === 'kickoff' || special === 'onside' ? '' : ballOn(s)}</span>
        <span className="sb-to" title="Timeouts left">
          <i>{'●'.repeat(s.timeouts[0])}</i>
          <i>{'●'.repeat(s.timeouts[1])}</i>
        </span>
      </div>
      {me && s.phase !== 'over' && (
        <div className="assignment">
          <span className="as-pos">{me.pos} #{me.num}{me.name ? ` ${me.name}` : ''}</span> {me.ai.label || ''}
        </div>
      )}
      {/* The radar and the play sheet in one, top right (D56). */}
      {settings.minimap && s.play && <Radar runner={runner} touch={touch} />}
      {!me && s.play && (s.phase === 'presnap' || s.phase === 'live') && !calling && (
        <div className="assignment watching">
          {myUnitBenched && mine ? `On the sideline catching your breath · stamina ${Math.round(mine.stamina)}%` : 'Watching this play'}
        </div>
      )}
      {/* The quarter-break card takes the middle of the screen: the play's banner and toasts step aside. */}
      {banner && !s.periodBreak && (
        <div className={'result-banner ' + banner.tone}>
          <b>{banner.main}</b>
          {banner.sub && <span>{banner.sub}</span>}
        </div>
      )}
      <div id="ball-ind" className="ball-ind">➤</div>
      <div className="toasts" style={s.periodBreak ? { display: 'none' } : undefined}>
        {toasts.map((t) => <div key={t.id} className={'toast' + (t.big ? ' big' : '')}>{t.text}</div>)}
      </div>
      {s.phase === 'presnap' && me?.ai.tag === 'QB' && me.team === off && !special && (
        <div className={'callout' + (touch ? ' touch' : '')}>
          {s.play?.motion && (
            <span className="motion-note">
              {s.play.motion.t >= 0
                ? `Motion! The snap comes when he gets there · ${touch ? 'tap SNAP' : `click or ${codeLabel(kb.hike[0])}`}: snap it now`
                : touch
                  ? `Motion play: HIKE starts ${tagOf(s.players[s.play.motion.id])}'s motion (blue arrow), the snap is automatic`
                  : `Motion play: click or ${codeLabel(kb.hike[0])} sends ${tagOf(s.players[s.play.motion.id])} in motion (blue arrow); the ball is snapped when he gets there`}
            </span>
          )}
          {touch ? "Tap HIKE · double-tap: hard count · double-tap a back's or TE's number: keep him in to block" : `Click or ${codeLabel(kb.hike[0])}: hike · double-click: hard count · mouse: look · ${codeLabel(kb.powerUp[0])}/${codeLabel(kb.powerDown[0])} or wheel: power · double-tap a back's or TE's pass key: keep him in to block`}
          {crowdPressure(s) > 0 && me.team === 1 && <span className="crowd-note">The road crowd is roaring: the hard count won't work</span>}
        </div>
      )}
      {s.phase === 'presnap' && me && me.ai.tag !== 'QB' && !special && !s.readyCountdown && (
        <div className="ready-wrap">
          {touch ? (
            <button className="btn primary ready-btn" onClick={() => { input.press('hike'); input.release('hike') }}>
              Ready
            </button>
          ) : (
            // Desktop: the mouse is the view, so Ready is a click (or a key), not a button (D44, D50).
            <div className="ready-key">Click or {codeLabel(kb.hike[0])}: Ready</div>
          )}
          {!touch && <span className="ready-hint">Mouse: look around{me.team !== off ? ' · WASD to move' : ''}</span>}
        </div>
      )}
      {!touch && me && s.phase === 'live' && (me.jamT > 0 || jamTarget(s, me)) && (
        <div className="jam-pill">{me.jamT > 0 ? 'Click: rip free' : me.team === off ? 'Click: shove him off' : 'Click: jam'}</div>
      )}
      {freeLooking && <div className="freelook-pill">{touch ? 'BALL CAM' : `FREE LOOK · ${codeLabel(kb.freeLook[0])} to turn off`}</div>}
      {settings.powerBar && me && me.ai.tag === 'QB' && me.team === off && !special && PLAY_BY_ID[s.play?.call.offense ?? '']?.kind !== 'run' && (s.phase === 'presnap' || (s.phase === 'live' && !s.play?.passThrown)) && (
        <PowerBar touch={touch} upKey={codeLabel(kb.powerUp[0])} downKey={codeLabel(kb.powerDown[0])} />
      )}
      {deciding && s.decision && (
        <div className="overlay decision-wrap">
          <div className="decision">
            <h2>{s.decision.title}</h2>
            <p>{s.decision.detail}</p>
            <div className="decision-opts">
              {s.decision.options.map((o) => (
                <button key={o.id} className={'btn' + (o.id === s.decision!.coach ? ' primary' : '')} onClick={() => runner.decide(o.id)}>
                  {!touch && <kbd>{s.decision!.options.indexOf(o) + 1}</kbd>} {o.label}{o.id === s.decision!.coach ? ' (coach)' : ''}
                </button>
              ))}
            </div>
            <span className="decision-timer">{Math.max(0, Math.ceil(s.decision.timer))}s</span>
          </div>
        </div>
      )}
      {held.slot > 0 && <div className="callout small">{held.lob ? 'Lob' : 'Bullet'} to {held.slot}</div>}
      <StaminaBar runner={runner} />
      <BallIndicator runner={runner} touch={touch} />
      <CelebrationOverlay runner={runner} />
      <ReplayOverlay runner={runner} />
      <DevOverlay runner={runner} showFps={settings.showFps} />
      {!touch && wantLock && !locked && (
        <div className="click-to-play">{s.phase === 'live' ? 'Click to aim' : 'Click to play'}</div>
      )}
      {!touch && locked && me && s.phase === 'live' && (
        <div className="keys-hint">
          {special && special !== 'two'
            ? me.ai.tag === 'RET'
              ? `Click: catch · ${codeLabel(kb.sprint[0])} sprint · ${codeLabel(kb.jukeLeft[0])}/${codeLabel(kb.jukeRight[0])} juke · ${codeLabel(kb.hike[0])}: fair catch (punts)`
              : `Get down the field · run into the returner to tackle · ${codeLabel(kb.sprint[0])} sprint`
            : me.ai.tag === 'QB' && me.team === off && !s.play?.passThrown
            ? `Click to throw where you aim · ${codeLabel(kb.powerUp[0])}/${codeLabel(kb.powerDown[0])} or wheel: power`
            : me.engaged >= 0 && me.team !== off
              ? `${me.pos === 'DE' || me.pos === 'DT' ? 'Click: power' : 'Click: fight through the block'} · ${codeLabel(kb.jukeLeft[0])}/${codeLabel(kb.jukeRight[0])}: swim · double-tap: spin`
              : me.team === off
                ? blockingNow(s, me)
                  ? `Click: block the man in front of you · ${codeLabel(kb.sprint[0])} sprint · ${codeLabel(kb.dive[0])} dive · ${codeLabel(kb.back[0])} brake`
                  : `${canCallForBall(s, me) ? 'Click: call for the ball, then catch' : 'Click: catch'} · ${codeLabel(kb.dive[0])} dive · ${codeLabel(kb.sprint[0])} sprint · ${codeLabel(kb.back[0])} brake (+${codeLabel(kb.sprint[0])}: hard) · ${codeLabel(kb.freeLook[0])}: free look (hips turn, eyes stay) · ${codeLabel(kb.jukeLeft[0])}/${codeLabel(kb.jukeRight[0])} juke · ${codeLabel(kb.stiffArm[0])} stiff arm`
                : `Run into the carrier or click near him to tackle · click: intercept · double-click: swat · ${codeLabel(kb.dive[0])} dive · ${codeLabel(kb.back[0])} backpedal · ${codeLabel(kb.freeLook[0])}: free look (open your hips)`}
        </div>
      )}
      {touch && input.assist && input.assistNote && s.phase === 'live' && <div className="assist-hint">{input.assistNote}</div>}
      {touch && !paused && !netPaused && !calling && s.phase !== 'over' && <TouchControls buttons={buttonsFor(s, me)} onPause={() => togglePause.current()} />}
      {np && np.resumeIn > 0 && <div className="net-resume">Resuming in {Math.ceil(np.resumeIn)}</div>}
      {runner.online && (!runner.connected || !!s.away?.length) && (
        <div className="net-away">
          {!runner.connected
            ? 'Connection lost: reconnecting… the computer plays for you meanwhile.'
            : `${s.away!.map((a) => a.name || 'A player').join(', ')} ${s.away!.length > 1 ? 'are' : 'is'} away: the computer is playing for them until they're back.`}
        </div>
      )}
      {calling && <PlayCall state={s} submit={(side, id, mirror) => runner.call(side, id, mirror)} onDone={() => {}} />}
      {/* Phones can pause in the huddle too (the touch controls are hidden behind the play call). */}
      {touch && calling && !paused && !netPaused && (
        <button className="tbtn pause pc-pause" onPointerDown={(e) => { e.stopPropagation(); togglePause.current() }}>II</button>
      )}
      {s.periodBreak && s.phase !== 'over' && <PeriodBreak s={s} touch={touch} />}
      {s.phase === 'over' && (
        <div className="overlay">
          <div className="menu-card">
            <h2>Final{sit.quarter > 5 || s.ot ? ' (OT)' : ''}</h2>
            <p className="final">{TEAM_COLORS[0].name} {sit.score[0]} · {TEAM_COLORS[1].name} {sit.score[1]}</p>
            <MyGame s={s} />
            <div className="tabs final-tabs">
              <button className={'tab' + (finalTab === 'team' ? ' on' : '')} onClick={() => setFinalTab('team')}>Team stats</button>
              <button className={'tab' + (finalTab === 'players' ? ' on' : '')} onClick={() => setFinalTab('players')}>Leaders</button>
            </div>
            {finalTab === 'team' ? <BoxScore s={s} /> : <Leaders s={s} />}
            <div className="menu-buttons">
              <button className="btn primary" onClick={onQuit}>Main menu</button>
            </div>
          </div>
        </div>
      )}
      {(paused || netPaused) && !showSettings && (
        <div className="overlay">
          <div className="menu-card">
            <h2>{netPaused ? `Paused by ${np!.seat === viewer?.seat ? 'you' : np!.name || 'a player'}` : runner.online ? 'Menu' : 'Paused'}</h2>
            {netPaused && (
              <p className="hint">
                The game is paused for everyone. Anyone can resume; it resumes by itself in {Math.floor(np!.t / 60)}:{String(Math.floor(np!.t % 60)).padStart(2, '0')}.
              </p>
            )}
            {runner.online && !netPaused && (
              <p className="hint">
                {viewer && (s.pausesLeft?.[viewer.seat] ?? 0) > 0 && s.phase !== 'over'
                  ? 'Online: the game keeps going while this menu is open.'
                  : 'Online: the game keeps going while this menu is open (no pauses left).'}
              </p>
            )}
            <MyGame s={s} />
            <div className="menu-buttons">
              <button className="btn primary" onClick={resume}>Resume</button>
              {runner.online && !netPaused && !np && viewer && s.phase !== 'over' && (s.pausesLeft?.[viewer.seat] ?? 0) > 0 && (
                <button className="btn" onClick={() => runner.pauseAll()}>
                  Pause for everyone ({s.pausesLeft?.[viewer.seat]} left)
                </button>
              )}
              {viewer && s.phase !== 'over' && (
                <button
                  className="btn"
                  disabled={s.timeouts[viewer.team] <= 0 || s.queuedTimeout >= 0}
                  onClick={() => {
                    if (runner.timeout()) resume()
                  }}
                >
                  {s.queuedTimeout >= 0 ? 'Timeout called' : `Call timeout (${s.timeouts[viewer.team]} left)`}
                </button>
              )}
              <button className="btn" onClick={() => setShowSettings(true)}>Settings</button>
              <button className="btn" onClick={onQuit}>{runner.online ? 'Leave game' : 'Quit to menu'}</button>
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

/** The QB's throw power (left edge, D98). Drag or click it before the snap; keys or the wheel during the play. */
function PowerBar({ touch, upKey, downKey }: { touch: boolean; upKey: string; downKey: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const set = (clientY: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    input.power = Math.max(0.05, Math.min(1, 1 - (clientY - r.top) / r.height))
  }
  const pct = Math.round(input.power * 100)
  return (
    <div className={'powerbar' + (touch ? ' touch' : '')}>
      <span className="pb-label">POWER</span>
      <div
        ref={ref}
        className="pb-track"
        onPointerDown={(e) => {
          e.stopPropagation()
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            /* synthetic */
          }
          set(e.clientY)
        }}
        onPointerMove={(e) => { if (e.buttons) set(e.clientY) }}
      >
        <div className="pb-fill" style={{ height: `${pct}%` }} />
      </div>
      <b>{pct}</b>
      {!touch && <small>{upKey}/{downKey}</small>}
    </div>
  )
}

/** The play art before the snap, from the real alignment, with the human's own job highlighted. */
