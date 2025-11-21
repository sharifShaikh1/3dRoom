
import React, { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Single clean implementation — fans spaced evenly, LCD updated each frame, correct z-order
export default function CpuModel({ position = [0, 0, 0], scale = 1 }) {
  const root = useRef()
  const fans = useRef([])
  const rgbMats = useRef([])

  const resources = useMemo(() => {
    // sizes
    const W = 4.2, H = 10.0

    // brushed metal canvas
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512
    const c = canvas.getContext('2d'); c.fillStyle = '#111'; c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#222'; for (let i = 0; i < 10000; i++) c.fillRect(Math.random() * 512, Math.random() * 512, 1, 18)
    const texMetal = new THREE.CanvasTexture(canvas)

    const matBrushed = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.85, roughness: 0.3, map: texMetal })
    const matBody = new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 0.85 })
    const matGloss = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.03, metalness: 0.6, clearcoat: 0.9 })
    const matBlade = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })

    // grill alpha texture
    const g = document.createElement('canvas'); g.width = g.height = 64
    const gc = g.getContext('2d'); gc.fillStyle = '#000'; gc.fillRect(0, 0, 64, 64); gc.fillStyle = '#111'
    for (let y = 0; y < 64; y += 4) for (let x = 0; x < 64; x += 4) if ((x + y) % 8 === 0) gc.fillRect(x, y, 3, 3)
    const texGrill = new THREE.CanvasTexture(g); texGrill.wrapS = texGrill.wrapT = THREE.RepeatWrapping; texGrill.repeat.set(10, 12)
    const matGrill = new THREE.MeshStandardMaterial({ color: 0x000000, metalness: 0.7, roughness: 0.7, alphaMap: texGrill, transparent: true })

    // LCD (canvas updated each frame)
    const lcd = document.createElement('canvas'); lcd.width = lcd.height = 512
    const lcdCtx = lcd.getContext('2d'); const lcdTex = new THREE.CanvasTexture(lcd)
    const matLCD = new THREE.MeshBasicMaterial({ map: lcdTex })

    // buttons texture
    const btn = document.createElement('canvas'); btn.width = 512; btn.height = 96
    const bctx = btn.getContext('2d'); bctx.fillStyle = '#111'; bctx.fillRect(0, 0, 512, 96); bctx.strokeStyle = '#666'; bctx.lineWidth = 8
    bctx.beginPath(); bctx.arc(256, 44, 18, 0, Math.PI * 2); bctx.stroke(); const btnTex = new THREE.CanvasTexture(btn)
    const matButtons = new THREE.MeshBasicMaterial({ map: btnTex })

    // RGB rings
    const matRGB = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x00ffff, emissiveIntensity: 1.8, toneMapped: false })

    return { W, H, texMetal, matBrushed, matBody, matGloss, matBlade, matGrill, matLCD, lcdCtx, lcdTex, matButtons, matRGB }
  }, [])

  // draw LCD content (keeps same visual style as original)
  function drawLCD(ctx, tex, t) {
    ctx.clearRect(0, 0, 512, 512)
    ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, 512, 512)
    ctx.font = '600 22px Rajdhani, Arial'; ctx.fillStyle = '#888'; ctx.textAlign = 'center'
    ctx.fillText('CPU', 100, 44); ctx.fillText('GPU', 412, 44); ctx.fillText('SYSTEM', 256, 44)
    const temp = Math.round(70 + Math.sin(t * 2) * 2)
    const load = Math.round(40 + Math.abs(Math.cos(t * 0.7)) * 50)
    ctx.font = '700 140px Rajdhani, Arial'; ctx.fillStyle = '#eaf9ff'; ctx.shadowColor = 'rgba(255,255,255,0.25)'; ctx.shadowBlur = 14
    ctx.fillText(temp + '.', 256, 200)
    ctx.shadowBlur = 0
    ctx.font = '700 34px Rajdhani, Arial'; ctx.fillStyle = '#fff'; ctx.fillText(load + '%', 100, 160); ctx.fillText('63°C', 412, 160)
    ctx.fillStyle = '#333'; ctx.fillRect(40, 268, 432, 12); ctx.fillStyle = '#fff'; ctx.fillRect(40, 268, 260 + Math.sin(t) * 30, 12)
    tex.needsUpdate = true
  }

  // animate: rotate fans, cycle RGB and update LCD
  useFrame((state) => {
    const t = state.clock.getElapsedTime()
    // update LCD
    drawLCD(resources.lcdCtx, resources.lcdTex, t)

    // rotate fans
    fans.current.forEach((g, idx) => { if (g) g.rotation.z -= 0.12 + idx * 0.02 })
    // cycle rgb colors
    const hue = (t * 0.12) % 1; const col = new THREE.Color().setHSL(hue, 1, 0.5)
    rgbMats.current.forEach(m => { if (m && m.emissive) m.emissive.set(col) })
  })

  const setFan = (el, idx) => { fans.current[idx] = el }
  const pushRgb = (mat) => { if (mat) rgbMats.current.push(mat) }

  // compute mesh + fan layout the same way original Cpu.html did
  const centerW = resources.W - (0.9 * 2) // W - (pillarW * 2)
  const screenH = 2.8
  const screenY = resources.H / 2 - 1.8
  const btnH = 0.7
  const btnY = screenY - (screenH / 2) - (btnH / 2)
  const meshTop = btnY - (btnH / 2)
  const meshBottom = (-resources.H / 2) + 0.5
  const meshH = meshTop - meshBottom
  const meshY = meshBottom + (meshH / 2)
  const startY = meshTop - 1.0
  const fanSpacing = 2.0 // slightly larger spacing than original (1.7)

  // dims
  const { W, H } = resources

  return (
    <group ref={root} position={position} scale={scale}>
      {/* body */}
      <mesh position={[0, 0, -0.25]}> <boxGeometry args={[W - 0.2, H - 0.2, 7.6]} /> <primitive object={resources.matBody} attach="material" /> </mesh>

      {/* left / right pillars */}
      <mesh position={[-(W / 2) + 0.45, 0, 3.8]}> <boxGeometry args={[0.9, H, 0.6]} /> <primitive object={resources.matBrushed} attach="material" /> </mesh>
      <mesh position={[(W / 2) - 0.45, 0, 3.8]}> <boxGeometry args={[0.9, H, 0.6]} /> <primitive object={resources.matBrushed} attach="material" /> </mesh>

      {/* bezel, LCD, buttons */}
      <group position={[0, H / 2 - 1.8, 3.85]}>
        <mesh position={[0, 0, 0]}> <planeGeometry args={[W - 1.8, 2.8]} /> <primitive object={resources.matGloss} attach="material" /> </mesh>
        <mesh position={[0, 0, 0.02]}> <planeGeometry args={[W - 2.0, 2.6]} /> <primitive object={resources.matLCD} attach="material" /> </mesh>
        <mesh position={[0, -1.0, 0.02]}> <planeGeometry args={[W - 2.0, 0.7]} /> <primitive object={resources.matButtons} attach="material" /> </mesh>
      </group>

      {/* fans + grill (three fans column) */}
      {Array.from({ length: 3 }).map((_, i) => (
        <group key={i} position={[0, startY - (i * fanSpacing), 3.65]}>
          {/* RGB ring */}
          <mesh onUpdate={(m) => pushRgb(m.material)}>
            <torusGeometry args={[0.88, 0.06, 16, 64]} />
            <primitive object={resources.matRGB.clone()} attach="material" />
          </mesh>

          {/* blades (rotating group) */}
          <group ref={(el) => setFan(el, i)}>
            {Array.from({ length: 9 }).map((_, j) => (
              <group key={j} rotation={[0, 0, (j / 9) * Math.PI * 2]}>
                <mesh rotation={[0.5, 0, 0]} position={[0, 0.45, 0]}> <boxGeometry args={[0.16, 0.9, 0.02]} /> <primitive object={resources.matBlade} attach="material" /> </mesh>
              </group>
            ))}
            <mesh rotation={[Math.PI / 2, 0, 0]}> <cylinderGeometry args={[0.2, 0.2, 0.1, 18]} /> <primitive object={resources.matGloss} attach="material" /> </mesh>
          </group>

          {/* grill is rendered once (not per-fan) - moved below */}
        </group>
      ))}

      {/* single grill layer in front of fans (one mesh) */}
      <mesh position={[0, meshY, 3.7]}> <planeGeometry args={[centerW, meshH]} /> <primitive object={resources.matGrill} attach="material" /> </mesh>

      {/* side RGB strips */}
      {/* side RGB strips: flush to front bezel/shell so they appear attached (no gap) */}
      {/* compute exact outer x location to sit at shell edge */}
      <mesh position={[-(W / 2) + 0.02, 0, 3.9]}>
        <boxGeometry args={[0.05, H - 0.5, 0.04]} />
        <primitive object={resources.matRGB.clone()} attach="material" onUpdate={({ material }) => { if (material) { material.emissiveIntensity = 2.2; material.toneMapped = false; material.side = THREE.DoubleSide; pushRgb(material) } }} />
      </mesh>

      <mesh position={[(W / 2) - 0.02, 0, 3.9]}>
        <boxGeometry args={[0.05, H - 0.5, 0.04]} />
        <primitive object={resources.matRGB.clone()} attach="material" onUpdate={({ material }) => { if (material) { material.emissiveIntensity = 2.2; material.toneMapped = false; material.side = THREE.DoubleSide; pushRgb(material) } }} />
      </mesh>

      {/* base plates */}
      <mesh position={[0, -1.5, 0]}> <boxGeometry args={[2.2, 0.5, 4.6]} /> <primitive object={resources.matBrushed} attach="material" /> </mesh>
      <mesh position={[0, -1.45, 0.08]}> <boxGeometry args={[2.25, 0.12, 4.7]} /> <primitive object={resources.matRGB.clone()} attach="material" onUpdate={({ material }) => pushRgb(material)} /></mesh>
    </group>
  )
}
