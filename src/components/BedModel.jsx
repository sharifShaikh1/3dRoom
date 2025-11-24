import React, { useState, Suspense, useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stage, Html, useProgress, Grid, useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';

// --- 1. BedModel Component ---
const BedModel = ({ onReady, keepOnlyLargest = true, baseColor = 0xdddddd, disableShadows = true, forceColor = false } = {}) => {
  const { scene } = useGLTF('/models/bed_02_2020.glb');

  // Load Textures safely
  const textureProps = {
    map: '/models/xfeced0qx_2K_Albedo.jpg',
    normalMap: '/models/xfeced0qx_2K_Normal.jpg',
    aoMap: '/models/xfeced0qx_2K_AO.jpg',
  };
  const textures = useTexture(textureProps);

  useMemo(() => {
    Object.values(textures).forEach((t) => {
      if (t) {
        t.flipY = false;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
      }
    });
  }, [textures]);

  useEffect(() => {
    if (!scene) return;

    let biggestMesh = null;
    let maxMetric = -1; 
    const meshInfos = [];

    // --- Analysis ---
    scene.traverse((child) => {
      if (!child.isMesh) return;

      // Force geometry bounds calculation
      if (child.geometry) {
        child.geometry.computeBoundingBox();
        child.geometry.computeBoundingSphere();
      }

      // Calculate Metric
      let vertexCount = 0;
      if (child.geometry?.attributes?.position?.count) {
        vertexCount = child.geometry.attributes.position.count;
      }

      const box = new THREE.Box3().setFromObject(child);
      const size = new THREE.Vector3();
      box.getSize(size);
      const volume = size.x * size.y * size.z;

      // Prefer vertex count (detail) over volume (size)
      const metric = vertexCount > 0 ? vertexCount : volume;

      if (metric > maxMetric) {
        maxMetric = metric;
        biggestMesh = child;
      }

      meshInfos.push({
        name: child.name || child.uuid,
        uuid: child.uuid,
        volume,
        vertexCount,
        metric,
        size: size.toArray(),
        center: box.getCenter(new THREE.Vector3()).toArray(),
        mesh: child
      });

      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
    });

    // --- Decide which mesh is the real bed (smarter selection) ---
    // We collected meshInfos with names, vertexCount and sizes above. Prefer
    // meshes with bed-like names, otherwise prefer high-vertex-count, and
    // exclude helper/base-like meshes (flat planes or very low-vertex high-volume boxes).
    if (meshInfos.length > 0) {
      // 1) name-based preference (favor obvious bed geometry)
      const bedNameRE = /bed|mattress|mattres|frame|headboard|bedframe|duvet|pillow/i
      // helper/base meshes often contain these names or are very flat
      const helperNameRE = /base|platform|ground|floor|plate|box|board|sheet|pedestal|support|plinth|grid|pad/i
      const nameCandidates = meshInfos.filter(m => bedNameRE.test(m.name))
      const selectByMetric = (arr) => arr.reduce((best, cur) => {
        if (!best) return cur
        const a = best.vertexCount || best.metric || 0
        const b = cur.vertexCount || cur.metric || 0
        return b > a ? cur : best
      }, null)

      let chosen = null
      if (nameCandidates.length) {
        chosen = selectByMetric(nameCandidates)
      } else {
        // 2) exclude helper/base meshes then pick the most detailed
        const nonHelper = meshInfos.filter((m) => {
          const [sx, sy, sz] = m.size || [0,0,0]
          const maxXZ = Math.max(sx, sz)
            // a flat plane or base often has very small Y relative to X/Z
            // widen the detection threshold so we catch thin base plates
            if (sy > 0 && maxXZ > 0 && sy / maxXZ < 0.12) return false
            // explicitly filter common helper names
            if (helperNameRE.test(m.name)) return false
          // a helper box can have very large volume but tiny vertex count
          if ((m.vertexCount || 0) < 200 && m.volume > 1000) return false
          return true
        })

        if (nonHelper.length) chosen = selectByMetric(nonHelper)
        else chosen = selectByMetric(meshInfos)
      }

      // If our chosen candidate still looks like a helper (rare), try to
      // pick the next-best non-helper mesh instead.
      if (chosen && helperNameRE.test(chosen.name)) {
        const fallback = meshInfos.filter(m => !helperNameRE.test(m.name) && (m.vertexCount || 0) > 0)
        if (fallback.length) chosen = selectByMetric(fallback)
      }

      if (chosen) {
        biggestMesh = chosen.mesh
        // store the chosen mesh metric to userData for later use
        biggestMesh.userData = biggestMesh.userData || {}
        biggestMesh.userData.vertexCount = chosen.vertexCount
      }
    }

    // --- Cleanup ---
    if (keepOnlyLargest && biggestMesh) {
      const toRemove = [];
      scene.traverse((child) => {
        if (child.isMesh && child !== biggestMesh) {
          toRemove.push(child);
        }
      });
      toRemove.forEach((child) => {
        if (child.parent) child.parent.remove(child);
        if (child.geometry) { try { child.geometry.dispose() } catch (e) {} }
        if (child.material) { try { if (Array.isArray(child.material)) child.material.forEach(mm=> mm.dispose && mm.dispose()); else child.material.dispose && child.material.dispose() } catch(e) {} }
      });
    }

    // --- Material + visibility corrections ---
    if (biggestMesh) {
      // Ensure textures use the correct color spaces for display and use sane filtering
      try {
        if (textures.map) {
          textures.map.encoding = THREE.sRGBEncoding;
          textures.map.generateMipmaps = true;
          textures.map.minFilter = THREE.LinearMipmapLinearFilter;
          textures.map.magFilter = THREE.LinearFilter;
          textures.map.anisotropy = Math.min(4, textures.map?.anisotropy || 1);
          textures.map.needsUpdate = true
        }
        if (textures.normalMap) { textures.normalMap.encoding = THREE.LinearEncoding; textures.normalMap.needsUpdate = true }
        if (textures.aoMap) { textures.aoMap.encoding = THREE.LinearEncoding; textures.aoMap.needsUpdate = true }
      } catch (e) {
        console.warn('[BedModel] failed to set texture encodings', e)
      }

      // Auto-correct orientation: make the smallest bounding-box axis point up (y).
      try {
        const childBox = new THREE.Box3().setFromObject(biggestMesh)
        const size = new THREE.Vector3(); childBox.getSize(size)
        const dims = [size.x, size.y, size.z]
        // find index of smallest axis
        const minIdx = dims.indexOf(Math.min(...dims))
        // if X is smallest, rotate so X -> Y (rotate around Z by +90deg)
        if (minIdx === 0) biggestMesh.rotation.z = Math.PI / 2
        // if Z is smallest, rotate so Z -> Y (rotate around X by -90deg)
        else if (minIdx === 2) biggestMesh.rotation.x = -Math.PI / 2

        // recompute normals in case they need fixing after rotation/scaling
        try {
          if (biggestMesh.geometry && biggestMesh.geometry.attributes && biggestMesh.geometry.attributes.normal) {
            biggestMesh.geometry.computeVertexNormals()
          }
        } catch (e) { /* ignore geometry issues */ }
      } catch (e) {
        console.warn('[BedModel] orientation correction failed', e)
      }
      // Build material: prefer textures but allow a forced colour and a solid fallback.
      const matOpts = {
        map: textures.map || null,
        normalMap: textures.normalMap || null,
        aoMap: textures.aoMap || null,
        roughness: 0.7,
        metalness: 0.1,
        side: THREE.FrontSide,
      }

      if (forceColor) {
        // ignore textures when forceColor is set: helps with black/UV-problems & shader mismatches
        matOpts.map = null
      }

      // If forceColor is requested we use an unlit MeshBasicMaterial as a
      // guaranteed-visible fallback (textures/shader issues can leave standard
      // materials appearing black even with lights). Otherwise use MeshStandardMaterial.
      let newMaterial
      if (forceColor) {
        newMaterial = new THREE.MeshBasicMaterial({ color: baseColor || 0xffffff })
      } else {
        newMaterial = new THREE.MeshStandardMaterial(matOpts)
        // set a base color so the mesh is not pure black if texture failed
        newMaterial.color = new THREE.Color(baseColor)
        // add a small emissive tint so the mesh remains visible even with low lighting
        try {
          newMaterial.emissive = new THREE.Color(baseColor).multiplyScalar(0.06)
          newMaterial.emissiveIntensity = 0.8
        } catch (e) { /* ignore */ }
      }
      // help the renderer know it needs recompiling
      newMaterial.needsUpdate = true
      biggestMesh.material = newMaterial;
      // ensure visible and tame shadow work for performance-sensitive scenes
      biggestMesh.visible = true;
      biggestMesh.castShadow = !disableShadows;
      biggestMesh.receiveShadow = !disableShadows;
      biggestMesh.frustumCulled = true
    } else {
        // Fallback
        scene.traverse((child) => {
            if (child.isMesh) {
                // make sure fallback is bright and visible; disable shadows for fallback too
                child.material = new THREE.MeshBasicMaterial({ color: baseColor || 0xffffff, wireframe: false });
                child.castShadow = !disableShadows
                child.receiveShadow = !disableShadows
            }
        });
    }

    // --- Diagnostics & Auto-normalize ---
    if (onReady) {
        // compute container bounds
        const box = new THREE.Box3().setFromObject(scene);
        const center = new THREE.Vector3();
        box.getCenter(center);
        const size = new THREE.Vector3();
        box.getSize(size);
        const sphere = new THREE.Sphere();
        box.getBoundingSphere(sphere);

        // If the model is absurdly large, normalize it so it displays in the Canvas.
        // This occurs with some exported GLBs that include giant helper boxes or wrong unit scales.
        const TOO_LARGE_RADIUS = 200; // generous threshold to avoid normalizing small models
        const TARGET_RADIUS = 3; // we want the final bounding sphere to be ~3 units so Stage/camera can frame it

        let normalized = false
        if (Number.isFinite(sphere.radius) && sphere.radius > TOO_LARGE_RADIUS) {
          console.warn('[BedModel] model bounding sphere is very large (', sphere.radius, ') — auto-normalizing so it fits the scene')

          // Move the scene so its center is at the origin, then scale the whole root by factor
          // so the bounding radius becomes TARGET_RADIUS.
          try {
            // Translate center to origin
            scene.position.sub(center)

            // Compute scale factor and apply to the whole scene
            const scaleFactor = TARGET_RADIUS / sphere.radius
            scene.scale.setScalar(scaleFactor)

            // ensure matrices are updated before recomputing bounds
            scene.updateMatrixWorld(true)
            // re-compute bounds after the transform so diagnostics and stage framing are correct
            const newBox = new THREE.Box3().setFromObject(scene)
            const newSphere = new THREE.Sphere()
            newBox.getCenter(center)
            newBox.getBoundingSphere(newSphere)
            // update values for reporting
            box.copy(newBox)
            sphere.copy(newSphere)
            console.info('[BedModel] normalized model — new radius:', newSphere.radius)
            normalized = true
          } catch (err) {
            console.warn('[BedModel] failed to normalize model bounds', err)
          }
        }

        onReady({
            meshCount: meshInfos.length,
            boundsCenter: center.toArray(),
            boundsSphereRadius: sphere.radius,
          largeMeshes: meshInfos.slice(0, 5),
          normalized
        });
    }

  }, [scene, textures, keepOnlyLargest, onReady]);

  return <primitive object={scene} />;
};

// Preload assets
useGLTF.preload('/models/bed_02_2020.glb');


// --- 2. UI Components ---
// Defined outside the Canvas to prevent "R3F: P is not part of namespace" errors
const Loader = () => {
  const { progress } = useProgress();
  return <Html center style={{ color: 'white', background: 'rgba(0,0,0,0.5)', padding: '10px', borderRadius: '5px' }}>{progress.toFixed(0)} % loaded</Html>;
}

const UIOverlay = ({ diagnostics }) => {
  return (
    <div style={{ position: 'absolute', top: 10, left: 10, color: 'white', background: 'rgba(0,0,0,0.8)', padding: '10px', maxWidth: '300px', borderRadius: '8px', pointerEvents: 'none' }}>
        <h3 style={{ margin: '0 0 10px 0' }}>Debug Info</h3>
        {diagnostics ? (
          <div style={{ fontSize: '12px' }}>
             <p>Meshes Found: {diagnostics.meshCount}</p>
             <p>Radius: {diagnostics.boundsSphereRadius?.toFixed(2)}</p>
             <p>Center: {diagnostics.boundsCenter?.map(n=>n.toFixed(2)).join(', ')}</p>
             {diagnostics.boundsSphereRadius < 0.1 && <p style={{color: '#ff4444'}}>WARNING: Model is microscopic!</p>}
             {diagnostics.boundsSphereRadius > 1000 && <p style={{color: '#ff4444'}}>WARNING: Model is massive!</p>}
          </div>
        ) : (
          <p>Loading diagnostics...</p>
        )}
      </div>
  );
}

// Ensure BedModel component is exported as the default for external importers
export default BedModel;