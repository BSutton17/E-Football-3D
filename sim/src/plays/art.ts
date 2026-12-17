// Play art: the picture on a play card (E-Football-Two PlayDiagram.tsx, rebuilt for this engine).
//
// Everything is in a FIELD-RELATIVE frame: x = yards from the ball toward +x (sim x), y = yards DOWNFIELD
// for the offense from the line of scrimmage (negative = the offense's backfield). The client turns that
// into a view: the offense sees downfield up with its own right on the right; the defense sees the same
// picture turned 180°, so a card always matches what the player sees through his own eyes.
import { FIELD } from '../constants'
import { DEF_BY_ID, FRONT_ROLES, ZONES, alignRole, deepSlide, pickTarget, zoneSpot, type DefRole, type ZoneId } from './defense'
import { FORMATIONS, OL_SPOTS } from './formations'
import { PLAY_BY_ID } from './playbook'
import { ROUTE_DEF } from './routes'
import type { GameState } from '../types'

export interface ArtPt { x: number; y: number }
export interface ArtDot { id: string; x: number; y: number; side: 'off' | 'def'; label: string; dim?: boolean }
/** 'motion' (D96): a man's pre-snap motion, drawn as a blue arrow; his route starts where it ends. */
export type ArtLineKind = 'route' | 'block' | 'run' | 'rush' | 'man' | 'zone' | 'fake' | 'motion'
export interface ArtLine { owner: string; kind: ArtLineKind; pts: ArtPt[]; color?: 'red' | 'blue' | 'wheel' }
export type ZoneCat = 'deep' | 'curl' | 'hook' | 'flat'
export interface ArtZone { owner: string; x: number; y: number; rx: number; ry: number; cat: ZoneCat }
export interface PlayArt { dots: ArtDot[]; lines: ArtLine[]; zones: ArtZone[]; firstDown?: number }

/**
 * Zone colours as in Madden's play art (D43): deep zones dark blue, flat zones light blue, hook zones
 * yellow, curl-to-flat (buzz) zones purple.
 */
export const ZONE_COLORS: Record<ZoneCat, string> = { deep: '#1f4fd6', curl: '#a24bf0', hook: '#ffd21f', flat: '#46c3ff' }

export function zoneCat(z: string): ZoneCat {
  if (z.startsWith('deep') || z.startsWith('quarter') || z === 'tampaMiddle') return 'deep'
  if (z.startsWith('curlFlat')) return 'curl'
  if (z.startsWith('flat')) return 'flat'
  return 'hook'
}

const POS_LABEL: Record<string, string> = { X: 'X', Z: 'Z', SL: 'S', SR: 'S', S3: 'S', Y: 'Y', Y2: 'Y', RB: 'H', FB: 'F' }

