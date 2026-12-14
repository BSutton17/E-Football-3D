// A stadium built from its real cross-section (D55): each side's profile (stacks.ts) swept along the
// sidelines, and along the end zones and around the corners. Every surface lands in one of a few
// merged meshes (plain surfaces colored per vertex, three textured strips: ribbon boards, the suite
// band and the field wall), plus the painted upper crowd, the 3D fans near the field, the canopy, a
// video board and a skyline. About fifteen draw calls for the whole building.
import { FIELD } from '@efb/sim'
import { useMemo } from 'react'
import * as THREE from 'three'
import { TEAM_COLORS } from './teamColors'
import type { StadiumStyle } from './stadiums'
import { crestAt, crestPoints, extent, type Edge, type Stack, type Tag } from './stacks'
import { profiles, StadiumExtras } from './StadiumExtras'
import { boardTexture, CORNER_R, Crowd, crowdTexture, GAP_END, GAP_SIDE, SEAT, TILE_COLS, TILE_ROWS, type FanSeat } from './Stadium'

const W = FIELD.WIDTH
const L = FIELD.LENGTH
const CX = W / 2

/** A line along the front of a stand: points at ground level and the outward direction at each. */
interface PathPt {
  p: THREE.Vector3
  n: THREE.Vector3
}

function straight(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, steps = 1): PathPt[] {
  const n = new THREE.Vector3(nx, 0, nz)
  const out: PathPt[] = []
  for (let i = 0; i <= steps; i++) out.push({ p: new THREE.Vector3(x0 + ((x1 - x0) * i) / steps, 0, z0 + ((z1 - z0) * i) / steps), n })
  return out
}

/** A quarter circle round a corner, from angle a0 to a1 (0 = facing out along x, π/2 = along z). */
function arc(sx: number, sz: number, a0: number, a1: number): PathPt[] {
  const cx = sx < 0 ? -GAP_SIDE + 4 : W + GAP_SIDE - 4
  const cz = sz < 0 ? -GAP_END + 4 : L + GAP_END - 4
  const out: PathPt[] = []
  const N = 10
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N
    const n = new THREE.Vector3(sx * Math.cos(a), 0, sz * Math.sin(a))
    out.push({ p: new THREE.Vector3(cx + n.x * CORNER_R, 0, cz + n.z * CORNER_R), n })
  }
  return out
}

/** The two sidelines, the straight part behind each end zone, and the four corners between them. */
function paths(steps = 1): { sides: PathPt[][]; ends: PathPt[][]; corners: PathPt[][] } {
  const za = -GAP_END + 4
  const zb = L + GAP_END - 4
  const xa = -GAP_SIDE + 4
  const xb = W + GAP_SIDE - 4
  return {
    sides: [straight(-GAP_SIDE, za, -GAP_SIDE, zb, -1, 0, steps), straight(W + GAP_SIDE, za, W + GAP_SIDE, zb, 1, 0, steps)],
    ends: [straight(xa, -GAP_END, xb, -GAP_END, 0, -1, steps), straight(xa, L + GAP_END, xb, L + GAP_END, 0, 1, steps)],
    corners: [arc(-1, -1, 0, Math.PI / 2), arc(1, -1, Math.PI / 2, 0), arc(-1, 1, 0, Math.PI / 2), arc(1, 1, Math.PI / 2, 0)],
  }
}

/**
 * Which way text runs along a path, as seen from the field: +1 if the path already runs to the viewer's
 * right (facing out from the field along n, right is n × up = (−n.z, n.x)), −1 to mirror the texture.
 */
function readDir(path: PathPt[]): number {
  const n = path[Math.floor(path.length / 2)].n
  const d = path[path.length - 1].p.clone().sub(path[0].p)
  return d.x * -n.z + d.z * n.x >= 0 ? 1 : -1
}

/** The path moved out by w: its points and the running length along it. */
function offset(path: PathPt[], w: number): { pts: THREE.Vector3[]; cum: number[] } {
  const pts = path.map((q) => q.p.clone().addScaledVector(q.n, w))
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]))
  return { pts, cum }
}

