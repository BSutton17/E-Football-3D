// D85: the parts of a stadium that aren't swept from its cross-section: a roof over the whole building
// (a fixed dome, a translucent one, or a retractable one shown open), a video board hung over the field,
// the lights along the top of open stands, and a landmark or two (a ship, a lighthouse and its bridge,
// a colonnade). Each is one merged mesh, so a stadium adds at most a handful of draw calls.
import { FIELD } from '@efb/sim'
import { useMemo } from 'react'
import * as THREE from 'three'
import { boardTexture, CORNER_R, GAP_END, GAP_SIDE } from './Stadium'
import type { StadiumStyle } from './stadiums'
import { crestAt, crestPoints, extent, type Edge, type Stack } from './stacks'

const W = FIELD.WIDTH
const L = FIELD.LENGTH
const CX = W / 2
const CZ = L / 2

/** Each group of profiles a stack draws (the overrides where given). */
export function profiles(stack: Stack): { side: Edge[]; side2: Edge[]; end: Edge[]; end2: Edge[]; corner: Edge[]; corner2: Edge[] } {
  return {
    side: stack.side,
    side2: stack.side2 ?? stack.side,
    end: stack.end,
    end2: stack.end2 ?? stack.end,
    corner: stack.corner,
    corner2: stack.corner2 ?? stack.corner,
  }
}

/** The building's footprint (half sizes about the field's centre) and the top of its stands. */
function footprint(stack: Stack): { hx: number; hz: number; top: number } {
  const p = profiles(stack)
  const s = Math.max(extent(p.side).back, extent(p.side2).back)
  const e = Math.max(extent(p.end).back, extent(p.end2).back)
  const top = Math.max(...Object.values(p).filter((x) => x.length).map((x) => extent(x).top))
  return { hx: W / 2 + GAP_SIDE + s + 3, hz: L / 2 + GAP_END + e + 3, top }
}

// A rounded rectangle (a superellipse): the plan of a domed building.
const N = 5
function plan(t: number, s: number, hx: number, hz: number): [number, number] {
  const c = Math.cos(t)
  const n = Math.sin(t)
  return [CX + s * hx * Math.sign(c) * Math.abs(c) ** (2 / N), CZ + s * hz * Math.sign(n) * Math.abs(n) ** (2 / N)]
}

/** Add a color attribute (one color) so differently colored parts can share a merged mesh. */
function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const gi = g.index ? g.toNonIndexed() : g
  if (!gi.attributes.normal) gi.computeVertexNormals()
  const c = new THREE.Color(color)
  const col = new Float32Array(gi.attributes.position.count * 3)
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i)
  gi.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return gi
}

/** Merge non-indexed geometries with position, normal and (if all have them) color and uv. */
function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = geos.map((g) => {
    const gi = g.index ? g.toNonIndexed() : g
    if (!gi.attributes.normal) gi.computeVertexNormals()
    return gi
  })
  const out = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color', 'uv']) {
    if (!flat.every((g) => g.attributes[name])) continue
    const size = flat[0].attributes[name].itemSize
    let n = 0
    for (const g of flat) n += g.attributes[name].count
    const arr = new Float32Array(n * size)
    let o = 0
    for (const g of flat) {
      arr.set(g.attributes[name].array as Float32Array, o)
      o += g.attributes[name].count * size
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size))
  }
  return out
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, rotY = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  g.rotateY(rotY)
  g.translate(x, y + h / 2, z)
  return paint(g, color)
}

function cyl(r0: number, r1: number, h: number, x: number, y: number, z: number, color: string, seg = 10): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg)
  g.translate(x, y + h / 2, z)
  return paint(g, color)
}

// ── The roof over the whole building ────────────────────────────────────────────────────────────────
//
// D87, from the photos: under a real roof the field is the brightest thing in the building. The lamps hang
// from the steel, so the underside of the roof is dark steel in shadow, crossed by lighter trusses with
// rows of lamps along them. Translucent panels, and a retractable roof (closed for the game, as in every
// photo), let in a dim daylight, never a glow. Inside, the wall above the stands is dark too, except at a
// glass end, where the daylight comes in. The outside of the building stays light for the high camera.

interface Shell {
  /** The wall seen from inside (its front faces point in) and from outside: same shape, own colors. */
  wallIn: THREE.BufferGeometry
  wallOut: THREE.BufferGeometry
  /** A glass end's panes, see-through (D93: the city shows through them, as in the photos). */
  glass: THREE.BufferGeometry | null
  /** The roof's underside: solid steel, and the translucent panels (or the closed retractable roof). */
  steel: THREE.BufferGeometry
  sky: THREE.BufferGeometry | null
  /** The whole roof seen from above. */
  capOut: THREE.BufferGeometry
  trusses: THREE.BufferGeometry | null
  lamps: THREE.BufferGeometry
}

