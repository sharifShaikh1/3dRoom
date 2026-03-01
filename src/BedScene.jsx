import React, { useState, useEffect, useMemo, Suspense, useRef, useCallback } from 'react';
import { Stage, Html, OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import CleanBed from './components/CleanBed';
import * as THREE from 'three';

// We'll use the shared BedModel implementation from src/components/BedModel.jsx
// which includes auto-normalize and defensive material handling.

// --- 2. HTML Components ---

// Loader: Wrapped in Html to prevent "P is not part of THREE" error during loading
const BedLoader = () => {
  // Keep loading fallback simple and free of hooks (avoid useProgress) so
  // resource loading in child components doesn't trigger setState in the
  // fallback while another component is rendering.
  return (
    <Html center>
      <div style={{ color: 'white', background: '#222', padding: '7px 12px', borderRadius: '6px', fontSize: 12 }}>
        Loading model…
      </div>
    </Html>
  )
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
  // UI overlay removed — keep stage/scene state only
  // paint/test UI removed — no extra state needed for painting
  // using the built-in default GLTF path — CleanBed will load the cleaned model automatically
  // materials/meshes editor removed — keep diagnostics only
  const [stageKey, setStageKey] = useState(0)
  const controlsRef = useRef()
  const cleanBedRef = useRef()
  const { camera } = useThree()

  const handleAction = useCallback((info) => {
    // action notifications (undo/redo availability) are handled in editor UI — no-op here
    try { if (info && info?.canUndo !== undefined) console.debug('[BedScene] action', info) } catch (e) {}
  }, []);

  const handleReady = useCallback((d) => {
    // keep diagnostics available to outer consumer; avoid using removed local state
    if (typeof onDiagnostics === 'function') onDiagnostics(d);
    // when the model reports its bounds, center the controls and camera on it
    if (d && d.boundsCenter) {
      try {
        const c = new THREE.Vector3(...d.boundsCenter);
        if (controlsRef.current) {
          controlsRef.current.target.copy(c);
          // make sure controls update next frame
          controlsRef.current.update && controlsRef.current.update();
        }
        if (camera) {
          const r = d.boundsSphereRadius || 3;
          // compute a reasonable camera distance so the bounding sphere fits in view
          const fov = (camera.fov * Math.PI) / 180;
          // distance required so that sphere radius fits vertically within fov (approx)
          const distance = Math.abs(r / Math.sin(fov / 2)) * 0.95;
          // place camera slightly closer and above the object center
          camera.position.set(c.x, c.y + r * 0.35, c.z + distance * 0.75);
          camera.lookAt(c.x, c.y, c.z);
          camera.updateProjectionMatrix();
        }
      } catch (e) { /* ignore */ }
    }
    // if BedModel normalized the scene, force Stage to remount so it can re-run adjustCamera
    if (d && d.normalized) {
      // small debounce to avoid infinite remount loops
      setTimeout(() => setStageKey(k => k + 1), 10);
    }
    // update undo/redo availability handled by editor UI (removed here)
  }, [camera, onDiagnostics]);


  // We wrap everything in Suspense so loading states (which might use Html) 
  // are handled gracefully inside this component.
  return (
    <Suspense fallback={<BedLoader />}>
      <Stage key={stageKey} environment="city" intensity={0.7} adjustCamera={true}>
        <CleanBed 
          ref={cleanBedRef} 
          onReady={handleReady} 
          // pillow coloring is applied permanently at model load-time; no runtime toggle required
          onAction={handleAction} 
          baseColor={0xffe6d6} 
          forceColor={false} 
            normalize={true} 
            trimBase={false}
            // tuned thresholds for this GLB: more aggressive top-split and force painting fallback
            // use centroid-percentile detection because pillows are higher than the bed surface
            // use aggressive percentile detection and force-splitting/painting so pillows are highlighted
            // try vertex-percentile detection tuned for this GLB: pillows have higher-lying vertices
            pillowDetectMode={'percentile'} 
            pillowPercentile={0.7} 
            pillowForceSplit={true}
            pillowVertexPercentile={0.92} 
            pillowTriangleVertexMin={1}
            // require detected pillow triangles to be near a bed 'end' (head) along longest axis; tune fraction
            pillowRequireEnd={true} 
            pillowEndFraction={0.28}
            // removed global top-triangle fallback; using per-face click-to-paint instead
            pillowCutFraction={0.5} 
            pillowMinFraction={0.001} 
            pillowMaxFraction={0.99}
            paintFallbackAlways={false}
          />
        {/* Extra lights to guarantee visible, pleasant lighting for this demo */}
        <ambientLight intensity={1.0} />
        <hemisphereLight skyColor={0xffffff} groundColor={0x444444} intensity={1.0} />
        <directionalLight position={[5, 10, 5]} intensity={1.5} />
      </Stage>

      {/* no overlay — CleanBed renders with permanent pillow colors and is ready to be used as a minimal component */}
      {/* Grid removed so CleanBed has no visible base/platform */}
      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.07} />

      {/* Overlay intentionally moved out of the Canvas to avoid
          react-three-fiber treating DOM nodes as THREE objects.
          App.jsx will render the overlay as a normal DOM element
          when the Bed demo is active. */}
    </Suspense>
  );
}