// ── Geometry buckets: one merged mesh each ──────────────────────────────────────────────────────────
class Bucket {
  pos: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []
  /** A quad a-b-c-d with its texture coordinates and one color. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, uv: number[], color: THREE.Color) {
    const base = this.pos.length / 3
    for (const v of [a, b, c, d]) {
      this.pos.push(v.x, v.y, v.z)
      this.col.push(color.r, color.g, color.b)
    }
    this.uv.push(...uv)
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  tris(verts: THREE.Vector3[], index: ArrayLike<number>, color: THREE.Color) {
    const base = this.pos.length / 3
    for (const v of verts) {
      this.pos.push(v.x, v.y, v.z)
      this.uv.push(0, 0)
      this.col.push(color.r, color.g, color.b)
    }
    for (let i = 0; i < index.length; i++) this.idx.push(base + index[i])
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    return g
  }
}

const COLORS: Record<Exclude<Tag, 'seat' | 'ribbon' | 'honor'>, string> = {
  roof: '#f3f5f7',
  concrete: '#bdbcb6',
  under: '#55585b',
  glass: '#26323c',
  white: '#e4e6e8',
}

/** How many yards of a ribbon board, the suite band or the wall one texture tile covers. */
const TILE_YD = { ribbon: 64, honor: 40, wall: 48 }

interface Built {
  solid: THREE.BufferGeometry
  ribbon: THREE.BufferGeometry
  honor: THREE.BufferGeometry
  wall: THREE.BufferGeometry
  sheets: THREE.BufferGeometry
  roofs: THREE.BufferGeometry | null
  fans: FanSeat[]
}

function build(stack: Stack, seatColor: THREE.Color, canopyLight = false): Built {
  const solid = new Bucket()
  const ribbon = new Bucket()
  const honor = new Bucket()
  const wall = new Bucket()
  const sheets = new Bucket()
  // Canopy slabs get their own lit-from-below material (D85): under the hemisphere light their
  // undersides would take the grass's green.
  const roofs = new Bucket()
  const fans: FanSeat[] = []
  const white = new THREE.Color(1, 1, 1)
  const tagColor: Record<string, THREE.Color> = {}
  for (const [k, v] of Object.entries(COLORS)) tagColor[k] = new THREE.Color(v)
  tagColor.seat = seatColor
  // Miami's canopy is white steel and translucent panels, lit from the field (D90): not in shade.
  const canopyShade = new THREE.Color(canopyLight ? '#e6eaed' : '#3c4248')
  const at = (q: THREE.Vector3, n: THREE.Vector3, w: number, y: number) => new THREE.Vector3(q.x + n.x * w, y, q.z + n.z * w)

  // A wavy rim (D93): each point of a side or an end has its own squeeze of the top deck; corners are
  // all at the low end of the wave.
  const crest = stack.crest ?? 0
  const sweep = (path: PathPt[], edges: Edge[], capped: boolean, wave: 'run' | 'flat' = 'run') => {
    const dir = readDir(path)
    const fs = path.map((_, i) => (crest ? (wave === 'flat' ? 1 - crest : crestAt(crest, i / (path.length - 1))) : 1))
    const ptsAt = fs.map((f) => crestPoints(edges, f))
    const pt = (i: number, k: number): [number, number] => (k < 0 ? [0, 0] : ptsAt[i][k])
    // A canopy's underside (its first roof edge, out over the seats) is in shadow (D87, the photos).
    const underside = edges.find((x) => x.tag === 'roof')
    let a: [number, number] = [0, 0]
    for (let k = 0; k < edges.length; k++) {
      const e = edges[k]
      const b = e.to
      const oa = offset(path, a[0])
      const ob = offset(path, b[0])
      const textured = e.tag === 'ribbon' ? ribbon : e.tag === 'honor' ? honor : null
      for (let i = 0; i < path.length - 1; i++) {
        const P = path[i]
        const Q = path[i + 1]
        if (P.p.distanceTo(Q.p) < 1e-6 && P.n.distanceTo(Q.n) < 1e-6) continue
        const [aP, bP, aQ, bQ] = [pt(i, k - 1), pt(i, k), pt(i + 1, k - 1), pt(i + 1, k)]
        const va = at(P.p, P.n, aP[0], aP[1])
        const vb = at(P.p, P.n, bP[0], bP[1])
        const vc = at(Q.p, Q.n, bQ[0], bQ[1])
        const vd = at(Q.p, Q.n, aQ[0], aQ[1])
        if (textured) {
          const k = dir / TILE_YD[e.tag as 'ribbon' | 'honor']
          textured.quad(va, vb, vc, vd, [oa.cum[i] * k, 0, ob.cum[i] * k, 1, ob.cum[i + 1] * k, 1, oa.cum[i + 1] * k, 0], white)
        } else (e.tag === 'roof' ? roofs : solid).quad(va, vb, vc, vd, [0, 0, 0, 0, 0, 0, 0, 0], e === underside ? canopyShade : tagColor[e.tag])
        // The painted crowd on seats away from the field: a sheet just above the steps.
        if (e.tag === 'seat' && !e.fans) {
          const ku = 1 / (TILE_COLS * SEAT)
          const v1 = (e.rows ?? 1) / TILE_ROWS
          sheets.quad(
            at(P.p, P.n, aP[0], aP[1] + 0.45), at(Q.p, Q.n, aQ[0], aQ[1] + 0.45), at(Q.p, Q.n, bQ[0], bQ[1] + 0.45), at(P.p, P.n, bP[0], bP[1] + 0.45),
            [oa.cum[i] * ku, 0, oa.cum[i + 1] * ku, 0, oa.cum[i + 1] * ku, v1, oa.cum[i] * ku, v1], white,
          )
        }
      }
      // 3D fans near the field: one per seat, row by row along the path.
      if (e.tag === 'seat' && e.fans && e.rows) {
        const dw = (b[0] - a[0]) / e.rows
        const dy = (b[1] - a[1]) / e.rows
        for (let r = 0; r < e.rows; r++) {
          const w = a[0] + (r + 0.55) * dw
          const y = a[1] + (r + 0.55) * dy + 0.78
          const o = offset(path, w)
          const total = o.cum[o.cum.length - 1]
          let i = 0
          for (let d = 0.6; d < total - 0.6; d += SEAT) {
            while (i < o.cum.length - 2 && o.cum[i + 1] < d) i++
            const seg = o.cum[i + 1] - o.cum[i]
            const f = seg > 0 ? (d - o.cum[i]) / seg : 0
            const h = Math.sin(r * 12.9898 + d * 78.233 + path[0].p.x * 3.1 + path[0].p.z) * 43758.5453
            if (h - Math.floor(h) < 0.14) continue
            const n = path[i].n.clone().lerp(path[i + 1].n, f)
            const p = o.pts[i].clone().lerp(o.pts[i + 1], f)
            fans.push({ x: p.x, y, z: p.z, yaw: Math.atan2(-n.x, -n.z) })
          }
        }
      }
      a = b
    }
    // Close the open ends of a run of stands: the profile as a solid slab of concrete.
    if (capped) {
      for (const [end, i] of [[path[0], 0], [path[path.length - 1], path.length - 1]] as const) {
        const sh = new THREE.Shape()
        sh.moveTo(0, 0)
        for (const q of ptsAt[i]) sh.lineTo(q[0], q[1])
        sh.closePath()
        const g = new THREE.ShapeGeometry(sh)
        const pa = g.attributes.position
        const idx = g.index!.array
        const verts: THREE.Vector3[] = []
        for (let k = 0; k < pa.count; k++) verts.push(at(end.p, end.n, pa.getX(k), pa.getY(k)))
        solid.tris(verts, idx, tagColor.concrete)
      }
    }
  }

  // Left sideline, right sideline; south end, north end; the two south corners, then the two north.
  const { sides, ends, corners } = paths(crest ? 16 : 1)
  const pr = profiles(stack)
  sweep(sides[0], pr.side, true)
  sweep(sides[1], pr.side2, true)
  sweep(ends[0], pr.end2, true)
  sweep(ends[1], pr.end, true)
  corners.forEach((p, i) => {
    const edges = i < 2 ? pr.corner2 : pr.corner
    if (edges.length) sweep(p, edges, true, 'flat')
  })

  // The field wall: a padded wall all the way round, in front of the first row (and across an open
  // corner, so the field is closed in).
  const WALL_H = 1.3
  for (const path of [...sides, ...ends, ...corners]) {
    const o = offset(path, -0.35)
    const k = readDir(path) / TILE_YD.wall
    for (let i = 0; i < path.length - 1; i++) {
      if (o.pts[i].distanceTo(o.pts[i + 1]) < 1e-6) continue
      const p0 = o.pts[i]
      const p1 = o.pts[i + 1]
      wall.quad(
        new THREE.Vector3(p0.x, 0, p0.z), new THREE.Vector3(p0.x, WALL_H, p0.z), new THREE.Vector3(p1.x, WALL_H, p1.z), new THREE.Vector3(p1.x, 0, p1.z),
        [o.cum[i] * k, 0, o.cum[i] * k, 1, o.cum[i + 1] * k, 1, o.cum[i + 1] * k, 0], white,
      )
    }
  }
  return { solid: solid.geometry(), roofs: roofs.pos.length ? roofs.geometry() : null, ribbon: ribbon.geometry(), honor: honor.geometry(), wall: wall.geometry(), sheets: sheets.geometry(), fans }
}

// ── The canopy ──────────────────────────────────────────────────────────────────────────────────────

/** A steel member (a thin box) from a to b. */
function bar(a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(t, t, a.distanceTo(b))
  const o = new THREE.Object3D()
  o.position.copy(a).add(b).multiplyScalar(0.5)
  o.lookAt(b)
  o.updateMatrix()
  g.applyMatrix4(o.matrix)
  return g.toNonIndexed()
}

function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = geos.map((g) => {
    const gi = g.index ? g.toNonIndexed() : g
    if (!gi.attributes.normal) gi.computeVertexNormals()
    return gi
  })
  let n = 0
  for (const g of flat) n += g.attributes.position.count
  const pos = new Float32Array(n * 3)
  const nor = new Float32Array(n * 3)
  // Texture coordinates come along when every part has them (the video board screens).
  const uv = flat.every((g) => g.attributes.uv) ? new Float32Array(n * 2) : null
  let o = 0
  for (const gi of flat) {
    pos.set(gi.attributes.position.array as Float32Array, o * 3)
    nor.set(gi.attributes.normal.array as Float32Array, o * 3)
    if (uv) uv.set(gi.attributes.uv.array as Float32Array, o * 2)
    o += gi.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return out
}

/** White fabric over each sideline's upper deck, on steel ribs, with a row of lights along the front. */
function canopy(c: NonNullable<Stack['canopy']>): { fabric: THREE.BufferGeometry; steel: THREE.BufferGeometry; lamps: THREE.BufferGeometry } {
  const fabric: THREE.BufferGeometry[] = []
  const steel: THREE.BufferGeometry[] = []
  const lamps: THREE.BufferGeometry[] = []
  const NT = 24
  for (const path of paths().sides) {
    const p0 = path[0].p
    const p1 = path[1].p
    const n = path[0].n
    const len = p0.distanceTo(p1)
    const u = p1.clone().sub(p0).divideScalar(len)
    const mid = p0.clone().add(p1).multiplyScalar(0.5)
    const half = len / 2 + 4
    // t along the side (−1..1), w out from the front row, y up. The front edge pulls back toward the
    // ends (a crescent in plan) and sits a little higher in the middle.
    const at = (t: number, w: number, y: number) => new THREE.Vector3(mid.x + u.x * t * half + n.x * w, y, mid.z + u.z * t * half + n.z * w)
    const wf = (t: number) => c.front + (c.ends - c.front) * t * t
    const wb = (t: number) => c.back - 1.5 * t * t
    const yf = (t: number) => c.y + 1.4 * (1 - t * t)
    const yb = (t: number) => yf(t) - c.drop
    const point = (t: number, f: number, lift = 0) => at(t, wf(t) + (wb(t) - wf(t)) * f, yf(t) + (yb(t) - yf(t)) * f + Math.sin(f * Math.PI) * 0.6 + lift)
    const pos: number[] = []
    const idx: number[] = []
    const K = 4
    for (let k = 0; k <= K; k++) {
      for (let i = 0; i <= NT; i++) {
        const v = point(-1 + (2 * i) / NT, k / K)
        pos.push(v.x, v.y, v.z)
      }
    }
    for (let k = 0; k < K; k++) {
      for (let i = 0; i < NT; i++) {
        const a = k * (NT + 1) + i
        idx.push(a, a + NT + 1, a + 1, a + 1, a + NT + 1, a + NT + 2)
      }
    }
    const sheet = new THREE.BufferGeometry()
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    sheet.setIndex(idx)
    sheet.computeVertexNormals()
    fabric.push(sheet)
    // Edge tubes front and back.
    for (let i = 0; i < NT; i++) {
      const t0 = -1 + (2 * i) / NT
      const t1 = -1 + (2 * (i + 1)) / NT
      steel.push(bar(point(t0, 0), point(t1, 0), 0.5))
      steel.push(bar(point(t0, 1), point(t1, 1), 0.5))
    }
    // Ribs across the fabric, a bowed truss on top, and V struts down to the top of the stands.
    const rest = (t: number) => at(t, c.rest[0], c.rest[1])
    for (let i = 0; i <= NT; i += 2) {
      const t = -1 + (2 * i) / NT
      for (let k = 0; k < K; k++) {
        steel.push(bar(point(t, k / K, -0.15), point(t, (k + 1) / K, -0.15), 0.3))
        steel.push(bar(point(t, k / K, Math.sin((k / K) * Math.PI) * 2.2), point(t, (k + 1) / K, Math.sin(((k + 1) / K) * Math.PI) * 2.2), 0.35))
        steel.push(bar(point(t, k / K), point(t, (k + 1) / K, Math.sin(((k + 1) / K) * Math.PI) * 2.2), 0.18))
      }
      if (i % 4 === 0) {
        steel.push(bar(point(t, 0.3, -0.2), rest(t), 0.45))
        steel.push(bar(point(t, 0.7, -0.2), rest(t), 0.45))
      }
      // A mast down the outside of the building.
      steel.push(bar(point(t, 1), at(t, wb(t) + 2.5, 0), 0.8))
    }
    // The lights: a close row of lamp heads under the front edge, aimed at the field.
    const NL = 70
    const target = new THREE.Vector3(CX, 0, L / 2)
    for (let i = 0; i <= NL; i++) {
      const t = -0.97 + (1.94 * i) / NL
      const g = new THREE.PlaneGeometry(1.1, 0.5)
      const o = new THREE.Object3D()
      o.position.copy(point(t, 0.04, -0.45))
      o.lookAt(target)
      o.updateMatrix()
      g.applyMatrix4(o.matrix)
      lamps.push(g)
    }
  }
  return { fabric: merge(fabric), steel: merge(steel), lamps: merge(lamps) }
}

// ── Textures ────────────────────────────────────────────────────────────────────────────────────────

function canvasTex(cv: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** Slanted stripes that taper to a point (the striped-cat pattern), across x0..x1 of a strip. */
function tigerStripes(g: CanvasRenderingContext2D, x0: number, x1: number, h: number, color: string, step = 34) {
  g.fillStyle = color
  let flip = false
  for (let x = x0; x < x1; x += step) {
    g.beginPath()
    if (flip) {
      g.moveTo(x, 0)
      g.lineTo(x + step * 0.55, 0)
      g.lineTo(x + step * 0.9, h)
    } else {
      g.moveTo(x + step * 0.15, h)
      g.lineTo(x + step * 0.7, h)
      g.lineTo(x + step * 0.95, 0)
    }
    g.fill()
    flip = !flip
  }
}

function words(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, width?: number) {
  g.fillStyle = color
  g.font = `900 ${size}px "Arial Black", Arial, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, x, y, width)
}

/** The field wall: pads with stripe runs and the home city and name (D85: black pads with tiger stripes
 *  only where the stadium has them; otherwise pads in the home color). */
function wallTexture(tiger: boolean, pad?: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = 2048
  cv.height = 56
  const g = cv.getContext('2d')!
  const home = TEAM_COLORS[0]
  const main = home.fans[0]
  const second = home.fans[2] ?? '#f2f2f2'
  if (tiger) {
    g.fillStyle = pad ?? '#121212'
    g.fillRect(0, 0, cv.width, cv.height)
    tigerStripes(g, 0, 420, cv.height, main)
    words(g, home.city, 720, 30, 38, main, 520)
    tigerStripes(g, 1010, 1300, cv.height, main)
    words(g, home.nick, 1560, 30, 38, '#f2f2f2', 440)
    g.fillStyle = main
  } else {
    g.fillStyle = pad ?? main
    g.fillRect(0, 0, cv.width, cv.height)
    const ink = readable(pad ?? main, second)
    words(g, home.city, 512, 30, 36, ink, 600)
    words(g, home.nick, 1536, 30, 36, ink, 600)
    g.fillStyle = second
    g.fillRect(0, 0, cv.width, 4)
  }
  g.fillRect(0, cv.height - 3, cv.width, 3)
  return canvasTex(cv)
}

/** A color that reads on `bg`: `pref` if it's far enough from it, else white or black. */
function readable(bg: string, pref: string): string {
  const a = new THREE.Color(bg)
  const b = new THREE.Color(pref)
  const lum = (c: THREE.Color) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b
  if (Math.abs(lum(a) - lum(b)) > 0.3) return pref
  return lum(a) > 0.5 ? '#111111' : '#f4f4f4'
}

/** An LED ribbon board: bright panels with the home city and name, stripe runs, the matchup. */
function ribbonTexture(tiger: boolean): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = 2048
  cv.height = 44
  const g = cv.getContext('2d')!
  const home = TEAM_COLORS[0]
  const away = TEAM_COLORS[1]
  g.fillStyle = '#0c0c0e'
  g.fillRect(0, 0, cv.width, cv.height)
  g.fillStyle = '#ececec'
  g.fillRect(8, 6, 560, 32)
  words(g, home.city, 288, 23, 24, '#1a1a1a', 520)
  if (tiger) tigerStripes(g, 590, 860, cv.height, home.fans[0], 26)
  else {
    // Chevrons in the home colors.
    for (let x = 590; x < 860; x += 30) {
      g.fillStyle = (x / 30) % 2 < 1 ? home.fans[0] : (home.fans[2] ?? '#ececec')
      g.beginPath()
      g.moveTo(x, 6)
      g.lineTo(x + 14, 6)
      g.lineTo(x + 26, 22)
      g.lineTo(x + 14, 38)
      g.lineTo(x, 38)
      g.lineTo(x + 12, 22)
      g.fill()
    }
  }
  g.fillStyle = '#1b1b20'
  g.fillRect(880, 6, 340, 32)
  words(g, `${home.name}  0   ${away.name}  0`, 1050, 23, 22, '#ffffff', 320)
  g.fillStyle = home.fans[0]
  g.fillRect(1240, 6, 380, 32)
  words(g, home.nick, 1430, 23, 24, readable(home.fans[0], '#111111'), 340)
  g.fillStyle = '#ececec'
  g.fillRect(1640, 6, 400, 32)
  for (let i = 0; i < 6; i++) {
    g.fillStyle = '#2a2a2a'
    g.fillRect(1660 + i * 64, 18, 44, 8)
  }
  return canvasTex(cv)
}

/** The band across the suites: the home color with a row of dark name plates. */
function honorTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = 1024
  cv.height = 32
  const g = cv.getContext('2d')!
  const home = TEAM_COLORS[0]
  g.fillStyle = home.fans[0]
  g.fillRect(0, 0, cv.width, cv.height)
  g.fillStyle = '#2a1a12'
  for (let x = 12; x < cv.width; x += 102) g.fillRect(x, 11, 78, 10)
  return canvasTex(cv)
}

// ── The city beyond the open end ────────────────────────────────────────────────────────────────────

interface Building {
  x: number
  z: number
  w: number
  d: number
  h: number
  c: string
}

/**
 * The city at one end, as in the user's photos: brick and stone mid-rises right behind the stadium,
 * then downtown's towers further back, two of them stepped at the top. Deterministic.
 */
function skyline(end: 'north' | 'south'): Building[] {
  const out: Building[] = []
  const sgn = end === 'north' ? 1 : -1
  const edge = end === 'north' ? L + GAP_END + 45 : -GAP_END - 45
  const r = (i: number, k: number) => {
    const h = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return h - Math.floor(h)
  }
  const near = ['#8e5a46', '#a8a094', '#c9bfae', '#7d6a5a', '#b7b9bb', '#9a4f3d']
  const far = ['#9aa4ae', '#b3b8bd', '#8794a2', '#c2bcae', '#a7a49b']
  // A street block of mid-rises along the end, behind a gap for the plaza.
  for (let i = 0; i < 22; i++) {
    out.push({
      x: CX - 150 + i * 14 + r(i, 1) * 6,
      z: edge + sgn * (r(i, 2) * 30),
      w: 10 + r(i, 3) * 6,
      d: 12 + r(i, 4) * 14,
      h: 12 + r(i, 5) * 26,
      c: near[Math.floor(r(i, 6) * near.length)],
    })
  }
  if (end === 'north') {
    // Downtown: towers in a cluster a little to one side, in the haze.
    for (let i = 0; i < 46; i++) {
      const x = CX - 170 + r(i, 11) * 340
      const core = Math.exp(-(((x - CX - 30) / 80) ** 2))
      out.push({
        x,
        z: edge + 120 + r(i, 12) * 160,
        w: 14 + r(i, 13) * 20,
        d: 14 + r(i, 14) * 20,
        h: 22 + r(i, 15) * 25 + core * (25 + r(i, 16) * 70),
        c: far[Math.floor(r(i, 17) * far.length)],
      })
    }
    // Two landmark towers with stepped tops.
    for (const [x, z, h] of [[CX + 25, edge + 150, 150], [CX + 70, edge + 190, 128]] as const) {
      out.push({ x, z, w: 22, d: 22, h, c: '#a9b0b7' })
      out.push({ x, z, w: 15, d: 15, h: h + 14, c: '#b5bbc1' })
      out.push({ x, z, w: 7, d: 7, h: h + 26, c: '#c0c5ca' })
    }
  }
  return out
}

/** D105, the user: "The bengals stadium should have more city buildings filling up the empty spots".
 *  City blocks on every side of the stadium: the sides and corners, the rest of the south row, the river
 *  behind it and Covington across the water. Clear of the building itself, which reaches about 56 yd out
 *  from the sideline stands and 38 yd behind the end zones. Deterministic. */
function cityRing(): Building[] {
  const out: Building[] = []
  const r = (i: number, k: number) => {
    const h = Math.sin(i * 91.345 + k * 47.853) * 24634.6345
    return h - Math.floor(h)
  }
  const brick = ['#8e5a46', '#a8a094', '#c9bfae', '#7d6a5a', '#b7b9bb', '#9a4f3d', '#6f6a66', '#b49a7e']
  const office = ['#9aa4ae', '#b3b8bd', '#8794a2', '#c2bcae', '#a7a49b', '#7f8b96']
  const pick = (a: string[], i: number, k: number) => a[Math.floor(r(i, k) * a.length)]
  let n = 0
  // Rows down each side, three deep, getting taller away from the stadium; gaps for the cross streets.
  const z0 = -GAP_END - 40
  const z1 = L + GAP_END + 40
  for (const side of [-1, 1] as const) {
    const x0 = side < 0 ? -GAP_SIDE - 64 : W + GAP_SIDE + 66
    const rows = [
      { off: 0, h0: 12, h1: 30, pal: brick },
      { off: 34, h0: 18, h1: 46, pal: brick },
      { off: 72, h0: 26, h1: 75, pal: office },
    ]
    for (const row of rows) {
      for (let z = z0; z < z1; ) {
        const i = n++
        const len = 12 + r(i, 1) * 12
        if (r(i, 2) > 0.14) {
          const w = 14 + r(i, 3) * 14
          out.push({
            x: x0 + side * (row.off + w / 2 + r(i, 4) * 6),
            z: z + len / 2,
            w,
            d: len,
            h: row.h0 + r(i, 5) * (row.h1 - row.h0),
            c: pick(row.pal, i, 6),
          })
        }
        z += len + 4 + r(i, 7) * 5
      }
    }
  }
  // Two landmarks: a tower with a stepped crown to the north-east, and a tall slab to the west.
  for (const [x, z, h, w] of [[W + GAP_SIDE + 160, L + GAP_END + 20, 120, 20], [-GAP_SIDE - 150, L * 0.55, 92, 24]] as const) {
    out.push({ x, z, w, d: w, h, c: '#a9b0b7' })
    out.push({ x, z, w: w * 0.7, d: w * 0.7, h: h + 12, c: '#b5bbc1' })
    out.push({ x, z, w: w * 0.35, d: w * 0.35, h: h + 24, c: '#c0c5ca' })
  }
  // Across the river to the south: Covington's riverfront, lower and spread out, a few taller ones.
  for (let k = 0; k < 34; k++) {
    const i = n++
    out.push({
      x: CX - 220 + k * 14 + r(i, 1) * 6,
      z: -GAP_END - 175 - r(i, 2) * 70,
      w: 10 + r(i, 3) * 8,
      d: 12 + r(i, 4) * 14,
      h: (r(i, 5) < 0.15 ? 40 : 10) + r(i, 6) * 26,
      c: pick(r(i, 7) < 0.5 ? brick : office, i, 8),
    })
  }
  return out
}

/** Facades: rows of windows on a light wall; tinted per building by the instance color. */
function windowTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = 64
  cv.height = 128
  const g = cv.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 64, 128)
  for (let y = 4; y < 128; y += 8) {
    for (let x = 3; x < 64; x += 8) {
      const lit = Math.sin(x * 7.1 + y * 3.3) > 0.6
      g.fillStyle = lit ? '#8a8f96' : '#3c4450'
      g.fillRect(x, y, 5, 5)
    }
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Skyline({ end, ring = false }: { end: 'north' | 'south'; ring?: boolean }) {
  // A ring city (D105) takes the whole south row; the others keep 12 of it.
  const list = useMemo(
    () => [...skyline(end), ...(end === 'north' ? skyline('south').slice(0, ring ? 22 : 12) : []), ...(ring ? cityRing() : [])],
    [end, ring],
  )
  const tex = useMemo(windowTexture, [])
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1)
    g.translate(0, 0.5, 0)
    return g
  }, [])
  const ref = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    list.forEach((b, i) => {
      m.makeScale(b.w, b.h, b.d).setPosition(b.x, 0, b.z)
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c.set(b.c))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  return (
    <>
      <instancedMesh ref={ref} args={[geo, undefined, list.length]} frustumCulled={false}>
        <meshLambertMaterial map={tex} />
      </instancedMesh>
      {ring && (
        // The Ohio River between the stadium's south row and Covington.
        <mesh rotation-x={-Math.PI / 2} position={[CX, -0.03, -GAP_END - 128]}>
          <planeGeometry args={[1300, 62]} />
          <meshLambertMaterial color="#4f6f7d" />
        </mesh>
      )}
    </>
  )
}

// ── The video board ─────────────────────────────────────────────────────────────────────────────────

// ── Light towers (D93) ──────────────────────────────────────────────────────────────────────────────
// Some open stadiums carry their lights on tall steel rigs above the top of the stands, and you know the
// place by them (Tennessee's red lattice towers, Baltimore's, Washington's). The rest keep the light bar
// along the top of their stands (StadiumExtras). One steel mesh and one lamp mesh for all of them.

/** Lamp heads: a grid of bright panels centred at c, facing (fx, fz) and tipped down by `tilt`. */
function lampGrid(out: THREE.BufferGeometry[], c: THREE.Vector3, fx: number, fz: number, cols: number, rows: number, tilt: number, size: number) {
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const g = new THREE.PlaneGeometry(size, size * 0.85)
      g.translate((k - (cols - 1) / 2) * size * 1.25, (r - (rows - 1) / 2) * size * 1.1, 0.35)
      g.rotateX(tilt)
      g.rotateY(Math.atan2(fx, fz))
      g.translate(c.x, c.y, c.z)
      out.push(g)
    }
  }
}

export function lightTowers(style: StadiumStyle, stack: Stack): { steel: THREE.BufferGeometry; lamps: THREE.BufferGeometry } | null {
  const spec = style.lights
  if (spec?.kind !== 'towers') return null
  const pr = profiles(stack)
  const za = -GAP_END + 4
  const zb = L + GAP_END - 4
  const xa = -GAP_SIDE + 4
  const xb = W + GAP_SIDE - 4
  const boardsAt = (e: 1 | -1) => (stack.boards ?? []).filter((q) => q.end === e).map((q) => ({ x: q.x, w: q.w ?? 40 }))
  // Each run of stands: a point on its front line, the way along it, its length, the way out, its profile.
  const runs = [
    { ox: -GAP_SIDE, oz: za, ax: 0, az: 1, len: zb - za, nx: -1, nz: 0, edges: pr.side, boards: [] as { x: number; w: number }[], n: spec.n ?? 4 },
    { ox: W + GAP_SIDE, oz: za, ax: 0, az: 1, len: zb - za, nx: 1, nz: 0, edges: pr.side2, boards: [], n: spec.n ?? 4 },
  ]
  if (spec.ends) {
    runs.push({ ox: xa, oz: -GAP_END, ax: 1, az: 0, len: xb - xa, nx: 0, nz: -1, edges: pr.end2, boards: boardsAt(-1), n: 2 })
    runs.push({ ox: xa, oz: L + GAP_END, ax: 1, az: 0, len: xb - xa, nx: 0, nz: 1, edges: pr.end, boards: boardsAt(1), n: 2 })
  }
  const steel: THREE.BufferGeometry[] = []
  const lamps: THREE.BufferGeometry[] = []
  const H = spec.h ?? 13
  for (const r of runs) {
    const fx = -r.nx
    const fz = -r.nz
    const at = (d: number, w: number, y: number) => new THREE.Vector3(r.ox + r.ax * d + r.nx * w, y, r.oz + r.az * d + r.nz * w)
    const { back, top } = extent(r.edges)
    const w = back - 1.2
    for (let i = 0; i < r.n; i++) {
      // Spread along the run, the outer ones in from its ends; on an end, beside its video board.
      let d = (r.len * (i + 0.5)) / r.n
      if (r.boards.length) d = i === 0 ? 7 : r.len - 7
      if (r.boards.some((b) => Math.abs(r.ox + r.ax * d - b.x) < b.w / 2 + 6)) continue
      // A lattice frame: two legs leaning in, cross-braced, the lamp head on top tipped at the field.
      const l0 = at(d - 3.2, w, top)
      const r0 = at(d + 3.2, w, top)
      const l1 = at(d - 2.2, w - 0.8, top + H)
      const r1 = at(d + 2.2, w - 0.8, top + H)
      steel.push(bar(l0, l1, 0.45), bar(r0, r1, 0.45))
      const K = 4
      for (let k = 0; k < K; k++) {
        const a0 = l0.clone().lerp(l1, k / K)
        const b0 = r0.clone().lerp(r1, k / K)
        const a1 = l0.clone().lerp(l1, (k + 1) / K)
        const b1 = r0.clone().lerp(r1, (k + 1) / K)
        steel.push(bar(a0, b1, 0.22), bar(b0, a1, 0.22), bar(a1, b1, 0.25))
      }
      const c = at(d, w - 1.2, top + H + 2.6)
      const frame = new THREE.BoxGeometry(10, 5.2, 0.6)
      frame.rotateX(0.35)
      frame.rotateY(Math.atan2(fx, fz))
      frame.translate(c.x - fx * 0.3, c.y, c.z - fz * 0.3)
      steel.push(frame)
      lampGrid(lamps, c, fx, fz, 6, 3, 0.35, 1.3)
    }
  }
  if (!lamps.length) return null
  return { steel: merge(steel), lamps: merge(lamps) }
}

function videoBoards(stack: Stack): { frame: THREE.BufferGeometry; screen: THREE.BufferGeometry } | null {
  if (!stack.boards?.length) return null
  const frame: THREE.BufferGeometry[] = []
  const screen: THREE.BufferGeometry[] = []
  for (const b of stack.boards) {
    const e = b.end
    const edges = e > 0 ? stack.end : (stack.end2 ?? stack.end)
    const { back, top } = extent(edges)
    // On the top of the end deck, at its back, facing the field.
    const z = e > 0 ? L + GAP_END + back - 3 : -GAP_END - back + 3
    const y0 = top + 1.2
    const BW = b.w ?? 40
    const BH = Math.min(18, Math.max(11, BW * 0.3))
    const f = new THREE.BoxGeometry(BW + 1.4, BH + 1.4, 1.6)
    f.translate(b.x, y0 + BH / 2, z + e * 0.9)
    frame.push(f)
    for (const lx of [-BW / 3, BW / 3]) {
      const leg = new THREE.BoxGeometry(1.4, 1.4, 1.4)
      leg.scale(1, y0 - top + 0.5, 1)
      leg.translate(b.x + lx, top + (y0 - top) / 2, z + e * 1.2)
      frame.push(leg)
    }
    const sc = new THREE.PlaneGeometry(BW, BH)
    if (e > 0) sc.rotateY(Math.PI)
    sc.translate(b.x, y0 + BH / 2, z - e * 0.05)
    screen.push(sc)
  }
  return { frame: merge(frame), screen: screen.length === 1 ? screen[0] : merge(screen) }
}

export function StackedStadium({ style, stack }: { style: StadiumStyle; stack: Stack }) {
  const home = TEAM_COLORS[0].name
  const fansKey = TEAM_COLORS[0].fans.join() + TEAM_COLORS[1].name
  // The stadium's own seat color; a shared building takes the home team's (D85).
  const seatColor = useMemo(() => new THREE.Color(style.seats ?? '#5d6168').lerp(new THREE.Color(TEAM_COLORS[0].fans[0]), style.shared ? 0.55 : 0), [style, home])
  const built = useMemo(() => build(stack, seatColor, !!style.canopyLight), [stack, seatColor, style.canopyLight])
  const roof = useMemo(() => (stack.canopy ? canopy(stack.canopy) : null), [stack])
  const board = useMemo(() => videoBoards(stack), [stack])
  const lights = useMemo(() => lightTowers(style, stack), [style, stack])
  const tex = useMemo(() => ({ wall: wallTexture(!!style.stripes, style.wall), ribbon: ribbonTexture(!!style.stripes), honor: honorTexture(), board: boardTexture() }), [home, fansKey, style])
  const sheetTex = useMemo(() => crowdTexture(seatColor, true), [seatColor, fansKey])
  return (
    <group>
      <mesh geometry={built.solid}>
        <meshLambertMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      {built.roofs && (
        <mesh geometry={built.roofs}>
          <meshLambertMaterial vertexColors emissive={style.canopyLight ? '#7d848c' : '#3a3f45'} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh geometry={built.sheets}>
        <meshLambertMaterial map={sheetTex} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={built.ribbon}>
        <meshBasicMaterial map={tex.ribbon} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={built.honor}>
        <meshLambertMaterial map={tex.honor} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={built.wall}>
        <meshLambertMaterial map={tex.wall} side={THREE.DoubleSide} />
      </mesh>
      {roof && (
        <>
          <mesh geometry={roof.fabric}>
            <meshLambertMaterial color="#f3f5f7" emissive="#8f969e" side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={roof.steel}>
            <meshLambertMaterial color="#e9ecef" emissive="#5a6068" />
          </mesh>
          <mesh geometry={roof.lamps}>
            <meshBasicMaterial color="#fffbea" side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
      {board && (
        <>
          <mesh geometry={board.frame}>
            <meshLambertMaterial color="#2a2d31" />
          </mesh>
          <mesh geometry={board.screen}>
            <meshBasicMaterial map={tex.board} />
          </mesh>
        </>
      )}
      {lights && (
        <>
          <mesh geometry={lights.steel}>
            <meshLambertMaterial color={style.lights?.color ?? '#3a3f45'} />
          </mesh>
          <mesh geometry={lights.lamps}>
            <meshBasicMaterial color="#fffbea" side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
      {stack.skyline && <Skyline end={stack.skyline} ring={!!stack.cityRing} />}
      <StadiumExtras style={style} stack={stack} />
      {/* The ground round the building, so it doesn't float (wide views). */}
      <mesh rotation-x={-Math.PI / 2} position={[CX, -0.06, L / 2]}>
        <planeGeometry args={[1300, 1300]} />
        <meshLambertMaterial color="#68735f" />
      </mesh>
      <Crowd seats={built.fans} />
    </group>
  )
}
