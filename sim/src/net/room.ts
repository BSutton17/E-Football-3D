// An online room (D82): the lobby, the seats, and the game the server runs for them. Pure TypeScript with
// no networking in it, so the server wraps it in Socket.io and the tests drive it directly.
//
// - Up to 3 humans a team (the user's rule); each picks a team, an offensive and a defensive position.
// - The host picks the NFL teams and the quarter length and starts the game.
// - The server steps the game at 60 Hz with each seat's inputs, queued in order (one per tick).
// - A seat that drops is played by the computer until it comes back (rejoin with the seat's token).
//   So is a seat that's still connected but silent (a phone switched to another app, D92).
// - Any player can pause the game for everyone (D92); anyone can resume it, after a short countdown.
import { DT } from '../constants'
import { newGame } from '../game/setup'
import { setControl } from '../game/humans'
import { callTimeout, submitCall, submitDecision, callingSide } from '../game/flow'
import { NFL_BY_ID, teamInfo } from '../teams/apply'
import { uniformsFor } from '../teams/uniforms'
import type { Pos } from '../ratings'
import type { CustomPlayer } from '../teams/custom'
import { step } from '../step'
import { neutralInput, type GameState, type HumanSetup, type PlayerInput, type TeamId } from '../types'
import { applyPatch, diff, fullSnapshot, type Patch } from './delta'

export const ONLINE = {
  maxPerTeam: 3,
  /** How many humans may take each position on one team. */
  posLimit: { QB: 1, RB: 1, WR: 3, TE: 1, LB: 2, CB: 2, S: 2, DE: 2 } as Partial<Record<Pos, number>>,
  offense: ['QB', 'RB', 'WR', 'TE'] as Pos[],
  defense: ['LB', 'CB', 'S', 'DE'] as Pos[],
  quarterMinutes: [2, 3, 5, 8, 12, 15],
  /** Inputs a seat may have waiting; older ones are merged (their one-shot buttons kept). */
  maxQueue: 6,
  /** D92: pauses each seat may call in a game, the longest a pause lasts (s), and the countdown when
   *  play resumes (s). */
  pauses: 3,
  pauseMax: 180,
  resumeCount: 3,
  /** D92: a connected seat that sends nothing for this long (s) is played by the computer. */
  silentAfter: 5,
  startGrace: 20,
  codeChars: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
}

export interface SeatInfo {
  seat: number
  name: string
  team: TeamId
  offPos: Pos
  defPos: Pos
  connected: boolean
  host: boolean
}

export interface LobbyInfo {
  code: string
  seats: SeatInfo[]
  home: string
  away: string
  /** D84: the uniform set ids picked for [home, away] ('' = the default). */
  uniforms: [string, string]
  quarterMinutes: number
  started: boolean
}

export type Command =
  | { kind: 'call'; side: 'offense' | 'defense'; id: string; mirror: 1 | -1 }
  | { kind: 'decision'; id: string }
  | { kind: 'timeout' }
  | { kind: 'pause' }
  | { kind: 'resume' }

/** What the server sends ~30 times a second: a full state or a patch, and each seat's last input. */
export interface Snapshot {
  tick: number
  full?: unknown
  patch?: Patch
  acks: Record<number, number>
}

interface Seat extends SeatInfo {
  token: string
  custom?: CustomPlayer[]
}

export function makeCode(rand: () => number): string {
  let c = ''
  for (let i = 0; i < 4; i++) c += ONLINE.codeChars[Math.floor(rand() * ONLINE.codeChars.length)]
  return c
}

export class Room {
  readonly code: string
  seats: Seat[] = []
  home = 'BUF'
  away = 'KC'
  quarterMinutes = 5
  uniforms: [string, string] = ['', '']
  state: GameState | null = null
  /** The human setups of seats that dropped, kept to hand back on rejoin. */
  private gone: Map<number, HumanSetup> = new Map()
  private queues: Map<number, PlayerInput[]> = new Map()
  private last: Map<number, PlayerInput> = new Map()
  private acks: Record<number, number> = {}
  private seqs: Map<number, number> = new Map()
  private sent: unknown = null
  private nextSeat = 0
  /** Seats the computer is playing for while they're still connected (silent, D92). */
  private silent: Set<number> = new Set()
  /** Ticks since each seat's last input (D92). */
  private quiet: Map<number, number> = new Map()

