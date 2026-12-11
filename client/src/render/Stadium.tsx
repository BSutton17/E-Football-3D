// A simple bowl: sloped stands on all four sides plus an instanced crowd (one draw call).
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
  return mergeGeos(parts)
}

const CROWD_COLORS = ['#e8e8e8', '#2b2b2b', '#c98b5a', '#7a4a2a', '#4d6b8a', '#6d6d6d', '#a33', '#e0c070']

export function Stadium() {
  const stands = useMemo(makeStands, [])
  const crowdRef = useRef<THREE.InstancedMesh>(null)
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
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    const up = new THREE.Vector3(0, 1, 0)
    seats.forEach((s, i) => {
      q.setFromAxisAngle(up, s.yaw)
      m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(i, m)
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
  }, [seats])

  return (
    <group>
      <mesh geometry={stands}>
        <meshLambertMaterial color="#5d6168" />
      </mesh>
      <instancedMesh ref={crowdRef} args={[undefined, undefined, seats.length]} frustumCulled={false}>
        <planeGeometry args={[0.6, 0.95]} />
        <meshLambertMaterial side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  )
}