/** How far out (0 at the centre, 1 at the wall) a point is on the building's rounded plan. */
function reach(x: number, z: number, hx: number, hz: number): number {
  return (Math.abs((x - CX) / hx) ** N + Math.abs((z - CZ) / hz) ** N) ** (1 / N)
}

function shell(style: StadiumStyle, stack: Stack): Shell {
  const { hx, hz, top } = footprint(stack)
  // The roof clears the video boards on top of the end stands (as tall as 18 yd, D85).
  const boardH = Math.max(0, ...(stack.boards ?? []).map((b) => Math.min(18, Math.max(11, (b.w ?? 40) * 0.3)) + 2.6))
  const eave = top + 2 + boardH
  const hungTop = style.hung === 'box' ? 56 : style.hung === 'halo' ? 54 : style.hung === 'oval' ? 50 : 0
  const rise = Math.max(style.roof === 'retract' ? 12 : 18, hungTop + 10 - eave)
  const capY = (s: number) => eave + rise * (1 - s * s)
  const NT = 96
  const NR = 18

  // The wall, in bands; a glass end is panes between dark transoms, every third column a mullion.
  const isGlass = (z: number) =>
    ((style.glassEnd === 'north' || style.glassEnd === 'both') && z > CZ + hz * 0.62) ||
    ((style.glassEnd === 'south' || style.glassEnd === 'both') && z < CZ - hz * 0.62)
  const C = (h: string) => new THREE.Color(h)
  const IN = { wall: C('#1c2024'), glass: C('#93a6b4'), mull: C('#262b31'), band: C('#3a4047') }
  const OUT = { wall: C('#d3d6d9'), glass: C('#8fb0c4'), mull: C('#5d6a74'), band: C('#c4c8cc') }
  const wpos: number[] = []
  const gpos: number[] = []
  const win: number[] = []
  const wout: number[] = []
  const quad = (x0: number, z0: number, x1: number, z1: number, ya: number, yb: number, ci: THREE.Color, co: THREE.Color) => {
    wpos.push(x0, ya, z0, x1, ya, z1, x1, yb, z1, x0, ya, z0, x1, yb, z1, x0, yb, z0)
    for (let k = 0; k < 6; k++) {
      win.push(ci.r, ci.g, ci.b)
      wout.push(co.r, co.g, co.b)
    }
  }
  for (let i = 0; i < NT; i++) {
    const [x0, z0] = plan((i / NT) * Math.PI * 2, 1, hx, hz)
    const [x1, z1] = plan(((i + 1) / NT) * Math.PI * 2, 1, hx, hz)
    if (isGlass((z0 + z1) / 2)) {
      const bands = 5
      for (let b = 0; b < bands; b++) {
        const ya = (eave * b) / bands
        const yb = (eave * (b + 1)) / bands
        if (i % 3 === 0) quad(x0, z0, x1, z1, ya, yb - 0.6, IN.mull, OUT.mull)
        else gpos.push(x0, ya, z0, x1, ya, z1, x1, yb - 0.6, z1, x0, ya, z0, x1, yb - 0.6, z1, x0, yb - 0.6, z0)
        quad(x0, z0, x1, z1, yb - 0.6, yb, IN.mull, OUT.mull)
      }
    } else {
      // A dark wall with a faint concourse band at the top of the stands.
      quad(x0, z0, x1, z1, 0, top + 1, IN.wall, OUT.wall)
      quad(x0, z0, x1, z1, top + 1, top + 2, IN.band, OUT.band)
      quad(x0, z0, x1, z1, top + 2, eave, IN.wall, OUT.wall)
    }
  }
  const wall = (col: number[]) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }

  // Which parts of the roof let daylight in: all but the outer ring of a light roof, else the closed
  // panels of a retractable roof (a long slot, or the round oculus).
  const isSky = (x: number, z: number) => {
    if (style.bright) return reach(x, z, hx, hz) < 0.8
    if (style.roof !== 'retract') return false
    return style.opening === 'round' ? ((x - CX) / 40) ** 2 + ((z - CZ) / 50) ** 2 < 1 : Math.abs(x - CX) < 30 && Math.abs(z - CZ) < 62
  }
  // The cap, in rings from the eave to the crown. The steel darkens toward the crown, away from the lamps.
  const parts = { steel: { pos: [] as number[], uv: [] as number[], col: [] as number[] }, sky: { pos: [] as number[], uv: [] as number[], col: [] as number[] } }
  for (let k = 0; k < NR; k++) {
    const s0 = 1 - k / NR
    const s1 = 1 - (k + 1) / NR
    for (let i = 0; i < NT; i++) {
      const t0 = (i / NT) * Math.PI * 2
      const t1 = ((i + 1) / NT) * Math.PI * 2
      const a = plan(t0, s0, hx, hz)
      const b = plan(t1, s0, hx, hz)
      const c = plan(t1, s1, hx, hz)
      const d = plan(t0, s1, hx, hz)
      const sky = isSky((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
      const out = sky ? parts.sky : parts.steel
      const P = [
        [a[0], capY(s0), a[1], s0],
        [b[0], capY(s0), b[1], s0],
        [c[0], capY(s1), c[1], s1],
        [d[0], capY(s1), d[1], s1],
      ]
      for (const j of [0, 1, 2, 0, 2, 3]) {
        out.pos.push(P[j][0], P[j][1], P[j][2])
        out.uv.push(P[j][0] / 10, P[j][2] / 10)
        const f = sky ? 0.82 + 0.18 * P[j][3] : 0.5 + 0.5 * P[j][3]
        out.col.push(f, f, f)
      }
    }
  }
  const capGeo = (p: { pos: number[]; uv: number[]; col: number[] }) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3))
    g.computeVertexNormals()
    return g
  }
  const steel = capGeo(parts.steel)
  const sky = parts.sky.pos.length ? capGeo(parts.sky) : null

  // The main trusses, hung under the roof with the lamps along them: two along the field for a slot roof
  // (and Detroit's), a ring round the oculus, a catwalk ring under a dome.
  const lines: [number, number][][] = []
  const ring = (rx: number, rz: number) => {
    const pts: [number, number][] = []
    for (let i = 0; i <= 48; i++) pts.push([CX + rx * Math.cos((i / 48) * Math.PI * 2), CZ + rz * Math.sin((i / 48) * Math.PI * 2)])
    return pts
  }
  if ((style.roof === 'retract' && style.opening !== 'round') || style.glassEnd === 'south') {
    for (const sx of [-1, 1]) {
      const pts: [number, number][] = []
      for (let z = CZ - hz * 0.86; z <= CZ + hz * 0.86 + 0.01; z += 6) pts.push([CX + sx * 32, z])
      lines.push(pts)
    }
  } else if (style.opening === 'round') lines.push(ring(42, 52))
  else lines.push(ring(hx * 0.62, hz * 0.62))
  // Painted steel (Dallas) is white and lit, and its trusses are the great deep arches (D90).
  const light = style.steel === 'light'
  const DEPTH = light ? 6 : 3.2
  const trussColor = light ? '#dfe3e6' : '#5f666e'
  const steelParts: THREE.BufferGeometry[] = []
  const lampParts: THREE.BufferGeometry[] = []
  const o = new THREE.Object3D()
  for (const pts of lines) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, z0] = pts[i]
      const [x1, z1] = pts[i + 1]
      const mx = (x0 + x1) / 2
      const mz = (z0 + z1) / 2
      const y = capY(Math.min(1, reach(mx, mz, hx, hz)))
      const len = Math.hypot(x1 - x0, z1 - z0)
      const yaw = Math.atan2(x1 - x0, z1 - z0)
      steelParts.push(box(light ? 3 : 1.4, DEPTH, len + 0.2, mx, y - DEPTH - 1.2, mz, trussColor, yaw))
      // Two lamps under each length of truss, aimed at the field.
      for (const f of [0.25, 0.75]) {
        const g = new THREE.PlaneGeometry(1.8, 0.8)
        o.position.set(x0 + (x1 - x0) * f, y - DEPTH - 1.7, z0 + (z1 - z0) * f)
        o.lookAt(CX, 0, CZ)
        o.updateMatrix()
        g.applyMatrix4(o.matrix)
        lampParts.push(g)
      }
    }
  }
  // And a ring of lamps round the eave, under the edge of the roof.
  for (let i = 0; i < 64; i++) {
    const [x, z] = plan((i / 64) * Math.PI * 2, 0.9, hx, hz)
    const g = new THREE.PlaneGeometry(1.6, 0.7)
    o.position.set(x, capY(0.9) - 1, z)
    o.lookAt(CX, 0, CZ)
    o.updateMatrix()
    g.applyMatrix4(o.matrix)
    lampParts.push(g)
  }
  return {
    wallIn: wall(win),
    wallOut: wall(wout),
    glass: gpos.length
      ? (() => {
          const g = new THREE.BufferGeometry()
          g.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3))
          return g
        })()
      : null,
    steel,
    sky,
    capOut: sky ? merge([steel, sky]) : steel,
    trusses: steelParts.length ? merge(steelParts) : null,
    lamps: merge(lampParts),
  }
}