  constructor(code: string) {
    this.code = code
  }

  get started(): boolean {
    return !!this.state
  }

  lobby(): LobbyInfo {
    return {
      code: this.code,
      seats: this.seats.map(({ seat, name, team, offPos, defPos, connected, host }) => ({ seat, name, team, offPos, defPos, connected, host })),
      home: this.home,
      away: this.away,
      uniforms: [...this.uniforms],
      quarterMinutes: this.quarterMinutes,
      started: this.started,
    }
  }

  private count(team: TeamId, except = -1): number {
    return this.seats.filter((s) => s.team === team && s.seat !== except).length
  }

  /** Is this position free for a seat on that team (counting everyone else)? */
  private posOpen(team: TeamId, pos: Pos, unit: 'off' | 'def', except: number): boolean {
    const n = this.seats.filter((s) => s.team === team && s.seat !== except && (unit === 'off' ? s.offPos : s.defPos) === pos).length
    return n < (ONLINE.posLimit[pos] ?? 1)
  }

  /** The first open spot for a newcomer: the team with room (fewer humans first), open positions. */
  private firstOpen(except: number): { team: TeamId; offPos: Pos; defPos: Pos } | null {
    const teams = ([0, 1] as TeamId[]).filter((t) => this.count(t, except) < ONLINE.maxPerTeam).sort((a, b) => this.count(a, except) - this.count(b, except))
    for (const team of teams) {
      const offPos = ONLINE.offense.find((p) => this.posOpen(team, p, 'off', except))
      const defPos = ONLINE.defense.find((p) => this.posOpen(team, p, 'def', except))
      if (offPos && defPos) return { team, offPos, defPos }
    }
    return null
  }

  /**
   * A player joins (or rejoins with his token). Returns his seat and token, or an error.
   */
  join(name: string, token: string, rejoin?: string): { seat: number; token: string } | { error: string } {
    const back = rejoin ? this.seats.find((s) => s.token === rejoin) : undefined
    if (back) {
      back.connected = true
      back.name = cleanName(name) || back.name
      this.rejoinGame(back.seat)
      // A reloaded page builds the stadium again before it sends anything.
      this.quiet.set(back.seat, -ONLINE.startGrace / DT)
      return { seat: back.seat, token: back.token }
    }
    if (this.started) return { error: 'That game has already started.' }
    const spot = this.firstOpen(-1)
    if (!spot) return { error: 'That room is full.' }
    const seat: Seat = { seat: this.nextSeat++, name: cleanName(name) || `Player ${this.nextSeat}`, ...spot, connected: true, host: !this.seats.some((s) => s.host), token }
    this.seats.push(seat)
    return { seat: seat.seat, token }
  }

  /** A player's connection dropped. Before the game his seat is freed; during it the computer plays it. */
  drop(seat: number): void {
    const s = this.seats.find((q) => q.seat === seat)
    if (!s) return
    if (!this.started) {
      this.seats = this.seats.filter((q) => q.seat !== seat)
      if (s.host && this.seats.length) this.seats[0].host = true
      return
    }
    s.connected = false
    if (s.host) {
      const next = this.seats.find((q) => q.connected)
      if (next) {
        s.host = false
        next.host = true
      }
    }
    this.silent.delete(seat)
    this.bench(seat)
    // A page that comes back starts counting its inputs again from 1.
    this.seqs.delete(seat)
  }

