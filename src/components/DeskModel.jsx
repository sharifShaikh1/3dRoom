import React, { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/**
 * Z-Frame Gaming Desk — ported from table.html (vanilla Three.js)
 * Carbon-fiber textured tabletop, Z-shaped legs, LED accents, accessories
 */
export default function DeskModel({ position = [0, 0, 0], scale = 1 }) {
  const ledRefs = useRef([])
  const groupRef = useRef()

  const resources = useMemo(() => {
    // --- Carbon texture ---
    const size = 512
    const cDiff = document.createElement('canvas'); cDiff.width = size; cDiff.height = size
    const ctxDiff = cDiff.getContext('2d')
    const cBump = document.createElement('canvas'); cBump.width = size; cBump.height = size
    const ctxBump = cBump.getContext('2d')

    ctxDiff.fillStyle = '#0a0a0a'; ctxDiff.fillRect(0, 0, size, size)
    ctxBump.fillStyle = '#808080'; ctxBump.fillRect(0, 0, size, size)

    const s = 32
    for (let y = 0; y < size; y += s) {
      for (let x = 0; x < size; x += s) {
        const isV = ((x / s) + (y / s)) % 2 === 0
        const gD = ctxDiff.createLinearGradient(x, y, isV ? x + s : x, isV ? y : y + s)
        gD.addColorStop(0, '#111'); gD.addColorStop(0.5, '#2a2a2a'); gD.addColorStop(1, '#111')
        ctxDiff.fillStyle = gD; ctxDiff.fillRect(x, y, s, s)

        const gB = ctxBump.createLinearGradient(x, y, isV ? x + s : x, isV ? y : y + s)
        gB.addColorStop(0, '#404040'); gB.addColorStop(0.5, '#ffffff'); gB.addColorStop(1, '#404040')
        ctxBump.fillStyle = gB; ctxBump.fillRect(x + 1, y + 1, s - 2, s - 2)
      }
    }

    const diff = new THREE.CanvasTexture(cDiff); diff.wrapS = diff.wrapT = THREE.RepeatWrapping; diff.repeat.set(5, 5); diff.anisotropy = 16
    const bump = new THREE.CanvasTexture(cBump); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(5, 5)

    const matCarbon = new THREE.MeshStandardMaterial({ map: diff, bumpMap: bump, bumpScale: 0.002, roughness: 0.5, metalness: 0.3 })
    const matSteel = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4, metalness: 0.8 })
    const matPlastic = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.5, metalness: 0.1 })
    const matAccent = new THREE.MeshStandardMaterial({ color: 0xaa0000, roughness: 0.3, metalness: 0.1, emissive: 0x550000, emissiveIntensity: 0.2 })
    const matLed = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x00ffff, emissiveIntensity: 3, toneMapped: false })
    const matMousepad = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9, metalness: 0.0 })

    return { matCarbon, matSteel, matPlastic, matAccent, matLed, matMousepad }
  }, [])

  // Build desk geometry once
  const deskGroup = useMemo(() => {
    const group = new THREE.Group()
    const W = 2.0, D = 0.85, H = 0.75
    const { matCarbon, matSteel, matPlastic, matAccent, matLed, matMousepad } = resources
    const ledMeshes = []

    // === Z-Frame Legs ===
    function createLeg(isRight) {
      const legGroup = new THREE.Group()
      const sign = isRight ? 1 : -1
      const footH = 0.05, legT = 0.08

      // Foot
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.65, footH, 0.1), matSteel)
      foot.position.set(0.3, footH / 2, 0)
      legGroup.add(foot)

      // Pads
      const padGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16)
      const pad1 = new THREE.Mesh(padGeo, matPlastic); pad1.position.set(-0.25, -footH / 2 - 0.01, 0); foot.add(pad1)
      const pad2 = new THREE.Mesh(padGeo, matPlastic); pad2.position.set(0.25, -footH / 2 - 0.01, 0); foot.add(pad2)

      // Z-Shape
      const zH = H - footH
      const shape = new THREE.Shape()
      shape.moveTo(0, 0); shape.lineTo(0.55, 0); shape.lineTo(0.55 - legT * 0.5, legT); shape.lineTo(0.2, legT)
      shape.lineTo(0.4, zH - legT); shape.lineTo(0.6, zH - legT); shape.lineTo(0.6, zH)
      shape.lineTo(0, zH); shape.lineTo(0, zH - legT); shape.lineTo(-0.2 + legT, legT); shape.lineTo(0, legT); shape.lineTo(0, 0)

      const legMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { steps: 1, depth: 0.06, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }),
        matSteel
      )
      legMesh.position.set(0, footH, -0.03)
      legGroup.add(legMesh)

      // Armor cladding
      const armorShape = new THREE.Shape()
      armorShape.moveTo(0.18, legT + 0.05); armorShape.lineTo(0.38, zH - legT - 0.05)
      armorShape.lineTo(0.28, zH - legT - 0.05); armorShape.lineTo(0.08, legT + 0.05)
      const armor = new THREE.Mesh(
        new THREE.ExtrudeGeometry(armorShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005 }),
        matPlastic
      )
      armor.position.set(0, footH, -0.04)
      legGroup.add(armor)

      // LED accent
      const ledShape = new THREE.Shape()
      ledShape.moveTo(0.20, legT + 0.1); ledShape.lineTo(0.36, zH - legT - 0.1)
      ledShape.lineTo(0.34, zH - legT - 0.1); ledShape.lineTo(0.18, legT + 0.1)
      const led = new THREE.Mesh(
        new THREE.ExtrudeGeometry(ledShape, { depth: 0.085, bevelEnabled: false }),
        matLed.clone()
      )
      led.position.set(0, footH, -0.0425)
      ledMeshes.push(led)
      legGroup.add(led)

      legGroup.rotation.y = -Math.PI / 2
      legGroup.position.set(sign * (W / 2 - 0.25), 0, -0.3)
      group.add(legGroup)
    }

    createLeg(true)
    createLeg(false)

    // === Table Top ===
    const topShape = new THREE.Shape()
    const w = W / 2, d = D / 2
    topShape.moveTo(-w, -d + 0.1); topShape.lineTo(-0.6, -d + 0.1); topShape.lineTo(-0.55, -d)
    topShape.lineTo(0.55, -d); topShape.lineTo(0.6, -d + 0.1); topShape.lineTo(w, -d + 0.1)
    topShape.lineTo(w, d - 0.2); topShape.lineTo(w - 0.05, d)
    topShape.lineTo(0.4, d); topShape.bezierCurveTo(0.2, d - 0.15, -0.2, d - 0.15, -0.4, d)
    topShape.lineTo(-w + 0.05, d); topShape.lineTo(-w, d - 0.2); topShape.lineTo(-w, -d + 0.1)

    const topGeo = new THREE.ExtrudeGeometry(topShape, {
      steps: 1, depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 8, curveSegments: 32
    })
    // UV mapping
    const pos = topGeo.attributes.position; const uv = topGeo.attributes.uv
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + w) / 2.1, (pos.getY(i) + d) / 2.1)
    }
    const top = new THREE.Mesh(topGeo, matCarbon)
    top.rotation.x = Math.PI / 2; top.position.y = H
    top.castShadow = true; top.receiveShadow = true
    group.add(top)

    // Rim
    const rimGeo = new THREE.ExtrudeGeometry(topShape, {
      steps: 1, depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 6, curveSegments: 32
    })
    const rim = new THREE.Mesh(rimGeo, matAccent)
    rim.rotation.x = Math.PI / 2; rim.position.y = H - 0.01; rim.scale.set(1.005, 1.005, 1)
    group.add(rim)

    // === Crossbar ===
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, W - 0.35, 16), matSteel)
    bar.rotation.z = Math.PI / 2; bar.position.set(0, H * 0.35, -0.28)
    group.add(bar)

    // === Monitor Riser ===
    const riserW = 0.8, riserD = 0.25
    const riserShape = new THREE.Shape()
    riserShape.moveTo(-riserW / 2, -riserD / 2); riserShape.lineTo(riserW / 2, -riserD / 2)
    riserShape.lineTo(riserW / 2 - 0.02, riserD / 2); riserShape.lineTo(-riserW / 2 + 0.02, riserD / 2)
    const riser = new THREE.Mesh(
      new THREE.ExtrudeGeometry(riserShape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005 }),
      matCarbon
    )
    riser.rotation.x = Math.PI / 2; riser.position.set(0, H + 0.15, -0.25)
    riser.castShadow = true
    group.add(riser)
    // Riser legs
    const rLegGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.15, 16)
    const rL1 = new THREE.Mesh(rLegGeo, matSteel); rL1.position.set(-0.3, H + 0.075, -0.25); group.add(rL1)
    const rL2 = new THREE.Mesh(rLegGeo, matSteel); rL2.position.set(0.3, H + 0.075, -0.25); group.add(rL2)

    // === Cup Holder ===
    const cupGroup = new THREE.Group()
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.005, 16, 32), matPlastic)
    ring.rotation.x = Math.PI / 2; cupGroup.add(ring)
    const net = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.03, 0.08, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    )
    net.position.y = -0.04; cupGroup.add(net)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 0.02), matSteel)
    arm.position.set(-0.06, 0, 0); cupGroup.add(arm)
    cupGroup.position.set(W / 2 + 0.05, H, 0.2)
    group.add(cupGroup)

    // === Headphone Hook ===
    const hookPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.05, 0, 0),
      new THREE.Vector3(-0.05, -0.05, 0), new THREE.Vector3(-0.03, -0.06, 0)
    ])
    const hook = new THREE.Mesh(new THREE.TubeGeometry(hookPath, 24, 0.008, 12, false), matAccent)
    hook.position.set(-W / 2 + 0.05, H - 0.02, 0.2)
    group.add(hook)

    // === Desk Mat ===
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.7), matMousepad)
    mat.rotation.x = -Math.PI / 2; mat.position.set(0, H + 0.001, 0)
    mat.receiveShadow = true
    group.add(mat)

    // Store LED refs for animation
    group.userData.leds = ledMeshes

    return group
  }, [resources])

  // Animate LED color cycling
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const hue = (t * 0.05) % 1
    const color = new THREE.Color().setHSL(hue, 1, 0.5)
    if (deskGroup.userData.leds) {
      deskGroup.userData.leds.forEach(led => {
        if (led.material && led.material.emissive) led.material.emissive.copy(color)
      })
    }
  })

  return <primitive ref={groupRef} object={deskGroup} position={position} scale={scale} />
}
