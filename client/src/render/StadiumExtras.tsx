// D85: the parts of a stadium that aren't swept from its cross-section: a roof over the whole building
// (a fixed dome, a translucent one, or a retractable one shown open), a video board hung over the field,
// the lights along the top of open stands, and a landmark or two (a ship, a lighthouse and its bridge,
// a colonnade). Each is one merged mesh, so a stadium adds at most a handful of draw calls.
import { FIELD } from '@efb/sim'
import { useMemo } from 'react'
import * as THREE from 'three'
import { boardTexture, GAP_END, GAP_SIDE } from './Stadium'
import type { StadiumStyle } from './stadiums'
import { extent, type Edge, type Stack } from './stacks'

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

interface Shell {
  wall: THREE.BufferGeometry
  cap: THREE.BufferGeometry
  lamps: THREE.BufferGeometry
}

/** The outer wall, the roof (with its opening, for a retractable roof) and the lamps under it. */
function shell(style: StadiumStyle, stack: Stack): Shell {
  const { hx, hz, top } = footprint(stack)
  // The roof clears the video boards on top of the end stands (as tall as 18 yd, D85).
  const boardH = Math.max(0, ...(stack.boards ?? []).map((b) => Math.min(18, Math.max(11, (b.w ?? 40) * 0.3)) + 2.6))
  const eave = top + 2 + boardH
  const hungTop = style.hung === 'box' ? 52 : style.hung === 'halo' ? 54 : style.hung === 'oval' ? 50 : 0
  const rise = Math.max(style.roof === 'retract' ? 10 : 18, hungTop + 10 - eave)
  const capY = (s: number) => eave + rise * (1 - s * s)
  const NT = 96
  const NR = 18
  // The wall: plain, or glass at a glass end.
  const wall: THREE.BufferGeometry[] = []
  const concrete = new THREE.Color('#d3d6d9')
  const glass = new THREE.Color('#8fb0c4')
  const isGlass = (z: number) =>
    (style.glassEnd === 'north' || style.glassEnd === 'both') && z > CZ + hz * 0.62 ? true : (style.glassEnd === 'south' || style.glassEnd === 'both') && z < CZ - hz * 0.62
  {
    const pos: number[] = []
    const col: number[] = []
    for (let i = 0; i < NT; i++) {
      const [x0, z0] = plan((i / NT) * Math.PI * 2, 1, hx, hz)
      const [x1, z1] = plan(((i + 1) / NT) * Math.PI * 2, 1, hx, hz)
      const c = isGlass((z0 + z1) / 2) ? glass : concrete
      // Two triangles from the ground to the eave; glass ends get bands of mullions (darker strips).
      const bands = isGlass((z0 + z1) / 2) ? 4 : 1
      for (let b = 0; b < bands; b++) {
        const ya = (eave * b) / bands
        const yb = (eave * (b + 1)) / bands - (bands > 1 ? 0.4 : 0)
        pos.push(x0, ya, z0, x1, ya, z1, x1, yb, z1, x0, ya, z0, x1, yb, z1, x0, yb, z0)
        for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    wall.push(g)
  }
  // The cap: rings from the eave up to the crown, less the opening of a retractable roof.
  const open = (x: number, z: number) =>
    style.roof !== 'retract' ? false : style.opening === 'round' ? ((x - CX) / 40) ** 2 + ((z - CZ) / 50) ** 2 < 1 : Math.abs(x - CX) < 34 && Math.abs(z - CZ) < 66
  const pos: number[] = []
  const uv: number[] = []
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
      if (open((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)) continue
      const P = [
        [a[0], capY(s0), a[1]],
        [b[0], capY(s0), b[1]],
        [c[0], capY(s1), c[1]],
        [d[0], capY(s1), d[1]],
      ]
      for (const j of [0, 1, 2, 0, 2, 3]) {
        pos.push(...P[j])
        uv.push(P[j][0] / 9, P[j][2] / 9)
      }
    }
  }
  const capGeo = new THREE.BufferGeometry()
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  capGeo.computeVertexNormals()
  const caps: THREE.BufferGeometry[] = [capGeo]
  // A slot roof's panels, slid back and parked over each end.
  if (style.roof === 'retract' && style.opening !== 'round') {
    for (const e of [-1, 1]) {
      const z = CZ + e * 80
      const s = Math.abs(z - CZ) / hz
      const g = new THREE.BoxGeometry(72, 1.4, 30)
      g.translate(CX, capY(Math.min(1, s)) + 1.6, z)
      const gi = g.toNonIndexed()
      const u = new Float32Array(gi.attributes.position.count * 2)
      gi.setAttribute('uv', new THREE.BufferAttribute(u, 2))
      caps.push(gi)
    }
  }
  // Lamps: a ring of banks under the roof, aimed at the field.
  const lamps: THREE.BufferGeometry[] = []
  const o = new THREE.Object3D()
  const ls = style.roof === 'retract' ? 0.82 : 0.55
  for (let i = 0; i < 30; i++) {
    const [x, z] = plan((i / 30) * Math.PI * 2, ls, hx, hz)
    const g = new THREE.PlaneGeometry(5, 1.6)
    o.position.set(x, capY(ls) - 1.2, z)
    o.lookAt(CX, 0, CZ)
    o.updateMatrix()
    g.applyMatrix4(o.matrix)
    lamps.push(g)
  }
  return { wall: merge(wall), cap: merge(caps), lamps: merge(lamps) }
}

/** The translucent panels of a light roof: a pale grid of cushions. */
function cushionTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const g = cv.getContext('2d')!
  g.fillStyle = '#f7fafc'
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = '#c3ccd3'
  g.fillRect(0, 0, 64, 3)
  g.fillRect(0, 0, 3, 64)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// ── A video board hung over the field ───────────────────────────────────────────────────────────────

function hungBoard(kind: NonNullable<StadiumStyle['hung']>): { frame: THREE.BufferGeometry; screen: THREE.BufferGeometry } {
  if (kind === 'box') {
    // Long, along the field between the 20s, a screen facing each sideline and smaller ones at the ends.
    const y0 = 28
    const H = 22
    const frame = [box(5, H + 1.4, 52, CX, y0 - 0.7, CZ, '#25282c'), box(0.6, 6, 0.6, CX - 1.5, y0 + H, CZ - 20, '#25282c'), box(0.6, 6, 0.6, CX - 1.5, y0 + H, CZ + 20, '#25282c')]
    const screens: THREE.BufferGeometry[] = []
    for (const e of [-1, 1]) {
      const g = new THREE.PlaneGeometry(50, H)
      g.rotateY(e < 0 ? -Math.PI / 2 : Math.PI / 2)
      g.translate(CX + e * 2.55, y0 + H / 2, CZ)
      screens.push(g)
      const f = new THREE.PlaneGeometry(4.4, H * 0.6)
      if (e < 0) f.rotateY(Math.PI)
      f.translate(CX, y0 + H * 0.2 + (H * 0.6) / 2, CZ + e * 26.05)
      screens.push(f)
    }
    return { frame: merge(frame), screen: merge(screens) }
  }
  // A ring (round the oculus) or a long oval (end to end over the field): screens inside and out.
  const [rx, rz, y0, H] = kind === 'halo' ? [42, 56, 36, 15] : [20, 54, 40, 8]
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
  for (const [edges, sx] of [[p.side, -1], [p.side2, 1]] as const) {
    const [w, y] = lampSpot(edges)
    const x = sx < 0 ? -GAP_SIDE - w : W + GAP_SIDE + w
    const roofed = edges.some((e) => e.tag === 'roof')
    for (let z = -GAP_END + 8; z <= L + GAP_END - 8; z += 6) {
      for (const dy of [0, 1.1]) {
        const g = new THREE.PlaneGeometry(4.2, 0.9)
        o.position.set(x, y + dy, z)
        o.lookAt(CX, 0, CZ)
        o.updateMatrix()
        g.applyMatrix4(o.matrix)
        lamps.push(g)
      }
      if (!roofed && Math.round(z) % 12 === 0) masts.push(box(0.5, 2.6, 0.5, x + sx * 0.6, y - 2.6, z, '#3a3d41'))
    }
    // On open stands the lamps sit on a long light bar along the top (a canopy carries them itself).
    if (!roofed) masts.push(box(0.6, 2.6, L + 2 * GAP_END - 12, x + sx * 0.5, y - 0.6, CZ, '#3a3d41'))
  }
  return { lamps: merge(lamps), masts: masts.length ? merge(masts) : null }
}

// ── Landmarks ───────────────────────────────────────────────────────────────────────────────────────

function landmark(kind: NonNullable<StadiumStyle['landmark']>, stack: Stack): { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry | null } {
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
  const cushion = useMemo(() => (style.bright ? cushionTexture() : null), [style])
  const hung = useMemo(() => (style.hung ? hungBoard(style.hung) : null), [style])
  const hungTex = useMemo(() => {
    if (!style.hung) return null
    const t = boardTexture()
    t.wrapS = THREE.RepeatWrapping
    if (style.hung !== 'box') t.repeat.set(style.hung === 'halo' ? 7 : 5, 1)
    return t
  }, [style])
  const rim = useMemo(() => (!roofed && style.canopy !== 'crescent' ? rimLamps(stack) : null), [style, stack, roofed])
  const mark = useMemo(() => (style.landmark ? landmark(style.landmark, stack) : null), [style, stack])
  return (
    <group>
      {sh && (
        <>
          <mesh geometry={sh.wall}>
            <meshLambertMaterial vertexColors side={THREE.DoubleSide} emissive="#3b4148" />
          </mesh>
          <mesh geometry={sh.cap}>
            {cushion ? (
              <meshLambertMaterial map={cushion} color="#f4f7fa" emissive="#a7b1ba" side={THREE.DoubleSide} />
            ) : (
              <meshLambertMaterial color="#dfe3e8" emissive="#6c737b" side={THREE.DoubleSide} />
            )}
          </mesh>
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