/** The steel under a roof: dark panels between lighter beams, with braces across them. */
function steelTexture(light = false): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')!
  g.fillStyle = light ? '#4a5057' : '#22262b'
  g.fillRect(0, 0, 128, 128)
  g.strokeStyle = light ? '#8f979e' : '#363c43'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(128, 128)
  g.moveTo(128, 0)
  g.lineTo(0, 128)
  g.stroke()
  g.fillStyle = light ? '#d4d8db' : '#545b63'
  g.fillRect(0, 0, 128, 5)
  g.fillRect(0, 0, 5, 128)
  g.fillStyle = light ? '#a9b0b6' : '#3b4148'
  g.fillRect(0, 62, 128, 3)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Translucent panels seen from below: a dim daylight between dark ribs. */
function panelTexture(light = false): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const g = cv.getContext('2d')!
  g.fillStyle = light ? '#d9dee2' : '#939ca4'
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = '#7f8891'
  g.fillRect(0, 31, 64, 2)
  g.fillStyle = '#3a4047'
  g.fillRect(0, 0, 64, 4)
  g.fillRect(0, 0, 4, 64)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// ── A video board hung over the field ───────────────────────────────────────────────────────────────

function hungBoard(kind: NonNullable<StadiumStyle['hung']>): { frame: THREE.BufferGeometry; screen: THREE.BufferGeometry } {
  if (kind === 'box') {
    // Dallas (D90, the user's photo): long screens facing each sideline (about 53 × 24 yd) and end
    // screens about 17 yd wide, so the box is as thick as it is tall; hung 30 yd over the field.
    const y0 = 30
    const H = 24
    const T = 17
    const frame = [box(T, H + 1.4, 54, CX, y0 - 0.7, CZ, '#25282c'), box(0.8, 6, 0.8, CX - 4, y0 + H, CZ - 20, '#25282c'), box(0.8, 6, 0.8, CX + 4, y0 + H, CZ + 20, '#25282c')]
    const screens: THREE.BufferGeometry[] = []
    for (const e of [-1, 1]) {
      const g = new THREE.PlaneGeometry(53, H)
      g.rotateY(e < 0 ? -Math.PI / 2 : Math.PI / 2)
      g.translate(CX + e * (T / 2 + 0.05), y0 + H / 2, CZ)
      screens.push(g)
      const f = new THREE.PlaneGeometry(T - 1, 9.7)
      if (e < 0) f.rotateY(Math.PI)
      f.translate(CX, y0 + H - 9.7 / 2 - 1, CZ + e * 27.05)
      screens.push(f)
    }
    return { frame: merge(frame), screen: merge(screens) }
  }
  // A ring (round the oculus) or a long oval (end to end over the field): screens inside and out.
  // SoFi's oval (D93, the photos): end to end over the field and a deep band, about 12 yd.
  const [rx, rz, y0, H] = kind === 'halo' ? [42, 56, 36, 15] : [20, 56, 38, 12]
  const g = new THREE.CylinderGeometry(1, 1, 1, 72, 1, true)
  g.scale(rx, H, rz)
  g.translate(CX, y0 + H / 2, CZ)
  const rim = (y: number) => {
    const r = new THREE.TorusGeometry(1, 0.012, 4, 72)
    r.rotateX(Math.PI / 2)
    r.scale(rx, 60, rz)
    r.translate(CX, y, CZ)
    return paint(r, '#25282c')
  }
  return { frame: merge([rim(y0), rim(y0 + H)]), screen: g }
}

