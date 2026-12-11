// Who has the ball, and where the ball is:
//   • the carrier gets a bobbing arrow over his head, or a glow (Settings: Ball carrier marker);
//   • when the ball is in the air and off screen, an arrow at the screen edge points to it. That arrow
//     is a DOM element (#ball-ind) moved from here so it costs no draw call.
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { GameRunner } from '../game/runner'
import { getSettings } from '../settings'

function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,230,90,0.95)')
  grd.addColorStop(0.45, 'rgba(255,210,40,0.45)')
  grd.addColorStop(1, 'rgba(255,200,0,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const v = new THREE.Vector3()
const tmp = { x: 0, y: 0, z: 0 }

export function Markers({ runner }: { runner: GameRunner }) {
  const camera = useThree((st) => st.camera)
  const objs = useMemo(() => {
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.6, 4).rotateX(Math.PI),
      new THREE.MeshBasicMaterial({ color: '#f2c81d', depthTest: false, transparent: true }),
    )
    arrow.renderOrder = 6
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }))
    glow.scale.set(2.6, 3.4, 1)
    glow.renderOrder = 0
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.05, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#f2c81d', transparent: true, opacity: 0.7, depthWrite: false }),
    )
    ring.renderOrder = 1
    const group = new THREE.Group()
    group.add(arrow, glow, ring)
    return { group, arrow, glow, ring }
  }, [])

  useFrame(() => {
    const s = runner.state
    const { arrow, glow, ring } = objs
    arrow.visible = glow.visible = ring.visible = false
    const ind = document.getElementById('ball-ind')
    const mode = getSettings().carrierMarker
    const b = s.ball
    const live = s.phase === 'live'
    if (live && b.state === 'held' && b.carrier >= 0 && b.carrier !== s.humanId && mode !== 'off') {
      const i = s.players.findIndex((p) => p.id === b.carrier)
      if (i >= 0) {
        const p = runner.playerPos(i, tmp)
        if (mode === 'arrow') {
          arrow.visible = true
          arrow.position.set(p.x, p.y + 2.75 + Math.sin(performance.now() / 160) * 0.12, p.z)
          arrow.rotation.y = performance.now() / 500
        } else {
          glow.visible = ring.visible = true
          glow.position.set(p.x, p.y + 1.1, p.z)
          ring.position.set(p.x, 0.03, p.z)
        }
      }
    }
    // Off-screen ball arrow.
    if (!ind) return
    if (!(live && (b.state === 'air' || b.state === 'loose'))) {
      ind.style.display = 'none'
      return
    }
    const bp = runner.ballPos(tmp)
    v.set(bp.x, bp.y, bp.z).project(camera)
    const behind = v.z > 1
    let x = v.x
    let y = v.y
    if (behind) {
      x = -x
      y = -y
    }
    const on = !behind && Math.abs(x) <= 0.95 && Math.abs(y) <= 0.95
    if (on) {
      ind.style.display = 'none'
      return
    }
    // Push to the edge of the screen along the direction from the centre.
    const k = 0.9 / Math.max(Math.abs(x), Math.abs(y), 1e-3)
    x *= k
    y *= k
    const W = window.innerWidth
    const H = window.innerHeight
    const px = (x * 0.5 + 0.5) * W
    const py = (-y * 0.5 + 0.5) * H
    const ang = Math.atan2(-y, x)
    ind.style.display = 'block'
    ind.style.transform = `translate(${px - 22}px, ${py - 22}px) rotate(${ang}rad)`
  })

  return <primitive object={objs.group} />
}
