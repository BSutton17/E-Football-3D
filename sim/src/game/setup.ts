// Building a game and lining up each play: rosters, personnel (with fatigue subs), formations, the
// defense's alignment from what it can SEE (never the offense's call, E-Football-Two lesson 1), man
// matching, zones and routes.
import { FIELD, RULES, absZ, hashSpot } from '../constants'
import { baseState, blankAi, makePlayer } from '../factory'
import { clamp } from '../math'
import type { Pos } from '../ratings'
import { random, range, type RngState } from '../rng'
import type { GameState, HumanSetup, PlayCall, Player, TeamId, Unit } from '../types'
import { humanFor, humanOfSeat, restoreControl, syncHumanIds } from './humans'
import { DEF_BY_ID, FRONT_ROLES, ZONES, alignFor, alignRole, deepSlide, jobsFor, pickTarget, zoneSpot, type DefRole, type ManTarget, type ZoneId } from '../plays/defense'
import { FORMATIONS, OL_SPOTS } from '../plays/formations'
import { PLAY_BY_ID } from '../plays/playbook'
import { NFL_BY_ID, applyNflTeam } from '../teams/apply'
import { applyCustom, type CustomPlayer } from '../teams/custom'
import { pickUniforms } from '../teams/uniforms'
import { ROUTE_LABEL, ROUTE_READY, buildRoute } from '../plays/routes'

// ── Rosters ──────────────────────────────────────────────────────────────────────────────────────

const OFF_ROSTER: [Pos, number][] = [
  ['QB', 12], ['RB', 22], ['RB', 28], ['FB', 44], ['WR', 11], ['WR', 81], ['WR', 13], ['WR', 84], ['TE', 87], ['TE', 88],
  ['T', 72], ['G', 66], ['C', 60], ['G', 64], ['T', 77], ['K', 3], ['P', 5],
]
const DEF_ROSTER: [Pos, number][] = [
  ['DE', 91], ['DE', 97], ['DE', 94], ['DT', 93], ['DT', 98], ['DT', 99], ['LB', 54], ['LB', 52], ['LB', 56], ['LB', 58],
  ['CB', 24], ['CB', 21], ['CB', 27], ['CB', 29], ['S', 31], ['S', 33], ['S', 37],
]

/** Small seeded variation so players aren't clones; backups (later in the depth chart) are a bit worse. */
function vary(p: Player, rng: RngState, depth: number): void {
  for (const k of Object.keys(p.r) as (keyof Player['r'])[]) {
    p.r[k] = clamp(Math.round(p.r[k] + range(rng, -4, 4) - depth * 4), 0, 99)
  }
}

export interface HumanOptions {
  team: TeamId
  offPos: Pos
  defPos: Pos
  custom?: CustomPlayer[]
}

export interface NewGameOptions {
  seed: number
  /** Null = computer vs computer (headless labs). Single player. */
  human?: HumanOptions | null
  /** Online (D82): several humans, each with his seat. Overrides `human`. */
  humans?: (HumanOptions & { seat: number; name?: string })[]
  quarterSeconds?: number
  /** NFL team ids [home, away] (teams/nfl.ts). Missing = generic Home/Away. */
  teams?: [string, string]
  /** Uniform set ids [home, away] (teams/uniforms.ts, D84). Missing = the defaults (pickUniforms). */
  uniforms?: [string | undefined, string | undefined]
}

