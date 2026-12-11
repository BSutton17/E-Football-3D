// A simple bowl: sloped stands on all four sides plus an instanced crowd: shirts (torso silhouettes in
// team and mixed colors) and heads (skin tones), two draw calls for every fan in the building.
import { FIELD } from '@efb/sim'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { TEAM_COLORS } from './teamColors'
import { mergeGeos } from './Field'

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

function makeStands(): THREE.BufferGeometry {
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
  // Light towers at the four corners: the poles share the stands' material.
  for (const t of towers()) {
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
function makeLamps(): THREE.BufferGeometry {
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
  const stands = useMemo(makeStands, [])
  const lamps = useMemo(makeLamps, [])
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
      for (let r = 0; r < ROWS; r++) {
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
  }, [])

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
        <meshLambertMaterial color="#5d6168" />
      </mesh>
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