// ── Lights along open stands ────────────────────────────────────────────────────────────────────────

/** Where the lights go on one side's profile: under a canopy's front edge, else on the top. */
function lampSpot(edges: Edge[]): [number, number] {
  const i = edges.findIndex((e) => e.tag === 'roof')
  if (i > 0) {
    const f = edges[i].to
    return [f[0] + 1.2, f[1] - 0.4]
  }
  const { back, top } = extent(edges)
  return [back - 0.6, top + 2.4]
}

function rimLamps(stack: Stack): { lamps: THREE.BufferGeometry; masts: THREE.BufferGeometry | null } {
  const p = profiles(stack)
  const lamps: THREE.BufferGeometry[] = []
  const masts: THREE.BufferGeometry[] = []
  const o = new THREE.Object3D()
  const za = -GAP_END + 4
  const zb = L + GAP_END - 4
  for (const [edges, sx] of [[p.side, -1], [p.side2, 1]] as const) {
    const roofed = edges.some((e) => e.tag === 'roof')
    // A wavy rim (D93): the lamps ride the top of the stands wherever it is.
    const wave = !!stack.crest && !roofed
    for (let z = -GAP_END + 8; z <= L + GAP_END - 8; z += 6) {
      const pts = wave ? crestPoints(edges, crestAt(stack.crest!, (z - za) / (zb - za))) : null
      const [w, y] = pts ? [Math.max(...pts.map((q) => q[0])) - 0.6, Math.max(...pts.map((q) => q[1])) + 2.4] : lampSpot(edges)
      const x = sx < 0 ? -GAP_SIDE - w : W + GAP_SIDE + w
      if (wave) masts.push(box(0.5, 2.4, 0.5, x + sx * 0.6, y - 2.4, z, '#3a3d41'))
      for (const dy of [0, 1.1]) {
        const g = new THREE.PlaneGeometry(4.2, 0.9)
        o.position.set(x, y + dy, z)
        o.lookAt(CX, 0, CZ)
        o.updateMatrix()
        g.applyMatrix4(o.matrix)
        lamps.push(g)
      }
      if (!roofed && !wave && Math.round(z) % 12 === 0) masts.push(box(0.5, 2.6, 0.5, x + sx * 0.6, y - 2.6, z, '#3a3d41'))
    }
    // On open stands the lamps sit on a long light bar along the top (a canopy carries them itself).
    if (!roofed && !wave) {
      const [w, y] = lampSpot(edges)
      const x = sx < 0 ? -GAP_SIDE - w : W + GAP_SIDE + w
      masts.push(box(0.6, 2.6, L + 2 * GAP_END - 12, x + sx * 0.5, y - 0.6, CZ, '#3a3d41'))
    }
  }
  return { lamps: merge(lamps), masts: masts.length ? merge(masts) : null }
}

