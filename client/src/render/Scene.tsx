import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useState, type ReactNode } from 'react'
import type { GameRunner } from '../game/runner'
import { isTouchDevice, useSettings } from '../settings'
import { CameraRig } from './CameraRig'
import { Field } from './Field'
import { Ball } from './Ball'
import { PlayAids } from './PlayAids'
import { CoverageAids } from './CoverageAids'
import { Markers } from './Markers'
import { Players } from './Players'
import { SkyDome } from './SkyDome'
import { Stadium } from './Stadium'

function Loop({ runner }: { runner: GameRunner }) {
  // Advance the sim before anything renders this frame (priority −1 runs first).
  useFrame((_, dt) => runner.update(dt), -1)
  return null
}

function FieldWithAniso() {
  const gl = useThree((s) => s.gl)
  const graphics = useSettings().graphics
  const [aniso] = useState(() => Math.min(8, gl.capabilities.getMaxAnisotropy()))
  // A double-resolution field where the GPU takes it: computers, or Sharp on a phone (D62).
  const hi = graphics !== 'fast' && gl.capabilities.maxTextureSize >= 8192 && (graphics === 'sharp' || !isTouchDevice())
  return <Field maxAniso={aniso} hi={hi} />
}

export function Scene({ runner, thirdPerson, children, onCanvas }: {
  runner: GameRunner
  thirdPerson: boolean
  children?: ReactNode
  onCanvas?: (el: HTMLCanvasElement) => void
}) {
  // Resolution: sharper on computers (up to 2× pixels, which also smooths edges on top of MSAA), balanced
  // on phones, where the GPU is the limit.
  const graphics = useSettings().graphics
  const dpr: [number, number] = graphics === 'fast' ? [1, 1] : graphics === 'sharp' || !isTouchDevice() ? [1, 2] : [1, 1.5]
  return (
    <Canvas
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 82, near: 0.08, far: 650, position: [26, 1.9, 30] }}
      onCreated={({ gl }) => onCanvas?.(gl.domElement)}
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
    >
      <Loop runner={runner} />
      <color attach="background" args={['#9cc4e8']} />
      <fog attach="fog" args={['#b8d2ea', 160, 520]} />
      <SkyDome />
      <hemisphereLight args={['#ffffff', '#3d6b3a', 1.35]} />
      <directionalLight position={[60, 90, -40]} intensity={1.6} />
      <FieldWithAniso />
      <Stadium />
      <Players runner={runner} hideId={thirdPerson ? -1 : runner.state.humanId} />
      {runner.state.mode === 'game' && <Ball runner={runner} />}
      {runner.state.mode === 'game' && <PlayAids runner={runner} />}
      {runner.state.mode === 'game' && <CoverageAids runner={runner} />}
      {runner.state.mode === 'game' && <Markers runner={runner} />}
      <CameraRig runner={runner} thirdPerson={thirdPerson} />
      {children}
    </Canvas>
  )
}
