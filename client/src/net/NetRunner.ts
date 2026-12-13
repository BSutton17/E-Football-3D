// The online runner (D82). The server runs the game; this copy shows it.
// - Snapshots arrive ~30 times a second (a full state, then patches) and are drawn interpolated from
//   the one before, so everyone moves smoothly.
// - Inputs go up every frame, numbered. Your own player is predicted: he moves at once with the same
//   movement code the server uses, and each snapshot (with the number of your last input the server
//   used) resets him to the server's copy and replays the inputs it hasn't seen yet. Any difference is
//   smoothed out over a few frames rather than snapped.
// - Play calls, decisions, timeouts and pauses (D92) are sent to the server as commands.
// - The connection drops and comes back (D92): take the seat back with its token. Until then the
//   computer plays it and this screen says so.
import {
  DT, applyHumanMovement, applyPatch, integrate, tickMoves, viewHuman,
  type GameState, type Player, type PlayerInput, type Snapshot,
} from '@efb/sim'
import type { Socket } from 'socket.io-client'
import { GameRunner, type Interp } from '../game/runner'
import { myToken, savedName, savedSession } from './connection'

/** Expected time between snapshots (s). */
const SNAP_DT = 1 / 30
/** How fast a prediction error fades (per frame at 60 fps). */
const ERROR_FADE = 0.82

export class NetRunner extends GameRunner {
  override readonly online = true
  readonly seat: number
  private socket: Socket
  private inbox: Snapshot[] = []
  private sinceSnap = 0
  private accIn = 0
  private seq = 0
  private history: { seq: number; inp: PlayerInput }[] = []
  private outbox: [number, PlayerInput][] = []
  private ack = -1
  /** The predicted copy of your own player, or null when he isn't predicted (the server's copy shows). */
  private pred: Player | null = null
  private errX = 0
  private errZ = 0
  /** Latest round trip estimate (s), for the debug readout. */
  rtt = 0
  private onSnap = (m: Snapshot) => this.inbox.push(m)
  private onConnect = () => {
    const back = savedSession()
    if (back) this.socket.emit('join', { code: back.code, name: savedName(), token: myToken(), rejoin: back.token }, () => {})
  }

  constructor(socket: Socket, seat: number, first: GameState) {
    super(first)
    this.socket = socket
    this.seat = seat
    this.fixView()
    socket.on('snap', this.onSnap)
    socket.on('connect', this.onConnect)
  }

  override get connected(): boolean {
    return this.socket.connected
  }

  override pauseAll(): void {
    this.socket.emit('cmd', { kind: 'pause' })
  }

  override resumeAll(): void {
    this.socket.emit('cmd', { kind: 'resume' })
  }

  /** Whose eyes: this seat's. */
  private fixView() {
    const s = this.state
    s.viewSeat = this.seat
    s.humanId = viewHuman(s)?.pid ?? -1
  }

  override call(side: 'offense' | 'defense', id: string, mirror: 1 | -1): boolean {
    this.socket.emit('cmd', { kind: 'call', side, id, mirror })
    return true
  }

  override decide(id: string): boolean {
    this.socket.emit('cmd', { kind: 'decision', id })
    return true
  }

  override timeout(): boolean {
    this.socket.emit('cmd', { kind: 'timeout' })
    return true
  }

  override leave(): void {
    this.socket.off('snap', this.onSnap)
    this.socket.off('connect', this.onConnect)
    this.socket.emit('leave')
  }

  /** Is your own player moving under your input right now (and so predicted)? */
  private predictable(me: Player | undefined): boolean {
    const s = this.state
    return !!me && s.phase === 'live' && !s.netPause && me.onField && me.engaged < 0 && me.downT <= 0 && me.jamT <= 0
  }

  override update(frameDt: number) {
    // 1. Snapshots: apply everything that arrived, interpolating from where things were.
    if (this.inbox.length) {
      this.snapshot()
      for (const m of this.inbox) {
        if (m.full) this.replace(structuredClone(m.full) as GameState)
        else if (m.patch) applyPatch(this.state as unknown as Record<string, unknown>, m.patch)
        if (m.acks && m.acks[this.seat] !== undefined) this.ack = m.acks[this.seat]
      }
      this.inbox = []
      this.fixView()
      this.sinceSnap = 0
      this.reconcile()
    }
    this.sinceSnap += Math.min(frameDt, 0.25)
    this.alpha = Math.min(1, this.sinceSnap / SNAP_DT)

    // 2. Inputs at 60 Hz: send them, keep them for replay, move your own player now.
    this.accIn += Math.min(frameDt, 0.25)
    let n = 0
    while (this.accIn >= DT && n < 8) {
      this.accIn -= DT
      n++
      const inp = this.getInput()
      if (!inp) continue
      this.seq++
      const copy = { ...inp }
      this.outbox.push([this.seq, copy])
      this.history.push({ seq: this.seq, inp: copy })
      if (this.history.length > 120) this.history.shift()
      if (this.pred) this.predictStep(this.pred, copy)
    }
    if (n === 8) this.accIn = 0
    if (this.outbox.length) {
      this.socket.emit('in', this.outbox)
      this.outbox = []
    }
    this.errX *= ERROR_FADE
    this.errZ *= ERROR_FADE
  }

  private predictStep(p: Player, inp: PlayerInput) {
    tickMoves(p, DT)
    applyHumanMovement(p, inp, DT)
    integrate(p, DT, true)
  }

  /** Start again from the server's copy of your player and replay what it hasn't seen. */
  private reconcile() {
    const s = this.state
    const me = s.humanId >= 0 ? s.players[s.humanId] : undefined
    this.history = this.history.filter((h) => h.seq > this.ack)
    if (!this.predictable(me)) {
      this.pred = null
      this.errX = this.errZ = 0
      return
    }
    const before = this.pred ? { x: this.pred.x + this.errX, z: this.pred.z + this.errZ } : null
    const p = structuredClone(me!)
    for (const h of this.history) this.predictStep(p, h.inp)
    this.pred = p
    if (before) {
      // Keep drawing him where he was and let the gap fade (big gaps snap: a tackle, a re-spot).
      const ex = before.x - p.x
      const ez = before.z - p.z
      if (Math.hypot(ex, ez) < 2.5) {
        this.errX = ex
        this.errZ = ez
      } else this.errX = this.errZ = 0
    }
  }

  override playerPos(i: number, out: Interp): Interp {
    const p = this.pred
    if (p && i === this.state.humanId) {
      out.x = p.x + this.errX
      out.y = p.y
      out.z = p.z + this.errZ
      return out
    }
    return super.playerPos(i, out)
  }
}