export function newGame(opts: NewGameOptions): GameState {
  const s = baseState(opts.seed)
  s.mode = 'game'
  s.phase = 'dead'
  s.timer = 0.5
  s.sit.clock = opts.quarterSeconds ?? RULES.QUARTER_SECONDS
  s.quarterLen = s.sit.clock
  s.sit.yardLine = RULES.DRIVE_START
  s.sit.ballX = FIELD.CENTER_X
  // The opening kickoff: the team that gets the ball first receives.
  s.pending = { kind: 'kickoff', team: (1 - s.firstPossession) as TeamId }
  for (const team of [0, 1] as TeamId[]) {
    for (const [unit, roster] of [['O', OFF_ROSTER], ['D', DEF_ROSTER]] as [Unit, [Pos, number][]][]) {
      const seen: Record<string, number> = {}
      for (const [pos, num] of roster) {
        const depth = seen[pos] ?? 0
        seen[pos] = depth + 1
        const p = makePlayer(s.players.length, team, unit, pos, num)
        p.depth = depth
        vary(p, s.rng, depth >= (pos === 'WR' ? 3 : pos === 'CB' ? 3 : pos === 'LB' ? 3 : pos === 'DE' || pos === 'DT' ? 2 : pos === 'S' ? 2 : pos === 'TE' ? 1 : 1) ? 1 : 0)
        s.players.push(p)
      }
    }
  }
  if (opts.teams) {
    opts.teams.forEach((id, team) => {
      const t = NFL_BY_ID[id]
      if (t) applyNflTeam(s, team as TeamId, t)
    })
  }
  const [hu, au] = pickUniforms(s.teams[0], s.teams[1], opts.uniforms)
  s.teams[0].uniform = hu
  s.teams[1].uniform = au
  const humans = opts.humans ?? (opts.human ? [{ ...opts.human, seat: 0, name: '' }] : [])
  for (const o of [...humans].sort((a, b) => a.seat - b.seat)) {
    const h: HumanSetup = {
      seat: o.seat, name: (o.name ?? '').slice(0, 16), pid: -1,
      team: o.team, offPos: o.offPos, defPos: o.defPos, offSlot: 0, defSlot: 0, offId: -1, defId: -1,
      callsOffense: o.offPos === 'QB', callsDefense: o.defPos === 'LB', benchedOff: false, benchedDef: false,
    }
    // The human's two players: the first of each chosen position on his team that no other human has
    // (two human receivers: WR1 and WR2). Only the first human linebacker calls the defense.
    for (const unit of ['O', 'D'] as Unit[]) {
      const pos = unit === 'O' ? h.offPos : h.defPos
      const p = s.players.find((q) => q.team === h.team && q.unit === unit && q.pos === pos && !q.human)
      if (!p) continue
      p.human = true
      p.seat = h.seat
      if (unit === 'O') h.offId = p.id
      else h.defId = p.id
      if (unit === 'O') h.offSlot = s.players.filter((q) => q.team === h.team && q.unit === 'O' && q.pos === pos && q.id < p.id).length
      else h.defSlot = s.players.filter((q) => q.team === h.team && q.unit === 'D' && q.pos === pos && q.id < p.id).length
      // A created player takes the starter's place (D27).
      const c = o.custom?.find((q) => q.pos === pos)
      if (c) applyCustom(p, c)
    }
    if (h.callsOffense && s.humans.some((q) => q.team === h.team && q.callsOffense)) h.callsOffense = false
    if (h.callsDefense && s.humans.some((q) => q.team === h.team && q.callsDefense)) h.callsDefense = false
    s.humans.push(h)
  }
  return s
}

/** Attack direction of a team: team 0 attacks +z in quarters 1 and 3 (ends switch every quarter). */
export function attackDir(s: GameState, team: TeamId): 1 | -1 {
  const q = s.sit.quarter
  const team0 = q % 2 === 1 ? 1 : -1
  return (team === 0 ? team0 : -team0) as 1 | -1
}

/** The viewing human's own player in that unit (single player: the human's), even on a kick (D99). */
export function humanPlayer(s: GameState, unit: Unit, seat = s.viewSeat): Player | undefined {
  const h = humanOfSeat(s, seat)
  const id = h ? (unit === 'O' ? h.offId : h.defId) : -1
  return id >= 0 ? s.players[id] : s.players.find((p) => p.human && p.seat === seat && p.unit === unit)
}

/** Where each human lines up, by how many humans of his position come before him. */
const HUMAN_TAGS: Partial<Record<Pos, string[]>> = {
  QB: ['QB'], RB: ['RB'], FB: ['FB'], WR: ['X', 'Z', 'SL', 'S3'], TE: ['Y', 'Y2'],
  LB: ['MIKE', 'WILL', 'SAM'], CB: ['CB_L', 'CB_R', 'NB'], S: ['FS', 'SS'], DE: ['DE_R', 'DE_L'], DT: ['DT_R', 'DT_L', 'NT'],
}

// ── Lining up a play ─────────────────────────────────────────────────────────────────────────────

export interface Need {
  pos: Pos
  tag: string
}

/** Fill a list of position needs from a unit, preferring the humans and rested starters. */
export function pickPlayers(s: GameState, team: TeamId, unit: Unit, needs: Need[]): Map<Need, Player> {
  const pool = s.players.filter((p) => p.team === team && p.unit === unit)
  const used = new Set<number>()
  const out = new Map<Need, Player>()
  const benched = (p: Player) => {
    const h = humanFor(s, p)
    return !!h && (unit === 'O' ? h.benchedOff : h.benchedDef)
  }
  // The humans first, each at his tag (two receivers: X, then Z), or the first free need of his position.
  const rank: Record<string, number> = {}
  for (const hp of pool.filter((p) => p.human && !benched(p)).sort((a, b) => a.seat - b.seat)) {
    const i = rank[hp.pos] ?? 0
    rank[hp.pos] = i + 1
    const want = HUMAN_TAGS[hp.pos]?.[i]
    const n = needs.find((q) => !out.has(q) && q.tag === want && q.pos === hp.pos) ?? needs.find((q) => !out.has(q) && q.pos === hp.pos)
    if (n) {
      out.set(n, hp)
      used.add(hp.id)
    }
  }
  for (const n of needs) {
    if (out.has(n)) continue
    const cands = pool.filter((p) => !used.has(p.id) && p.pos === n.pos && !(p.human && benched(p)))
    // Depth-chart order, but a tired starter (< 35) sits if a fresher backup exists.
    cands.sort((a, b) => {
      const ta = a.stamina < 35 ? 1 : 0
      const tb = b.stamina < 35 ? 1 : 0
      return ta - tb || a.id - b.id
    })
    let p = cands[0]
    // Fall back to a similar position (e.g. a safety at nickel corner) rather than leave a hole.
    if (!p) p = pool.find((q) => !used.has(q.id) && !(q.human && benched(q)) && similar(q.pos, n.pos))!
    if (!p) throw new Error(`no player for ${n.pos}/${n.tag}`)
    used.add(p.id)
    out.set(n, p)
  }
  return out
}

