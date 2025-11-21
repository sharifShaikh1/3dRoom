import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls, Html } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import Keyboard from './components/Keyboard'

export default function KeyboardScene(){
  const { camera } = useThree()
  const kbRef = useRef(null)
  const [kbdCenter, setKbdCenter] = useState([0, 0, 0])
    const controlsRef = useRef()

  // use the same camera setup pattern as the working CPU demo so keyboard is framed correctly
  useEffect(() => {
    // Use the same camera framing as the CPU demo so keyboard is centered
    // and behaves consistently with other scenes.
    // initial camera setup; we'll re-center it to the keyboard once it exists
    camera.position.set(0, 2, 11)
    camera.fov = 45
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
  }, [camera])
function ZoomToCursor({ kbRef, controlsRef }) {
  const { gl, camera } = useThree()
  const ray = new THREE.Raycaster()

  React.useEffect(() => {
    const el = gl.domElement
    if (!el) return
    const onWheel = (e) => {
      // prevent page scroll
      e.preventDefault()

      const rect = el.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1

      const pointer = new THREE.Vector2(x, y)
      ray.setFromCamera(pointer, camera)

      // try to intersect the keyboard model
      let point = null
      if (kbRef && kbRef.current) {
        const intersects = ray.intersectObject(kbRef.current, true)
        if (intersects.length) point = intersects[0].point
      }

      // fallback to keyboard center plane
      if (!point && kbRef && kbRef.current) {
        const center = new THREE.Vector3()
        const box = new THREE.Box3().setFromObject(kbRef.current)
        box.getCenter(center)
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -center.y)
        point = ray.ray.intersectPlane(plane, new THREE.Vector3())
      }

      if (!point) return

      // determine zoom direction and distance scale
      const dir = new THREE.Vector3().subVectors(point, camera.position)
      // normalize direction and move camera along it
      const dirNorm = dir.clone().normalize()
      // scale by wheel delta (tiny) and keep sign: deltaY > 0 means zoom out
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

      {/* enable zoom-to-cursor behaviour */}
      <ZoomToCursor kbRef={kbRef} controlsRef={controlsRef} />

  // once keyboard primitive mounts, compute its bounds center and center the camera + controls on it
  useEffect(() => {
    if (!kbRef.current) return
    // ensure geometry is built/attached
    setTimeout(() => {
      const box = new THREE.Box3().setFromObject(kbRef.current)
      const c = new THREE.Vector3()
      box.getCenter(c)
      setKbdCenter([c.x, c.y, c.z])

      // position camera relative to keyboard center so the model sits nicely in frame
      camera.position.set(c.x, c.y + 2.0, c.z + 11)
      camera.lookAt(c.x, c.y, c.z)
      camera.updateProjectionMatrix()
    }, 0)
  }, [camera])
  return (
    <group>
      <ambientLight intensity={0.35} />
      <directionalLight position={[5, 5, 5]} intensity={0.8} />
      <pointLight position={[0, 1, 3.5]} intensity={1.2} color={'#00ffff'} />

      <Keyboard ref={kbRef} position={[0, -1.2, 0]} scale={0.9} />

      <OrbitControls
          ref={controlsRef}
          makeDefault
          enablePan
          enableZoom
          enableRotate
          // match the CPU demo camera target (centered)
          target={kbdCenter}
          maxDistance={80}
          minDistance={2}
          // allow the camera to tilt a bit more so you can study from low/high angles
          maxPolarAngle={Math.PI * 0.95}
      />

      {/* small label to show this is the keyboard demo */}
      <Html position={[0,2.4,0]} center>
        <div style={{ color:'#fff', fontFamily:'Rajdhani, Arial', textAlign:'center' }}>
          <strong>Keyboard Demo</strong>
        </div>
      </Html>
    </group>
  )
}
