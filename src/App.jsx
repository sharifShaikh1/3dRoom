import React, { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import RoomScene, { CAMERA_TARGETS } from './RoomScene'
import ExampleScene from './ExampleScene'
import StandaloneCpuScene from './StandaloneCpuScene'
import KeyboardScene from './KeyboardScene'
import BedScene from './BedScene'

const MODEL_INFO = {
  overview: { title: 'My 3D Room', subtitle: 'A curated collection of procedural & imported 3D models', icon: '🏠' },
  desk: { title: 'Z-Frame Desk', subtitle: 'Carbon-fiber tabletop with Z-shaped steel legs, LED accents, and gaming accessories', icon: '🖥️' },
  cpu: { title: 'CPU Tower', subtitle: 'Custom PC tower with animated LCD display, RGB fans, and brushed metal finish', icon: '💻' },
  keyboard: { title: 'Mechanical Keyboard', subtitle: 'Full-size keyboard with per-key RGB backlighting and bloom effects', icon: '⌨️' },
  monitor: { title: 'Gaming Monitor', subtitle: 'Ultrawide display with thin bezels, night-sky wallpaper, and RGB stand accents', icon: '🖥️' },
  bed: { title: 'Bed Model', subtitle: 'Detailed bed with textured materials, pillow detection, and fabric shading', icon: '🛏️' },
  chair: { title: 'Gaming Chair', subtitle: 'Racing-style gaming chair with 5-prong base, 4D armrests, lumbar pillow, and RGB accents', icon: '💺' },
}

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: '🏠' },
  { id: 'desk', label: 'Desk', icon: '🖥️' },
  { id: 'monitor', label: 'Monitor', icon: '📺' },
  { id: 'cpu', label: 'CPU', icon: '💻' },
  { id: 'keyboard', label: 'Keyboard', icon: '⌨️' },
  { id: 'bed', label: 'Bed', icon: '🛏️' },
  { id: 'chair', label: 'Chair', icon: '💺' },
]

export default function App() {
  const [mode, setMode] = useState('room') // 'room' | 'standalone' | 'table' | 'keyboard' | 'bed'
  const [focus, setFocus] = useState('overview')

  const info = MODEL_INFO[focus] || MODEL_INFO.overview

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#050505', position: 'relative', overflow: 'hidden' }}>

      {/* === PORTFOLIO OVERLAY (only in room mode) === */}
      {mode === 'room' && (
        <>
          {/* Hero title */}
          <div className="portfolio-hero">
            <h1 className="hero-title">3D Portfolio</h1>
            <p className="hero-subtitle">Interactive Room Showcase</p>
          </div>

          {/* Navigation pills */}
          <nav className="nav-bar">
            {NAV_ITEMS.map(item => (
              <button
                key={item.id}
                className={`nav-pill ${focus === item.id ? 'active' : ''}`}
                onClick={() => setFocus(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Info card */}
          <div className={`info-card ${focus !== 'overview' ? 'visible' : ''}`}>
            <div className="info-icon">{info.icon}</div>
            <div className="info-text">
              <h3 className="info-title">{info.title}</h3>
              <p className="info-subtitle">{info.subtitle}</p>
            </div>
          </div>

          {/* Legacy mode switcher */}
          <div className="legacy-switcher">
            <button className="legacy-btn" onClick={() => setMode('standalone')}>Solo CPU</button>
            <button className="legacy-btn" onClick={() => setMode('table')}>Table</button>
            <button className="legacy-btn" onClick={() => setMode('keyboard')}>Keyboard</button>
            <button className="legacy-btn" onClick={() => setMode('bed')}>Bed</button>
          </div>

          {/* Signature */}
          <div className="portfolio-signature">
            <span>Built with React Three Fiber</span>
          </div>
        </>
      )}

      {/* Non-room mode: simple back button */}
      {mode !== 'room' && (
        <div style={{ position: 'absolute', zIndex: 20, left: 12, top: 12 }}>
          <button className="nav-pill active" onClick={() => { setMode('room'); setFocus('overview') }}>
            ← Back to Room
          </button>
        </div>
      )}

      {/* === CANVAS === */}
      <Canvas
        camera={{ position: [0.5, 2.2, 3.2], fov: 45 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.2 }}
        shadows
      >
        {mode === 'room' && <RoomScene focusTarget={focus} />}
        {mode === 'table' && <ExampleScene />}
        {mode === 'keyboard' && <KeyboardScene />}
        {mode === 'bed' && <BedScene />}
        {mode === 'standalone' && <StandaloneCpuScene />}
      </Canvas>
    </div>
  )
}
