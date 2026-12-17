import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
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

/** Where the sun is (a unit vector toward it): high, from the press-box side, behind the south end zone. */
const SUN_DIR = new THREE.Vector3(60, 90, -40).normalize()
/** Half the width of the shadowed square around where the camera looks (m). */
const SHADOW_HALF = 32
const fwd = new THREE.Vector3()

/**
 * The sun (graphics pass, D120): warm, and on computers it casts real shadows. A shadow map covering the
 * whole field would be blurry, so a ~64 m square follows the spot the camera is looking at (most of
 * what's on screen); further away the soft blob under each player stays.
 */
function Sun({ shadows }: { shadows: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ camera }) => {
    const l = light.current
    if (!l) return
    camera.getWorldDirection(fwd)
    fwd.y = 0
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1)
    fwd.normalize()
    const cx = camera.position.x + fwd.x * (SHADOW_HALF * 0.7)
    const cz = camera.position.z + fwd.z * (SHADOW_HALF * 0.7)
    // Snap to whole shadow-map texels, so the shadows don't shimmer as the camera moves.
    const texel = (SHADOW_HALF * 2) / l.shadow.mapSize.x
    const sx = Math.round(cx / texel) * texel
    const sz = Math.round(cz / texel) * texel
    target.position.set(sx, 0, sz)
    l.position.set(sx + SUN_DIR.x * 120, SUN_DIR.y * 120, sz + SUN_DIR.z * 120)
    target.updateMatrixWorld()
  })
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        color="#fff1dc"
        intensity={2.0}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={3}
        shadow-camera-left={-SHADOW_HALF}
        shadow-camera-right={SHADOW_HALF}
        shadow-camera-top={SHADOW_HALF}
        shadow-camera-bottom={-SHADOW_HALF}
        shadow-camera-near={20}
        shadow-camera-far={260}
      />
    </>
  )
}

export function Scene({ runner, children, onCanvas }: {
  runner: GameRunner
  children?: ReactNode
  onCanvas?: (el: HTMLCanvasElement) => void
}) {
  // Resolution: sharper on computers (up to 2× pixels, which also smooths edges on top of MSAA), balanced
  // on phones, where the GPU is the limit.
  const graphics = useSettings().graphics
  const dpr: [number, number] = graphics === 'fast' ? [1, 1] : graphics === 'sharp' || !isTouchDevice() ? [1, 2] : [1, 1.5]
  // Real shadows on computers, and on a phone set to Sharp; phones otherwise keep the blob shadows.
  const shadows = graphics !== 'fast' && (graphics === 'sharp' || !isTouchDevice())
  return (
    <Canvas
      key={shadows ? 'sh' : 'flat'}
      shadows={shadows}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 82, near: 0.08, far: 650, position: [26, 1.9, 30] }}
      onCreated={(st) => {
        onCanvas?.(st.gl.domElement)
        if (new URLSearchParams(location.search).has('dev')) Object.assign(window as unknown as Record<string, unknown>, { __three: st })
      }}
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
    >
      <Loop runner={runner} />
      <color attach="background" args={['#9cc4e8']} />
      <fog attach="fog" args={['#b8d2ea', 160, 520]} />
      <SkyDome />
      <hemisphereLight args={['#dbe8ff', '#41603a', 0.9]} />
      <Sun shadows={shadows} />
      <FieldWithAniso />
      <Stadium />
      <Players runner={runner} hideId={runner.state.humanId} />
      {runner.state.mode === 'game' && <Ball runner={runner} />}
      {runner.state.mode === 'game' && <PlayAids runner={runner} />}
      {runner.state.mode === 'game' && <CoverageAids runner={runner} />}
      {runner.state.mode === 'game' && <Markers runner={runner} />}
      <CameraRig runner={runner} />
      {children}
    </Canvas>
  )
}
