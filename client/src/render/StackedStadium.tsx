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
import { extent, type Edge, type Stack, type Tag } from './stacks'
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

function straight(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number): PathPt[] {
  const n = new THREE.Vector3(nx, 0, nz)
  return [
    { p: new THREE.Vector3(x0, 0, z0), n },
    { p: new THREE.Vector3(x1, 0, z1), n },
  ]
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
function paths(): { sides: PathPt[][]; ends: PathPt[][]; corners: PathPt[][] } {
  const za = -GAP_END + 4
  const zb = L + GAP_END - 4
  const xa = -GAP_SIDE + 4
  const xb = W + GAP_SIDE - 4
  return {
    sides: [straight(-GAP_SIDE, za, -GAP_SIDE, zb, -1, 0), straight(W + GAP_SIDE, za, W + GAP_SIDE, zb, 1, 0)],
    ends: [straight(xa, -GAP_END, xb, -GAP_END, 0, -1), straight(xa, L + GAP_END, xb, L + GAP_END, 0, 1)],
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

  const sweep = (path: PathPt[], edges: Edge[], capped: boolean) => {
    const dir = readDir(path)
    // A canopy's underside (its first roof edge, out over the seats) is in shadow (D87, the photos).
    const underside = edges.find((x) => x.tag === 'roof')
    let a: [number, number] = [0, 0]
    for (const e of edges) {
      const b = e.to
      const oa = offset(path, a[0])
      const ob = offset(path, b[0])
      const textured = e.tag === 'ribbon' ? ribbon : e.tag === 'honor' ? honor : null
      for (let i = 0; i < path.length - 1; i++) {
        const P = path[i]
        const Q = path[i + 1]
        if (P.p.distanceTo(Q.p) < 1e-6 && P.n.distanceTo(Q.n) < 1e-6) continue
        const va = at(P.p, P.n, a[0], a[1])
        const vb = at(P.p, P.n, b[0], b[1])
        const vc = at(Q.p, Q.n, b[0], b[1])
        const vd = at(Q.p, Q.n, a[0], a[1])
        if (textured) {
          const k = dir / TILE_YD[e.tag as 'ribbon' | 'honor']
          textured.quad(va, vb, vc, vd, [oa.cum[i] * k, 0, ob.cum[i] * k, 1, ob.cum[i + 1] * k, 1, oa.cum[i + 1] * k, 0], white)
        } else (e.tag === 'roof' ? roofs : solid).quad(va, vb, vc, vd, [0, 0, 0, 0, 0, 0, 0, 0], e === underside ? canopyShade : tagColor[e.tag])
        // The painted crowd on seats away from the field: a sheet just above the steps.
        if (e.tag === 'seat' && !e.fans) {
          const ku = 1 / (TILE_COLS * SEAT)
          const v1 = (e.rows ?? 1) / TILE_ROWS
          sheets.quad(
            at(P.p, P.n, a[0], a[1] + 0.45), at(Q.p, Q.n, a[0], a[1] + 0.45), at(Q.p, Q.n, b[0], b[1] + 0.45), at(P.p, P.n, b[0], b[1] + 0.45),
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
      const sh = new THREE.Shape()
      sh.moveTo(0, 0)
      for (const e of edges) sh.lineTo(e.to[0], e.to[1])
      sh.closePath()
      const g = new THREE.ShapeGeometry(sh)
      const pa = g.attributes.position
      const idx = g.index!.array
      for (const end of [path[0], path[path.length - 1]]) {
        const verts: THREE.Vector3[] = []
        for (let k = 0; k < pa.count; k++) verts.push(at(end.p, end.n, pa.getX(k), pa.getY(k)))
        solid.tris(verts, idx, tagColor.concrete)
      }
    }
  }

  // Left sideline, right sideline; south end, north end; the two south corners, then the two north.
  const { sides, ends, corners } = paths()
  const pr = profiles(stack)
  sweep(sides[0], pr.side, true)
  sweep(sides[1], pr.side2, true)
  sweep(ends[0], pr.end2, true)
  sweep(ends[1], pr.end, true)
  corners.forEach((p, i) => {
    const edges = i < 2 ? pr.corner2 : pr.corner
    if (edges.length) sweep(p, edges, true)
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

function Skyline({ end }: { end: 'north' | 'south' }) {
  const list = useMemo(() => [...skyline(end), ...(end === 'north' ? skyline('south').slice(0, 12) : [])], [end])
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
    <instancedMesh ref={ref} args={[geo, undefined, list.length]} frustumCulled={false}>
      <meshLambertMaterial map={tex} />
    </instancedMesh>
  )
}

// ── The video board ─────────────────────────────────────────────────────────────────────────────────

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
      {stack.skyline && <Skyline end={stack.skyline} />}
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