// ── Landmarks ───────────────────────────────────────────────────────────────────────────────────────


// ── A canopy ring over the whole bowl (Miami, D94) ─────────────────────────────────────────────────

/** The stands' plan moved out `w` from the front row: straight sides and ends, quarter circles round
 *  the corners (the same plan the stands are swept along). Points run once round, anticlockwise. */
function bowlPlan(w: number): [number, number][] {
  const pts: [number, number][] = []
  const R = CORNER_R + w
  const corners: [number, number, number][] = [
    [W + GAP_SIDE - 4, L + GAP_END - 4, 0],
    [-GAP_SIDE + 4, L + GAP_END - 4, Math.PI / 2],
    [-GAP_SIDE + 4, -GAP_END + 4, Math.PI],
    [W + GAP_SIDE - 4, -GAP_END + 4, (3 * Math.PI) / 2],
  ]
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (i / 8) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R])
    }
  }
  return pts
}

export function ringHeight(style: StadiumStyle, stack: Stack): number {
  return footprint(stack).top + (style.ring?.h ?? 0)
}

function canopyRing(style: StadiumStyle, stack: Stack): { slab: THREE.BufferGeometry; steel: THREE.BufferGeometry; lamps: THREE.BufferGeometry; frame: THREE.BufferGeometry; screens: THREE.BufferGeometry } {
  const r = style.ring!
  const p = profiles(stack)
  const back = Math.max(extent(p.side).back, extent(p.end).back, p.corner.length ? extent(p.corner).back : 0)
  const wIn = back - r.reach
  const wOut = back + 4
  const y = ringHeight(style, stack)
  const T = 1.0 // slab thickness
  const D = 2.6 // the white truss band along the inner edge
  const inn = bowlPlan(wIn)
  const out = bowlPlan(wOut)
  const pos: number[] = []
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d)
  const n = inn.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const [ix0, iz0] = inn[i]
    const [ix1, iz1] = inn[j]
    const [ox0, oz0] = out[i]
    const [ox1, oz1] = out[j]
    quad([ix0, y + T, iz0], [ox0, y + T, oz0], [ox1, y + T, oz1], [ix1, y + T, iz1]) // top
    quad([ix0, y, iz0], [ix1, y, iz1], [ox1, y, oz1], [ox0, y, oz0]) // underside
    quad([ox0, y, oz0], [ox1, y, oz1], [ox1, y + T, oz1], [ox0, y + T, oz0]) // outer edge
  }
  const slab = new THREE.BufferGeometry()
  slab.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  slab.computeVertexNormals()
  // The inner edge: a deep white truss band, a rail under it, and radial ribs across the underside.
  const steel: THREE.BufferGeometry[] = []
  const lamps: THREE.BufferGeometry[] = []
  const o = new THREE.Object3D()
  const target = new THREE.Vector3(CX, 0, CZ)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const a = new THREE.Vector3(inn[i][0], y + T - D, inn[i][1])
    const b = new THREE.Vector3(inn[j][0], y + T - D, inn[j][1])
    const len = a.distanceTo(b)
    if (len < 0.01) continue
    const g = new THREE.BoxGeometry(0.5, D, len)
    o.position.copy(a).add(b).multiplyScalar(0.5)
    o.position.y += D / 2
    o.lookAt(b.x, o.position.y, b.z)
    o.updateMatrix()
    g.applyMatrix4(o.matrix)
    steel.push(paint(g, '#f2f4f5'))
    // Lamps along the band's lower edge, every ~5 yd, aimed at the field.
    const k = Math.max(1, Math.round(len / 5))
    for (let m = 0; m < k; m++) {
      const f = (m + 0.5) / k
      const lg = new THREE.PlaneGeometry(2.4, 0.8)
      o.position.set(a.x + (b.x - a.x) * f, y + T - D - 0.5, a.z + (b.z - a.z) * f)
      o.rotation.set(0, 0, 0)
      o.lookAt(target)
      o.updateMatrix()
      lg.applyMatrix4(o.matrix)
      lamps.push(lg)
    }
  }
  for (let i = 0; i < n; i += 2) {
    const a = new THREE.Vector3(inn[i][0], y - 0.3, inn[i][1])
    const b = new THREE.Vector3(out[i][0], y - 0.3, out[i][1])
    const g = new THREE.BoxGeometry(0.45, 0.6, a.distanceTo(b))
    o.position.copy(a).add(b).multiplyScalar(0.5)
    o.rotation.set(0, 0, 0)
    o.lookAt(b)
    o.updateMatrix()
    g.applyMatrix4(o.matrix)
    steel.push(paint(g, '#dfe3e6'))
  }
  // A video board hung under each corner of the ring, facing the middle of the field.
  const frame: THREE.BufferGeometry[] = []
  const screens: THREE.BufferGeometry[] = []
  const BW = 24
  const BH = 10
  for (let c = 0; c < 4; c++) {
    const [x, z] = inn[c * 9 + 4] // the middle of each corner's arc
    const dir = new THREE.Vector3(CX - x, 0, CZ - z).normalize()
    const px = x + dir.x * 2
    const pz = z + dir.z * 2
    const yb = y - D - BH - 0.8
    const yaw = Math.atan2(dir.x, dir.z)
    const f = new THREE.BoxGeometry(BW + 1.2, BH + 1.2, 1.4)
    f.rotateY(yaw)
    f.translate(px - dir.x * 0.75, yb + BH / 2, pz - dir.z * 0.75)
    frame.push(paint(f, '#25282c'))
    for (const dx of [-BW / 3, BW / 3]) {
      const h = new THREE.BoxGeometry(0.3, D + 0.8, 0.3)
      h.translate(dx, 0, 0)
      h.rotateY(yaw)
      h.translate(px - dir.x * 0.75, yb + BH + (D + 0.8) / 2, pz - dir.z * 0.75)
      frame.push(paint(h, '#3a3d41'))
    }
    const sc = new THREE.PlaneGeometry(BW, BH)
    sc.rotateY(yaw)
    sc.translate(px + dir.x * 0.02, yb + BH / 2, pz + dir.z * 0.02)
    screens.push(sc.toNonIndexed())
  }
  return { slab, steel: merge(steel), lamps: merge(lamps), frame: merge(frame), screens: merge(screens) }
}

