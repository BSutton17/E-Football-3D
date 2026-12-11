// The home team's stadium (D39): sloped stands on all four sides in the home seat color, split into decks
// by suite levels, with the home roof (open with light towers, a canopy over the sideline seats, a fixed
// dome, or a retractable roof shown open). Plus an instanced crowd: shirts (torso silhouettes in team and
// mixed colors) and heads (skin tones), two draw calls for every fan in the building.
import { FIELD } from '@efb/sim'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { TEAM_COLORS } from './teamColors'
import { mergeGeos } from './Field'
import { stadiumFor, type StadiumStyle } from './stadiums'

const GAP_SIDE = 14 // yards from sideline to the first row
const GAP_END = 16
const ROWS = 22
const ROW_DEPTH = 1.1
const ROW_RISE = 0.62
const SEAT = 0.95

interface Side {
  /** Start and end of the front row, and the outward normal (x, z). */
  x0: number
  z0: number
  x1: number
  z1: number
  nx: number
  nz: number
}

function sides(): Side[] {
  const W = FIELD.WIDTH
  const L = FIELD.LENGTH
  return [
    { x0: -GAP_SIDE, z0: -GAP_END + 4, x1: -GAP_SIDE, z1: L + GAP_END - 4, nx: -1, nz: 0 },
    { x0: W + GAP_SIDE, z0: -GAP_END + 4, x1: W + GAP_SIDE, z1: L + GAP_END - 4, nx: 1, nz: 0 },
    { x0: -GAP_SIDE + 4, z0: -GAP_END, x1: W + GAP_SIDE - 4, z1: -GAP_END, nx: 0, nz: -1 },
    { x0: -GAP_SIDE + 4, z0: L + GAP_END, x1: W + GAP_SIDE - 4, z1: L + GAP_END, nx: 0, nz: 1 },
  ]
}

/** Rows given over to suites (two rows each): the breaks between decks. */
function suiteRows(tiers: number): number[] {
  return tiers === 3 ? [7, 15] : tiers === 2 ? [11] : []
}

/** A box along one side of the stands: `out` yards back from the front row, its base at height y. */
function alongSide(s: Side, w: number, h: number, d: number, out: number, y: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(0, y + h / 2, out)
  g.rotateY(Math.atan2(s.nx, s.nz))
  g.translate((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2)
  return g
}

const sideLen = (s: Side) => Math.hypot(s.x1 - s.x0, s.z1 - s.z0)

/** Suite glass: a dark band across each side where a deck ends. */
function makeGlass(style: StadiumStyle): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = []
  for (const s of sides()) {
    for (const r of suiteRows(style.tiers)) parts.push(alongSide(s, sideLen(s), ROW_RISE * 2 + 0.7, 0.3, (r + 1.6) * ROW_DEPTH, 0.6 + r * ROW_RISE))
  }
  return parts.length ? mergeGeos(parts) : null
}

// The roof's footprint: an ellipse around the whole building.
const CX = FIELD.WIDTH / 2
const CZ = FIELD.LENGTH / 2
const RX = 82
const RZ = 120
const DOME_WALL = 18
const ROOF_Y = 30
const TOP_ROW = 0.6 + ROWS * ROW_RISE