  /** The computer takes over a seat's players (dropped or silent). */
  private bench(seat: number): void {
    const g = this.state
    if (!g) return
    const h = g.humans.find((q) => q.seat === seat)
    if (h) {
      // Off any kick spot and back on his own two (D99), which the computer then plays.
      setControl(g, h, undefined)
      this.gone.set(seat, h)
      g.humans = g.humans.filter((q) => q !== h)
    }
    for (const p of g.players) if (p.seat === seat) p.human = false
    this.queues.delete(seat)
    this.last.delete(seat)
    this.markAway()
  }

  private rejoinGame(seat: number): void {
    const g = this.state
    if (!g) return
    this.silent.delete(seat)
    this.quiet.set(seat, 0)
    const h = this.gone.get(seat)
    if (h) {
      this.gone.delete(seat)
      g.humans = [...g.humans, h].sort((a, b) => a.seat - b.seat)
    }
    // Back on his own players (D99; mid-kick he watches until the next play).
    const back = g.humans.find((q) => q.seat === seat)
    if (back) setControl(g, back, back.stId === undefined ? undefined : -1)
    else for (const p of g.players) if (p.seat === seat) p.human = true
    // His player is whichever of his two is on the field now.
    for (const q of g.humans) q.pid = g.players.find((p) => p.human && p.seat === q.seat && p.onField)?.id ?? -1
    this.markAway()
  }

  /** The list of seats the computer is playing for, in the state for every screen to show. */
  private markAway(): void {
    const g = this.state
    if (!g) return
    g.away = [...this.gone.keys()].sort((a, b) => a - b).map((seat) => ({ seat, name: this.seats.find((q) => q.seat === seat)?.name ?? '' }))
    // Nobody left to resume a pause: it ends.
    if (g.netPause && this.empty) g.netPause = null
  }

  /** Every seat still connected? (An empty room can be closed.) */
  get empty(): boolean {
    return !this.seats.some((s) => s.connected)
  }

  /** Change a seat's team and positions (before the start). False if not allowed. */
  pick(seat: number, team: TeamId, offPos: Pos, defPos: Pos, custom?: CustomPlayer[]): boolean {
    const s = this.seats.find((q) => q.seat === seat)
    if (!s || this.started) return false
    if (!ONLINE.offense.includes(offPos) || !ONLINE.defense.includes(defPos) || (team !== 0 && team !== 1)) return false
    if (this.count(team, seat) >= ONLINE.maxPerTeam) return false
    if (!this.posOpen(team, offPos, 'off', seat) || !this.posOpen(team, defPos, 'def', seat)) return false
    s.team = team
    s.offPos = offPos
    s.defPos = defPos
    s.custom = custom?.filter((c) => c && (c.pos === offPos || c.pos === defPos)).slice(0, 2)
    return true
  }

  /** The host sets the matchup and the quarter length. */
  settings(seat: number, home: string, away: string, quarterMinutes: number, uniforms?: [string, string]): boolean {
    if (!this.isHost(seat) || this.started) return false
    if (!NFL_BY_ID[home] || !NFL_BY_ID[away] || home === away) return false
    if (!ONLINE.quarterMinutes.includes(quarterMinutes)) return false
    // A new team starts in its default set; a set must be one of that team's.
    const pick = (i: 0 | 1, id: string) => {
      const want = String(uniforms?.[i] ?? this.uniforms[i])
      if (id !== (i === 0 ? this.home : this.away)) return ''
      return uniformsFor(teamInfo(NFL_BY_ID[id])).some((u) => u.id === want) ? want : ''
    }
    this.uniforms = [pick(0, home), pick(1, away)]
    this.home = home
    this.away = away
    this.quarterMinutes = quarterMinutes
    return true
  }

  isHost(seat: number): boolean {
    return !!this.seats.find((q) => q.seat === seat)?.host
  }