function landmark(kind: NonNullable<StadiumStyle['landmark']>, stack: Stack, ringY = 0): { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry | null } {
  const p = profiles(stack)
  const north = extent(p.end)
  const zN = L + GAP_END + north.back
  const parts: THREE.BufferGeometry[] = []
  let glow: THREE.BufferGeometry | null = null
  if (kind === 'ship') {
    // A three-masted ship over the north end, broadside to the field.
    const y = north.top + 1
    const z = zN + 5
    parts.push(box(30, 4.5, 7, CX, y, z, '#6b4226'))
    parts.push(box(24, 1.2, 6, CX, y + 4.5, z, '#8a5a32'))
    parts.push(box(7, 3.5, 6.4, CX + 12, y + 4.5, z, '#5a361e'))
    const bow = new THREE.ConeGeometry(3.5, 7, 4)
    bow.rotateZ(Math.PI / 2)
    bow.scale(1, 0.64, 1)
    bow.translate(CX - 18, y + 2.25, z)
    parts.push(paint(bow, '#6b4226'))
    for (const [mx, h] of [[-8, 19], [1, 22], [10, 17]] as const) {
      parts.push(cyl(0.35, 0.3, h, CX + mx, y + 4.5, z, '#3b2a1a', 6))
      for (const [sy, sw] of [[0.35, 9], [0.65, 7]] as const) parts.push(box(sw, h * 0.26, 0.25, CX + mx, y + 4.5 + h * sy, z - 0.4, '#eee6d4'))
    }
    // A flag of the home colors? No: plain black, no marks.
    parts.push(box(2.4, 1.4, 0.1, CX + 1.6, y + 4.5 + 22 - 1.6, z, '#1a1a1a'))
  } else if (kind === 'lighthouse') {
    // A lighthouse by the north end and the bridge across it.
    const z = zN + 10
    const x = CX + 24
    parts.push(cyl(3.2, 2.1, 40, x, 0, z, '#f2f2f0', 14))
    parts.push(cyl(2.9, 2.9, 0.8, x, 40, z, '#2b2f33', 14))
    parts.push(cyl(1.6, 1.6, 0.6, x, 44.2, z, '#2b2f33', 14))
    const cone = new THREE.ConeGeometry(2.2, 3, 14)
    cone.translate(x, 46.3, z)
    parts.push(paint(cone, '#22355b'))
    glow = new THREE.CylinderGeometry(1.7, 1.7, 3.4, 14)
    glow.translate(x, 42.5, z)
    // The bridge: a deck and two trusses, on towers at each end.
    const zb = zN + 3
    parts.push(box(84, 1.6, 4.5, CX, 24, zb, '#cfd3d6'))
    parts.push(box(84, 0.5, 0.5, CX, 29.5, zb - 2, '#cfd3d6'))
    parts.push(box(84, 0.5, 0.5, CX, 29.5, zb + 2, '#cfd3d6'))
    for (let i = 0; i <= 14; i++) {
      for (const dz of [-2, 2]) parts.push(box(0.4, 5.6, 0.4, CX - 42 + i * 6, 24, zb + dz, '#cfd3d6'))
    }
    for (const sx of [-1, 1]) parts.push(box(5, 24, 5, CX + sx * 44, 0, zb, '#bfc3c6'))
  } else if (kind === 'spires') {
    // Miami (D90): a white spire at each corner of the canopy, standing on the roof, with stays down to it.
    // On the corner canopy, halfway out along its roof, on the diagonal from the corner's arc centre.
    const corner = extent(p.corner)
    const reachOut = CORNER_R + corner.back - 13
    const roofY = ringY || Math.max(extent(p.side).top, extent(p.end).top, corner.top)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = (sx < 0 ? -GAP_SIDE + 4 : W + GAP_SIDE - 4) + sx * reachOut * Math.SQRT1_2
        const z = (sz < 0 ? -GAP_END + 4 : L + GAP_END - 4) + sz * reachOut * Math.SQRT1_2
        parts.push(cyl(1.6, 0.25, 34, x, roofY, z, '#eef0f2', 8))
        parts.push(cyl(3.2, 3.2, 0.6, x, roofY, z, '#d7dbde', 12))
        // Four stays from high on the spire down to the roof.
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const top = new THREE.Vector3(x, roofY + 26, z)
          const foot = new THREE.Vector3(x + dx * 16, roofY, z + dz * 16)
          const len = top.distanceTo(foot)
          const o = new THREE.Object3D()
          o.position.copy(foot)
          o.lookAt(top)
          o.rotateX(Math.PI / 2)
          o.updateMatrix()
          const c = new THREE.CylinderGeometry(0.12, 0.12, len, 4)
          c.translate(0, len / 2, 0)
          c.applyMatrix4(o.matrix)
          parts.push(paint(c, '#cfd3d6'))
        }
      }
    }
  } else if (kind === 'torch') {
    // Las Vegas (D93): the tall dark torch at the north end, in front of the glass, rising well over the
    // end stands: a slender fluted column flaring to a cauldron with the flame in it.
    const z = zN - 2
    const y0 = north.top * 0.45
    const Ht = north.top + 20 - y0
    parts.push(cyl(3.6, 4.4, 2.4, CX, y0, z, '#2a2b2d', 12))
    parts.push(cyl(1.6, 2.6, Ht * 0.8, CX, y0 + 2.4, z, '#2f3033', 10))
    const bowl = new THREE.CylinderGeometry(4.2, 1.6, Ht * 0.2, 12, 1, true)
    bowl.translate(CX, y0 + 2 + Ht * 0.9, z)
    parts.push(paint(bowl, '#2f3033'))
    glow = new THREE.ConeGeometry(3.4, 6, 10)
    glow.translate(CX, y0 + 2 + Ht + 1.6, z)
  } else {
    // The old colonnades: a row of columns under a beam outside each sideline.
    for (const [edges, sx] of [[p.side, -1], [p.side2, 1]] as const) {
      const x = sx < 0 ? -GAP_SIDE - extent(edges).back - 7 : W + GAP_SIDE + extent(edges).back + 7
      for (let z = 14; z <= L - 14; z += 4.6) parts.push(cyl(1.15, 1.0, 17, x, 6, z, '#ddd5c4', 8))
      parts.push(box(4, 6, L - 24, x, 0, CZ, '#cfc6b3'))
      parts.push(box(4.4, 2.8, L - 24, x, 23, CZ, '#ddd5c4'))
    }
  }
  return { solid: merge(parts), glow }
}

