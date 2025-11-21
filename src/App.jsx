import React, { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import ExampleScene from './ExampleScene'
import StandaloneCpuScene from './StandaloneCpuScene'
import KeyboardScene from './KeyboardScene'
import * as THREE from 'three'

export default function App() {
  const [mode, setMode] = useState('standalone') // 'standalone' | 'table' | 'keyboard'

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#050505' }}>
      <div style={{ position: 'absolute', zIndex: 20, left: 12, top: 12 }}>
        <button onClick={() => setMode('standalone')} style={{ marginRight: 8 }}>Standalone CPU</button>
        <button onClick={() => setMode('table')} style={{ marginRight: 8 }}>Table Demo</button>
        <button onClick={() => setMode('keyboard')}>Keyboard Demo</button>
      </div>

      <Canvas
        camera={{ position: [0, 2.5, 8], fov: 45 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.2 }}
      >
        {mode === 'table' ? <ExampleScene /> : mode === 'keyboard' ? <KeyboardScene /> : <StandaloneCpuScene />}
        <Environment preset="city" />
      </Canvas>
    </div>
  )
}