  /** The host starts the game. */
  start(seat: number, seed: number): boolean {
    if (!this.isHost(seat) || this.started || !this.seats.length) return false
    this.state = newGame({
      seed,
      teams: [this.home, this.away],
      uniforms: [this.uniforms[0] || undefined, this.uniforms[1] || undefined],
      quarterSeconds: this.quarterMinutes * 60,
      humans: this.seats.map((s) => ({ seat: s.seat, name: s.name, team: s.team, offPos: s.offPos, defPos: s.defPos, custom: s.custom })),
    })
    this.sent = null
    this.state.pausesLeft = Object.fromEntries(this.seats.map((q) => [q.seat, ONLINE.pauses]))
    this.state.netPause = null
    this.state.away = []
    // Loading the stadium takes a while on a phone: a little longer before the first input is missed.
    for (const q of this.seats) this.quiet.set(q.seat, -ONLINE.startGrace / DT)
    return true
  }

  /** A seat's input for one tick (`seq` counts up; stale or repeated ones are ignored). */
  input(seat: number, seq: number, inp: PlayerInput): void {
    if (!this.state || !this.seats.some((q) => q.seat === seat && q.connected)) return
    const q = this.queues.get(seat) ?? []
    if (!Number.isFinite(seq) || seq <= (this.seqs.get(seat) ?? -1)) return
    this.seqs.set(seat, seq)
    this.quiet.set(seat, 0)
    // Silent a moment ago and now back: he plays again.
    if (this.silent.has(seat)) this.rejoinGame(seat)
    // Paused: nothing moves, so the input is seen (acked) and dropped.
    if (this.state.netPause) {
      this.acks[seat] = seq
      return
    }
    q.push({ ...sanitize(inp), seq } as PlayerInput & { seq: number })
    // Falling behind (a burst after a stall): merge the oldest, keeping their one-shot buttons.
    while (q.length > ONLINE.maxQueue) {
      const a = q.shift()!
      q[0] = mergeEdges(a, q[0])
    }
    this.queues.set(seat, q)
  }

  /** A play call, a decision or a timeout from a seat. Only the seat allowed to may. */
  command(seat: number, c: Command): boolean {
    const g = this.state
    if (!g) return false
    const h = g.humans.find((q) => q.seat === seat)
    if (!h) return false
    if (c.kind === 'call') return callingSide(g, seat) === c.side && submitCall(g, c.side, String(c.id), c.mirror === -1 ? -1 : 1)
    if (c.kind === 'decision') return !!g.decision && g.decision.team === h.team && submitDecision(g, String(c.id))
    if (c.kind === 'timeout') return callTimeout(g, h.team)
    if (c.kind === 'pause') return this.pause(seat)
    if (c.kind === 'resume') return this.resume()
    return false
  }

  /** A seat pauses the game for everyone (D92). Each seat has a few pauses a game. */
  pause(seat: number): boolean {
    const g = this.state
    if (!g || g.phase === 'over' || g.netPause) return false
    const left = g.pausesLeft?.[seat] ?? 0
    if (left <= 0) return false
    g.pausesLeft = { ...g.pausesLeft, [seat]: left - 1 }
    g.netPause = { seat, name: this.seats.find((q) => q.seat === seat)?.name ?? '', t: ONLINE.pauseMax, resumeIn: 0 }
    return true
  }

  /** Anyone may resume; play starts again after a short countdown. */
  resume(): boolean {
    const g = this.state
    if (!g?.netPause || g.netPause.resumeIn > 0) return false
    g.netPause = { ...g.netPause, resumeIn: ONLINE.resumeCount }
    return true
  }

