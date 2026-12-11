import { Canvas } from '@react-three/fiber'

export function App() {
  return (
    <Canvas camera={{ position: [0, 1.9, 10], fov: 80 }} dpr={[1, 1.5]}>
      <color attach="background" args={['#87b5e0']} />
      <hemisphereLight args={['#ffffff', '#335533', 1.2]} />
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[53.33, 120]} />
        <meshStandardMaterial color="#2f7d32" />
      </mesh>
    </Canvas>
  )
}
