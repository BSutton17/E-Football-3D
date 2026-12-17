// Instant replays of big plays (D118, the user: "There should be instant replays available of big plays
// (touchdowns, interceptions, run plays of 20+, pass plays of 40+)").
//
// While a play is live the runner records, each sim step, only what the renderer draws: the on-field
// players' positions, facing, motion state and pose fields, and the ball. When a big play ends, the game
// waits (the sim stops) while a copy of the game state is played back from those frames, seen from a TV
// camera; then the real game carries on exactly where it was. Offline only: online the server runs the
// game and doesn't wait.
import type { GameState, Player } from '@efb/sim'

/** Player fields the renderer reads (Players.tsx, CameraRig.tsx). */
const P_FIELDS = [
  'x', 'y', 'z', 'yaw', 'vx', 'vz', 'lookYaw', 'lookPitch', 'move', 'moveT', 'downT', 'engaged', 'handsUp',
  'jamT', 'jamCd', 'sprinting', 'fall', 'downSide', 'downLook', 'downDelay', 'onField', 'catchIntent', 'tracking',
] as const
/** Ball fields the renderer reads (Ball.tsx). */
const B_FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'state', 'carrier', 'spin', 'wobble', 'airT', 'batted', 'thrower'] as const

type Rec = Record<string, unknown>

export interface Frame {
  time: number
  phase: GameState['phase']
  kickT: number
  /** Per player index: the fields above and his gesture. Players off the field: null. */
  ps: (Rec | null)[]
  ball: Rec
}

export const REPLAY = {
  /** Longest replay (s of play): a long return is cut to its last part. */
  maxLen: 13,
  /** Recording goes on this long after the whistle (the tackle, the pile, the TD). */
  tail: 1.2,
  /** Start the replay this long into the dead ball (the result is on screen first). */
  after: 1.3,
  /** Playback speed; the last `slowLast` s before the whistle in slow motion. */
  speed: 1,
  slowLast: 1.6,
  slowSpeed: 0.45,
}

function grab(src: object, fields: readonly string[]): Rec {
  const o: Rec = {}
  const r = src as Rec
  for (const f of fields) o[f] = r[f]
  return o
}

function put(dst: object, rec: Rec): void {
  Object.assign(dst, rec)
}

export function captureFrame(s: GameState): Frame {
  return {
    time: s.time,
    phase: s.phase,
    kickT: s.play?.kickT ?? -1,
    ps: s.players.map((p: Player) => (p.onField ? { ...grab(p, P_FIELDS), gest: p.ai.gest } : null)),
    ball: grab(s.ball, B_FIELDS),
  }
}

/** Write a recorded frame into a (copied) game state. */
export function applyFrame(view: GameState, f: Frame): void {
  view.time = f.time
  view.phase = f.phase
  if (view.play) view.play.kickT = f.kickT
  for (let i = 0; i < view.players.length; i++) {
    const r = f.ps[i]
    const p = view.players[i]
    if (!r) {
      p.onField = false
      continue
    }
    const { gest, ...rest } = r
    put(p, rest)
    p.ai.gest = gest as number
  }
  put(view.ball, f.ball)
}

/** Is the play that just ended a big one? Returns the replay's title, or '' if not. */
export function bigPlay(s: GameState, intercepted: boolean): string {
  const play = s.play
  if (!play) return ''
  if (play.result === 'td') return intercepted ? 'Pick six' : 'Touchdown'
  if (intercepted) return 'Interception'
  if (play.special && play.special !== 'two') return ''
  const y = Math.round(play.yards)
  if (play.turnover) return ''
  if (play.isRun && !play.passThrown && y >= 20) return `${y}-yard run`
  if (play.passThrown && play.catcher >= 0 && y >= 40) return `${y}-yard pass`
  return ''
}

/** Records the current play and, after a big one, plays it back. */
export class ReplayDeck {
  frames: Frame[] = []
  private snapT = -1
  private tailLeft = 0
  private intercepted = false
  private lastSeq = 0
  /** A big play waiting for its replay: its title. */
  pending = ''
  /** The replay being shown. */
  playing: { title: string; frames: Frame[]; t: number; view: GameState } | null = null

  /** After each sim step. */
  record(s: GameState): void {
    const live = s.phase === 'live' && !!s.play
    if (live && s.play!.snapT !== this.snapT) {
      // A new play.
      this.snapT = s.play!.snapT
      this.frames = []
      this.intercepted = false
      this.pending = ''
      this.tailLeft = REPLAY.tail
    }
    for (const e of s.events) {
      if (e.seq <= this.lastSeq) continue
      this.lastSeq = e.seq
      if (e.kind === 'int' && live) this.intercepted = true
    }
    if (live) {
      this.frames.push(captureFrame(s))
      return
    }
    // Just after the whistle: keep recording a moment; decide if it was a big play.
    if (this.frames.length && this.tailLeft > 0 && this.snapT >= 0) {
      if (this.tailLeft === REPLAY.tail) this.pending = bigPlay(s, this.intercepted)
      this.tailLeft -= 1 / 60
      this.frames.push(captureFrame(s))
    }
  }

  /** Time to start the replay? (the dead ball has run a moment, so the result is on screen first; after a
   *  celebration, once it's over, D119) */
  ready(s: GameState): boolean {
    return !!this.pending && !this.playing && s.phase === 'dead' && !s.celebration && s.phaseT >= REPLAY.after && this.tailLeft <= 0
  }

  start(s: GameState): void {
    const n = this.frames.length
    const keep = Math.round(REPLAY.maxLen * 60)
    const frames = this.frames.slice(Math.max(0, n - keep))
    this.playing = { title: this.pending, frames, t: 0, view: structuredClone(s) }
    this.pending = ''
  }

  /** Advance the replay by a frame's real time; false when it's over. */
  advance(dt: number): boolean {
    const r = this.playing
    if (!r) return false
    const last = r.frames.length - 1
    const whistle = Math.max(0, last - Math.round(REPLAY.tail * 60))
    const idx = Math.floor(r.t)
    const slow = idx >= whistle - REPLAY.slowLast * 60 && idx <= whistle + 20
    r.t += dt * 60 * (slow ? REPLAY.slowSpeed : REPLAY.speed)
    if (r.t >= last) {
      this.playing = null
      return false
    }
    return true
  }

  /** The frames around the replay's time: (a, b, fraction) for interpolating. */
  around(): { a: Frame; b: Frame; u: number } | null {
    const r = this.playing
    if (!r || !r.frames.length) return null
    const i = Math.min(r.frames.length - 1, Math.floor(r.t))
    const j = Math.min(r.frames.length - 1, i + 1)
    return { a: r.frames[i], b: r.frames[j], u: r.t - i }
  }

  stop(): void {
    this.playing = null
  }

  /** Forget everything (a new game, or a big play's replay was skipped before it began). */
  clear(): void {
    this.frames = []
    this.pending = ''
    this.playing = null
    this.snapT = -1
  }
}