  /** One 60 Hz step of the game with the next queued input of each seat. */
  tick(): void {
    const g = this.state
    if (!g || (g.phase === 'over' && g.phaseT > 600)) return
    // A seat that's connected but has sent nothing for a few seconds: the computer plays for him.
    for (const h of [...g.humans]) {
      const n = (this.quiet.get(h.seat) ?? 0) + 1
      this.quiet.set(h.seat, n)
      if (n > ONLINE.silentAfter / DT && !this.queues.get(h.seat)?.length) {
        this.silent.add(h.seat)
        this.bench(h.seat)
      }
    }
    // Paused for everyone: the clock and the players stand still.
    const pz = g.netPause
    if (pz) {
      if (pz.resumeIn > 0) {
        const r = pz.resumeIn - DT
        g.netPause = r > 0 ? { ...pz, resumeIn: r } : null
      } else {
        const t = pz.t - DT
        g.netPause = { ...pz, t: Math.max(0, t), resumeIn: t > 0 ? 0 : ONLINE.resumeCount }
      }
      return
    }
    const inputs: Record<number, PlayerInput> = {}
    for (const h of g.humans) {
      const q = this.queues.get(h.seat)
      const next = q?.shift()
      let inp = next ?? this.last.get(h.seat)
      if (next) this.acks[h.seat] = (next as PlayerInput & { seq: number }).seq
      if (!inp) continue
      // A repeat of the last input (none arrived in time) keeps moving but presses nothing.
      if (!next) inp = { ...inp, ...NO_EDGES }
      this.last.set(h.seat, inp)
      // Watching from the sideline (a kick he isn't on): his input still counts (skipping halftime).
      const id = h.pid >= 0 ? h.pid : h.offId
      if (id >= 0) inputs[id] = inp
    }
    step(g, inputs, DT)
  }

  /** The next snapshot to send: a full one to (re)joining clients, a patch to the rest. */
  snapshot(): { full: Snapshot; patch: Snapshot | null } {
    const g = this.state!
    const full = fullSnapshot(g)
    const acks = { ...this.acks }
    if (this.sent === null) {
      this.sent = full
      return { full: { tick: g.tick, full, acks }, patch: { tick: g.tick, full, acks } }
    }
    const d = diff(this.sent, g) as Patch | undefined
    if (d) applyPatch(this.sent as Record<string, unknown>, d)
    return { full: { tick: g.tick, full, acks }, patch: { tick: g.tick, patch: d ?? {}, acks } }
  }
}

/** One-shot buttons: true for a single tick. */
const NO_EDGES: Partial<PlayerInput> = {
  action: false, jump: false, dive: false, juke: 0, spin: 0, stiffArm: false, hike: false, hardCount: false,
  passTarget: 0, passLob: false, keepIn: 0, click: false, noCall: false, dblClick: false, dance: 0,
}

function mergeEdges(a: PlayerInput, b: PlayerInput): PlayerInput {
  const out = { ...b }
  for (const k of Object.keys(NO_EDGES) as (keyof PlayerInput)[]) {
    const av = a[k]
    if (av && !out[k]) (out as unknown as Record<string, unknown>)[k] = av
  }
  return out
}

const num = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d
}
const tri = (v: unknown): -1 | 0 | 1 => (v === 1 ? 1 : v === -1 ? -1 : 0)

/** Never trust a client: every field typed and in range. */
export function sanitize(i: Partial<PlayerInput>): PlayerInput {
  const base = neutralInput(num(i.lookYaw, -100, 100))
  return {
    ...base,
    moveX: num(i.moveX, -1, 1),
    moveZ: num(i.moveZ, -1, 1),
    lookYaw: num(i.lookYaw, -100, 100),
    lookPitch: num(i.lookPitch, -1.6, 1.6),
    sprint: !!i.sprint,
    action: !!i.action,
    action2: !!i.action2,
    jump: !!i.jump,
    dive: !!i.dive,
    juke: tri(i.juke),
    spin: tri(i.spin),
    stiffArm: !!i.stiffArm,
    hike: !!i.hike,
    hardCount: !!i.hardCount,
    passTarget: Math.round(num(i.passTarget, 0, 5)),
    passLob: !!i.passLob,
    keepIn: Math.round(num(i.keepIn, 0, 5)),
    autoHands: !!i.autoHands,
    click: !!i.click,
    noCall: !!i.noCall,
    dblClick: !!i.dblClick,
    power: num(i.power, 0.05, 1, 0.8),
    freeLook: !!i.freeLook,
    touch: !!i.touch,
    dance: Math.round(num(i.dance, 0, 4)),
  }
}

function cleanName(n: string): string {
  return String(n ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, 16)
}
