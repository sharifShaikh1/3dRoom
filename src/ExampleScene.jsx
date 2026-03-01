import React from 'react'
import { Html, OrbitControls } from '@react-three/drei'
import CpuModel from './components/CpuModel'
import DeskModel from './components/DeskModel'

export default function ExampleScene() {
  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.2} />
      <directionalLight intensity={1.5} position={[5, 5, 10]} castShadow />
      <pointLight color={0x00ffff} intensity={0.5} position={[0, 0.5, 2]} />

      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#0b0b0b" roughness={0.8} metalness={0.1} />
      </mesh>

      {/* Z-Frame Desk */}
      <DeskModel position={[0, 0, 0]} scale={1} />

      {/* CPU tower placed beside the desk on the floor */}
      <group position={[1.6, 0, -0.3]}>
        <CpuModel position={[0, 0.55, 0]} scale={0.1} />
      </group>

      {/* Label */}
      <Html position={[0, -0.3, 2]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: '#ddd', fontFamily: 'sans-serif', textAlign: 'center' }}>
          <h2 style={{ margin: 0 }}>Z-Frame Desk + CPU</h2>
          <small style={{ color: '#888' }}>CPU tower placed beside the gaming desk</small>
        </div>
      </Html>

      <OrbitControls enableDamping maxPolarAngle={Math.PI / 2 - 0.02} />
    </>
  )
}