// ── The component ───────────────────────────────────────────────────────────────────────────────────

export function StadiumExtras({ style, stack }: { style: StadiumStyle; stack: Stack }) {
  const roofed = style.roof === 'dome' || style.roof === 'retract'
  const sh = useMemo(() => (roofed ? shell(style, stack) : null), [style, stack, roofed])
  const steelTex = useMemo(() => (roofed ? steelTexture(style.steel === 'light') : null), [roofed, style])
  const panelTex = useMemo(() => (sh?.sky ? panelTexture(style.steel === 'light') : null), [sh, style])
  const hung = useMemo(() => (style.hung ? hungBoard(style.hung) : null), [style])
  const hungTex = useMemo(() => {
    if (!style.hung) return null
    const t = boardTexture()
    t.wrapS = THREE.RepeatWrapping
    if (style.hung !== 'box') t.repeat.set(style.hung === 'halo' ? 7 : 5, 1)
    return t
  }, [style])
  // Light towers (D93) or none: no light bar along the top.
  const rim = useMemo(() => (!roofed && style.canopy !== 'crescent' && !style.lights && !style.ring ? rimLamps(stack) : null), [style, stack, roofed])
  const mark = useMemo(() => (style.landmark ? landmark(style.landmark, stack, style.ring ? ringHeight(style, stack) + 1 : 0) : null), [style, stack])
  const ring = useMemo(() => (style.ring ? canopyRing(style, stack) : null), [style, stack])
  const ringTex = useMemo(() => (style.ring ? boardTexture() : null), [style])
  return (
    <group>
      {sh && steelTex && (
        <>
          {/* Inside: unlit, so the roof stays as dark as the photos however the scene is lit. */}
          <mesh geometry={sh.wallIn}>
            <meshBasicMaterial vertexColors side={THREE.FrontSide} />
          </mesh>
          <mesh geometry={sh.wallOut}>
            <meshLambertMaterial vertexColors side={THREE.BackSide} emissive="#3b4148" />
          </mesh>
          {sh.glass && (
            <mesh geometry={sh.glass}>
              <meshBasicMaterial color="#a9bccb" transparent opacity={0.42} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )}
          <mesh geometry={sh.steel}>
            <meshBasicMaterial map={steelTex} vertexColors side={THREE.FrontSide} />
          </mesh>
          {sh.sky && panelTex && (
            <mesh geometry={sh.sky}>
              <meshBasicMaterial map={panelTex} vertexColors side={THREE.FrontSide} />
            </mesh>
          )}
          <mesh geometry={sh.capOut}>
            <meshLambertMaterial color="#dfe3e8" emissive="#6c737b" side={THREE.BackSide} />
          </mesh>
          {sh.trusses && (
            <mesh geometry={sh.trusses}>
              <meshBasicMaterial vertexColors />
            </mesh>
          )}
          <mesh geometry={sh.lamps}>
            <meshBasicMaterial color="#fffbea" side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
      {hung && hungTex && (
        <>
          <mesh geometry={hung.frame}>
            <meshLambertMaterial vertexColors />
          </mesh>
          <mesh geometry={hung.screen}>
            <meshBasicMaterial map={hungTex} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
      {rim && (
        <>
          <mesh geometry={rim.lamps}>
            <meshBasicMaterial color="#fffbea" side={THREE.DoubleSide} />
          </mesh>
          {rim.masts && (
            <mesh geometry={rim.masts}>
              <meshLambertMaterial vertexColors />
            </mesh>
          )}
        </>
      )}
      {ring && ringTex && (
        <>
          <mesh geometry={ring.slab}>
            <meshLambertMaterial color="#eef1f4" emissive="#8a9198" side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={ring.steel}>
            <meshLambertMaterial vertexColors emissive="#5a6068" />
          </mesh>
          <mesh geometry={ring.lamps}>
            <meshBasicMaterial color="#fffbea" side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={ring.frame}>
            <meshLambertMaterial vertexColors />
          </mesh>
          <mesh geometry={ring.screens}>
            <meshBasicMaterial map={ringTex} />
          </mesh>
        </>
      )}
      {mark && (
        <>
          <mesh geometry={mark.solid}>
            <meshLambertMaterial vertexColors />
          </mesh>
          {mark.glow && (
            <mesh geometry={mark.glow}>
              <meshBasicMaterial color="#fff6c8" />
            </mesh>
          )}
        </>
      )}
    </group>
  )
}
