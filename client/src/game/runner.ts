// Runs the sim in the browser (offline mode): fixed 60 Hz steps with an accumulator, and keeps the
// previous positions so the renderer can interpolate between the last two sim states.
import { DT, callTimeout, step, submitCall, submitDecision, viewHuman, type GameState, type PlayerInput } from '@efb/sim'
import { ReplayDeck, applyFrame } from './replay'

const MAX_STEPS_PER_FRAME = 8

export interface Interp {
  x: number
  y: number
  z: number
}

export class GameRunner {
  state: GameState
  private acc = 0
  /** Positions before the latest step, per player id; and the ball. */
  protected prev: Float64Array
  protected prevBall = { x: 0, y: 0, z: 0 }
  /** Online (D82): the server runs the game; this copy only shows it. */
  readonly online: boolean = false
  alpha = 0
  paused = false
  /** Debug: steps per second actually run. */
  stepsThisSecond = 0
  stepRate = 0
  private rateClock = 0
  getInput: () => PlayerInput | undefined = () => undefined
  /** Instant replays of big plays (D118): the recorder, and whether they're on (a setting). */
  readonly replay = new ReplayDeck()
  replaysOn = true
  /** The real game while a replay shows a copy of it. */
  private real: GameState | null = null

  constructor(state: GameState) {
    this.state = state
    this.prev = new Float64Array(state.players.length * 3)
    this.snapshot()
  }

  replace(state: GameState) {
    this.replay.clear()
    this.real = null
    this.state = state
    this.prev = new Float64Array(state.players.length * 3)
    this.acc = 0
    this.snapshot()
  }

  protected snapshot() {
    const ps = this.state.players
    if (this.prev.length !== ps.length * 3) this.prev = new Float64Array(ps.length * 3)
    for (let i = 0; i < ps.length; i++) {
      this.prev[i * 3] = ps[i].x
      this.prev[i * 3 + 1] = ps[i].y
      this.prev[i * 3 + 2] = ps[i].z
    }
    const b = this.state.ball
    this.prevBall.x = b.x
    this.prevBall.y = b.y
    this.prevBall.z = b.z
  }

  /** The viewer's play call (D82: online it goes to the server). */
  call(side: 'offense' | 'defense', id: string, mirror: 1 | -1): boolean {
    return submitCall(this.state, side, id, mirror)
  }

  /** The viewer's answer to a decision (penalty, 4th down). */
  decide(id: string): boolean {
    return submitDecision(this.state, id)
  }

  /** The viewer's team calls a timeout. */
  timeout(): boolean {
    const h = viewHuman(this.state)
    return !!h && callTimeout(this.state, h.team)
  }

  /** Leave the game (online: tell the server). */
  leave(): void {}

  /** Online (D92): pause or resume the game for everyone. Offline the pause menu does it. */
  pauseAll(): void {}
  resumeAll(): void {}

  /** Online: is the connection to the server up? */
  get connected(): boolean {
    return true
  }

  /** Advance by a frame's real time. */
  update(frameDt: number) {
    this.rateClock += frameDt
    if (this.rateClock >= 1) {
      this.stepRate = this.stepsThisSecond
      this.stepsThisSecond = 0
      this.rateClock = 0
    }
    if (this.paused) return
    if (this.real) {
      this.stepReplay(frameDt)
      return
    }
    this.acc += Math.min(frameDt, 0.25)
    let n = 0
    while (this.acc >= DT && n < MAX_STEPS_PER_FRAME) {
      this.snapshot()
      const s = this.state
      const inp = this.getInput()
      // Watching from the sideline: the input goes in under the human's own player (to skip halftime).
      const id = s.humanId >= 0 ? s.humanId : (viewHuman(s)?.offId ?? -1)
      step(s, id >= 0 && inp ? { [id]: inp } : {}, DT)
      if (!this.online) this.replay.record(s)
      this.acc -= DT
      n++
      this.stepsThisSecond++
    }
    if (n === MAX_STEPS_PER_FRAME) this.acc = 0
    this.alpha = this.acc / DT
    if (!this.online && this.replay.ready(this.state)) {
      if (this.replaysOn) this.startReplay()
      else this.replay.pending = ''
    }
  }

  /** A replay is on screen. */
  get replaying(): boolean {
    return !!this.real
  }

  /** The replay's title (e.g. "Touchdown"), or ''. */
  get replayTitle(): string {
    return this.replay.playing?.title ?? ''
  }

  private startReplay() {
    this.replay.start(this.state)
    if (!this.replay.playing) return
    this.real = this.state
    this.state = this.replay.playing.view
    this.stepReplay(0)
  }

  private stepReplay(frameDt: number) {
    const more = this.replay.advance(Math.min(frameDt, 0.1))
    const fr = more ? this.replay.around() : null
    if (!fr) return this.endReplay()
    // The state shows frame b; the interpolation runs from frame a.
    const view = this.state
    applyFrame(view, fr.a)
    this.snapshot()
    applyFrame(view, fr.b)
    this.alpha = fr.u
  }

  /** End the replay (or skip it): back to the real game, where it was. */
  endReplay() {
    if (!this.real) return
    this.replay.stop()
    this.state = this.real
    this.real = null
    this.acc = 0
    this.alpha = 0
    this.snapshot()
  }

  /** Interpolated position of player i (index in state.players). */
  playerPos(i: number, out: Interp): Interp {
    const p = this.state.players[i]
    const a = this.alpha
    // A big jump (re-spot between plays) shouldn't be smeared.
    const px = this.prev[i * 3], py = this.prev[i * 3 + 1], pz = this.prev[i * 3 + 2]
    if (Math.abs(p.x - px) + Math.abs(p.z - pz) > 3) {
      out.x = p.x
      out.y = p.y
      out.z = p.z
      return out
    }
    out.x = px + (p.x - px) * a
    out.y = py + (p.y - py) * a
    out.z = pz + (p.z - pz) * a
    return out
  }

  ballPos(out: Interp): Interp {
    const b = this.state.ball
    const a = this.alpha
    const pb = this.prevBall
    if (Math.abs(b.x - pb.x) + Math.abs(b.z - pb.z) > 3) {
      out.x = b.x
      out.y = b.y
      out.z = b.z
      return out
    }
    out.x = pb.x + (b.x - pb.x) * a
    out.y = pb.y + (b.y - pb.y) * a
    out.z = pb.z + (b.z - pb.z) * a
    return out
  }
}
