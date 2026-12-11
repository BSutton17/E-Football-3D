// Behind the menus: the stadium in your home team's colors, a slow broadcast-style orbit over the
// field. No players and no sim, so it costs little more than the field and the crowd.
import { FIELD, NFL_BY_ID, teamInfo } from '@efb/sim'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useState } from 'react'
import { Field } from './Field'
import { SkyDome } from './SkyDome'
import { Stadium } from './Stadium'
import { paintTeams } from './teamColors'

function Orbit() {
  useFrame(({ camera, clock }) => {
    const a = clock.elapsedTime * 0.045 + 0.6
    const cx = FIELD.WIDTH / 2
    const cz = FIELD.LENGTH / 2
    camera.position.set(cx + Math.cos(a) * 62, 17 + Math.sin(clock.elapsedTime * 0.07) * 3, cz + Math.sin(a) * 74)
    camera.lookAt(cx, 0, cz)
  })
  return null
}

function AnisoField() {
  const gl = useThree((s) => s.gl)
  const [aniso] = useState(() => Math.min(8, gl.capabilities.getMaxAnisotropy()))
  return <Field maxAniso={aniso} />
}

export function MenuBackdrop({ home, away }: { home: string; away: string }) {
  // Paint before the field and crowd build their colors (they read them once, at mount).
  useState(() => {
    const h = NFL_BY_ID[home]
    const a = NFL_BY_ID[away]
    if (h && a) paintTeams([teamInfo(h), teamInfo(a)])
    return true
  })
  return (
    <Canvas
      className="menu-backdrop"
      dpr={[1, 1.25]}
      gl={{ antialias: true, powerPreference: 'low-power' }}
      camera={{ fov: 50, near: 0.5, far: 650, position: [80, 20, 60] }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <fog attach="fog" args={['#b8d2ea', 180, 560]} />
      <SkyDome />
      <hemisphereLight args={['#ffffff', '#3d6b3a', 1.35]} />
      <directionalLight position={[60, 90, -40]} intensity={1.6} />
      <AnisoField />
      <Stadium />
      <Orbit />
    </Canvas>
  )
}