function similar(a: Pos, b: Pos): boolean {
  const groups: Pos[][] = [['WR', 'TE'], ['RB', 'FB'], ['CB', 'S'], ['LB', 'S'], ['DE', 'DT', 'LB'], ['T', 'G', 'C'], ['TE', 'FB']]
  return groups.some((g) => g.includes(a) && g.includes(b))
}

export function resetForPlay(p: Player): void {
  p.onField = false
  p.vx = p.vz = p.vy = p.y = 0
  p.move = 'none'
  p.moveT = p.moveCd = p.downT = 0
  p.fall = 1
  p.downLook = 'fall'
  p.downDelay = 0
  p.slideX = p.slideZ = 0
  p.jamT = p.jamCd = 0
  p.jamFoe = -1
  p.engaged = -1
  p.engageT = 0
  p.shedT = 0
  p.stunT = 0
  p.handsUp = false
  p.catchIntent = 'none'
  p.tracking = false
  p.charge = 0
  p.handsT = 0
  p.blockT = 0
  p.swatT = 0
  p.rushCd = 0
  p.sprinting = false
  p.ai = blankAi()
}

/** Line both teams up for the call in `s.nextCall`. */
export function setupPlay(s: GameState): void {
  const call: PlayCall = s.nextCall ?? { offense: 'izSingle', defense: 'cover3', mirror: 1 }
  const play = PLAY_BY_ID[call.offense]
  const dcall = DEF_BY_ID[call.defense]
  const off = s.sit.possession
  const def = (1 - off) as TeamId
  const dir = attackDir(s, off)
  const losZ = absZ(s.sit.yardLine, dir)
  const bx = (s.sit.ballX = hashSpot(s.sit.ballX))
  const m = call.mirror
  for (const p of s.players) resetForPlay(p)
  // Back on his own players after a kick (D99).
  restoreControl(s)

  // ── Offense personnel and spots ────────────────────────────────────────────
  const f = FORMATIONS[play.formation]
  const offNeeds: (Need & { dx: number; depth: number })[] = [
    ...OL_SPOTS.map((o, i) => ({ pos: o.pos, tag: 'OL' + i, dx: o.dx, depth: o.pos === 'C' ? 0.55 : 0.85 })),
    { pos: 'QB' as Pos, tag: 'QB', dx: 0, depth: f.qbDepth },
    ...f.spots.map((sp) => ({ pos: sp.pos, tag: sp.role, dx: sp.dx, depth: sp.depth })),
  ]
  const offPicked = pickPlayers(s, off, 'O', offNeeds)
  const tagToId: Record<string, number> = {}
  for (const [n, p] of offPicked) {
    const need = n as (typeof offNeeds)[number]
    // OL slots mirror too, so "left tackle" stays the man on the left as drawn.
    const dx = need.dx * m
    p.onField = true
    p.x = clamp(bx + dx, 1, FIELD.WIDTH - 1)
    p.z = losZ - dir * need.depth
    p.yaw = dir === 1 ? 0 : Math.PI
    p.lookYaw = p.yaw
    p.ai.tag = need.tag
    tagToId[need.tag] = p.id
  }
  // A human receiver runs the jet sweep 3 times in 4 (D102, the user: "if there is a jet sweep play there
  // should be a 75% chance you are the one running it"): he swaps spots with the man in jet motion.
  if (play.run?.scheme === 'jetSweep') {
    const jet = s.players[tagToId[play.run.carrier] ?? -1]
    const me = s.players.find((p) => p.human && p.onField && p.team === off && p.unit === 'O' && p.pos === 'WR' && p !== jet)
    if (jet && me && !jet.human && jet.pos === 'WR' && random(s.rng) < 0.75) {
      ;[jet.x, me.x] = [me.x, jet.x]
      ;[jet.z, me.z] = [me.z, jet.z]
      ;[jet.ai.tag, me.ai.tag] = [me.ai.tag, jet.ai.tag]
      tagToId[jet.ai.tag] = jet.id
      tagToId[me.ai.tag] = me.id
    }
  }

  // ── Defense personnel and alignment (from what it can see) ─────────────────
  const front = FRONT_ROLES[dcall.front]
  const order: DefRole[] = ['DE_L', 'DT_L', 'NT', 'DT_R', 'DE_R', 'OLB_L', 'OLB_R', 'MIKE', 'SAM', 'WILL', 'CB_L', 'CB_R', 'NB', 'DB', 'FS', 'SS', 'S3']
  const defNeeds: Need[] = order.filter((r) => front.some((f2) => f2.role === r)).map((r) => ({ pos: front.find((f2) => f2.role === r)!.pos, tag: r }))
  const defPicked = pickPlayers(s, def, 'D', defNeeds)
  const offense = s.players.filter((p) => p.onField && p.team === off)
  const eligible = offense.filter((p) => ['WR', 'TE', 'RB', 'FB'].includes(p.pos))
  const left = eligible.filter((p) => p.x < bx).sort((a, b) => a.x - b.x) // outside-in
  const right = eligible.filter((p) => p.x >= bx).sort((a, b) => b.x - a.x)
  const strong = right.length >= left.length ? 1 : -1
  const teLeft = eligible.find((p) => p.pos === 'TE' && p.x < bx && Math.abs(p.x - bx) < 9)
  const teRight = eligible.find((p) => p.pos === 'TE' && p.x >= bx && Math.abs(p.x - bx) < 9)
  const slide = deepSlide(bx)
  const at = (p: Player, x: number, depth: number) => {
    p.onField = true
    p.x = clamp(x, 1, FIELD.WIDTH - 1)
    p.z = losZ + dir * depth
    p.yaw = dir === 1 ? Math.PI : 0
    p.lookYaw = p.yaw
  }
  const jobs = jobsFor(dcall, strong)
  // D126: defenders the player moved in the playbook stand where he put them.
  const moved = alignFor(dcall, strong)
  const placed = new Set<number>()
  const twoHigh = dcall.tags.includes('twoHigh')
  // A cloud corner (his zone is the flat) squats at 4 yd instead of bailing from 7 (D89).
  const cbDepth = (role: 'CB_L' | 'CB_R') => {
    const j = jobs[role]
    return dcall.press ? 1.3 : j?.kind === 'zone' && (j.zone === 'flatL' || j.zone === 'flatR') ? 4 : 7
  }
  for (const [n, p] of defPicked) {
    const tag = n.tag as DefRole
    p.ai.tag = tag
    // One table for every front (D107), shared with the play cards.
    const spot = alignRole(dcall.front, tag, {
      bx, mid: FIELD.CENTER_X, strong, left: left.map((q) => q.x), right: right.map((q) => q.x), teLeft: teLeft?.x, teRight: teRight?.x,
      twoHigh, slide, cbDepthL: cbDepth('CB_L'), cbDepthR: cbDepth('CB_R'),
    })
    const own = moved[tag]
    if (own) {
      at(p, bx + own.x, own.depth)
      placed.add(p.id)
    } else at(p, spot.x, spot.depth)
  }

  // ── Assignments ────────────────────────────────────────────────────────────
  const defenders = s.players.filter((p) => p.onField && p.team === def)
  const manDefs: Player[] = []
  const targets = new Map<number, ManTarget>()
  for (const p of defenders) {
    const job = jobs[p.ai.tag as DefRole] ?? { kind: 'rush' }
    if (job.kind === 'rush') {
      p.ai.role = ['MIKE', 'SAM', 'WILL', 'NB', 'SS', 'FS', 'DB', 'S3'].includes(p.ai.tag) ? 'blitz' : 'rush'
      p.ai.label = p.ai.role === 'blitz' ? 'Blitz the QB' : 'Rush the QB'
    } else if (job.kind === 'zone') {
      const z = ZONES[job.zone]
      const spot = zoneSpot(job)
      p.ai.role = 'zone'
      p.ai.zoneKind = job.zone
      p.ai.zoneX = FIELD.CENTER_X + spot.x + (spot.deep ? slide : 0)
      p.ai.zoneZ = losZ + dir * spot.depth
      p.ai.label = `Zone: ${z.label}`
    } else if (job.kind === 'man') {
      p.ai.role = 'man'
      manDefs.push(p)
      if (job.target) targets.set(p.id, job.target)
    } else {
      p.ai.role = 'spy'
      p.ai.label = 'Spy the QB'
    }
  }
  matchMan(manDefs, eligible, s, targets, bx)
  zoneDiscipline(defenders, eligible, bx, dcall.press, losZ, dir, placed)

  const qb = s.players[tagToId.QB]
  const routeOf = (tag: string) => play.routes[tag as keyof typeof play.routes]
  // Pre-snap motion (D96): the path in field yards; his route starts where the motion ends.
  const mover = play.motion ? s.players[tagToId[play.motion.role] ?? -1] : undefined
  const motionPts = mover && play.motion ? play.motion.pts.map(([dx, depth]) => ({ x: clamp(bx + dx * m, 1, FIELD.WIDTH - 1), z: losZ - dir * depth })) : []
  for (const p of offense) {
    const tag = p.ai.tag
    // Where he'll be at the snap: his own spot, or for the man in motion the end of it.
    const end = p === mover ? motionPts[motionPts.length - 1] : { x: p.x, z: p.z }
    if (tag === 'QB') {
      p.ai.role = play.run?.carrier === 'QB' ? 'runner' : 'qb'
      p.ai.label = play.kind === 'run' ? (p.ai.role === 'runner' ? 'Run: QB sneak' : 'Hand off') : play.kind === 'pa' ? 'Fake, then pass' : 'Pass: read ' + play.reads.join(' → ')
      continue
    }
    if (tag.startsWith('OL')) {
      p.ai.role = play.kind === 'run' ? 'runBlock' : play.kind === 'screen' ? 'screenBlock' : 'passPro'
      p.ai.label = play.kind === 'run' ? 'Run block' : play.kind === 'screen' ? 'Sell pass, then release' : 'Pass protect'
      if (play.run?.pullers?.includes(Number(tag.slice(2)))) {
        p.ai.flag = 1 // puller
        p.ai.label = 'Pull and lead through the hole'
      }
      continue
    }
    const rname = routeOf(tag)
    if (play.run && play.run.carrier !== 'QB' && tag === play.run.carrier && play.kind !== 'pa') {
      p.ai.role = 'runner'
      p.ai.label = `Run: ${play.name}`
      continue
    }
    if (play.screen && play.screen.target === tag) {
      p.ai.role = 'screenTarget'
      p.ai.routeName = rname ?? 'slip'
      p.ai.route = buildRoute(p.ai.routeName, end.x, end.z, losZ, dir, bx)
      p.ai.ready = ROUTE_READY[p.ai.routeName] ?? 1.5
      p.ai.label = `Screen: ${ROUTE_LABEL[p.ai.routeName] ?? p.ai.routeName}`
      continue
    }
    if (!rname || rname === 'block') {
      p.ai.role = play.kind === 'run' ? 'runBlock' : play.kind === 'screen' ? 'screenBlock' : 'passPro'
      p.ai.label = play.kind === 'run' ? (tag === 'FB' || tag === play.run?.lead ? 'Lead block' : 'Block') : play.kind === 'screen' ? 'Block for the screen' : 'Pass protect'
      if (play.run?.lead === tag) p.ai.flag = 2
      continue
    }
    p.ai.role = 'route'
    p.ai.routeName = rname
    const path = play.paths?.[tag as keyof typeof play.paths]
    p.ai.route = path
      ? path.map(([dx, dd]) => ({ x: clamp(end.x + dx * m, 1, FIELD.WIDTH - 1), z: end.z + dir * dd }))
      : buildRoute(rname, end.x, end.z, losZ, dir, bx)
    p.ai.ready = ROUTE_READY[rname] ?? 2
    p.ai.label = `Route: ${ROUTE_LABEL[rname] ?? rname}`
  }

  // Receivers in icon order (1..5) for the passing buttons: the play's reads first, then the rest.
  const rec: number[] = []
  for (const r of play.reads) if (tagToId[r] !== undefined && !rec.includes(tagToId[r])) rec.push(tagToId[r])
  for (const p of offense) if ((p.ai.role === 'route' || p.ai.role === 'screenTarget') && !rec.includes(p.id)) rec.push(p.id)

  s.ball.state = 'dead'
  s.ball.carrier = -1
  s.ball.x = bx
  s.ball.y = 0.12
  s.ball.z = losZ
  s.ball.vx = s.ball.vy = s.ball.vz = 0
  s.ball.forwardPass = false
  s.ball.batted = false
  s.ball.thrower = -1
  s.play = {
    call, losZ, dir, snapT: -1, progressZ: losZ, passThrown: false, result: '', yards: 0, isRun: play.kind === 'run',
    isScreen: play.kind === 'screen', receivers: rec.slice(0, 5), carrier: -1, handedOff: false, sackT: 0, endZ: losZ,
    endX: bx, reason: '', throwT: -1, catcher: -1, firstDown: false, turnover: false, tacklers: 0, lastHitT: -9, scramble: false, noise: (random(s.rng) * 0x7fffffff) | 0,
    special: '', kickT: -1, kickOutcome: '', fairCatch: false, flags: [],
    ...(mover && play.motion ? { motion: { id: mover.id, pts: motionPts, jet: !!play.motion.jet, t: -1, leg: 0 } } : {}),
  }
  if (mover && play.motion) mover.ai.label += play.motion.jet ? ' (jet motion first)' : ' (motion first)'
  // Humans across from each other are matched up when the call is man (D82, D86).
  humanMatchups(s, losZ, dir, dcall.press)
  // Which player each human drives this play (−1 = on the sideline / not in this formation).
  syncHumanIds(s)
  void qb
  fixRobbers(s)
}

