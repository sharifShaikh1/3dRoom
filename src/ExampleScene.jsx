import React from 'react'
import { useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import CpuModel from './components/CpuModel'

export default function ExampleScene() {
  const { viewport } = useThree()

  return (
    <>
      {/* Ground / table */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.8, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color={'#0b0b0b'} roughness={0.8} metalness={0.1} />
      </mesh>

      {/* A simple table to place the CPU on */}
      <mesh position={[0, -1.1, 0]}>
        <boxGeometry args={[8, 0.3, 5]} />
        <meshStandardMaterial color={'#151515'} roughness={0.7} metalness={0.15} />
      </mesh>

      <group position={[0, -0.6, 0]}> {/* slightly above the table */}
        <CpuModel position={[0, 0.6, 0]} scale={0.8} />
      </group>

      {/* Simple on-screen label */}
      <Html position={[0, -3.0, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: '#ddd', fontFamily: 'sans-serif', textAlign: 'center' }}>
          <h2 style={{ margin: 0 }}>cpu-r3f — Demo</h2>
          <small style={{ color: '#888' }}>CPU model placed on a simple table (React Three Fiber)</small>
        </div>
      </Html>
    </>
  )
}
