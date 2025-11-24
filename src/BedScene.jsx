import React, { useState, useEffect, useMemo, Suspense, useRef } from 'react';
import { Stage, Html, OrbitControls, useProgress } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import CleanBed from './components/CleanBed';
import * as THREE from 'three';

// We'll use the shared BedModel implementation from src/components/BedModel.jsx
// which includes auto-normalize and defensive material handling.

// --- 2. HTML Components ---

// Loader: Wrapped in Html to prevent "P is not part of THREE" error during loading
const BedLoader = () => {
  const { progress } = useProgress();
  return (
    <Html center>
      <div style={{ color: 'white', background: '#222', padding: '5px 10px', borderRadius: '4px' }}>
        {progress.toFixed(0)}% loaded
      </div>
    </Html>
  );
}

// Overlay: Wrapped in Html in the main component
const BedOverlay = ({ diagnostics }) => {
  return (
    <div style={{ 
      position: 'absolute', 
      top: 60, 
      left: 10, 
      color: 'white', 
      background: 'rgba(0,0,0,0.8)', 
      padding: '10px', 
      width: '250px', 
      borderRadius: '8px', 
      fontFamily: 'sans-serif',
      pointerEvents: 'none',
      userSelect: 'none'
    }}>
      <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', borderBottom: '1px solid #444', paddingBottom: '5px' }}>
        🛏️ Bed Diagnostics
      </h3>
      {diagnostics ? (
        <div style={{ fontSize: '12px', lineHeight: '1.5em' }}>
           <div style={{ display: 'flex', justifyContent: 'space-between' }}>
             <span>Meshes:</span> <span>{diagnostics.meshCount}</span>
           </div>
           <div style={{ display: 'flex', justifyContent: 'space-between' }}>
             <span>Radius:</span> <span>{diagnostics.boundsSphereRadius?.toFixed(2)}</span>
           </div>
           
           {diagnostics.boundsSphereRadius < 0.1 && (
             <p style={{color: '#ff4444', margin: '5px 0 0'}}>⚠️ Model is microscopic!</p>
           )}
           {diagnostics.boundsSphereRadius > 1000 && (
             <p style={{color: '#ff4444', margin: '5px 0 0'}}>⚠️ Model is massive!</p>
           )}
        </div>
      ) : (
        <p style={{ fontSize: '12px' }}>Analyzing geometry...</p>
      )}
    </div>
  );
}