/**
 * The human QB's double-tap before the snap (D74): keep a back or tight end in to pass-protect, or send
 * him back out on his route. Returns what happened, for the message ('' = not allowed).
 */
export function toggleKeepIn(s: GameState, slot: number): '' | 'in' | 'out' {
  const play = s.play
  if (!play || play.special || s.phase !== 'presnap') return ''
  const call = PLAY_BY_ID[play.call.offense]
  if (!call || call.kind === 'run' || call.kind === 'screen') return ''
  const p = s.players[play.receivers[slot - 1] ?? -1]
  if (!p || !p.onField || !(p.pos === 'RB' || p.pos === 'FB' || p.pos === 'TE')) return ''
  play.keptIn ??= {}
  const saved = play.keptIn[p.id]
  if (saved) {
    p.ai.role = 'route'
    p.ai.routeName = saved.routeName
    p.ai.route = saved.route
    p.ai.ready = saved.ready
    p.ai.label = saved.label
    delete play.keptIn[p.id]
    return 'out'
  }
  if (p.ai.role !== 'route') return ''
  play.keptIn[p.id] = { routeName: p.ai.routeName, route: p.ai.route, ready: p.ai.ready, label: p.ai.label }
  p.ai.role = 'passPro'
  p.ai.route = []
  p.ai.label = 'Stay in: pass protect'
  return 'in'
}

