import React, { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { OrbitControls } from '@react-three/drei'
import CpuModel from './components/CpuModel'

export default function StandaloneCpuScene() {
  const { scene, camera } = useThree()

  useEffect(() => {
    scene.background = new THREE.Color(0x050505)
    // use fogExp2-like effect; attach fog directly
    scene.fog = new THREE.FogExp2(0x050505, 0.02)
  }, [scene])

  useEffect(() => {
    camera.position.set(0, 2, 11)
    camera.fov = 45
    camera.updateProjectionMatrix()
  }, [camera])

  return (
    <>
      <ambientLight intensity={0.2} />
      <directionalLight intensity={1.0} position={[5, 5, 10]} />
      <pointLight color={0x00ffff} intensity={0.5} position={[0, 0, 2]} />

      <CpuModel position={[0, 0, 0]} scale={1} />

      <OrbitControls enableDamping />
    </>
  )
}