/** The offense's play as drawn, mirrored by `mirror` (the sim's call.mirror: +dx → +x). */
export function offenseArt(playId: string, mirror: 1 | -1): PlayArt {
  const play = PLAY_BY_ID[playId]
  const art: PlayArt = { dots: [], lines: [], zones: [] }
  if (!play) return art
  const f = FORMATIONS[play.formation]
  const m = mirror
  const spot: Record<string, ArtPt> = {}
  OL_SPOTS.forEach((o, i) => {
    const p = { x: o.dx * m, y: -(o.pos === 'C' ? 0.55 : 0.85) }
    spot['OL' + i] = p
    art.dots.push({ id: 'OL' + i, ...p, side: 'off', label: o.pos })
  })
  spot.QB = { x: 0, y: -f.qbDepth }
  art.dots.push({ id: 'QB', ...spot.QB, side: 'off', label: 'QB' })
  for (const sp of f.spots) {
    const p = { x: sp.dx * m, y: -sp.depth }
    spot[sp.role] = p
    art.dots.push({ id: sp.role, ...p, side: 'off', label: POS_LABEL[sp.role] ?? sp.role })
  }
  const run = play.run
  const holeX = run ? run.hole * m : 0
  // Pre-snap motion (D96): a blue arrow from his spot; everything after starts where it ends.
  if (play.motion && spot[play.motion.role]) {
    const from = spot[play.motion.role]
    const path = play.motion.pts.map(([dx, depth]) => ({ x: dx * m, y: -depth }))
    art.lines.push({ owner: play.motion.role, kind: 'motion', pts: [from, ...path] })
    spot[play.motion.role] = path[path.length - 1]
  }
  for (const sp of f.spots) {
    const role = sp.role
    const at = spot[role]
    const name = play.routes[role]
    if (run && run.carrier !== 'QB' && role === run.carrier && play.kind !== 'pa') continue
    if (run && play.kind === 'pa' && role === 'RB') {
      art.lines.push({ owner: role, kind: 'fake', pts: [at, { x: holeX * 0.5, y: at.y + 2.5 }] })
      if (!name || name === 'block') continue
    }
    if (!name || name === 'block') {
      const lead = run?.lead === role
      art.lines.push({ owner: role, kind: 'block', pts: lead ? [at, { x: holeX, y: 0.6 }] : [at, { x: at.x, y: at.y + 1.3 }] })
      continue
    }
    const path = play.paths?.[role]
    const pts: ArtPt[] = [at]
    if (path) for (const [dx, dd] of path) pts.push({ x: at.x + dx * m, y: at.y + dd })
    else {
      const out = at.x >= 0 ? 1 : -1
      for (const [o, d] of ROUTE_DEF[name] ?? ROUTE_DEF.go) pts.push({ x: at.x + o * out, y: Math.min(d, 24) })
    }
    // Keep deep routes on the card: anything past 24 yards is drawn at 24 (it keeps going).
    for (const q of pts) q.y = Math.min(q.y, 24)
    art.lines.push({ owner: role, kind: 'route', pts, color: play.colors?.[role] })
  }
  // Offensive line: pass sets, run blocks or pulls.
  OL_SPOTS.forEach((_, i) => {
    const at = spot['OL' + i]
    const id = 'OL' + i
    if (run?.pullers?.includes(i) && play.kind === 'run') {
      art.lines.push({ owner: id, kind: 'block', pts: [at, { x: at.x, y: at.y - 1.2 }, { x: holeX - Math.sign(holeX || 1) * 0.8, y: 0.8 }] })
    } else if (play.kind === 'run') {
      art.lines.push({ owner: id, kind: 'block', pts: [at, { x: at.x + Math.sign(holeX || 1) * 0.6, y: at.y + 1.2 }] })
    } else {
      art.lines.push({ owner: id, kind: 'block', pts: [at, { x: at.x * 1.15, y: at.y - 1.1 }] })
    }
  })
  if (run) {
    const carrier = run.carrier
    if (play.kind !== 'pa' && spot[carrier]) {
      const from = spot[carrier]
      // A jet sweep (D97) meshes on the way across: in front of a shotgun QB, behind one under centre.
      const jet = { x: 0, y: -f.qbDepth + (f.underCenter ? -0.7 : 0.6) }
      const mesh = run.carrier === 'QB' ? from : run.scheme === 'jetSweep' ? jet : { x: Math.sign(holeX || 1) * 0.7, y: Math.max(from.y, -f.qbDepth - 0.2) }
      art.lines.push({ owner: carrier, kind: 'run', pts: [from, mesh, { x: holeX, y: 0.2 }, { x: holeX + Math.sign(holeX) * 0.5, y: 5 }] })
    }
  }
  if (play.screen) {
    const t = spot[play.screen.target]
    if (t) art.lines.push({ owner: 'QB', kind: 'fake', pts: [spot.QB, t] })
  }
  return art
}

// A generic offense to draw the defense against: Shotgun Doubles.
const LOOK = [
  { id: 'X', x: -19, y: -0.6 }, { id: 'SL', x: -10, y: -1.2 }, { id: 'SR', x: 10, y: -1.2 }, { id: 'Z', x: 19, y: -0.6 }, { id: 'RB', x: -1.6, y: -5 },
]