/**
 * Zone discipline and alignment (D77, user request: no crossing zones, nobody lined up across the field
 * from his zone, nobody alone on an island against three receivers).
 * 1. Zones are handed out left to right: within the deep players and within the underneath players, the
 *    leftmost man takes the leftmost landmark, so nobody runs across the field to his zone.
 * 2. Against an unbalanced set (trips), the underneath landmarks slide toward the strength, up to 7 yd,
 *    and a single-high safety shades over (up to 3 yd).
 * 3. Before the snap, every split receiver gets a man over him: a man defender lines up on his man, and an
 *    underneath zone defender from that side "apexes" a slot receiver nobody is over (SCHEMES.md §5a).
 */
export const ZONE_FIT = { apex: true, manAlign: true, sortZones: true, underShift: 3, underShiftMax: 7, deepShade: 1.5, deepShadeMax: 3, split: 4.5, apexDepth: 5.5 }
function zoneDiscipline(defs: Player[], eligible: Player[], bx: number, press: boolean, losZ: number, dir: 1 | -1, placed: Set<number> = new Set()): void {
  const wide = eligible.filter((r) => Math.abs(r.x - bx) > ZONE_FIT.split && (r.z - losZ) * dir > -2.5)
  const imb = wide.filter((r) => r.x > bx).length - wide.filter((r) => r.x < bx).length
  const zoned = defs.filter((p) => p.ai.role === 'zone' && p.ai.zoneKind in ZONES && p.ai.zoneKind !== 'robber')
  for (const deep of ZONE_FIT.sortZones ? [true, false] : []) {
    const group = zoned.filter((p) => ZONES[p.ai.zoneKind as ZoneId].deep === deep)
    const spots = group.map((p) => ({ kind: p.ai.zoneKind, x: p.ai.zoneX, z: p.ai.zoneZ })).sort((a, b) => a.x - b.x)
    const order = [...group].sort((a, b) => a.x - b.x)
    order.forEach((p, i) => {
      const sp = spots[i]
      const z = ZONES[sp.kind as ZoneId]
      p.ai.zoneKind = sp.kind
      p.ai.zoneZ = sp.z
      p.ai.label = `Zone: ${z.label}`
      const shift = deep
        ? sp.kind === 'deepMiddle' ? clamp(imb * ZONE_FIT.deepShade, -ZONE_FIT.deepShadeMax, ZONE_FIT.deepShadeMax) : 0
        : /hook|Hook/.test(sp.kind) ? clamp(imb * ZONE_FIT.underShift, -ZONE_FIT.underShiftMax, ZONE_FIT.underShiftMax) : 0
      p.ai.zoneX = clamp(sp.x + shift, 3, FIELD.WIDTH - 3)
    })
  }
  // Presnap: over every split receiver. Corners already sit on #1.
  // D126: a defender the player placed in the playbook stays put.
  const moved = new Set<number>(placed)
  const place = (p: Player, x: number, depth: number) => {
    p.x = clamp(x, 1, FIELD.WIDTH - 1)
    p.z = losZ + dir * depth
    moved.add(p.id)
  }
  const isCorner = (p: Player) => p.ai.tag === 'CB_L' || p.ai.tag === 'CB_R'
  for (const p of defs) {
    if (!ZONE_FIT.manAlign || p.ai.role !== 'man' || isCorner(p) || p.ai.target < 0 || moved.has(p.id)) continue
    const r = wide.find((w) => w.id === p.ai.target)
    // Off the slot (5 yd), not pressed: only a nickel corner on a press call gets up on him.
    if (r) place(p, r.x - Math.sign(r.x - bx) * 0.9, press && p.pos === 'CB' ? 1.5 : 5)
  }
  const covered = (r: Player) => defs.some((q) => q.pos !== 'DE' && q.pos !== 'DT' && Math.abs(q.x - r.x) < 3 && Math.abs(q.z - losZ) < 10)
  // Outside-in on each side, so #2 is picked up before #3.
  const slots = [...wide].sort((a, b) => Math.abs(b.x - bx) - Math.abs(a.x - bx))
  for (const r of slots) {
    if (!ZONE_FIT.apex || covered(r)) continue
    const side = Math.sign(r.x - bx)
    let best: Player | null = null
    let bestD = 99
    for (const q of defs) {
      if (moved.has(q.id) || isCorner(q) || q.ai.role !== 'zone' || q.ai.zoneKind === 'robber') continue
      const z = ZONES[q.ai.zoneKind as ZoneId]
      if (!z || z.deep || Math.sign(q.ai.zoneX - bx) !== side) continue
      const d = Math.abs(q.ai.zoneX - r.x)
      if (d < bestD) {
        bestD = d
        best = q
      }
    }
    // The apex: most of the way from the edge of the box to the slot (inside him, so he can still fit
    // the run).
    const edge = bx + side * 4
    if (best) place(best, Math.abs(r.x - bx) < 8 ? r.x - side * 1.2 : edge + (r.x - edge) * 0.65, ZONE_FIT.apexDepth)
  }
}

