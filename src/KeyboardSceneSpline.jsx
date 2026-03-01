import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls, Html } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import KeyboardSpline from './components/KeyboardSpline'

// A parallel scene used for testing the Spline-based keyboard.
// Usage:
//  - Provide a `sceneUrl` prop pointing to your Spline scene URL
//    (e.g. https://prod.spline.design/<id>/scene.splinecode)
//  - If sceneUrl is not provided the component falls back to the original R3F keyboard.
export default function KeyboardSceneSpline({ sceneUrl }){
  const { camera } = useThree()
  const kbRef = useRef(null)
  const [kbdCenter, setKbdCenter] = useState([0, 0, 0])
  const controlsRef = useRef()

  useEffect(() => {
    camera.position.set(0, 2, 11)
    camera.fov = 45
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
  }, [camera])

  // Similar zoom-to-cursor helper reused here
  function ZoomToCursor({ kbRef, controlsRef }) {
    const { gl, camera } = useThree()
    const ray = new THREE.Raycaster()

    React.useEffect(() => {
      const el = gl.domElement
      if (!el) return
      const onWheel = (e) => {
        e.preventDefault()
        const rect = el.getBoundingClientRect()
        const x = ((e.clientX - rect.left) / rect.width) * 2 - 1
        const y = -((e.clientY - rect.top) / rect.height) * 2 + 1

        const pointer = new THREE.Vector2(x, y)
        ray.setFromCamera(pointer, camera)

        let point = null
        if (kbRef && kbRef.current) {
          const intersects = ray.intersectObject(kbRef.current, true)
          if (intersects.length) point = intersects[0].point
        }

        if (!point && kbRef && kbRef.current) {
          const center = new THREE.Vector3()
          const box = new THREE.Box3().setFromObject(kbRef.current)
          box.getCenter(center)
          const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -center.y)
          point = ray.ray.intersectPlane(plane, new THREE.Vector3())
        }

        if (!point) return

        const dir = new THREE.Vector3().subVectors(point, camera.position)
        const dirNorm = dir.clone().normalize()
        const sign = Math.sign(e.deltaY)
        const mag = Math.min(1, Math.abs(e.deltaY) / 200) * 1.5
        const move = dirNorm.multiplyScalar(sign * mag)

        camera.position.add(move)
        if (controlsRef && controlsRef.current) controlsRef.current.target.copy(point)
      }

      el.addEventListener('wheel', onWheel, { passive: false })
      return () => el.removeEventListener('wheel', onWheel)
    }, [gl, camera, kbRef, controlsRef])

    return null
  }

  // compute center once the object is attached
  useEffect(() => {
    if (!kbRef.current) return
    setTimeout(() => {
      const box = new THREE.Box3().setFromObject(kbRef.current)
      const c = new THREE.Vector3()
      box.getCenter(c)
      setKbdCenter([c.x, c.y, c.z])

      camera.position.set(c.x, c.y + 2.0, c.z + 11)
      camera.lookAt(c.x, c.y, c.z)
      camera.updateProjectionMatrix()
    }, 0)
  }, [camera])

  return (
    <group>
      <ambientLight intensity={0.35} />
      <directionalLight position={[5,5,5]} intensity={0.8} />
      <pointLight position={[0,1,3.5]} intensity={1.2} color={'#00ffff'} />

      {/* KeyboardSpline will show a Spline scene if you pass sceneUrl, otherwise it falls back */}
      <KeyboardSpline ref={kbRef} position={[0, -1.2, 0]} scale={0.9} sceneUrl={sceneUrl} />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan
        enableZoom
        enableRotate
        target={kbdCenter}
        maxDistance={80}
        minDistance={2}
        maxPolarAngle={Math.PI * 0.95}
      />

      <ZoomToCursor kbRef={kbRef} controlsRef={controlsRef} />

      <Html position={[0,2.4,0]} center>
        <div style={{ color:'#fff', fontFamily:'Rajdhani, Arial', textAlign:'center' }}>
          <strong>Keyboard (Spline test)</strong>
        </div>
      </Html>
    </group>
  )
}
