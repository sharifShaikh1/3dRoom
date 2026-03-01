import React, { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// ─── Helper: Rounded box with beveled extrude ───
function createRoundedBoxGeo(w, h, d, r) {
    r = Math.min(r, w / 2.1, h / 2.1, d / 2.1)
    const rh = r / 2
    const width = w - 2 * rh
    const height = h - 2 * rh
    const depth = d - 2 * rh
    const x = -width / 2
    const y = -height / 2

    const shape = new THREE.Shape()
    shape.moveTo(x + rh, y)
    shape.lineTo(x + width - rh, y)
    shape.quadraticCurveTo(x + width, y, x + width, y + rh)
    shape.lineTo(x + width, y + height - rh)
    shape.quadraticCurveTo(x + width, y + height, x + width - rh, y + height)
    shape.lineTo(x + rh, y + height)
    shape.quadraticCurveTo(x, y + height, x, y + height - rh)
    shape.lineTo(x, y + rh)
    shape.quadraticCurveTo(x, y, x + rh, y)

    const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelSegments: 4,
        steps: 1,
        bevelSize: rh,
        bevelThickness: rh,
    })
    geo.center()
    return geo
}

// ─── Reusable rounded-box mesh ───
function RBox({ args, radius, material, ...props }) {
    const geo = useMemo(() => createRoundedBoxGeo(...args, radius), [args, radius])
    return <mesh geometry={geo} material={material} castShadow receiveShadow {...props} />
}