/** A defensive call against a generic two-by-two look, as it would line up with the ball in the middle. */
export function defenseArt(defId: string): PlayArt {
  const d = DEF_BY_ID[defId]
  const art: PlayArt = { dots: [], lines: [], zones: [] }
  if (!d) return art
  OL_SPOTS.forEach((o, i) => art.dots.push({ id: 'OL' + i, x: o.dx, y: -0.85, side: 'off', label: '', dim: true }))
  art.dots.push({ id: 'QB', x: 0, y: -5, side: 'off', label: '', dim: true })
  for (const r of LOOK) art.dots.push({ ...r, side: 'off', label: '', dim: true })
  const twoHigh = d.tags.includes('twoHigh')
  // The same spots the game lines up in (alignRole), against the generic two-by-two look.
  const look = { bx: 0, mid: 0, strong: 1 as const, left: [-19, -10], right: [19, 10], twoHigh, slide: 0, cbDepthL: d.press ? 1.3 : 7, cbDepthR: d.press ? 1.3 : 7 }
  const pos: Partial<Record<DefRole, ArtPt>> = {}
  const roles = FRONT_ROLES[d.front].map((f) => f.role)
  for (const r of roles) {
    const at = alignRole(d.front, r, look)
    // D126: a defender moved in the playbook is drawn where he was put.
    const own = d.align?.[r]
    pos[r] = own ? { x: own.x, y: own.depth } : { x: at.x, y: at.depth }
  }
  const label = DEF_LABEL
  const taken = new Set<string>()
  const man: DefRole[] = []
  for (const r of roles) {
    const p = pos[r]!
    art.dots.push({ id: r, ...p, side: 'def', label: label[r] })
    const job = d.jobs[r] ?? { kind: 'rush' as const }
    if (job.kind === 'rush') art.lines.push({ owner: r, kind: 'rush', pts: [p, { x: p.x * 0.35, y: -3.2 }] })
    else if (job.kind === 'zone') {
      const z = zoneSpot(job)
      const cat = zoneCat(job.zone)
      const zx = z.x + (z.deep ? deepSlide(FIELD.CENTER_X) : 0)
      art.zones.push({ owner: r, x: zx, y: z.depth, rx: cat === 'deep' ? 7 : 5, ry: cat === 'deep' ? 4.5 : 3, cat })
      art.lines.push({ owner: r, kind: 'zone', pts: [p, { x: zx, y: z.depth }] })
    } else man.push(r)
  }
  // D126: a defender told whom to take gets him first.
  const view = LOOK.map((q) => ({ ...q, back: q.id === 'RB' }))
  for (const r of [...man]) {
    const job = d.jobs[r]
    const t = job?.kind === 'man' ? job.target : undefined
    const hit = t ? pickTarget(t, view.filter((q) => !taken.has(q.id))) : null
    if (!hit) continue
    taken.add(hit.id)
    art.lines.push({ owner: r, kind: 'man', pts: [pos[r]!, { x: hit.x, y: hit.y }] })
    man.splice(man.indexOf(r), 1)
  }
  // Man: outside-in, each defender takes the nearest receiver nobody has yet.
  man.sort((a, b) => Math.abs(pos[b]!.x) - Math.abs(pos[a]!.x))
  for (const r of man) {
    const p = pos[r]!
    let best: (typeof LOOK)[number] | null = null
    for (const q of LOOK) if (!taken.has(q.id) && (!best || Math.abs(q.x - p.x) + Math.abs(q.y - p.y) * 0.5 < Math.abs(best.x - p.x) + Math.abs(best.y - p.y) * 0.5)) best = q
    if (!best) continue
    taken.add(best.id)
    art.lines.push({ owner: r, kind: 'man', pts: [p, best] })
  }
  return art
}

/** The yards a play needs to be drawn, so the card can zoom to fit. */
export function artBounds(art: PlayArt): { lo: number; hi: number; left: number; right: number } {
  let lo = -6
  let hi = 10
  let left = -12
  let right = 12
  const take = (p: ArtPt) => {
    lo = Math.min(lo, p.y - 1.5)
    hi = Math.max(hi, p.y + 1.5)
    left = Math.min(left, p.x - 2)
    right = Math.max(right, p.x + 2)
  }
  for (const d of art.dots) if (!d.dim) take(d)
  for (const l of art.lines) for (const p of l.pts) take(p)
  for (const z of art.zones) take({ x: z.x, y: z.y + z.ry })
  return { lo, hi, left: Math.max(left, -FIELD.WIDTH / 2), right: Math.min(right, FIELD.WIDTH / 2) }
}

/**
 * The play as it actually lines up on the field right now (pre-snap): real spots, real routes, real
 * zones and man matchups. Owners are player ids, so the card can highlight the human's own job.
 * `only` keeps the other side's assignments secret: the offense sees where defenders stand, never their
 * zones; the defense sees the formation, never the routes.
 */