function makeRoof(style: StadiumStyle): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = []
  if (style.roof === 'dome' || style.roof === 'retract') {
    const wallH = style.roof === 'dome' ? DOME_WALL : ROOF_Y
    const wall = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true)
    wall.scale(RX, wallH, RZ)
    wall.translate(CX, wallH / 2, CZ)
    parts.push(wall)
    if (style.roof === 'dome') {
      const cap = new THREE.SphereGeometry(1, 64, 12, 0, Math.PI * 2, 0, Math.PI / 2)
      cap.scale(RX, 28, RZ)
      cap.translate(CX, DOME_WALL, CZ)
      parts.push(cap)
    } else {
      // Retractable, shown open: a flat roof ring with the panels slid back off the field.
      const sh = new THREE.Shape()
      sh.absellipse(0, 0, RX, RZ, 0, Math.PI * 2, false, 0)
      const hole = new THREE.Path()
      hole.moveTo(-31, -72)
      hole.lineTo(-31, 72)
      hole.lineTo(31, 72)
      hole.lineTo(31, -72)
      hole.lineTo(-31, -72)
      sh.holes.push(hole)
      const ring = new THREE.ShapeGeometry(sh, 32)
      ring.rotateX(-Math.PI / 2)
      ring.translate(CX, ROOF_Y, CZ)
      parts.push(ring)
      // The slid-back panels, stacked at each end.
      for (const e of [-1, 1]) {
        const panel = new THREE.BoxGeometry(70, 1.2, 26)
        panel.translate(CX, ROOF_Y + 1.6, CZ + e * 86)
        parts.push(panel)
      }
    }
  } else if (style.roof === 'canopy') {
    // Over the sideline seats: a roof slab from behind the top row out to the front rows, on a back wall.
    for (const s of sides()) {
      if (s.nx === 0) continue
      const depth = ROWS * ROW_DEPTH + 3
      const slab = new THREE.BoxGeometry(sideLen(s) + 8, 0.8, depth)
      slab.translate(0, 0, depth / 2 - 2)
      slab.rotateX(0.12) // the front edge a little lower
      slab.translate(0, TOP_ROW + 8, 0)
      slab.rotateY(Math.atan2(s.nx, s.nz))
      slab.translate((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2)
      parts.push(slab)
      parts.push(alongSide(s, sideLen(s) + 8, TOP_ROW + 8, 0.6, ROWS * ROW_DEPTH + 0.6, 0))
    }
  } else return null
  return mergeGeos(parts)
}

/** Under a roof: lamp banks in a ring, aimed down at the field. */
function roofLamps(style: StadiumStyle): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const dummy = new THREE.Object3D()
  const y = style.roof === 'dome' ? DOME_WALL + 20 : ROOF_Y - 0.8
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const g = new THREE.PlaneGeometry(4.5, 1.6)
    dummy.position.set(CX + Math.cos(a) * RX * 0.56, y, CZ + Math.sin(a) * RZ * 0.56)
    dummy.lookAt(CX, 0, CZ)
    dummy.updateMatrix()
    g.applyMatrix4(dummy.matrix)
    parts.push(g)
  }
  return mergeGeos(parts)
}

/** Row ranges of each deck (between the suite levels), front deck first. */
function decks(tiers: number): [number, number][] {
  const out: [number, number][] = []
  let a = 0
  for (const b of suiteRows(tiers)) {
    out.push([a, b - 1])
    a = b + 2
  }
  out.push([a, ROWS - 1])
  // One big bowl: only its front ten rows count as "near".
  if (out.length === 1) return [[0, 9], [10, ROWS - 1]]
  return out
}

/** Rows close enough to the field to get 3D fans; the rest are a painted crowd (D39). */
function nearRows(tiers: number): number {
  return decks(tiers)[0][1] + 1
}

// The painted crowd: one tile of 16 seats × 8 rows, repeated over the upper decks.
const TILE_COLS = 16
const TILE_ROWS = 8