// ─── Gaming Chair Component ───
const GamingChair = React.forwardRef(function GamingChair(props, ref) {
    const rgbRef = useRef([])

    // Materials
    const mats = useMemo(() => ({
        leather: new THREE.MeshPhysicalMaterial({ color: 0x1a1a1a, roughness: 0.75, metalness: 0.05, clearcoat: 0.1, clearcoatRoughness: 0.6 }),
        accent: new THREE.MeshPhysicalMaterial({ color: 0xe63946, roughness: 0.6, metalness: 0.1, clearcoat: 0.2 }),
        plastic: new THREE.MeshStandardMaterial({ color: 0x0f0f0f, roughness: 0.8, metalness: 0.0 }),
        metal: new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.3, metalness: 0.8 }),
        rgb: new THREE.MeshStandardMaterial({ color: 0xffaaaa, emissive: 0xe63946, emissiveIntensity: 2.0, roughness: 0.2, metalness: 0.5 }),
        strap: new THREE.MeshStandardMaterial({ color: 0x111111 }),
        carbon: new THREE.MeshPhysicalMaterial({ color: 0x222222, roughness: 0.9, clearcoat: 0.1 }),
        hole: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    }), [])

    // Subtle RGB pulse
    useFrame(({ clock }) => {
        const t = clock.getElapsedTime()
        rgbRef.current.forEach((m) => {
            if (m) {
                const hue = (t * 0.15) % 1
                m.emissive.setHSL(hue, 1, 0.4)
            }
        })
    })

    // Wheel angles (randomised once)
    const wheelAngles = useMemo(() => Array.from({ length: 5 }, () => Math.random() * Math.PI), [])

    return (
        <group ref={ref} {...props}>
            {/* ── BASE ── */}
            <group>
                {/* Gas lift */}
                <mesh position={[0, 0.2, 0]} material={mats.metal} castShadow>
                    <cylinderGeometry args={[0.025, 0.025, 0.3, 32]} />
                </mesh>
                {/* Sleeve */}
                <mesh position={[0, 0.15, 0]} material={mats.plastic} castShadow>
                    <cylinderGeometry args={[0.03, 0.035, 0.2, 32]} />
                </mesh>
                {/* Hub */}
                <mesh position={[0, 0.08, 0]} material={mats.plastic} castShadow>
                    <cylinderGeometry args={[0.05, 0.06, 0.08, 16]} />
                </mesh>

                {/* 5 Prongs + Wheels */}
                {wheelAngles.map((wa, i) => {
                    const angle = (i / 5) * Math.PI * 2
                    const R = 0.32
                    return (
                        <group key={i} rotation={[0, angle, 0]}>
                            {/* Prong */}
                            <RBox args={[0.045, 0.035, R]} radius={0.015} material={mats.plastic} position={[0, 0.06, R / 2]} />
                            {/* Accent strip */}
                            <RBox args={[0.02, 0.038, R - 0.06]} radius={0.01} material={mats.accent} position={[0, 0.06, R / 2]} />
                            {/* Caster */}
                            <group position={[0, 0.03, R]} rotation={[0, wa, 0]}>
                                <mesh position={[0, 0.02, 0]} material={mats.plastic}>
                                    <boxGeometry args={[0.03, 0.04, 0.04]} />
                                </mesh>
                                <mesh position={[-0.02, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.plastic} castShadow>
                                    <cylinderGeometry args={[0.025, 0.025, 0.012, 16]} />
                                </mesh>
                                <mesh position={[0.02, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.plastic} castShadow>
                                    <cylinderGeometry args={[0.025, 0.025, 0.012, 16]} />
                                </mesh>
                            </group>
                        </group>
                    )
                })}
            </group>

            {/* ── SEAT MECHANISM ── */}
            <group position={[0, 0.35, 0]}>
                <mesh material={mats.plastic} castShadow>
                    <boxGeometry args={[0.2, 0.06, 0.2]} />
                </mesh>
                {/* Levers */}
                <mesh position={[0.15, 0, 0.05]} rotation={[0, 0, Math.PI / 2]} material={mats.metal}>
                    <cylinderGeometry args={[0.006, 0.006, 0.15, 8]} />
                </mesh>
                <mesh position={[0.15, 0, -0.05]} rotation={[0, 0, Math.PI / 2]} material={mats.metal}>
                    <cylinderGeometry args={[0.006, 0.006, 0.15, 8]} />
                </mesh>
                <mesh position={[0.22, 0, 0.05]} material={mats.plastic}>
                    <boxGeometry args={[0.04, 0.015, 0.03]} />
                </mesh>
                <mesh position={[0.22, 0, -0.05]} material={mats.plastic}>
                    <boxGeometry args={[0.04, 0.015, 0.03]} />
                </mesh>

                {/* ── SEAT CUSHION ── */}
                <group position={[0, 0.07, 0]}>
                    <RBox args={[0.42, 0.1, 0.48]} radius={0.05} material={mats.leather} />
                    {/* Bolsters */}
                    <RBox args={[0.12, 0.14, 0.46]} radius={0.05} material={mats.leather} position={[-0.20, 0.04, 0]} rotation={[0, 0, -Math.PI / 10]} />
                    <RBox args={[0.12, 0.14, 0.46]} radius={0.05} material={mats.leather} position={[0.20, 0.04, 0]} rotation={[0, 0, Math.PI / 10]} />
                    {/* Accent strips */}
                    <RBox args={[0.03, 0.1, 0.44]} radius={0.015} material={mats.accent} position={[-0.15, 0.02, 0]} />
                    <RBox args={[0.03, 0.1, 0.44]} radius={0.015} material={mats.accent} position={[0.15, 0.02, 0]} />

                    {/* ── ARMRESTS ── */}
                    {[1, -1].map((s) => (
                        <group key={s}>
                            <mesh position={[0.22 * s, -0.03, -0.05]} material={mats.metal}>
                                <boxGeometry args={[0.1, 0.02, 0.04]} />
                            </mesh>
                            <mesh position={[0.25 * s, 0.08, -0.05]} material={mats.plastic} castShadow>
                                <boxGeometry args={[0.04, 0.2, 0.06]} />
                            </mesh>
                            <mesh position={[0.25 * s, 0.12, -0.05]} material={mats.metal}>
                                <boxGeometry args={[0.025, 0.25, 0.04]} />
                            </mesh>
                            <group position={[0.25 * s, 0.25, 0.02]}>
                                <RBox args={[0.1, 0.04, 0.3]} radius={0.015} material={mats.plastic} />
                                <RBox args={[0.08, 0.02, 0.28]} radius={0.01} material={mats.leather} position={[0, 0.015, 0]} />
                            </group>
                        </group>
                    ))}

                    {/* ── BACKREST ── */}
                    <group position={[0, -0.02, -0.18]}>
                        <group rotation={[-0.1, 0, 0]}>
                            {/* Hinges */}
                            <mesh position={[-0.22, 0.02, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.plastic}>
                                <cylinderGeometry args={[0.03, 0.03, 0.02, 16]} />
                            </mesh>
                            <mesh position={[0.22, 0.02, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.plastic}>
                                <cylinderGeometry args={[0.03, 0.03, 0.02, 16]} />
                            </mesh>
                            {/* Hinge covers */}
                            <mesh position={[0.24, 0.05, 0]} material={mats.plastic}>
                                <boxGeometry args={[0.03, 0.15, 0.08]} />
                            </mesh>
                            <mesh position={[-0.24, 0.05, 0]} material={mats.plastic}>
                                <boxGeometry args={[0.03, 0.15, 0.08]} />
                            </mesh>

                            {/* Main back panel */}
                            <group position={[0, 0.4, -0.02]}>
                                <RBox args={[0.34, 0.76, 0.1]} radius={0.05} material={mats.leather} />
                                {/* Carbon center stripe */}
                                <mesh material={mats.carbon}>
                                    <boxGeometry args={[0.12, 0.72, 0.105]} />
                                </mesh>
                                {/* Accent lines */}
                                <mesh position={[-0.07, 0, 0.053]} material={mats.accent}>
                                    <planeGeometry args={[0.01, 0.65]} />
                                </mesh>
                                <mesh position={[0.07, 0, 0.053]} material={mats.accent}>
                                    <planeGeometry args={[0.01, 0.65]} />
                                </mesh>
                                {/* Front logo */}
                                <mesh
                                    ref={el => { if (el) rgbRef.current[0] = el.material }}
                                    position={[0, 0.25, 0.053]}
                                    rotation={[0, 0, Math.PI / 2]}
                                    material={mats.rgb}
                                >
                                    <circleGeometry args={[0.035, 3]} />
                                </mesh>
                                {/* Rear spine */}
                                <mesh position={[0, 0, -0.05]} material={mats.plastic} castShadow>
                                    <boxGeometry args={[0.15, 0.65, 0.02]} />
                                </mesh>
                                {/* Exoskeleton ribs */}
                                {[0, 1, 2, 3].map((i) => (
                                    <mesh key={i} position={[0, 0.1 - i * 0.12, -0.05]} material={mats.plastic} castShadow>
                                        <boxGeometry args={[0.25, 0.02, 0.02]} />
                                    </mesh>
                                ))}
                                {/* Rear logo ring */}
                                <mesh
                                    ref={el => { if (el) rgbRef.current[1] = el.material }}
                                    position={[0, 0.25, -0.061]}
                                    rotation={[0, Math.PI, 0]}
                                    material={mats.rgb}
                                >
                                    <ringGeometry args={[0.02, 0.03, 32]} />
                                </mesh>
                            </group>

                            {/* Side bolsters */}
                            <RBox args={[0.12, 0.72, 0.14]} radius={0.06} material={mats.leather} position={[-0.18, 0.38, 0.04]} rotation={[0, Math.PI / 8, 0]} />
                            <RBox args={[0.12, 0.72, 0.14]} radius={0.06} material={mats.leather} position={[0.18, 0.38, 0.04]} rotation={[0, -Math.PI / 8, 0]} />

                            {/* Shoulder flares */}
                            <RBox args={[0.18, 0.22, 0.08]} radius={0.04} material={mats.leather} position={[-0.2, 0.65, -0.01]} rotation={[0, 0, Math.PI / 10]} />
                            <RBox args={[0.18, 0.22, 0.08]} radius={0.04} material={mats.leather} position={[0.2, 0.65, -0.01]} rotation={[0, 0, -Math.PI / 10]} />

                            {/* Back accents */}
                            <RBox args={[0.03, 0.68, 0.11]} radius={0.015} material={mats.accent} position={[-0.13, 0.38, 0.01]} />
                            <RBox args={[0.03, 0.68, 0.11]} radius={0.015} material={mats.accent} position={[0.13, 0.38, 0.01]} />

                            {/* Headrest */}
                            <RBox args={[0.28, 0.22, 0.1]} radius={0.05} material={mats.leather} position={[0, 0.82, -0.01]} />

                            {/* Harness cutouts */}
                            <group position={[0, 0.72, -0.02]}>
                                <mesh position={[-0.08, 0, 0.04]} material={mats.plastic} scale={[1, 1.5, 1]}>
                                    <torusGeometry args={[0.035, 0.015, 8, 16]} />
                                </mesh>
                                <mesh position={[0.08, 0, 0.04]} material={mats.plastic} scale={[1, 1.5, 1]}>
                                    <torusGeometry args={[0.035, 0.015, 8, 16]} />
                                </mesh>
                                <mesh position={[-0.08, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.hole} scale={[1.5, 1, 1]}>
                                    <cylinderGeometry args={[0.03, 0.03, 0.09, 16]} />
                                </mesh>
                                <mesh position={[0.08, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.hole} scale={[1.5, 1, 1]}>
                                    <cylinderGeometry args={[0.03, 0.03, 0.09, 16]} />
                                </mesh>
                            </group>

                            {/* ── LUMBAR PILLOW ── */}
                            <group position={[0, 0.15, 0.06]}>
                                <RBox args={[0.3, 0.18, 0.1]} radius={0.05} material={mats.leather} />
                                {/* Straps */}
                                <mesh position={[-0.08, 0.3, -0.05]} material={mats.strap}>
                                    <boxGeometry args={[0.01, 0.5, 0.005]} />
                                </mesh>
                                <mesh position={[0.08, 0.3, -0.05]} material={mats.strap}>
                                    <boxGeometry args={[0.01, 0.5, 0.005]} />
                                </mesh>
                                {/* Logo glow */}
                                <mesh
                                    ref={el => { if (el) rgbRef.current[2] = el.material }}
                                    position={[0, 0, 0.051]}
                                    material={mats.rgb}
                                >
                                    <planeGeometry args={[0.06, 0.03]} />
                                </mesh>
                            </group>

                            {/* ── NECK PILLOW ── */}
                            <group position={[0, 0.8, 0.05]}>
                                <RBox args={[0.24, 0.12, 0.08]} radius={0.04} material={mats.leather} />
                                <mesh position={[0, -0.05, -0.04]} material={mats.strap}>
                                    <boxGeometry args={[0.08, 0.06, 0.01]} />
                                </mesh>
                            </group>
                        </group>
                    </group>
                </group>
            </group>
        </group>
    )
})

export default GamingChair