/** Who a human defender takes when a human lines up across from him (D82): a corner the receiver, a
 *  linebacker the back, a safety the tight end; then the next best. */
export const H2H: Partial<Record<Pos, Pos[]>> = { CB: ['WR', 'TE'], S: ['TE', 'WR', 'RB', 'FB'], LB: ['RB', 'FB', 'TE'] }

/**
 * The user's online rule (D82, narrowed in D86): when two humans line up across from each other and the
 * call has the defender in man, he's in man on the human (the defender who had that man takes over the
 * human's old man job and his spot). A defender the call puts in zone (or rushing) keeps his job: a
 * zone call stays a zone call for everyone.
 */
export function humanMatchups(s: GameState, losZ: number, dir: 1 | -1, press: boolean): void {
  const def = s.players.filter((p) => p.human && p.onField && p.team !== s.sit.possession && H2H[p.pos] && p.ai.role === 'man')
  const off = s.players.filter((p) => p.human && p.onField && p.team === s.sit.possession && ['WR', 'TE', 'RB', 'FB'].includes(p.pos))
  if (!def.length || !off.length) return
  const pairs: { d: Player; o: Player; cost: number }[] = []
  for (const d of def) {
    for (const o of off) {
      const rank = H2H[d.pos]!.indexOf(o.pos)
      if (rank >= 0) pairs.push({ d, o, cost: rank * 10 + Math.abs(d.x - o.x) * 0.1 })
    }
  }
  pairs.sort((a, b) => a.cost - b.cost)
  const usedD = new Set<number>()
  const usedO = new Set<number>()
  for (const { d, o } of pairs) {
    if (usedD.has(d.id) || usedO.has(o.id)) continue
    usedD.add(d.id)
    usedO.add(o.id)
    if (d.ai.role === 'man' && d.ai.target === o.id) continue
    const cov = s.players.find((q) => q.onField && q.team === d.team && q !== d && !usedD.has(q.id) && q.ai.role === 'man' && q.ai.target === o.id)
    const old = { role: d.ai.role, target: d.ai.target, zoneKind: d.ai.zoneKind, zoneX: d.ai.zoneX, zoneZ: d.ai.zoneZ, label: d.ai.label, x: d.x, z: d.z }
    if (cov) {
      cov.ai.role = old.role
      cov.ai.target = old.target
      cov.ai.zoneKind = old.zoneKind
      cov.ai.zoneX = old.zoneX
      cov.ai.zoneZ = old.zoneZ
      cov.ai.label = old.label
      cov.x = old.x
      cov.z = old.z
    }
    d.ai.role = 'man'
    d.ai.target = o.id
    d.ai.zoneKind = ''
    d.ai.label = `Man: #${o.num} (${o.pos}), head to head`
    const depth = press && d.pos === 'CB' ? 1.3 : d.pos === 'LB' ? 4.5 : 5
    d.x = clamp(o.x + (o.x < FIELD.CENTER_X ? 0.6 : -0.6), 1, FIELD.WIDTH - 1)
    d.z = losZ + dir * depth
  }
}