function crowdTexture(seat: THREE.Color): THREE.CanvasTexture {
  const cell = 32
  const cv = document.createElement('canvas')
  cv.width = TILE_COLS * cell
  cv.height = TILE_ROWS * cell
  const g = cv.getContext('2d')!
  g.fillStyle = '#' + seat.clone().multiplyScalar(0.7).getHexString()
  g.fillRect(0, 0, cv.width, cv.height)
  const home = TEAM_COLORS[0].fans
  const away = TEAM_COLORS[1].fans
  for (let r = 0; r < TILE_ROWS; r++) {
    for (let c = 0; c < TILE_COLS; c++) {
      const h = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453
      const v = h - Math.floor(h)
      const x = c * cell + cell / 2 + (v - 0.5) * 5
      const y = (r + 1) * cell // canvas y grows down: the bottom of the cell is the seat
      // The seat back shows through empty seats and between fans.
      g.fillStyle = '#' + seat.getHexString()
      g.fillRect(c * cell + 3, y - 10, cell - 6, 8)
      if (v < 0.12) continue
      const u = (v * 7.31) % 1
      g.fillStyle = u < 0.5 ? home[Math.floor((u / 0.5) * home.length)] : u < 0.58 ? away[Math.floor(((u - 0.5) / 0.08) * away.length) % away.length] : CROWD_COLORS[Math.floor(((u - 0.58) / 0.42) * CROWD_COLORS.length) % CROWD_COLORS.length]
      const sz = 0.85 + v * 0.25
      g.beginPath()
      g.moveTo(x - 9 * sz, y - 2)
      g.lineTo(x - 10 * sz, y - 16 * sz)
      g.quadraticCurveTo(x - 10 * sz, y - 21 * sz, x - 4 * sz, y - 21 * sz)
      g.lineTo(x + 4 * sz, y - 21 * sz)
      g.quadraticCurveTo(x + 10 * sz, y - 21 * sz, x + 10 * sz, y - 16 * sz)
      g.lineTo(x + 9 * sz, y - 2)
      g.fill()
      g.fillStyle = SKIN[(r * 5 + c * 3) % SKIN.length]
      g.beginPath()
      g.arc(x, y - 25 * sz, 4.6 * sz, 0, Math.PI * 2)
      g.fill()
    }
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

/** The upper decks' crowd: one textured sheet per deck per side, lying on the steps. */
function crowdSheets(style: StadiumStyle): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const v3 = new THREE.Vector3()
  for (const s of sides()) {
    const len = sideLen(s)
    const yaw = Math.atan2(s.nx, s.nz)
    const cx = (s.x0 + s.x1) / 2
    const cz = (s.z0 + s.z1) / 2
    for (const [a, b] of decks(style.tiers).slice(1)) {
      const z0 = a * ROW_DEPTH + 0.1
      const z1 = (b + 1) * ROW_DEPTH + 0.1
      const y0 = 0.6 + a * ROW_RISE + 0.5
      const y1 = 0.6 + (b + 1) * ROW_RISE + 0.5
      const u1 = (len - 2) / (TILE_COLS * SEAT)
      const v1 = (b - a + 1) / TILE_ROWS
      const base = pos.length / 3
      for (const [lx, ly, lz, uu, vv] of [[-len / 2 + 1, y0, z0, 0, 0], [len / 2 - 1, y0, z0, u1, 0], [len / 2 - 1, y1, z1, u1, v1], [-len / 2 + 1, y1, z1, 0, v1]]) {
        v3.set(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
        pos.push(v3.x + cx, v3.y, v3.z + cz)
        uv.push(uu, vv)
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

function makeStands(style: StadiumStyle): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const s of sides()) {
    const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0)
    const depth = ROWS * ROW_DEPTH
    const rise = ROWS * ROW_RISE
    const slope = Math.hypot(depth, rise)
    const g = new THREE.BoxGeometry(len, 0.6, slope)
    // Tilt up away from the field, then rotate to face the field.
    g.rotateX(-Math.atan2(rise, depth))
    g.translate(0, rise / 2 + 0.6, depth / 2)
    const yaw = Math.atan2(s.nx, s.nz)
    g.rotateY(yaw)
    g.translate((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2)
    parts.push(g)
    // Front wall.
    const w = new THREE.BoxGeometry(len, 1.6, 0.4)
    w.translate(0, 0.8, -0.3)
    w.rotateY(yaw)
    w.translate((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2)
    parts.push(w)
  }
  // Light towers at the four corners (open-air only): the poles share the stands' material.
  for (const t of style.roof === 'open' || style.roof === 'canopy' ? towers() : []) {
    const pole = new THREE.BoxGeometry(0.9, TOWER_H, 0.9)
    pole.translate(t.x, TOWER_H / 2, t.z)
    parts.push(pole)
    const back = new THREE.BoxGeometry(9.4, 5.2, 0.5)
    back.translate(0, 0, -0.45)
    back.rotateX(0.35)
    back.rotateY(t.yaw)
    back.translate(t.x, TOWER_H + 1.2, t.z)
    parts.push(back)
  }
  return mergeGeos(parts)
}

const TOWER_H = 34
function towers(): { x: number; z: number; yaw: number }[] {
  const out = (ROWS + 1) * ROW_DEPTH
  const xs = [-GAP_SIDE - out, FIELD.WIDTH + GAP_SIDE + out]
  const zs = [-GAP_END - out + 10, FIELD.LENGTH + GAP_END + out - 10]
  const cx = FIELD.WIDTH / 2
  const cz = FIELD.LENGTH / 2
  const list: { x: number; z: number; yaw: number }[] = []
  for (const x of xs) for (const z of zs) list.push({ x, z, yaw: Math.atan2(cx - x, cz - z) })
  return list
}

/** The lamp faces: a grid of bright panels on each tower, one draw call for all of them. */
function makeLamps(style: StadiumStyle): THREE.BufferGeometry {
  if (style.roof === 'dome' || style.roof === 'retract') return roofLamps(style)
  const parts: THREE.BufferGeometry[] = []
  for (const t of towers()) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        const g = new THREE.PlaneGeometry(1.5, 1.3)
        g.translate(-3.6 + c * 1.8, -1.6 + r * 1.6, -0.15)
        g.rotateX(0.35)
        g.rotateY(t.yaw)
        g.translate(t.x, TOWER_H + 1.2, t.z)
        parts.push(g)
      }
    }
  }
  return mergeGeos(parts)
}

/** A seated fan's upper body seen from the field: shoulders, arms at the sides, narrowing to the seat. */
function torsoGeometry(): THREE.BufferGeometry {
  const sh = new THREE.Shape()
  sh.moveTo(-0.2, -0.42)
  sh.lineTo(0.2, -0.42)
  sh.lineTo(0.25, 0.08)
  sh.quadraticCurveTo(0.27, 0.24, 0.14, 0.27)
  sh.lineTo(0.06, 0.29)
  sh.lineTo(-0.06, 0.29)
  sh.lineTo(-0.14, 0.27)
  sh.quadraticCurveTo(-0.27, 0.24, -0.25, 0.08)
  sh.lineTo(-0.2, -0.42)
  return new THREE.ShapeGeometry(sh, 3)
}
const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e', '#ffdbac']

const CROWD_COLORS = ['#e8e8e8', '#2b2b2b', '#c98b5a', '#7a4a2a', '#4d6b8a', '#6d6d6d', '#a33', '#e0c070']

export function Stadium() {
  const home = TEAM_COLORS[0].name
  const style = useMemo(() => stadiumFor(home), [home])
  const stands = useMemo(() => makeStands(style), [style])
  const lamps = useMemo(() => makeLamps(style), [style])
  const glass = useMemo(() => makeGlass(style), [style])
  const roof = useMemo(() => makeRoof(style), [style])
  // Seats in the home color, toned down toward concrete.
  const seatColor = useMemo(() => new THREE.Color('#5d6168').lerp(new THREE.Color(TEAM_COLORS[0].jersey), 0.38), [home])
  const sheets = useMemo(() => crowdSheets(style), [style])
  const sheetTex = useMemo(() => crowdTexture(seatColor), [seatColor, TEAM_COLORS[1].name])
  const crowdRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.InstancedMesh>(null)
  const torso = useMemo(torsoGeometry, [])
  const seats = useMemo(() => {
    const out: { x: number; y: number; z: number; yaw: number }[] = []
    for (const s of sides()) {
      const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0)
      const ux = (s.x1 - s.x0) / len
      const uz = (s.z1 - s.z0) / len
      const yaw = Math.atan2(-s.nx, -s.nz) // facing the field
      // 3D fans only near the field; the upper decks are painted (crowdSheets).
      for (let r = 0; r < nearRows(style.tiers); r++) {
        for (let d = 1; d < len - 1; d += SEAT) {
          // Leave a few empty seats so it doesn't look like a wall.
          const h = Math.sin(r * 12.9898 + d * 78.233) * 43758.5453
          if (h - Math.floor(h) < 0.12) continue
          out.push({
            x: s.x0 + ux * d + s.nx * (r * ROW_DEPTH + 0.5),
            y: 0.6 + r * ROW_RISE + 0.75,
            z: s.z0 + uz * d + s.nz * (r * ROW_DEPTH + 0.5),
            yaw,
          })
        }
      }
    }
    return out
  }, [style])

  useLayoutEffect(() => {
    const mesh = crowdRef.current
    const heads = headRef.current
    if (!mesh || !heads) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    const up = new THREE.Vector3(0, 1, 0)
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    seats.forEach((s, i) => {
      // A little variety: size, a lean, a step off the seat line.
      const r1 = Math.sin(i * 12.9898) * 43758.5453
      const v = r1 - Math.floor(r1)
      const size = 0.88 + v * 0.24
      q.setFromAxisAngle(up, s.yaw + (v - 0.5) * 0.5)
      pos.set(s.x + Math.cos(s.yaw) * (v - 0.5) * 0.18, s.y - 0.12 + v * 0.1, s.z - Math.sin(s.yaw) * (v - 0.5) * 0.18)
      scl.set(size * (0.9 + ((i * 7) % 5) * 0.05), size, 1)
      m.compose(pos, q, scl)
      mesh.setMatrixAt(i, m)
      pos.y += 0.29 * size + 0.13 * size
      scl.set(size, size, size)
      m.compose(pos, q, scl)
      heads.setMatrixAt(i, m)
      heads.setColorAt(i, c.set(SKIN[(i * 13 + Math.floor(v * 7)) % SKIN.length]))
      const h = Math.sin(i * 91.7) * 1000
      // Mostly home fans in home colors, a few road fans, plenty of everything else.
      const u = h - Math.floor(h)
      const home = TEAM_COLORS[0].fans
      const away = TEAM_COLORS[1].fans
      if (u < 0.5) c.set(home[Math.floor((u / 0.5) * home.length)])
      else if (u < 0.58) c.set(away[Math.floor(((u - 0.5) / 0.08) * away.length) % away.length])
      else c.set(CROWD_COLORS[Math.floor(((u - 0.58) / 0.42) * CROWD_COLORS.length) % CROWD_COLORS.length])
      mesh.setColorAt(i, c)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    heads.instanceMatrix.needsUpdate = true
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true
  }, [seats])

  return (
    <group>
      <mesh geometry={stands}>
        <meshLambertMaterial color={seatColor} />
      </mesh>
      <mesh geometry={sheets}>
        <meshLambertMaterial map={sheetTex} side={THREE.DoubleSide} />
      </mesh>
      {glass && (
        <mesh geometry={glass}>
          <meshLambertMaterial color="#1c2733" emissive="#0d1620" />
        </mesh>
      )}
      {roof && (
        <mesh geometry={roof}>
          <meshLambertMaterial color={style.bright ? '#f4f7fa' : '#dfe3e8'} emissive={style.bright ? '#9aa1a8' : '#7c828a'} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh geometry={lamps}>
        <meshBasicMaterial color="#fffbea" side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh ref={crowdRef} args={[undefined, undefined, seats.length]} frustumCulled={false}>
        <primitive object={torso} attach="geometry" />
        <meshLambertMaterial side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={headRef} args={[undefined, undefined, seats.length]} frustumCulled={false}>
        <circleGeometry args={[0.13, 10]} />
        <meshLambertMaterial side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  )
}
