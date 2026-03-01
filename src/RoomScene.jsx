import React, { useRef, useState, useEffect, Suspense } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'

import CpuModel from './components/CpuModel'
import Keyboard from './components/Keyboard'
import DeskModel from './components/DeskModel'
import MonitorModel from './components/MonitorModel'
import CleanBed from './components/CleanBed'
import GamingChair from './components/GamingChair'

// ─── Room dimensions ───
const RW = 5.5  // room width (x)
const RD = 4.5  // room depth (z)
const RH = 3.0  // room height
const DESK_H = 0.75

// Desk center position (pushed near back wall)
const DESK_X = 0.6
const DESK_Z = -(RD / 2) + 0.65

// Bed position (against left wall, pushed back)
// Bed flush against left wall, headboard toward back wall
const BED_X = -(RW / 2) + 1.0
const BED_Z = -(RD / 2) + 1.2

// CPU beside desk
const CPU_X = DESK_X + 1.0
const CPU_Z = DESK_Z

// Chair in front of desk, facing toward it
const CHAIR_X = DESK_X
const CHAIR_Z = DESK_Z + 0.75

// ─── Camera targets ───
const CAMERA_TARGETS = {
    overview: { pos: [0.5, 2.2, 3.2], target: [0, 0.6, -0.5] },
    desk: { pos: [DESK_X, 1.6, DESK_Z + 2.2], target: [DESK_X, 0.75, DESK_Z] },
    cpu: { pos: [CPU_X + 0.6, 0.8, CPU_Z + 1.4], target: [CPU_X, 0.35, CPU_Z] },
    keyboard: { pos: [DESK_X, 1.2, DESK_Z + 1.1], target: [DESK_X, 0.78, DESK_Z + 0.15] },
    monitor: { pos: [DESK_X, 1.4, DESK_Z + 1.3], target: [DESK_X, 1.1, DESK_Z - 0.25] },
    bed: { pos: [BED_X + 2.0, 1.6, BED_Z + 1.5], target: [BED_X, 0.5, BED_Z] },
    chair: { pos: [CHAIR_X + 1.0, 1.0, CHAIR_Z + 1.0], target: [CHAIR_X, 0.5, CHAIR_Z] },
}

// ─── Smooth camera mover (stops lerping once arrived so user can orbit freely) ───
function CameraAnimator({ target, controlsRef }) {
    const { camera } = useThree()
    const posRef = useRef(new THREE.Vector3(...CAMERA_TARGETS.overview.pos))
    const tgtRef = useRef(new THREE.Vector3(...CAMERA_TARGETS.overview.target))
    const arrived = useRef(false)

    useEffect(() => {
        posRef.current.set(...target.pos)
        tgtRef.current.set(...target.target)
        arrived.current = false // reset on new target
    }, [target])

    useFrame(() => {
        if (arrived.current) return // let user orbit freely

        const posDist = camera.position.distanceTo(posRef.current)
        camera.position.lerp(posRef.current, 0.045)

        if (controlsRef.current) {
            const ct = controlsRef.current.target
            ct.lerp(tgtRef.current, 0.045)
            controlsRef.current.update()
        }

        // Once close enough, stop animating
        if (posDist < 0.05) {
            arrived.current = true
        }
    })
    return null
}

