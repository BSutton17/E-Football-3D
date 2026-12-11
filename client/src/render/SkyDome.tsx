// The sky: one inside-out sphere with a texture painted once at load (a blue gradient and soft cumulus
// clouds), so it costs a single draw call and no per-pixel noise on a phone. Fog doesn't touch it.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

function paintSky(): THREE.CanvasTexture {
  const W = 2048
  const H = 512
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  // Canvas row y ↔ angle from the zenith: y = 0 straight up, y = H/2 the horizon.
  const grad = g.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, '#2f6fb8')
  grad.addColorStop(0.3, '#5a95d4')
  grad.addColorStop(0.47, '#b9d6ee')
  grad.addColorStop(0.5, '#dbe8f2')
  grad.addColorStop(1, '#c5d6e2')
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)

  // Seeded so every load looks the same.
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const puff = (x: number, y: number, rx: number, ry: number, a: number) => {
    for (const dx of [-W, 0, W]) {
      const rg = g.createRadialGradient(x + dx, y, 0, x + dx, y, rx)
      rg.addColorStop(0, `rgba(255,255,255,${a})`)
      rg.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`)
      rg.addColorStop(1, 'rgba(255,255,255,0)')
      g.save()
      g.translate(x + dx, y)
      g.scale(1, ry / rx)
      g.translate(-(x + dx), -y)
      g.fillStyle = rg
      g.beginPath()
      g.arc(x + dx, y, rx, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  }
  // Clouds: clusters of puffs, flatter and smaller toward the horizon.
  for (let c = 0; c < 34; c++) {
    const y = H * (0.18 + rnd() * 0.29)
    const near = 1 - (H * 0.5 - y) / (H * 0.32) // 0 high up … 1 at the horizon
    const x = rnd() * W
    const size = (70 + rnd() * 90) * (1 - near * 0.55)
    const n = 5 + Math.floor(rnd() * 7)
    for (let i = 0; i < n; i++) {
      puff(x + (rnd() - 0.5) * size * 2.4, y + (rnd() - 0.5) * size * 0.25, size * (0.45 + rnd() * 0.5), size * (0.18 + rnd() * 0.12) * (1 - near * 0.4), 0.35 + rnd() * 0.3)
    }
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

export function SkyDome() {
  const tex = useMemo(paintSky, [])
  const ref = useRef<THREE.Mesh>(null)
  // Centered on the camera, so the sky is always the same distance away and never clipped.
  useFrame(({ camera }) => {
    if (ref.current) ref.current.position.set(camera.position.x, 0, camera.position.z)
  })
  return (
    <mesh ref={ref} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[500, 48, 24]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} fog={false} depthWrite={false} />
    </mesh>
  )
}