// --- 3. Main Export ---
export default function BedScene({ onDiagnostics } = {}) {
  const [wireframeOn, setWireframeOn] = useState(false)
  const [showCandidates, setShowCandidates] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [localDiag, setLocalDiag] = useState(null)
  const [materials, setMaterials] = useState([])
  const [meshes, setMeshes] = useState([])
  const [stageKey, setStageKey] = useState(0)
  const controlsRef = useRef()
  const cleanBedRef = useRef()
  const { camera } = useThree()

  // We wrap everything in Suspense so loading states (which might use Html) 
  // are handled gracefully inside this component.
  return (
    <Suspense fallback={<BedLoader />}>
      <Stage key={stageKey} environment="city" intensity={0.7} adjustCamera={true}>
        <CleanBed ref={cleanBedRef} showCandidates={showCandidates} onReady={(d) => {
            // keep a local copy for potential in-canvas debugging
            setLocalDiag(d)
            try { setMaterials(d?.materials || []) } catch(e) {}
            try { setMeshes(d?.meshes || []) } catch(e) {}
            if (typeof onDiagnostics === 'function') onDiagnostics(d)
            // when the model reports its bounds, center the controls and camera on it
            if (d && d.boundsCenter) {
              try {
                const c = new THREE.Vector3(...d.boundsCenter)
                if (controlsRef.current) {
                  controlsRef.current.target.copy(c)
                  // make sure controls update next frame
                  controlsRef.current.update && controlsRef.current.update()
                }
                if (camera) {
                  const r = d.boundsSphereRadius || 3
                  // compute a reasonable camera distance so the bounding sphere fits in view
                  const fov = (camera.fov * Math.PI) / 180
                  // distance required so that sphere radius fits vertically within fov (approx)
                  const distance = Math.abs(r / Math.sin(fov / 2)) * 0.95
                  // place camera slightly closer and above the object center
                  camera.position.set(c.x, c.y + r * 0.35, c.z + distance * 0.75)
                  camera.lookAt(c.x, c.y, c.z)
                  camera.updateProjectionMatrix()
                }
              } catch (e) { /* ignore */ }
            }
            // if BedModel normalized the scene, force Stage to remount so it can re-run adjustCamera
            if (d && d.normalized) {
              // small debounce to avoid infinite remount loops
              setTimeout(() => setStageKey(k => k + 1), 10)
            }
              // update undo/redo availability
              try { setCanUndo(cleanBedRef.current?.canUndo?.() || false); setCanRedo(cleanBedRef.current?.canRedo?.() || false) } catch(e) {}
          }} onAction={(info) => { try { setCanUndo(!!info?.canUndo); setCanRedo(!!info?.canRedo) } catch(e) {} } } baseColor={0xffe6d6} forceColor={true} normalize={true} trimBase={false}
            // tuned thresholds for this GLB: more aggressive top-split and force painting fallback
            // use centroid-percentile detection because pillows are higher than the bed surface
            // use aggressive percentile detection and force-splitting/painting so pillows are highlighted
            // try vertex-percentile detection tuned for this GLB: pillows have higher-lying vertices
            pillowDetectMode={'percentile'} pillowPercentile={0.7} pillowForceSplit={true}
            pillowVertexPercentile={0.92} pillowTriangleVertexMin={1}
            // require detected pillow triangles to be near a bed 'end' (head) along longest axis; tune fraction
            pillowRequireEnd={true} pillowEndFraction={0.28}
            // removed global top-triangle fallback; using per-face click-to-paint instead
            pillowCutFraction={0.5} pillowMinFraction={0.001} pillowMaxFraction={0.99}
            paintFallbackAlways={false}
          />
        {/* Extra lights to guarantee visible, pleasant lighting for this demo */}
        <ambientLight intensity={1.0} />
        <hemisphereLight skyColor={0xffffff} groundColor={0x444444} intensity={1.0} />
        <directionalLight position={[5, 10, 5]} intensity={1.5} />
      </Stage>

      {/* Save button for exporting the cleaned/painted bed */}
      <Html fullscreen>
        <div style={{ position: 'absolute', right: 18, top: 18, zIndex: 20, pointerEvents: 'auto' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => { try { cleanBedRef.current?.exportGLB('cleaned_bed.glb') } catch(e){ console.error(e) } }} style={{ padding: '6px 10px', borderRadius: 6, border: 'none', background: '#0066ff', color: 'white', cursor: 'pointer' }}>Save GLB</button>
            <button onClick={() => { try { cleanBedRef.current?.undo(); setCanUndo(cleanBedRef.current?.canUndo?.()); setCanRedo(cleanBedRef.current?.canRedo?.()) } catch(e){ console.error(e) } }} disabled={!canUndo} style={{ padding: '6px 10px', borderRadius: 6, border: 'none', background: '#666', color: 'white', cursor: canUndo ? 'pointer' : 'not-allowed' }}>Undo</button>
            <button onClick={() => { try { cleanBedRef.current?.redo(); setCanUndo(cleanBedRef.current?.canUndo?.()); setCanRedo(cleanBedRef.current?.canRedo?.()) } catch(e){ console.error(e) } }} disabled={!canRedo} style={{ padding: '6px 10px', borderRadius: 6, border: 'none', background: '#666', color: 'white', cursor: canRedo ? 'pointer' : 'not-allowed' }}>Redo</button>
            <button onClick={() => { try { const next = !wireframeOn; setWireframeOn(next); cleanBedRef.current?.setWireframe?.(next) } catch(e){ console.error(e) } }} style={{ padding: '6px 8px', borderRadius: 6, border: 'none', background: wireframeOn ? '#00aa66' : '#444', color: 'white', cursor: 'pointer' }}>{wireframeOn ? 'Wireframe: ON' : 'Wireframe: OFF'}</button>
            <button onClick={() => { try { const next = !showCandidates; setShowCandidates(next); setTimeout(() => { setCanUndo(cleanBedRef.current?.canUndo?.()); setCanRedo(cleanBedRef.current?.canRedo?.()) }, 40) } catch(e){ console.error(e) } }} style={{ padding: '6px 8px', borderRadius: 6, border: 'none', background: showCandidates ? '#00aaff' : '#444', color: 'white', cursor: 'pointer' }}>{showCandidates ? 'Candidates: ON' : 'Candidates: OFF'}</button>
          </div>
        </div>
        {/* Material / Mesh editor panel */}
        <div style={{ position: 'absolute', right: 18, top: 70, zIndex: 21, width: 340, background: 'rgba(0,0,0,0.7)', padding: 12, borderRadius: 8, color: 'white', fontFamily: 'sans-serif', pointerEvents: 'auto' }}>
          <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 8 }}>Materials</div>
          {materials.length ? materials.map((m) => (
            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <div style={{ width: 12, height: 12, background: m.color ? `#${m.color}` : '#888', borderRadius: 2 }} />
              <div style={{ flex: 1, fontSize: 12 }}>{m.name || m.id} {m.hasMap ? ' (has map)' : ''}</div>
              <input type="color" defaultValue={m.color ? `#${m.color}` : '#ffffff'} onChange={(ev) => { try { cleanBedRef.current?.recolorMaterial?.(m.id, ev.target.value); } catch(e) {} }} title="Recolor material" />
            </div>
          )) : <div style={{ fontSize: 12, color: '#bbb' }}>No distinct materials found.</div>}

          <div style={{ height: 6 }} />
          <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 8 }}>Meshes</div>
          {meshes.length ? meshes.slice(0, 20).map((s) => (
            <div key={s.uuid} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <div style={{ flex: 1, fontSize: 12 }}>{s.name}</div>
              <input type="color" defaultValue={'#ffffff'} onChange={(ev) => { try { cleanBedRef.current?.recolorMesh?.(s.uuid, ev.target.value); } catch(e) {} }} title="Recolor mesh" />
            </div>
          )) : <div style={{ fontSize: 12, color: '#bbb' }}>No meshes detected yet.</div>}
        </div>
      </Html>
      {/* Grid removed so CleanBed has no visible base/platform */}
      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.07} />

      {/* Overlay intentionally moved out of the Canvas to avoid
          react-three-fiber treating DOM nodes as THREE objects.
          App.jsx will render the overlay as a normal DOM element
          when the Bed demo is active. */}
    </Suspense>
  );
}