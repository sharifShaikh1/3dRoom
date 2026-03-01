import React, { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/**
 * Procedural Gaming Monitor — ultrawide curved display with thin bezels,
 * RGB accent lighting on the back, and an adjustable stand.
 */
export default function MonitorModel({ position = [0, 0, 0], scale = 1 }) {
    const groupRef = useRef()
    const rgbRef = useRef([])

    const monitorGroup = useMemo(() => {
        const group = new THREE.Group()

        // --- Dimensions ---
        const screenW = 1.2    // ultrawide-ish
        const screenH = 0.55
        const bezel = 0.015
        const depth = 0.04
        const panelW = screenW + bezel * 2
        const panelH = screenH + bezel * 2

        // --- Materials ---
        const matFrame = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.8 })
        const matBack = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.5, metalness: 0.6 })

        // Screen — create a canvas texture with a wallpaper
        const screenCanvas = document.createElement('canvas')
        screenCanvas.width = 1024; screenCanvas.height = 512
        const sctx = screenCanvas.getContext('2d')

        // Dark gradient wallpaper
        const grad = sctx.createLinearGradient(0, 0, 1024, 512)
        grad.addColorStop(0, '#0a0a2e')
        grad.addColorStop(0.3, '#0d1b3e')
        grad.addColorStop(0.6, '#1a0a2e')
        grad.addColorStop(1, '#0a0a1a')
        sctx.fillStyle = grad
        sctx.fillRect(0, 0, 1024, 512)

        // Mountain silhouette
        sctx.beginPath()
        sctx.moveTo(0, 500)
        sctx.lineTo(100, 350); sctx.lineTo(200, 400); sctx.lineTo(350, 250); sctx.lineTo(450, 320)
        sctx.lineTo(512, 200); sctx.lineTo(600, 280); sctx.lineTo(700, 180); sctx.lineTo(800, 300)
        sctx.lineTo(900, 250); sctx.lineTo(1024, 380); sctx.lineTo(1024, 512); sctx.lineTo(0, 512)
        sctx.closePath()
        const mGrad = sctx.createLinearGradient(0, 180, 0, 512)
        mGrad.addColorStop(0, '#1a1a3e')
        mGrad.addColorStop(1, '#050510')
        sctx.fillStyle = mGrad
        sctx.fill()

        // Stars
        for (let i = 0; i < 150; i++) {
            const sx = Math.random() * 1024, sy = Math.random() * 300
            const sr = Math.random() * 1.5 + 0.5
            sctx.beginPath(); sctx.arc(sx, sy, sr, 0, Math.PI * 2)
            sctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.8 + 0.2})`
            sctx.fill()
        }

        // Moon
        sctx.beginPath(); sctx.arc(780, 100, 40, 0, Math.PI * 2)
        const moonGrad = sctx.createRadialGradient(780, 100, 0, 780, 100, 40)
        moonGrad.addColorStop(0, 'rgba(200,210,255,0.9)')
        moonGrad.addColorStop(0.7, 'rgba(150,160,220,0.4)')
        moonGrad.addColorStop(1, 'rgba(100,110,180,0)')
        sctx.fillStyle = moonGrad
        sctx.fill()

        // Taskbar at bottom
        sctx.fillStyle = 'rgba(0,0,0,0.7)'
        sctx.fillRect(0, 480, 1024, 32)
        sctx.fillStyle = '#00bfff'
        sctx.fillRect(10, 487, 18, 18)
        sctx.fillStyle = '#555'
        for (let i = 0; i < 5; i++) {
            sctx.fillRect(40 + i * 28, 489, 20, 14)
        }
        // Clock
        sctx.font = '12px sans-serif'; sctx.fillStyle = '#aaa'; sctx.textAlign = 'right'
        sctx.fillText('2:45 PM', 1010, 500)

        const screenTex = new THREE.CanvasTexture(screenCanvas)
        const matScreen = new THREE.MeshBasicMaterial({ map: screenTex })

        // --- Panel (bezel frame) ---
        const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, panelH, depth), matFrame)
        panel.castShadow = true
        group.add(panel)

        // --- Screen surface ---
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), matScreen)
        screen.position.z = depth / 2 + 0.001
        group.add(screen)

        // --- Back panel ---
        const back = new THREE.Mesh(new THREE.BoxGeometry(panelW * 0.7, panelH * 0.6, 0.03), matBack)
        back.position.z = -depth / 2 - 0.015
        group.add(back)

        // --- RGB strip on back (top edge) ---
        const rgbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x00ffff, emissiveIntensity: 2.5, toneMapped: false })
        const rgbTop = new THREE.Mesh(new THREE.BoxGeometry(panelW * 0.8, 0.01, 0.01), rgbMat.clone())
        rgbTop.position.set(0, panelH / 2 - 0.01, -depth / 2 - 0.005)
        group.add(rgbTop)

        const rgbBot = new THREE.Mesh(new THREE.BoxGeometry(panelW * 0.8, 0.01, 0.01), rgbMat.clone())
        rgbBot.position.set(0, -panelH / 2 + 0.01, -depth / 2 - 0.005)
        group.add(rgbBot)

        group.userData.rgbMeshes = [rgbTop, rgbBot]

        // --- Stand ---
        const standH = 0.25
        // Neck
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.06, standH, 0.04), matFrame)
        neck.position.set(0, -panelH / 2 - standH / 2, 0)
        group.add(neck)

        // Cable management hole
        const holeMesh = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 8, 16), matBack)
        holeMesh.position.set(0, -panelH / 2 - standH * 0.4, -0.02)
        holeMesh.rotation.y = Math.PI / 2
        group.add(holeMesh)

        // Base (V-shaped)
        const baseShape = new THREE.Shape()
        baseShape.moveTo(-0.25, -0.12)
        baseShape.lineTo(-0.05, 0.12)
        baseShape.lineTo(0.05, 0.12)
        baseShape.lineTo(0.25, -0.12)
        baseShape.lineTo(0.22, -0.12)
        baseShape.lineTo(0.04, 0.08)
        baseShape.lineTo(-0.04, 0.08)
        baseShape.lineTo(-0.22, -0.12)
        baseShape.lineTo(-0.25, -0.12)

        const base = new THREE.Mesh(
            new THREE.ExtrudeGeometry(baseShape, { depth: 0.015, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003 }),
            matFrame
        )
        base.rotation.x = -Math.PI / 2
        base.position.set(0, -panelH / 2 - standH, 0)
        group.add(base)

        // LED strip on stand base
        const baseLed = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.004, 0.004), rgbMat.clone())
        baseLed.position.set(0, -panelH / 2 - standH + 0.003, 0.01)
        group.add(baseLed)
        group.userData.rgbMeshes.push(baseLed)

        return group
    }, [])

    // Animate RGB
    useFrame(({ clock }) => {
        const t = clock.getElapsedTime()
        const hue = (t * 0.08 + 0.3) % 1
        const color = new THREE.Color().setHSL(hue, 1, 0.5)
        if (monitorGroup.userData.rgbMeshes) {
            monitorGroup.userData.rgbMeshes.forEach(m => {
                if (m.material && m.material.emissive) m.material.emissive.copy(color)
            })
        }
    })

    return <primitive ref={groupRef} object={monitorGroup} position={position} scale={scale} />
}