// ─── Room geometry ───
function Room() {
    const floorTex = React.useMemo(() => {
        const c = document.createElement('canvas'); c.width = 512; c.height = 512
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#1a1410'; ctx.fillRect(0, 0, 512, 512)
        for (let y = 0; y < 512; y += 32) {
            for (let x = 0; x < 512; x += 128) {
                const offset = (y / 32) % 2 === 0 ? 0 : 64
                ctx.fillStyle = `hsl(25, 15%, ${8 + Math.random() * 4}%)`
                ctx.fillRect(x + offset, y, 126, 30)
                ctx.strokeStyle = '#0d0a08'; ctx.lineWidth = 1
                ctx.strokeRect(x + offset, y, 126, 30)
            }
        }
        const tex = new THREE.CanvasTexture(c)
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping
        tex.repeat.set(3, 3)
        return tex
    }, [])

    const wallTex = React.useMemo(() => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#2a2a32'; ctx.fillRect(0, 0, 256, 256)
        // Subtle noise
        for (let i = 0; i < 3000; i++) {
            ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`
            ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1)
        }
        const tex = new THREE.CanvasTexture(c)
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping
        tex.repeat.set(2, 2)
        return tex
    }, [])

    const halfW = RW / 2, halfD = RD / 2

    return (
        <group>
            {/* Floor */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
                <planeGeometry args={[RW, RD]} />
                <meshStandardMaterial map={floorTex} roughness={0.7} metalness={0.1} />
            </mesh>

            {/* Back Wall */}
            <mesh position={[0, RH / 2, -halfD]} receiveShadow>
                <planeGeometry args={[RW, RH]} />
                <meshStandardMaterial map={wallTex} roughness={0.9} metalness={0.05} />
            </mesh>

            {/* Left Wall */}
            <mesh position={[-halfW, RH / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
                <planeGeometry args={[RD, RH]} />
                <meshStandardMaterial map={wallTex} roughness={0.9} metalness={0.05} />
            </mesh>

            {/* Right Wall */}
            <mesh position={[halfW, RH / 2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
                <planeGeometry args={[RD, RH]} />
                <meshStandardMaterial map={wallTex} roughness={0.9} metalness={0.05} />
            </mesh>

            {/* Ceiling */}
            <mesh position={[0, RH, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <planeGeometry args={[RW, RD]} />
                <meshStandardMaterial color="#1a1a22" roughness={1} />
            </mesh>

            {/* Baseboards — back, left, right */}
            <mesh position={[0, 0.04, -halfD + 0.02]}>
                <boxGeometry args={[RW, 0.08, 0.04]} />
                <meshStandardMaterial color="#0a0a0a" roughness={0.5} metalness={0.3} />
            </mesh>
            <mesh position={[-halfW + 0.02, 0.04, 0]} rotation={[0, Math.PI / 2, 0]}>
                <boxGeometry args={[RD, 0.08, 0.04]} />
                <meshStandardMaterial color="#0a0a0a" roughness={0.5} metalness={0.3} />
            </mesh>
            <mesh position={[halfW - 0.02, 0.04, 0]} rotation={[0, Math.PI / 2, 0]}>
                <boxGeometry args={[RD, 0.08, 0.04]} />
                <meshStandardMaterial color="#0a0a0a" roughness={0.5} metalness={0.3} />
            </mesh>
        </group>
    )
}

// ─── Landscape painting texture for photo frame ───
function LandscapeMaterial() {
    const tex = React.useMemo(() => {
        const c = document.createElement('canvas'); c.width = 512; c.height = 310
        const ctx = c.getContext('2d')
        // Sky gradient — sunset
        const sky = ctx.createLinearGradient(0, 0, 0, 180)
        sky.addColorStop(0, '#0a0a2e'); sky.addColorStop(0.3, '#1a1050')
        sky.addColorStop(0.6, '#4a2060'); sky.addColorStop(0.85, '#cc5533')
        sky.addColorStop(1, '#ff9944')
        ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 310)
        // Moon crescent
        ctx.beginPath(); ctx.arc(380, 60, 22, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffdd'; ctx.fill()
        ctx.beginPath(); ctx.arc(388, 55, 18, 0, Math.PI * 2)
        ctx.fillStyle = '#0a0a2e'; ctx.fill()
        // Stars
        for (let i = 0; i < 50; i++) {
            ctx.fillStyle = `rgba(255,255,220,${0.3 + Math.random() * 0.7})`
            ctx.fillRect(Math.random() * 512, Math.random() * 140, 1.5, 1.5)
        }
        // Far mountains
        ctx.beginPath(); ctx.moveTo(0, 200)
            ;[40, 150, 100, 180, 160, 140, 220, 160, 280, 130, 340, 170, 400, 145, 460, 165, 512, 155].forEach((v, i, a) => { if (i % 2 === 0) ctx.lineTo(v, a[i + 1]) })
        ctx.lineTo(512, 310); ctx.lineTo(0, 310); ctx.closePath()
        ctx.fillStyle = '#1a1040'; ctx.fill()
        // Near mountains
        ctx.beginPath(); ctx.moveTo(0, 220)
            ;[60, 190, 130, 210, 200, 185, 260, 215, 320, 195, 380, 210, 440, 195, 512, 205].forEach((v, i, a) => { if (i % 2 === 0) ctx.lineTo(v, a[i + 1]) })
        ctx.lineTo(512, 310); ctx.lineTo(0, 310); ctx.closePath()
        ctx.fillStyle = '#2a1848'; ctx.fill()
        // Tree silhouettes
        ctx.fillStyle = '#0d0818'
        for (let x = 0; x < 512; x += 12) {
            const h = 15 + Math.random() * 25, y = 240 + Math.random() * 10
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5, y - h); ctx.lineTo(x + 10, y); ctx.fill()
        }
        // Ground
        const gnd = ctx.createLinearGradient(0, 260, 0, 310)
        gnd.addColorStop(0, '#0d0818'); gnd.addColorStop(1, '#050308')
        ctx.fillStyle = gnd; ctx.fillRect(0, 260, 512, 50)
        const tex = new THREE.CanvasTexture(c)
        tex.colorSpace = THREE.SRGBColorSpace
        return tex
    }, [])
    return <meshBasicMaterial map={tex} />
}

// ─── Room décor ───
function RoomDecor() {
    const halfW = RW / 2, halfD = RD / 2

    // LED strip color cycling
    const ledRef = useRef([])
    useFrame(({ clock }) => {
        const t = clock.getElapsedTime()
        ledRef.current.forEach((mesh, i) => {
            if (mesh && mesh.material) {
                const hue = (t * 0.1 + i * 0.15) % 1
                mesh.material.emissive.setHSL(hue, 1, 0.5)
                mesh.material.color.setHSL(hue, 1, 0.5)
            }
        })
    })

    return (
        <group>
            {/* === AREA RUG === */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.3, 0.004, -0.2]}>
                <planeGeometry args={[4.2, 3.2]} />
                <meshStandardMaterial color="#1e1525" roughness={0.95} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.3, 0.003, -0.2]}>
                <planeGeometry args={[4.4, 3.4]} />
                <meshStandardMaterial color="#2a1c30" roughness={0.95} />
            </mesh>

            {/* === LED STRIP along back wall ceiling edge === */}
            <mesh ref={el => { if (el) ledRef.current[0] = el }} position={[0, RH - 0.03, -halfD + 0.03]}>
                <boxGeometry args={[RW - 0.1, 0.02, 0.02]} />
                <meshStandardMaterial color="#ff00ff" emissive="#ff00ff" emissiveIntensity={2} toneMapped={false} />
            </mesh>

            {/* LED strip along left wall ceiling edge */}
            <mesh ref={el => { if (el) ledRef.current[1] = el }} position={[-halfW + 0.03, RH - 0.03, 0]} rotation={[0, Math.PI / 2, 0]}>
                <boxGeometry args={[RD - 0.1, 0.02, 0.02]} />
                <meshStandardMaterial color="#ff00ff" emissive="#ff00ff" emissiveIntensity={2} toneMapped={false} />
            </mesh>

            {/* LED strip along right wall ceiling edge */}
            <mesh ref={el => { if (el) ledRef.current[2] = el }} position={[halfW - 0.03, RH - 0.03, 0]} rotation={[0, Math.PI / 2, 0]}>
                <boxGeometry args={[RD - 0.1, 0.02, 0.02]} />
                <meshStandardMaterial color="#ff00ff" emissive="#ff00ff" emissiveIntensity={2} toneMapped={false} />
            </mesh>

            {/* === HEXAGONAL WALL PANELS on right wall === */}
            {[[-0.8, 1.5], [-0.3, 1.8], [0.2, 1.5], [-0.5, 1.2], [0.0, 1.2], [0.5, 1.8]].map(([z, y], i) => (
                <mesh key={i} position={[halfW - 0.02, y, z]} rotation={[0, -Math.PI / 2, 0]}>
                    <circleGeometry args={[0.15, 6]} />
                    <meshStandardMaterial
                        color={i % 2 === 0 ? '#2a2a38' : '#222233'}
                        roughness={0.5}
                        metalness={0.3}
                        emissive={i === 1 || i === 4 ? '#1a0a30' : '#000000'}
                        emissiveIntensity={i === 1 || i === 4 ? 1.5 : 0}
                    />
                </mesh>
            ))}

            {/* === DECORATIVE PHOTO FRAME on back wall above desk === */}
            <group position={[DESK_X, 2.0, -halfD + 0.02]}>
                {/* Outer frame - dark wood */}
                <mesh>
                    <boxGeometry args={[0.75, 0.5, 0.025]} />
                    <meshStandardMaterial color="#2a1a0e" roughness={0.6} metalness={0.15} />
                </mesh>
                {/* Inner frame border - gold trim */}
                <mesh position={[0, 0, 0.005]}>
                    <boxGeometry args={[0.68, 0.43, 0.01]} />
                    <meshStandardMaterial color="#b8960c" roughness={0.4} metalness={0.7} />
                </mesh>
                {/* Landscape painting via canvas texture */}
                <mesh position={[0, 0, 0.013]}>
                    <planeGeometry args={[0.62, 0.37]} />
                    <LandscapeMaterial />
                </mesh>
            </group>

            {/* === NIGHTSTAND beside bed headrest, near back wall === */}
            <group position={[BED_X + 1.2, 0, BED_Z - 1.0]}>
                <mesh position={[0, 0.22, 0]}>
                    <boxGeometry args={[0.35, 0.44, 0.3]} />
                    <meshStandardMaterial color="#1c1614" roughness={0.7} metalness={0.15} />
                </mesh>
                <mesh position={[0, 0.22, 0.155]}>
                    <boxGeometry args={[0.12, 0.015, 0.01]} />
                    <meshStandardMaterial color="#666" roughness={0.3} metalness={0.8} />
                </mesh>
                <pointLight position={[0, 0.55, 0]} intensity={0.4} color="#ffcc88" distance={1.5} decay={2} />
            </group>

            {/* === WALL WASH LIGHTS (illuminate walls so they're not black) === */}
            <pointLight position={[-halfW + 0.3, 1.5, 0]} intensity={0.5} color="#9999dd" distance={3.5} decay={2} />
            <pointLight position={[halfW - 0.3, 1.5, 0]} intensity={0.5} color="#9999dd" distance={3.5} decay={2} />
            <pointLight position={[0, 1.5, -halfD + 0.3]} intensity={0.6} color="#9999dd" distance={3.5} decay={2} />
        </group>
    )
}

// ─── Ambient particles ───
function Particles() {
    const ref = useRef()
    const count = 30

    const positions = React.useMemo(() => {
        const pos = new Float32Array(count * 3)
        for (let i = 0; i < count; i++) {
            pos[i * 3] = (Math.random() - 0.5) * RW
            pos[i * 3 + 1] = Math.random() * 2 + 0.5
            pos[i * 3 + 2] = (Math.random() - 0.5) * RD
        }
        return pos
    }, [])

    useFrame(({ clock }) => {
        if (ref.current) {
            const t = clock.getElapsedTime()
            const arr = ref.current.geometry.attributes.position.array
            for (let i = 0; i < count; i++) {
                arr[i * 3 + 1] += Math.sin(t * 0.3 + i) * 0.0003
            }
            ref.current.geometry.attributes.position.needsUpdate = true
        }
    })

    return (
        <points ref={ref}>
            <bufferGeometry>
                <bufferAttribute attach="attributes-position" array={positions} count={count} itemSize={3} />
            </bufferGeometry>
            <pointsMaterial color="#ffffff" size={0.012} transparent opacity={0.25} sizeAttenuation />
        </points>
    )
}

// ─── Main Room Scene ───
export default function RoomScene({ focusTarget = 'overview' }) {
    const controlsRef = useRef()
    const [cameraTarget, setCameraTarget] = useState(CAMERA_TARGETS[focusTarget] || CAMERA_TARGETS.overview)

    useEffect(() => {
        setCameraTarget(CAMERA_TARGETS[focusTarget] || CAMERA_TARGETS.overview)
    }, [focusTarget])

    return (
        <>
            <CameraAnimator target={cameraTarget} controlsRef={controlsRef} />

            <Room />
            <RoomDecor />
            <Particles />

            {/* === LIGHTING === */}
            <ambientLight intensity={0.35} />
            <hemisphereLight skyColor={0x445577} groundColor={0x222222} intensity={0.5} />

            {/* Fill light for walls */}
            <pointLight position={[0, 2, 0]} intensity={0.6} color="#eeeeff" distance={6} decay={2} />

            <directionalLight
                position={[3, 5, 3]}
                intensity={1.8}
                castShadow
                shadow-mapSize-width={2048}
                shadow-mapSize-height={2048}
                shadow-bias={-0.0001}
                shadow-normalBias={0.02}
            />

            <spotLight position={[-1.5, 2.5, 1]} intensity={3} angle={0.6} penumbra={0.6} color="#ff00ff" />
            <spotLight position={[2, 2.5, -1]} intensity={2.5} angle={0.5} penumbra={0.7} color="#00aaff" />
            <pointLight position={[DESK_X, 0.1, DESK_Z + 0.3]} intensity={1.5} color="#00ffff" distance={2.5} decay={2} />

            {/* === DESK (near back wall) === */}
            <DeskModel position={[DESK_X, 0, DESK_Z]} scale={1} />

            {/* === MONITOR on desk riser === */}
            <MonitorModel position={[DESK_X, DESK_H + 0.42, DESK_Z - 0.25]} scale={1} />

            {/* === CPU TOWER beside desk, slightly closer === */}
            <group position={[CPU_X, 0, CPU_Z]}>
                <CpuModel position={[0, 0.3, 0]} scale={0.055} />
            </group>

            {/* === KEYBOARD on desk ===
                 Scale MUST be on wrapper group (not Keyboard prop) because
                 Keyboard internally offsets position by (-11, 0, -3.75). */}
            <group position={[DESK_X, DESK_H + 0.015, DESK_Z + 0.15]}>
                <group scale={0.045}>
                    <Keyboard />
                </group>
            </group>

            {/* === GAMING CHAIR in front of desk === */}
            <GamingChair
                position={[CHAIR_X, 0, CHAIR_Z]}
                rotation={[0, Math.PI, 0]}
                scale={0.85}
            />

            {/* === BED against left wall === */}
            <Suspense fallback={
                <Html center position={[BED_X, 1, BED_Z]}>
                    <div style={{ color: '#fff', background: '#222', padding: '6px 12px', borderRadius: 6, fontSize: 12 }}>Loading bed…</div>
                </Html>
            }>
                <group position={[BED_X, 0.6, BED_Z]} scale={0.5} rotation={[0, 0, 0]}>
                    <CleanBed
                        normalize={true}
                        trimBase={false}
                        forceColor={false}
                        baseColor={0xffe6d6}
                        pillowDetectMode="percentile"
                        pillowPercentile={0.7}
                        pillowForceSplit={true}
                        pillowVertexPercentile={0.92}
                        pillowTriangleVertexMin={1}
                        pillowRequireEnd={true}
                        pillowEndFraction={0.28}
                        pillowCutFraction={0.5}
                        pillowMinFraction={0.001}
                        pillowMaxFraction={0.99}
                        paintFallbackAlways={false}
                    />
                </group>
            </Suspense>

            {/* Controls — free orbit after camera arrives */}
            <OrbitControls
                ref={controlsRef}
                makeDefault
                enableDamping
                dampingFactor={0.07}
                maxPolarAngle={Math.PI / 2 + 0.1}
                minDistance={0.3}
                maxDistance={8}
            />
        </>
    )
}

export { CAMERA_TARGETS }