/**
 * Pair man defenders with eligible receivers by minimum total cost (position fit + distance). Brute
 * force over permutations is fine at ≤ 6×6. Extra defenders become spies/robbers; extra receivers go
 * uncovered by man (zone players and the robber help). Ported idea: E-Football-Two `pairMan`.
 */
function matchMan(defs: Player[], allRecs: Player[], s: GameState, targets: Map<number, ManTarget> = new Map(), bx = FIELD.CENTER_X): void {
  if (!defs.length) return
  // D126: a defender told whom to take (the playbook) gets him first, if he's in this formation.
  const recs = [...allRecs]
  const pinned: Player[] = []
  const view = recs.map((r) => ({ r, x: r.x - bx, back: r.pos === 'RB' || r.pos === 'FB' }))
  for (const d of defs) {
    const t = targets.get(d.id)
    if (!t) continue
    const hit = pickTarget(t, view.filter((v) => recs.includes(v.r)))
    if (!hit) continue
    recs.splice(recs.indexOf(hit.r), 1)
    d.ai.target = hit.r.id
    d.ai.label = `Man: #${hit.r.num} (${hit.r.pos})`
    pinned.push(d)
  }
  defs = defs.filter((d) => !pinned.includes(d))
  if (!defs.length) return
  const cost = (d: Player, r: Player) => {
    const fit = d.pos === 'CB' ? (r.pos === 'WR' ? 0 : r.pos === 'TE' ? 6 : 10) : d.pos === 'S' ? (r.pos === 'TE' ? 0 : r.pos === 'WR' ? 3 : 2) : (r.pos === 'RB' || r.pos === 'FB' ? 0 : r.pos === 'TE' ? 2 : 9)
    return fit + Math.abs(d.x - r.x) * 0.35
  }
  let best: number[] = []
  let bestCost = Infinity
  const n = defs.length
  const idx = recs.map((_, i) => i)
  const assign: number[] = new Array(n).fill(-1)
  const usedR = new Set<number>()
  const rec = (i: number, acc: number) => {
    if (acc >= bestCost) return
    if (i === n) {
      bestCost = acc
      best = assign.slice()
      return
    }
    let any = false
    for (const j of idx) {
      if (usedR.has(j)) continue
      any = true
      usedR.add(j)
      assign[i] = j
      rec(i + 1, acc + cost(defs[i], recs[j]))
      usedR.delete(j)
    }
    // This defender may go unassigned (spy/robber) only if receivers ran out.
    if (!any || usedR.size >= recs.length) {
      assign[i] = -1
      rec(i + 1, acc + 4)
    }
  }
  rec(0, 0)
  defs.forEach((d, i) => {
    const j = best[i] ?? -1
    if (j >= 0) {
      d.ai.target = recs[j].id
      d.ai.label = `Man: #${recs[j].num} (${recs[j].pos})`
    } else {
      d.ai.role = 'zone'
      d.ai.zoneKind = 'robber'
      d.ai.zoneX = FIELD.CENTER_X
      d.ai.zoneZ = (s.play?.losZ ?? d.z) + 0
      d.ai.label = 'Robber (middle)'
    }
  })
}

