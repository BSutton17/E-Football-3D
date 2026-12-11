// What a player looks like. Built from simple shapes, drawn with one InstancedMesh per body part so all
// players cost ~7 draw calls. Procedural animation from velocity: leg/arm swing, lean, spin, dive, fall.
// This is the ONE component to replace if real models (e.g. Mixamo) are swapped in later (VISION.md).
import { spinAngle, type Player } from '@efb/sim'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GameRunner } from '../game/runner'
import { TEAM_COLORS } from './teamColors'

const MAX = 48

interface Part {
  geo: THREE.BufferGeometry
  /** Instances per player (legs/arms are 2). */
  per: number
  color: (team: 0 | 1, isHuman: boolean) => string
}

function capsule(r: number, len: number) {
  const g = new THREE.CapsuleGeometry(r, len, 3, 6)
  g.translate(0, -len / 2 - r, 0) // pivot at the top (hip/shoulder)
  return g
}

const PARTS: Record<string, Part> = {
  torso: { geo: new THREE.BoxGeometry(0.56, 0.62, 0.34), per: 1, color: (t) => TEAM_COLORS[t].jersey },
  pads: { geo: new THREE.BoxGeometry(0.8, 0.2, 0.44), per: 1, color: (t) => TEAM_COLORS[t].jersey },
  helmet: { geo: new THREE.SphereGeometry(0.17, 10, 8), per: 1, color: (t) => TEAM_COLORS[t].helmet },
  mask: { geo: new THREE.BoxGeometry(0.22, 0.12, 0.06), per: 1, color: () => '#bdbdbd' },
  legs: { geo: capsule(0.1, 0.72), per: 2, color: (t) => TEAM_COLORS[t].pants },
  arms: { geo: capsule(0.07, 0.5), per: 2, color: (t) => TEAM_COLORS[t].jersey },
}

const tmpPos = { x: 0, y: 0, z: 0 }
const root = new THREE.Matrix4()
const m = new THREE.Matrix4()
const r = new THREE.Matrix4()
const t = new THREE.Matrix4()
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

/** Per-player animation memory (stride phase), kept on the client only. */
const phase = new Float64Array(MAX)

export function Players({ runner, hideId }: { runner: GameRunner; hideId: number }) {
  const refs = useRef<Record<string, THREE.InstancedMesh | null>>({})
  const colorsApplied = useRef('')
  const mats = useMemo(() => {
    const out: Record<string, THREE.Material> = {}
    for (const k of Object.keys(PARTS)) out[k] = new THREE.MeshLambertMaterial()
    return out
  }, [])

  useFrame((_, dt) => {
    const s = runner.state
    const ps = s.players
    // Colors only change when the roster/sides change.
    const key = ps.map((p) => p.team + (p.onField ? 'y' : 'n')).join('') + hideId
    const recolor = key !== colorsApplied.current
    colorsApplied.current = key
    const c = new THREE.Color()
    const counters: Record<string, number> = {}
    for (const k of Object.keys(PARTS)) counters[k] = 0
    for (let i = 0; i < ps.length && i < MAX; i++) {
      const p = ps[i]
      const show = p.onField && p.id !== hideId
      const pos = runner.playerPos(i, tmpPos)
      const speed = Math.hypot(p.vx, p.vz)
      phase[i] += dt * (1.2 + speed * 1.05)
      const swing = Math.sin(phase[i] * 2.2) * Math.min(1, speed / 5) * 0.75
      // Root: position, facing, then the whole-body pitch (lean / dive / lying down).
      let pitch = Math.min(0.28, speed * 0.025)
      let lift = 0
      if (p.move === 'dive') pitch = 1.2
      if (p.downT > 0) {
        pitch = Math.PI / 2 - 0.1
        lift = 0.28
      }
      if (p.engaged >= 0) pitch = 0.45
      root.makeTranslation(pos.x, pos.y + lift, pos.z)
      root.multiply(r.makeRotationY(p.yaw + spinAngle(p)))
      root.multiply(r.makeRotationX(pitch))
      place('torso', i, show, () => m.copy(root).multiply(t.makeTranslation(0, 1.22, 0)), p, recolor, c)
      place('pads', i, show, () => m.copy(root).multiply(t.makeTranslation(0, 1.56, 0)), p, recolor, c)
      place('helmet', i, show, () => m.copy(root).multiply(t.makeTranslation(0, 1.82, 0.02)), p, recolor, c)
      place('mask', i, show, () => m.copy(root).multiply(t.makeTranslation(0, 1.77, 0.17)), p, recolor, c)
      for (const side of [-1, 1]) {
        place('legs', i, show, () =>
          m.copy(root).multiply(t.makeTranslation(side * 0.14, 0.94, 0)).multiply(r.makeRotationX(swing * side)), p, recolor, c)
        const armOut = p.handsUp ? -2.6 : -swing * side * 0.9
        place('arms', i, show, () =>
          m.copy(root).multiply(t.makeTranslation(side * 0.4, 1.52, 0)).multiply(r.makeRotationX(armOut)).multiply(r.makeRotationZ(side * 0.12)), p, recolor, c)
      }
    }
    for (const k of Object.keys(PARTS)) {
      const mesh = refs.current[k]
      if (!mesh) continue
      for (let j = counters[k]; j < mesh.count; j++) mesh.setMatrixAt(j, HIDDEN)
      mesh.instanceMatrix.needsUpdate = true
      if (recolor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    function place(k: string, _i: number, show: boolean, build: () => void, p: Player, rc: boolean, col: THREE.Color) {
      const mesh = refs.current[k]
      if (!mesh) return
      const j = counters[k]++
      if (!show) {
        mesh.setMatrixAt(j, HIDDEN)
        return
      }
      build()
      mesh.setMatrixAt(j, m)
      if (rc) {
        col.set(PARTS[k].color(p.team, p.human))
        mesh.setColorAt(j, col)
      }
    }
  })

  return (
    <group>
      {Object.entries(PARTS).map(([k, part]) => (
        <instancedMesh
          key={k}
          ref={(el) => {
            refs.current[k] = el
            if (el && !el.instanceColor) el.setColorAt(0, new THREE.Color('#ffffff'))
          }}
          args={[part.geo, mats[k], MAX * part.per]}
          frustumCulled={false}
        />
      ))}
    </group>
  )
}