export function liveArt(s: GameState, only?: 'off' | 'def'): PlayArt | null {
  const play = s.play
  if (!play || play.special) return null
  const bx = s.sit.ballX
  const dir = play.dir
  const rel = (x: number, z: number): ArtPt => ({ x: x - bx, y: (z - play.losZ) * dir })
  const off = s.sit.possession
  const art: PlayArt = { dots: [], lines: [], zones: [], firstDown: s.sit.yardLine + s.sit.distance <= 100 ? s.sit.distance : undefined }
  const call = PLAY_BY_ID[play.call.offense]
  const qb = s.players.find((p) => p.onField && p.team === off && p.ai.tag === 'QB')
  const qbAt = qb ? rel(qb.x, qb.z) : { x: 0, y: -5 }
  const holeX = call?.run ? call.run.hole * play.call.mirror : 0
  for (const p of s.players) {
    if (!p.onField) continue
    const id = String(p.id)
    const at = rel(p.x, p.z)
    const isOff = p.team === off
    art.dots.push({ id, ...at, side: isOff ? 'off' : 'def', label: isOff ? (p.pos === 'C' || p.pos === 'G' || p.pos === 'T' ? '' : p.pos === 'RB' ? 'H' : p.pos) : DEF_LABEL[p.ai.tag] ?? p.pos })
    const ai = p.ai
    if (only && only !== (isOff ? 'off' : 'def')) continue
    if (isOff) {
      // Pre-snap motion (D96): the blue arrow for what's left of it; his route starts at its end.
      const mo = s.phase === 'presnap' && play.motion?.id === p.id ? play.motion : null
      let from = at
      if (mo) {
        const rest = mo.pts.slice(Math.max(0, mo.leg)).map((q) => rel(q.x, q.z))
        art.lines.push({ owner: id, kind: 'motion', pts: [at, ...rest] })
        from = rest[rest.length - 1]
      }
      if ((ai.role === 'route' || ai.role === 'screenTarget') && ai.route.length) {
        const pts = [from, ...ai.route.map((q) => rel(q.x, q.z))]
        for (const q of pts) q.y = Math.min(q.y, 24)
        const tag = ai.tag as keyof NonNullable<typeof call.colors>
        art.lines.push({ owner: id, kind: 'route', pts, color: call?.colors?.[tag] })
      } else if (ai.role === 'runner') {
        art.lines.push({ owner: id, kind: 'run', pts: [from, { x: holeX, y: 0.2 }, { x: holeX + Math.sign(holeX) * 0.5, y: 5 }] })
      } else if (ai.role === 'runBlock' || ai.role === 'passPro' || ai.role === 'screenBlock') {
        const pull = ai.flag === 1 || ai.flag === 2
        art.lines.push({
          owner: id, kind: 'block',
          pts: pull ? [at, { x: holeX, y: 0.8 }] : ai.role === 'passPro' ? [at, { x: at.x * 1.04, y: at.y - 1.1 }] : [at, { x: at.x + Math.sign(holeX || 1) * 0.6, y: at.y + 1.2 }],
        })
      }
    } else {
      if (ai.role === 'zone') {
        const zc = rel(ai.zoneX, ai.zoneZ)
        const cat = zoneCat(ai.zoneKind)
        art.zones.push({ owner: id, ...zc, rx: cat === 'deep' ? 7 : 5, ry: cat === 'deep' ? 4.5 : 3, cat })
        art.lines.push({ owner: id, kind: 'zone', pts: [at, zc] })
      } else if (ai.role === 'man' && ai.target >= 0) {
        const t = s.players[ai.target]
        art.lines.push({ owner: id, kind: 'man', pts: [at, rel(t.x, t.z)] })
      } else if (ai.role === 'rush' || ai.role === 'blitz' || ai.role === 'spy') {
        art.lines.push({ owner: id, kind: ai.role === 'spy' ? 'man' : 'rush', pts: [at, ai.role === 'spy' ? { x: qbAt.x, y: 3.5 } : { x: at.x * 0.45 + qbAt.x * 0.55, y: qbAt.y + 1.5 }] })
      }
    }
  }
  return art
}

const DEF_LABEL: Record<string, string> = { DE_L: 'E', DT_L: 'T', DT_R: 'T', DE_R: 'E', SAM: 'S', MIKE: 'M', WILL: 'W', NB: 'N', CB_L: 'C', CB_R: 'C', FS: 'FS', SS: 'SS', NT: 'NT', OLB_L: 'O', OLB_R: 'O', DB: 'D', S3: 'S3' }