/** After a play is set up, zone depths for defenders with a 'robber' fallback need the LOS. */
export function fixRobbers(s: GameState): void {
  if (!s.play) return
  for (const p of s.players) {
    if (p.onField && p.ai.zoneKind === 'robber' && p.ai.role === 'zone') {
      p.ai.zoneZ = s.play.losZ + s.play.dir * ZONES.robber.depth
    }
  }
}

/** How many at each position start on offense or defense (three receivers, three linebackers, ...; D99). */
export const STARTERS: Record<Pos, number> = { QB: 1, RB: 1, FB: 1, WR: 3, TE: 1, T: 2, G: 2, C: 1, DE: 2, DT: 2, LB: 3, CB: 2, S: 2, K: 1, P: 1 }

export interface RosterRow {
  pos: Pos
  unit: Unit
  num: number
  name: string
  ovr: number
  /** 0 the first at his position, 1 the next, ... */
  depth: number
  /** Starts on offense or defense (within STARTERS at his position). */
  starter: boolean
  /** Kick / punt returner, 1 = first (0 no). */
  kr: number
  pr: number
}

/** A team's full roster as the game builds it (D99), for the roster screen. */
export function rosterOf(teamId: string): RosterRow[] {
  const other = teamId === 'BUF' ? 'MIA' : 'BUF'
  const s = newGame({ seed: 1, teams: [teamId, other], quarterSeconds: 300 })
  const t = s.teams[0]
  return s.players.filter((p) => p.team === 0).map((p) => ({
    pos: p.pos, unit: p.unit, num: p.num, name: p.name, ovr: p.ovr, depth: p.depth ?? 0, starter: (p.depth ?? 0) < STARTERS[p.pos],
    kr: (t.kr ?? []).indexOf(p.id) + 1, pr: (t.pr ?? []).indexOf(p.id) + 1,
  }))
}
