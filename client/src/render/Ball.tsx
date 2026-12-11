// The football, its shadow on the grass, and (Ball aids setting) a ring where it will come down.
// Three meshes, shared geometry/materials, no per-frame allocation.
import { BALL, predictArrival } from '@efb/sim'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GameRunner } from '../game/runner'
import { getSettings } from '../settings'

const tmp = { x: 0, y: 0, z: 0 }
const fwd = new THREE.Vector3()
const Z = new THREE.Vector3(0, 0, 1)
const q = new THREE.Quaternion()
const qs = new THREE.Quaternion()

export function Ball({ runner }: { runner: GameRunner }) {
  const ball = useRef<THREE.Mesh>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const parts = useMemo(() => {
    // A prolate spheroid: a sphere stretched along z (the ball's long axis), with laces.
    const g = new THREE.SphereGeometry(BALL.RADIUS, 14, 10)
    g.scale(1, 1, BALL.HALF_LENGTH / BALL.RADIUS)
    return {
      geo: g,
      mat: new THREE.MeshLambertMaterial({ color: '#7a3e1d' }),
      shadowGeo: new THREE.CircleGeometry(0.2, 16).rotateX(-Math.PI / 2),
      shadowMat: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }),
      ringGeo: new THREE.RingGeometry(0.55, 0.75, 28).rotateX(-Math.PI / 2),
      ringMat: new THREE.MeshBasicMaterial({ color: '#f2c81d', transparent: true, opacity: 0.8, depthWrite: false }),
    }
  }, [])

  useFrame(() => {
    const s = runner.state
    const b = s.ball
    const m = ball.current
    const sh = shadow.current
    const rg = ring.current
    if (!m || !sh || !rg) return
    const show = s.mode === 'game' && s.phase !== 'huddle'
    m.visible = show
    sh.visible = show && b.y > 0.2
    const p = runner.ballPos(tmp)
    m.position.set(p.x, p.y, p.z)
    if (b.state === 'air' || b.state === 'snap') {
      // Point the nose along the flight, spinning about it (a spiral; wobbly throws wobble).
      const sp = Math.hypot(b.vx, b.vy, b.vz)
      if (sp > 0.5) {
        fwd.set(b.vx / sp, b.vy / sp, b.vz / sp)
        q.setFromUnitVectors(Z, fwd)
        qs.setFromAxisAngle(Z, b.spin)
        m.quaternion.copy(q).multiply(qs)
        if (b.wobble > 0.2) m.rotateX(Math.sin(b.spin * 0.5) * b.wobble * 0.25)
      }
    } else if (b.state === 'held' && b.carrier >= 0) {
      // Tucked: along the carrier's facing, nose slightly up.
      const c = s.players[b.carrier]
      m.rotation.set(-0.35, c.yaw, 0, 'YXZ')
    } else {
      m.rotation.set(0, Math.PI / 2, 0)
    }
    sh.position.set(p.x, 0.02, p.z)
    const k = Math.max(0.4, 1.4 - p.y * 0.05)
    sh.scale.set(k, 1, k)
    // Landing ring (Ball aids): where it comes down to catch height.
    const aids = getSettings().ballAids
    if (aids && b.state === 'air' && !b.batted) {
      const a = predictArrival(b)
      if (a) {
        rg.visible = true
        rg.position.set(a.x, 0.03, a.z)
        const pulse = 1 + Math.sin(performance.now() / 120) * 0.06
        rg.scale.set(pulse, 1, pulse)
      } else rg.visible = false
    } else rg.visible = false
  })

  return (
    <group>
      <mesh ref={ball} geometry={parts.geo} material={parts.mat} />
      <mesh ref={shadow} geometry={parts.shadowGeo} material={parts.shadowMat} renderOrder={1} />
      <mesh ref={ring} geometry={parts.ringGeo} material={parts.ringMat} renderOrder={2} />
    </group>
  )
}
