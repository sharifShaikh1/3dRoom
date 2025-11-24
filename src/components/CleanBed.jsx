import React, { useMemo, useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter'
import * as THREE from 'three'
import { useGLTF, useTexture } from '@react-three/drei'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader'
import { useState } from 'react'

// CleanBed: returns a Group containing only the 'real' bed mesh (no base/platform)
export default forwardRef(function CleanBed({
  baseColor = 0xffe6d6,
  forceColor = false,
  normalize = true,
  trimBase = false,
  partColors = { pillow: 0x001f4d, default: 0xffffff },
  // Pillow splitting / detection tunables — exposed so callers (e.g. BedScene) can
  // try more aggressive or conservative thresholds for specific GLBs.
  pillowCutFraction = 0.62, // top portion (fraction of height) used to mark pillow candidates
  pillowMinFraction = 0.02, // minimum pillow fraction to consider a split
  pillowMaxFraction = 0.45, // maximum pillow fraction to consider a split
  // detection strategy: 'fraction' uses pillowCutFraction, 'percentile' uses pillowPercentile,
  // 'stddev' uses mean+std*pillowStdMultiplier
  pillowDetectMode = 'percentile',
  // vertex-percentile detection: mark top X% of vertices as 'pillow' vertices
  pillowVertexPercentile = 0.92,
  pillowTriangleVertexMin = 1, // consider triangle pillow if at least this many vertices are in top percentile
  pillowPercentile = 0.82,
  pillowStdMultiplier = 0.8,

  // fallback painting controls
  paintFallbackAlways = false, // when true, paint vertex colors even for large meshes
  paintFallbackMaxTris = 20000, // default upper-bound tri-count when painting is allowed
  // force split mode: when true, if any pillow triangles are found (via the chosen detection)
  // we will split them into a separate mesh and apply the pillow color material.
  pillowForceSplit = false,
  // (disabled) top-triangle fallback removed — we prefer manual click-to-paint patches
  // require pillow triangles to be near a bed end along the longest horizontal axis
  pillowRequireEnd = true,
  pillowEndFraction = 0.35,
  brushRadius = 0.12, // world units, radius for multi-triangle paint (bigger by default)
  // when true the component will highlight detected pillow parts / patches so they're easy to spot
  showCandidates = false,
  onReady,
  onAction
} = {}, ref) {
  // prefer OBJ+MTL when present (users added bed_02.obj/bed_02.mtl) — load client-side
  const { scene } = useGLTF('/models/bed_02_2020.glb')
  const [objScene, setObjScene] = useState(null)
  const [loadedFrom, setLoadedFrom] = useState('glb')

  useEffect(() => {
    // try detect the presence of an OBJ file at runtime and use OBJ+MTL loader if present
    let mounted = true
    const tryLoadObj = async () => {
      try {
        const r = await fetch('/models/bed_02.obj', { method: 'HEAD' })
        if (!mounted || !r.ok) return
        // load MTL then OBJ
        const mtl = new MTLLoader()
        mtl.setPath('/models/')
        mtl.load('bed_02.mtl', (materials) => {
          try {
            materials.preload()
            const obj = new OBJLoader()
            obj.setMaterials(materials)
            obj.setPath('/models/')
            obj.load('bed_02.obj', (o) => {
              if (!mounted) return
              setObjScene(o)
              setLoadedFrom('obj')
              console.info('[CleanBed] loaded OBJ+MTL from /models/bed_02.obj')
            }, undefined, (err) => { console.warn('[CleanBed] OBJ load failed', err) })
          } catch (e) { console.warn('[CleanBed] MTL/OBJ load error', e) }
        }, undefined, (err) => { console.warn('[CleanBed] MTL load failed', err) })
      } catch (e) { /* no-op, GLB fallback will be used */ }
    }
    tryLoadObj()
    return () => { mounted = false }
  }, [])
  const textures = useTexture({ map: '/models/xfeced0qx_2K_Albedo.jpg', normalMap: '/models/xfeced0qx_2K_Normal.jpg', aoMap: '/models/xfeced0qx_2K_AO.jpg' })

  const group = useMemo(() => {
    // use objScene if available, otherwise fallback to GLB scene
    const sourceScene = objScene || scene
    if (!sourceScene) return null

    // clone root to avoid mutating original shared scene
    const root = sourceScene.clone(true)

    // collect candidate meshes
    const meshInfos = []
    root.traverse((child) => {
      if (!child.isMesh) return
      const box = new THREE.Box3().setFromObject(child)
      const size = new THREE.Vector3(); box.getSize(size)
      const volume = Math.abs(size.x * size.y * size.z)
      const vc = child.geometry?.attributes?.position?.count || 0
      meshInfos.push({ mesh: child, name: child.name || child.uuid, size: size.toArray(), volume, vertexCount: vc })
    })

    if (!meshInfos.length) return root

    // heuristics: prefer bed-like names; exclude helper-like names and very-flat base elements
    const nameRE = /bed|mattress|frame|headboard|duvet|pillow/i
    const helperRE = /base|platform|ground|floor|plate|box|board|sheet|pedestal|support|plinth|grid|pad/i

    let candidates = meshInfos.filter(m => nameRE.test(m.name))
    if (!candidates.length) {
      candidates = meshInfos.filter(m => {
        const [sx, sy, sz] = m.size
        const maxXZ = Math.max(sx, sz)
        // remove very flat planes and helper named meshes
        if (sy > 0 && maxXZ > 0 && sy / maxXZ < 0.12) return false
        if (helperRE.test(m.name)) return false
        // drop tiny vertex-count helpers disguised as huge boxes
        if ((m.vertexCount || 0) < 200 && m.volume > 500) return false
        try { if (typeof onAction === 'function') onAction({ canUndo: actionIndexRef.current > 0, canRedo: actionIndexRef.current < actionStackRef.current.length }) } catch(e) {}

        try { if (typeof onAction === 'function') onAction({ canUndo: actionIndexRef.current > 0, canRedo: actionIndexRef.current < actionStackRef.current.length }) } catch(e) {}
        return true
      })
    }

    // fallback to all meshes if nothing left
    if (!candidates.length) candidates = meshInfos

    // Prefer to keep ALL non-helper meshes (bed parts, pillows, frame) rather
    // than a single chosen mesh. This avoids picking the grid/platform which
    // often has the highest vertex count but is flat and not the bed.
    let selected = []
    // if any named 'bed' candidates, use them; otherwise prefer non-helper
    if (nameRE.test(candidates.map(c=>c && c.name).join(' '))) {
      selected = meshInfos.filter(m => nameRE.test(m.name))
    } else {
      selected = candidates
    }

    // Fallback: if selection is empty, pick the highest-vertex mesh
    if (!selected.length) {
      meshInfos.sort((a, b) => (b.vertexCount || b.volume) - (a.vertexCount || a.volume))
      selected = [meshInfos[0]]
    }

    // helper: trim away faces whose centroid is below a y-threshold
    function trimBaseFaces(mesh, keepAboveFraction = 0.12) {
      if (!mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return {mesh, removed: 0}

      const geom = mesh.geometry.clone()
      geom.computeBoundingBox()
      const pos = geom.attributes.position
      const index = geom.index ? geom.index.array : null

      const gBox = geom.boundingBox
      const minY = gBox.min.y
      const sizeY = gBox.max.y - gBox.min.y
      const cutoffY = minY + sizeY * keepAboveFraction

      // iterate triangles
      const keptPositions = []
      let removed = 0

      const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3()

      const readVertexLocal = (i, out) => out.fromArray(pos.array, i * 3)

      const pushTriangle = (a,b,c) => {
        keptPositions.push(a.x, a.y, a.z)
        keptPositions.push(b.x, b.y, b.z)
        keptPositions.push(c.x, c.y, c.z)
      }

      if (index) {
        for (let i=0;i<index.length;i+=3) {
          readVertexLocal(index[i], vA)
          readVertexLocal(index[i+1], vB)
          readVertexLocal(index[i+2], vC)
          // centroid Y
          const cy = (vA.y + vB.y + vC.y) / 3
          if (cy > cutoffY) pushTriangle(vA, vB, vC)
          else removed++
        }
      } else {
        for (let i=0;i<pos.count;i+=3) {
          readVertexLocal(i, vA)
          readVertexLocal(i+1, vB)
          readVertexLocal(i+2, vC)
          const cy = (vA.y + vB.y + vC.y) / 3
          if (cy > cutoffY) pushTriangle(vA, vB, vC)
          else removed++
        }
      }

      if (keptPositions.length === 0) return {mesh:null, removed}

      // create new geometry
      const newGeom = new THREE.BufferGeometry()
      newGeom.setAttribute('position', new THREE.Float32BufferAttribute(keptPositions, 3))
      newGeom.computeVertexNormals()
      mesh.geometry = newGeom
      return {mesh, removed}
    }

    // Spatial clustering: find the cluster of nearby meshes that together form the main bed.
    // Each mesh seeds a cluster; cluster score = sum of metrics (vertexCount or volume) of neighbors.
    try {
      const clusters = meshInfos.map(seed => {
        const seedCenter = new THREE.Vector3().fromArray(seed.center)
        const seedMaxDim = Math.max(...seed.size)
        let score = (seed.vertexCount || seed.volume || 0)
        const members = [seed]
        for (const other of meshInfos) {
          if (other === seed) continue
          const otherCenter = new THREE.Vector3().fromArray(other.center)
          const d = seedCenter.distanceTo(otherCenter)
          // threshold grows with size of objects; tune multiplicative factor as needed
          const threshold = Math.max(seedMaxDim, Math.max(...other.size)) * 1.5
          if (d <= threshold) {
            score += (other.vertexCount || other.volume || 0)
            members.push(other)
          }
        }
        return { seed, score, members }
      })

      clusters.sort((a, b) => b.score - a.score)
      const best = clusters[0]
      if (best && best.members && best.members.length) {
        // use the best cluster's members as the selected set
        selected = best.members.slice()
        try { console.info('[CleanBed] chosen cluster score', best.score, 'members', best.members.map(m => m.name)) } catch (e) {}
        // remove very small members inside that cluster (keep those >= 10% of max member metric)
        try {
          const memberMetrics = selected.map(s => (s.vertexCount || s.volume || 0))
          const maxMember = Math.max(...memberMetrics)
          // keep only members >= 25% of max to drop tiny duplicate beds
          selected = selected.filter(s => (s.vertexCount || s.volume || 0) >= Math.max(1, maxMember * 0.25))
        } catch (e) {}
      }
    } catch (e) {
      // fallback: keep only the single largest candidate
      try {
        selected.sort((a, b) => ((b.vertexCount || b.volume) - (a.vertexCount || a.volume)))
        const largest = selected[0]
        if (largest) selected = [largest]
      } catch (err) {}
    }

    // create output group and clone every selected mesh into it
    const out = new THREE.Group()
    const keptNames = []
    selected.forEach((chosen) => {
      if (!chosen || !chosen.mesh) return
      const m = chosen.mesh.clone(true)

      // ensure geometry/material clones
      try {
        if (m.geometry) m.geometry = m.geometry.clone()
      } catch (e) {}
      try {
        if (m.material) m.material = Array.isArray(m.material) ? m.material.map(mt => mt.clone()) : m.material.clone()
      } catch (e) {}

      // log detected material(s) for diagnostics
      try {
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        mats.forEach((mm, i) => {
          try {
            console.info('[CleanBed] mesh', chosen.name, 'material[' + i + ']:', mm.type, 'map?', !!mm.map, 'color?', mm.color?.getHexString?.())
          } catch (e) {}
        })
      } catch (e) {}

      // decide if this mesh is likely a pillow: name match or small/thin shape heuristic
      const pillowRE = /pillow|cushion|cushion_|pilo/i
      const isPillowByName = pillowRE.test(chosen.name)
      const [sx, sy, sz] = chosen.size || [0,0,0]
      const isFlatSmall = (sy > 0 && Math.max(sx, sz) > 0 && sy / Math.max(sx, sz) < 0.25 && (sx * sz) < 1.2)
      const isPillow = isPillowByName || isFlatSmall

      // optionally force a base color (unlit) to guarantee visibility
      if (forceColor) {
        m.material = new THREE.MeshBasicMaterial({ color: isPillow ? partColors.pillow : partColors.default })
      } else {
        try {
          if (textures.map) { textures.map.encoding = THREE.sRGBEncoding; m.material.map = textures.map }
          if (textures.normalMap) m.material.normalMap = textures.normalMap
          if (textures.aoMap) m.material.aoMap = textures.aoMap
          // prefer white base; pillows get special color
          const targetColor = isPillow ? partColors.pillow : partColors.default
          // remove texture maps to ensure uniform color across parts
          try { if (m.material.map) { m.material.map = null } } catch (e) {}
          try { if (m.material.normalMap) { m.material.normalMap = null } } catch (e) {}
          m.material.color = new THREE.Color(targetColor)
          m.material.needsUpdate = true
        } catch (e) {}
      }

      // recompute normals if present
      try { if (m.geometry && m.geometry.attributes && m.geometry.attributes.position) m.geometry.computeVertexNormals() } catch(e){}

      // ensure the sleeping surface faces up: if Y is not the smallest axis, rotate the mesh
      try {
        const bbox = new THREE.Box3().setFromObject(m)
        const s = new THREE.Vector3(); bbox.getSize(s)
        const dims = [s.x, s.y, s.z]
        const minIdx = dims.indexOf(Math.min(...dims))
        // If X is smallest, rotate so X -> Y (Z rotation +90)
        if (minIdx === 0) {
          m.rotation.z += Math.PI / 2
        } else if (minIdx === 2) {
          // if Z is smallest, rotate so Z -> Y (X rotation -90)
          m.rotation.x += -Math.PI / 2
        }
      } catch (e) {
        /* ignore */
      }

      // If the mesh contains pillow geometry embedded in the same mesh (not a separate node),
      // attempt a conservative split: find triangles whose world-space centroid is near the
      // top part of the mesh and move those triangles into a separate pillow mesh so we can
      // color them (only when it's a small-ish subset of triangles).
      try {
        if (m.geometry && m.geometry.attributes && m.geometry.attributes.position) {
          // safety: skip extremely large meshes
          const posAttr = m.geometry.attributes.position
          const idxAttr = m.geometry.index
          const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3
          // allow large meshes through when force-splitting (but remain careful)
          if (triCount > 6 && (triCount < 500000 || pillowForceSplit)) {

            // ensure world matrices are up-to-date
            m.updateMatrixWorld(true)

            // first pass: compute triangle centroid Y values (world-space)
            const centroidYs = []
            const a_local = new THREE.Vector3(), b_local = new THREE.Vector3(), c_local = new THREE.Vector3()
            const a_world = new THREE.Vector3(), b_world = new THREE.Vector3(), c_world = new THREE.Vector3()

            if (idxAttr) {
              const idx = idxAttr.array
              for (let t = 0; t < idx.length; t += 3) {
                readLocal(idx[t], a_local); readLocal(idx[t + 1], b_local); readLocal(idx[t + 2], c_local)
                a_world.copy(a_local).applyMatrix4(m.matrixWorld)
                b_world.copy(b_local).applyMatrix4(m.matrixWorld)
                c_world.copy(c_local).applyMatrix4(m.matrixWorld)
                centroidYs.push((a_world.y + b_world.y + c_world.y) / 3)
              }
            } else {
              for (let t = 0; t < posAttr.count; t += 3) {
                readLocal(t, a_local); readLocal(t + 1, b_local); readLocal(t + 2, c_local)
                a_world.copy(a_local).applyMatrix4(m.matrixWorld)
                b_world.copy(b_local).applyMatrix4(m.matrixWorld)
                c_world.copy(c_local).applyMatrix4(m.matrixWorld)
                centroidYs.push((a_world.y + b_world.y + c_world.y) / 3)
              }
            }

            // NEW: compute vertex-level threshold (world-space) and mark top vertices as pillow verts
            let vertexYs = null
            try {
              const posWorldYs = []
              const vTmp = new THREE.Vector3()
              for (let vi = 0; vi < posAttr.count; vi++) {
                vTmp.fromArray(posAttr.array, vi * 3).applyMatrix4(m.matrixWorld)
                posWorldYs.push(vTmp.y)
              }
              vertexYs = posWorldYs
              const arr = posWorldYs.slice().sort((a,b)=>a-b)
              const p = Math.max(0, Math.min(1, pillowVertexPercentile))
              const thresholdIndex = Math.floor((arr.length - 1) * p)
              const percentileThreshold = arr[Math.max(0, Math.min(arr.length - 1, thresholdIndex))]
              // compute mean + sd threshold as alternative
              const meanV = arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length)
              const varV = arr.reduce((s, v) => s + (v - meanV) * (v - meanV), 0) / Math.max(1, arr.length)
              const sdV = Math.sqrt(varV)
              const stdThreshold = meanV + pillowStdMultiplier * sdV
              // final threshold is the min of percentileThreshold and stdThreshold to be more inclusive
              var vertexYThreshold = Math.min(percentileThreshold, stdThreshold)
              console.info('[CleanBed] vertex detection thresholds', { percentileThreshold, stdThreshold, vertexYThreshold })
            } catch(e) { vertexYs = null }

            // compute threshold according to configured mode
            let pillowCutY = null
            const worldBox = new THREE.Box3().setFromObject(m)
            const minY = worldBox.min.y
            const maxY = worldBox.max.y
            const sizeY = Math.max(1e-6, (maxY - minY))
            if (pillowDetectMode === 'fraction') {
              pillowCutY = minY + sizeY * pillowCutFraction
            } else if (pillowDetectMode === 'percentile') {
              // compute percentile
              const arr = centroidYs.slice().sort((a, b) => a - b)
              const p = Math.max(0, Math.min(1, pillowPercentile))
              const idxP = Math.floor((arr.length - 1) * p)
              pillowCutY = arr[Math.max(0, Math.min(arr.length - 1, idxP))]
            } else if (pillowDetectMode === 'stddev') {
              const mean = centroidYs.reduce((s, v) => s + v, 0) / Math.max(1, centroidYs.length)
              const variance = centroidYs.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(1, centroidYs.length)
              const sd = Math.sqrt(variance)
              pillowCutY = mean + pillowStdMultiplier * sd
            } else {
              // fallback to fraction if mode unknown
              pillowCutY = minY + sizeY * pillowCutFraction
            }

            // additional derived thresholds (helpful if user's models place pillows at varying heights)
            const mean = centroidYs.reduce((s, v) => s + v, 0) / Math.max(1, centroidYs.length)
            const variance = centroidYs.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(1, centroidYs.length)
            const sd = Math.sqrt(variance)
            const altStdY = mean + pillowStdMultiplier * sd
            const altFractionY = minY + sizeY * pillowCutFraction

            console.info('[CleanBed] pillow detection', pillowDetectMode, 'thresholdY', pillowCutY, 'altStdY', altStdY, 'altFractionY', altFractionY, 'centroids', centroidYs.length, 'percentile', pillowPercentile, 'stdMultiplier', pillowStdMultiplier)

            // Determine longest horizontal axis for bed length (0 -> x, 2 -> z)
            const bboxLen = new THREE.Box3().setFromObject(m)
            const sizeLen = new THREE.Vector3(); bboxLen.getSize(sizeLen)
            const lenAxis = (sizeLen.x >= sizeLen.z) ? 0 : 2
            const minAxis = bboxLen.min.getComponent(lenAxis)
            const maxAxis = bboxLen.max.getComponent(lenAxis)
            const axisSize = Math.max(1e-6, maxAxis - minAxis)
            const endThresholdHigh = maxAxis - axisSize * pillowEndFraction
            const endThresholdLow = minAxis + axisSize * pillowEndFraction

            const pillowPositions = []
            const restPositions = []

            const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
            const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3()

            const readLocal = (i, v) => v.fromArray(posAttr.array, i * 3)

            if (idxAttr) {
              const idx = idxAttr.array
              for (let t = 0; t < idx.length; t += 3) {
                readLocal(idx[t], a); readLocal(idx[t + 1], b); readLocal(idx[t + 2], c)
                // transform to world for centroid Y test
                tmpA.copy(a).applyMatrix4(m.matrixWorld)
                tmpB.copy(b).applyMatrix4(m.matrixWorld)
                tmpC.copy(c).applyMatrix4(m.matrixWorld)
                const cy = (tmpA.y + tmpB.y + tmpC.y) / 3
                // accept triangle as pillow if any of the detection heuristics match.
                let isPillowTri = (cy >= pillowCutY) || (cy >= altStdY) || (cy >= altFractionY)
                // also accept when a triangle contains at least pillowTriangleVertexMin vertices above the vertex-level threshold
                if (!isPillowTri && vertexYs) {
                  let above = 0
                  if (idxAttr) {
                    above += (vertexYs[idx[t]] >= vertexYThreshold) ? 1 : 0
                    above += (vertexYs[idx[t+1]] >= vertexYThreshold) ? 1 : 0
                    above += (vertexYs[idx[t+2]] >= vertexYThreshold) ? 1 : 0
                  } else {
                    // for non-indexed geometry, triangle vertices start at t, t+1, t+2
                    const base = t
                    above += (vertexYs[base] >= vertexYThreshold) ? 1 : 0
                    above += (vertexYs[base+1] >= vertexYThreshold) ? 1 : 0
                    above += (vertexYs[base+2] >= vertexYThreshold) ? 1 : 0
                  }
                  if (above >= pillowTriangleVertexMin) isPillowTri = true
                }
                // If configured, require the triangle to be near one end of the bed (head),
                // which reduces false positives on tall headboards or vertical bed parts along sides.
                if (isPillowTri && pillowRequireEnd) {
                  // triangle centroid world coords are tmpA/tmpB/tmpC -> check average along lenAxis
                  const axisVal = (tmpA.getComponent(lenAxis) + tmpB.getComponent(lenAxis) + tmpC.getComponent(lenAxis)) / 3
                  // choose the end (min or max) that has the higher average centroid Y value
                  // compute mean Y for triangles near low end and high end to pick side
                  // quick heuristic: compare axisVal against both thresholds
                  const nearHigh = axisVal >= endThresholdHigh
                  const nearLow = axisVal <= endThresholdLow
                  if (!nearHigh && !nearLow) {
                    isPillowTri = false
                  } else {
                    // allowed; keep
                  }
                }

                if (isPillowTri) {
                  pillowPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                } else {
                  restPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                }
              }
            } else {
              for (let t = 0; t < posAttr.count; t += 3) {
                readLocal(t, a); readLocal(t + 1, b); readLocal(t + 2, c)
                tmpA.copy(a).applyMatrix4(m.matrixWorld)
                tmpB.copy(b).applyMatrix4(m.matrixWorld)
                tmpC.copy(c).applyMatrix4(m.matrixWorld)
                const cy = (tmpA.y + tmpB.y + tmpC.y) / 3
                // accept triangle as pillow if any of the detection heuristics match.
                let isPillowTri = (cy >= pillowCutY) || (cy >= altStdY) || (cy >= altFractionY)
                if (!isPillowTri && vertexYs) {
                  const ia = idx[t], ib = idx[t+1], ic = idx[t+2]
                  const above = ((vertexYs[ia] >= vertexYThreshold) ? 1 : 0) + ((vertexYs[ib] >= vertexYThreshold) ? 1 : 0) + ((vertexYs[ic] >= vertexYThreshold) ? 1 : 0)
                  if (above >= pillowTriangleVertexMin) isPillowTri = true
                }
                if (isPillowTri) {
                  pillowPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                } else {
                  restPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                }
              }
            }

            // require meaningful split: both sides get at least 1 triangle
            const pillowTris = pillowPositions.length / 9
            const restTris = restPositions.length / 9
            const total = pillowTris + restTris
            // Top-triangle fallback: if no pillow triangles were found, and operator asked for it,
            // select the top N% triangles by centroid Y and rebuild pillowPositions/restPositions.
            if (pillowTris < 1 && pillowForceTop && centroidYs.length > 0) {
              const triCountLocal = centroidYs.length
              const pick = Math.max(1, Math.floor(triCountLocal * Math.max(0, Math.min(1, pillowTopTrianglePercent))))
              // get descending order indices
              const order = centroidYs.map((v, i) => ({i, v})).sort((a,b)=>b.v - a.v).slice(0, pick).map(x=>x.i)
              const topSet = new Set(order)
              // clear and refill positions
              pillowPositions.length = 0
              restPositions.length = 0
              if (idxAttr) {
                const idx = idxAttr.array
                for (let t = 0; t < idx.length; t += 3) {
                  const triIdx = t / 3
                  readLocal(idx[t], a); readLocal(idx[t + 1], b); readLocal(idx[t + 2], c)
                  if (topSet.has(triIdx)) pillowPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                  else restPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                }
              } else {
                for (let t = 0, triIdx = 0; t < posAttr.count; t += 3, triIdx++) {
                  readLocal(t, a); readLocal(t + 1, b); readLocal(t + 2, c)
                  if (topSet.has(triIdx)) pillowPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                  else restPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
                }
              }
              console.info('[CleanBed] top-triangle fallback applied for', chosen.name, 'picked', pick, 'tris')
            }
            if (pillowTris >= 1 && restTris >= 1) {
              const pillowFraction = pillowTris / Math.max(1, total)
              // only split if pillow fraction is within configured bounds (avoid huge splits or noisy micro-splits)
              // or if operator explicitly forces a split for this mesh
              if ((pillowFraction > pillowMinFraction && pillowFraction < pillowMaxFraction) || pillowForceSplit) {
                const pillowGeom = new THREE.BufferGeometry()
                pillowGeom.setAttribute('position', new THREE.Float32BufferAttribute(pillowPositions, 3))
                pillowGeom.computeVertexNormals()

                const restGeom = new THREE.BufferGeometry()
                restGeom.setAttribute('position', new THREE.Float32BufferAttribute(restPositions, 3))
                restGeom.computeVertexNormals()

                // materials - ensure pillow is definitely visible by preferring an unlit material
                let pillowMaterial = null
                let restMaterial = null
                try {
                  if (forceColor) {
                    // forceColor path already produces unlit materials
                    pillowMaterial = new THREE.MeshBasicMaterial({ color: partColors.pillow })
                    restMaterial = new THREE.MeshBasicMaterial({ color: partColors.default })
                  } else {
                    // clone originals if set
                    const origMat = m.material
                    // prefer an unlit pillow material so it's visible even if other maps would interfere
                    pillowMaterial = new THREE.MeshBasicMaterial({ color: partColors.pillow })
                    // for the rest of the bed, clone and remove maps so it appears white
                    restMaterial = Array.isArray(origMat) ? origMat.map(x => x.clone()) : origMat.clone()
                    try { if (Array.isArray(restMaterial)) restMaterial.forEach(rm => { try { rm.map = null; rm.color = new THREE.Color(partColors.default); rm.needsUpdate = true } catch (e) {} })
                    else { try { restMaterial.map = null; restMaterial.color = new THREE.Color(partColors.default); restMaterial.needsUpdate = true } catch (e) {} } } catch (e) {}
                  }
                } catch (e) {
                  pillowMaterial = new THREE.MeshBasicMaterial({ color: partColors.pillow })
                  restMaterial = new THREE.MeshBasicMaterial({ color: partColors.default })
                }

                const pillowMesh = new THREE.Mesh(pillowGeom, pillowMaterial)
                const restMesh = new THREE.Mesh(restGeom, restMaterial)
                // mark parts so interactive painting targets the pillow part, not the whole original
                try { pillowMesh.userData.isPillowPart = true; pillowMesh.userData.overlayFor = chosen.name; pillowMesh.name = chosen.name + '::pillow-split' } catch(e) {}
                try { restMesh.userData.isRestPart = true; restMesh.userData.overlayFor = chosen.name; restMesh.name = chosen.name + '::rest' } catch(e) {}

                // match transforms so new meshes sit in same local space
                pillowMesh.position.copy(m.position); pillowMesh.rotation.copy(m.rotation); pillowMesh.scale.copy(m.scale)
                restMesh.position.copy(m.position); restMesh.rotation.copy(m.rotation); restMesh.scale.copy(m.scale)

                // Add rest first, then pillow on top
                // make sure pillow renders on top reliably in case of z-fighting
                try {
                  pillowMesh.renderOrder = 999
                  if (pillowMesh.material) {
                    pillowMesh.material.depthTest = true
                    pillowMesh.material.depthWrite = true
                    pillowMesh.material.side = THREE.DoubleSide
                    pillowMesh.material.needsUpdate = true
                  }
                } catch (e) {}

                out.add(restMesh)
                out.add(pillowMesh)
                keptNames.push(chosen.name + ' (split)')
                console.info('[CleanBed] split mesh', chosen.name, 'pillow tris', pillowTris, 'rest tris', restTris, 'fraction', pillowFraction)
                // skip adding original mesh
                return
              }
              // Disabled automatic painting on original mesh — click-to-paint patches will be used instead.
              console.info('[CleanBed] automatic vertex painting disabled for', chosen.name)
            }
          }
        }
      } catch (e) {
        // if anything fails here, we continue and keep the original mesh
      }

      // attempt to trim base faces from this mesh (if it contains the platform)
      // Trimming is opt-in — avoid destructive trimming by default.
      if (trimBase) {
      try {
        const {mesh: trimmed, removed} = trimBaseFaces(m, 0.12)
        if (removed > 0) {
          if (!trimmed) {
            // trimmed resulted in nothing; skip adding
            console.info('[CleanBed] mesh', chosen.name, 'trim removed entire mesh — skipping')
            return
          }
          // use trimmed geometry
          m.geometry = trimmed.geometry
          try { m.geometry.computeVertexNormals() } catch(e){}
          console.info('[CleanBed] trimmed base faces from', chosen.name, 'removed triangles:', removed)
        }
      } catch (e) { }
      } // end trimBase guard

      // If we tried splitting and didn't return, emit a helpful log so tuning can be easier.
      try {
        if (m.geometry && m.geometry.attributes && m.geometry.attributes.position) {
          // compute basic stats so operator can tune thresholds
          const posA = m.geometry.attributes.position
          const tcount = (m.geometry.index ? m.geometry.index.count / 3 : posA.count / 3)
          console.debug('[CleanBed] mesh', chosen.name, 'tris', tcount, 'pillowCutFraction', pillowCutFraction, 'minFrac', pillowMinFraction, 'maxFrac', pillowMaxFraction)
        }
      } catch (e) {}

      // mark the original mesh so we can prefer an overlay/pillow child when painting
      try { m.userData.__isOriginal = true; m.userData.originalName = chosen.name } catch (e) {}
      out.add(m)
      // automatic top-triangle overlay removed to avoid coloring headboard/side artifacts.
      keptNames.push(chosen.name)
    });

    // Debug info
    try { console.info('[CleanBed] kept meshes:', keptNames, 'removed meshes count:', meshInfos.length - keptNames.length) } catch(e){}

    // center geometry inside the group so rotations happen around bed center
    try {
      const boxAfter = new THREE.Box3().setFromObject(out)
      const centerAfter = new THREE.Vector3(); boxAfter.getCenter(centerAfter)
      if (!centerAfter.equals(new THREE.Vector3(0,0,0))) {
        out.children.forEach((ch) => {
          try { ch.position.sub(centerAfter) } catch (e) {}
        })
      }

    } catch (e) { /* ignore centering errors */ }

    // normalization (scale/center) if requested
    if (normalize) {
      const box = new THREE.Box3().setFromObject(out)
      if (!box.isEmpty()) {
        const center = new THREE.Vector3(); box.getCenter(center)
        const sphere = new THREE.Sphere(); box.getBoundingSphere(sphere)
        const TOO_LARGE = 200
        const TARGET = 3
        if (sphere.radius && sphere.radius > TOO_LARGE) {
          // translate center to origin and scale
          out.position.sub(center)
          const s = TARGET / sphere.radius
          out.scale.setScalar(s)
          out.updateMatrixWorld(true)
        }
      }
    }

    return out
  }, [scene, textures, baseColor, forceColor, normalize, trimBase, partColors, pillowCutFraction, pillowMinFraction, pillowMaxFraction, pillowDetectMode, pillowPercentile, pillowStdMultiplier, pillowVertexPercentile, pillowTriangleVertexMin, paintFallbackAlways, paintFallbackMaxTris, pillowForceSplit, pillowRequireEnd, pillowEndFraction, brushRadius, showCandidates])

  // interactive painting state (map mesh.uuid -> original material)
  const paintedOriginalsRef = useRef(new Map())
  const pointerOverRef = useRef(false)
  const groupRef = useRef(null)
  // action stack for undo/redo
  const actionStackRef = useRef([])
  const actionIndexRef = useRef(0) // points at next insertion index
  const MAX_ACTIONS = 200
  // wireframe state restore map: mesh.uuid -> array of previous wireframe flags
  const wireframeMapRef = useRef(new Map())
  const wireframeDesiredRef = useRef(false)

  const pushAction = (action) => {
    try {
      const s = actionStackRef.current || []
      // truncate any redo-able actions
      s.length = actionIndexRef.current
      // trim head if too big
      if (s.length >= MAX_ACTIONS) {
        s.shift()
        actionIndexRef.current = Math.max(0, actionIndexRef.current - 1)
      }
      s.push(action)
      actionStackRef.current = s
      actionIndexRef.current = s.length
      // notify parent about action availability
      try { if (typeof onAction === 'function') onAction({ canUndo: actionIndexRef.current > 0, canRedo: actionIndexRef.current < actionStackRef.current.length }) } catch(e) {}
    } catch (e) { console.warn('[CleanBed] pushAction failed', e) }
  }

  // keep groupRef in sync for exporting
  useEffect(() => { groupRef.current = group }, [group])

  // highlight management for candidate/pillow visuals
  const highlightMapRef = useRef(new Map())
  useEffect(() => {
    if (!group) return
    try {
      if (showCandidates) {
        // find pillow-like children (split parts, overlays, patches)
        group.children.forEach((ch) => {
          if (!ch.isMesh) return
          const isCandidate = ch.userData?.isPillowPart || ch.userData?.isPillowOverlay || ch.userData?.patchFor || /pillow/i.test(ch.name)
          if (isCandidate) {
            // store original
            if (!highlightMapRef.current.has(ch.uuid)) {
              highlightMapRef.current.set(ch.uuid, ch.material)
              try {
                ch.material = new THREE.MeshBasicMaterial({ color: 0x00ffcc, transparent: true, opacity: 0.85 })
              } catch (e) {}
            }
          }
        })
      } else {
        // restore
        highlightMapRef.current.forEach((mat, id) => {
          try {
            const ch = group.children.find(c => c.uuid === id)
            if (ch) ch.material = mat
          } catch (e) {}
        })
        highlightMapRef.current.clear()
      }
    } catch (e) { /* ignore */ }
    return () => {
      // on unmount, restore
      try {
        highlightMapRef.current.forEach((mat, id) => {
          const ch = group.children.find(c => c.uuid === id)
          if (ch) ch.material = mat
        })
      } catch (e) {}
      highlightMapRef.current.clear()
    }
  }, [group, showCandidates])

  // When materials change (eg. showCandidates toggled), reapply current wireframe preference
  useEffect(() => {
    try {
      if (!group) return
      if (!wireframeDesiredRef.current) return
      // re-apply wireframe true to any newly swapped/added materials
      group.children.forEach((ch) => {
        if (!ch.isMesh) return
        const mat = ch.material
        if (!mat) return
        if (Array.isArray(mat)) {
          mat.forEach(m => { try { m.wireframe = true; m.needsUpdate = true } catch(e) {} })
        } else {
          try { mat.wireframe = true; mat.needsUpdate = true } catch(e) {}
        }
      })
    } catch(e) { /* ignore */ }
  }, [group, showCandidates])

  // pointer handlers: toggle an unlit pillow color on clicked mesh
  const handlePointerDown = (e) => {
    try {
      e.stopPropagation()
      let mesh = e.object
      if (!mesh || !mesh.isMesh) return

      // If clicked mesh is an 'original' and has split pillow child, target it.
      if (mesh.userData?.__isOriginal && mesh.parent && mesh.userData.originalName) {
        const pillowChild = mesh.parent.children.find(ch => ch.userData?.isPillowPart && ch.userData.overlayFor === mesh.userData.originalName)
        if (pillowChild) {
          mesh = pillowChild
        } else {
          // No split child -> attempt to paint a patch (brush) around the pointer hit.
          const geom = mesh.geometry
          if (!geom?.attributes?.position) return
          const posArr = geom.attributes.position.array
          const idxArr = geom.index ? geom.index.array : null
          const hitPoint = e.point ? e.point.clone() : null
          const picks = new Set()
          const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
          const readVert = (i, v) => v.fromArray(posArr, i * 3)
          const triCount = idxArr ? idxArr.length / 3 : geom.attributes.position.count / 3
          for (let tri = 0; tri < triCount; tri++) {
            if (idxArr) {
              readVert(idxArr[tri * 3], a); readVert(idxArr[tri * 3 + 1], b); readVert(idxArr[tri * 3 + 2], c)
            } else {
              readVert(tri * 3, a); readVert(tri * 3 + 1, b); readVert(tri * 3 + 2, c)
            }
            const centroid = new THREE.Vector3((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3).applyMatrix4(mesh.matrixWorld)
            if (hitPoint && centroid.distanceTo(hitPoint) <= brushRadius) picks.add(tri)
          }

          const pickedTris = picks.size ? Array.from(picks) : (typeof e.faceIndex === 'number' ? [e.faceIndex] : [])
          if (pickedTris.length === 0) return

          // check if a patch for these triangles already exists (same mesh and same indices)
          const existing = mesh.parent.children.find(ch => ch.userData && ch.userData.patchFor === mesh.uuid && JSON.stringify(ch.userData.faceIndices || []) === JSON.stringify(pickedTris))
          if (existing) {
            try {
              mesh.parent.remove(existing)
              pushAction({ type: 'removePatch', mesh: existing, parent: mesh.parent })
              console.info('[CleanBed] removed patch for', mesh.name, 'faces', pickedTris.join(','))
            } catch (err) {}
            return
          }

          // build and add patch
          try {
            const patchPositions = []
            if (idxArr) {
              for (const tri of pickedTris) {
                const ia = idxArr[tri * 3], ib = idxArr[tri * 3 + 1], ic = idxArr[tri * 3 + 2]
                const va = new THREE.Vector3().fromArray(posArr, ia * 3), vb = new THREE.Vector3().fromArray(posArr, ib * 3), vc = new THREE.Vector3().fromArray(posArr, ic * 3)
                patchPositions.push(va.x,va.y,va.z, vb.x,vb.y,vb.z, vc.x,vc.y,vc.z)
              }
            } else {
              for (const tri of pickedTris) {
                const ia = tri * 3, ib = tri * 3 + 1, ic = tri * 3 + 2
                const va = new THREE.Vector3().fromArray(posArr, ia * 3), vb = new THREE.Vector3().fromArray(posArr, ib * 3), vc = new THREE.Vector3().fromArray(posArr, ic * 3)
                patchPositions.push(va.x,va.y,va.z, vb.x,vb.y,vb.z, vc.x,vc.y,vc.z)
              }
            }

            const patchGeom = new THREE.BufferGeometry()
            patchGeom.setAttribute('position', new THREE.Float32BufferAttribute(patchPositions, 3))
            patchGeom.computeVertexNormals()
            const patchMat = new THREE.MeshBasicMaterial({ color: partColors.pillow })
            const patch = new THREE.Mesh(patchGeom, patchMat)
            // if wireframe mode is desired, apply to the new patch material
            try { if (wireframeDesiredRef.current) { if (Array.isArray(patch.material)) patch.material.forEach(m => m.wireframe = true); else patch.material.wireframe = true } } catch(e) {}
            patch.position.copy(mesh.position); patch.rotation.copy(mesh.rotation); patch.scale.copy(mesh.scale)
            try { patch.userData.patchFor = mesh.uuid; patch.userData.faceIndices = pickedTris; patch.userData.__painted = true; patch.name = mesh.name + '::patch:' + pickedTris.join(','); patch.renderOrder = 999; patch.material.depthTest = false; patch.material.depthWrite = false; patch.material.side = THREE.DoubleSide; } catch (err) {}
            mesh.parent.add(patch)
            pushAction({ type: 'addPatch', mesh: patch, parent: mesh.parent })
            console.info('[CleanBed] painted patch for', mesh.name, 'faces', pickedTris.join(','))
            return
          } catch (err) { /* ignore */ }
        }
      }

      // If not painting a patch or targeting a pillow part, toggle whole-mesh paint
      const id = mesh.uuid
      if (mesh.userData && mesh.userData.__painted) {
        // unpaint: restore original material
        try {
          const paintMat = mesh.material
          const orig = paintedOriginalsRef.current.get(id)
          if (orig) mesh.material = orig
          mesh.userData.__painted = false
          paintedOriginalsRef.current.delete(id)
          // store clones so undo/redo restores material snapshots rather than shared instances
          const origClone = (orig && orig.clone) ? orig.clone() : orig
          const paintClone = (paintMat && paintMat.clone) ? paintMat.clone() : paintMat
          pushAction({ type: 'unpaint', mesh, origMaterial: origClone, paintMaterial: paintClone })
          try { mesh.material.needsUpdate = true } catch (err) {}
          console.info('[CleanBed] unpainted mesh', mesh.name || id)
        } catch (e) {}
      } else {
        // store original then paint
        // paint: remember original then apply painted material
        try {
          const origMat = mesh.material
          const paintMat = new THREE.MeshBasicMaterial({ color: partColors.pillow })
          paintedOriginalsRef.current.set(id, origMat)
          // honor wireframe preference for newly applied paint material
          try { if (wireframeDesiredRef.current) paintMat.wireframe = true } catch(e) {}
          mesh.material = paintMat
          mesh.userData.__painted = true
          // clone snapshots for robust undo/redo (avoid shared material side-effects)
          const origClone = (origMat && origMat.clone) ? origMat.clone() : origMat
          const paintClone = (paintMat && paintMat.clone) ? paintMat.clone() : paintMat
          pushAction({ type: 'paint', mesh, origMaterial: origClone, paintMaterial: paintClone })
          try { mesh.material.needsUpdate = true } catch (err) {}
          console.info('[CleanBed] painted mesh', mesh.name || id)
        } catch (e) {}
      }
      } catch (err) {
        /* ignore */
      }
  }

  const handlePointerOver = (e) => {
    try { e.stopPropagation(); document.body.style.cursor = 'pointer'; pointerOverRef.current = true } catch (e) {}
  }
  const handlePointerOut = (e) => {
    try { e.stopPropagation(); document.body.style.cursor = 'default'; pointerOverRef.current = false } catch (e) {}
  }

  // ensure we cleanup cursor state when component unmounts
  useEffect(() => {
    return () => { try { document.body.style.cursor = 'default' } catch (e) {} }
  }, [])

  // expose export function to parent via ref
  useImperativeHandle(ref, () => ({
    // undo last action (returns true if something was undone)
    undo: () => {
      try {
        if (!actionStackRef.current || actionIndexRef.current <= 0) return false
        actionIndexRef.current--
        const action = actionStackRef.current[actionIndexRef.current]
        if (!action) return false
        // reverse the action
        if (action.type === 'addPatch') {
          try { action.parent.remove(action.mesh) } catch (e) {}
        } else if (action.type === 'removePatch') {
          try { action.parent.add(action.mesh) } catch (e) {}
        } else if (action.type === 'paint') {
          try { const m = action.mesh; if (m) { m.material = action.origMaterial; m.userData.__painted = false; paintedOriginalsRef.current.delete(m.uuid) } } catch(e) {}
        } else if (action.type === 'unpaint') {
          try { const m = action.mesh; if (m) { m.material = action.paintMaterial; m.userData.__painted = true; paintedOriginalsRef.current.set(m.uuid, action.origMaterial) } } catch(e) {}
        }
        return true
      } catch (e) { console.error('[CleanBed] undo failed', e); return false }
    },
    // redo last undone action (returns true if redone)
    redo: () => {
      try {
        if (!actionStackRef.current) return false
        if (actionIndexRef.current >= actionStackRef.current.length) return false
        const action = actionStackRef.current[actionIndexRef.current]
        if (!action) return false
        // reapply the action
        if (action.type === 'addPatch') {
          try { action.parent.add(action.mesh) } catch (e) {}
        } else if (action.type === 'removePatch') {
          try { action.parent.remove(action.mesh) } catch (e) {}
        } else if (action.type === 'paint') {
          try { const m = action.mesh; if (m) { paintedOriginalsRef.current.set(m.uuid, action.origMaterial); m.material = action.paintMaterial; m.userData.__painted = true } } catch(e) {}
        } else if (action.type === 'unpaint') {
          try { const m = action.mesh; if (m) { m.material = action.origMaterial; m.userData.__painted = false; paintedOriginalsRef.current.delete(m.uuid) } } catch(e) {}
        }
        actionIndexRef.current++
        try { if (typeof onAction === 'function') onAction({ canUndo: actionIndexRef.current > 0, canRedo: actionIndexRef.current < actionStackRef.current.length }) } catch(e) {}
        return true
      } catch (e) { console.error('[CleanBed] redo failed', e); return false }
    },
    clearActions: () => { actionStackRef.current = []; actionIndexRef.current = 0; try { if (typeof onAction === 'function') onAction({ canUndo: false, canRedo: false }) } catch(e) {} },
    // wireframe helpers
    setWireframe: (enable = true) => {
      try {
        if (!group) return
        wireframeDesiredRef.current = !!enable
        // For each mesh child, record previous per-material wireframe flags and apply the requested state
        group.children.forEach((ch) => {
          if (!ch.isMesh) return
          try {
            const mat = ch.material
            let prevFlags = []
            if (Array.isArray(mat)) {
              prevFlags = mat.map(m => !!m?.wireframe)
              // store previous flags
              wireframeMapRef.current.set(ch.uuid, prevFlags)
              // apply new flags
              mat.forEach(m => { try { m.wireframe = !!enable; m.needsUpdate = true } catch(e) {} })
            } else if (mat) {
              prevFlags = [!!mat.wireframe]
              wireframeMapRef.current.set(ch.uuid, prevFlags)
              try { mat.wireframe = !!enable; mat.needsUpdate = true } catch(e) {}
            }
          } catch (e) { /* ignore per-mesh errors */ }
        })
        if (!enable) {
          // restore any previously recorded per-material flags
          wireframeMapRef.current.forEach((prevFlags, id) => {
            try {
              const ch = group.children.find(c => c.uuid === id)
              if (!ch || !ch.material) return
              const mat = ch.material
              if (Array.isArray(mat)) {
                for (let i=0;i<mat.length;i++) {
                  try { mat[i].wireframe = !!prevFlags[i]; mat[i].needsUpdate = true } catch(e) {}
                }
              } else {
                try { mat.wireframe = !!(prevFlags && prevFlags[0]); mat.needsUpdate = true } catch(e) {}
              }
            } catch(e) {}
          })
          wireframeMapRef.current.clear()
        }
      } catch(e) { console.error('[CleanBed] setWireframe fail', e) }
    },
    // query helpers
    canUndo: () => { return !!(actionStackRef.current && actionIndexRef.current > 0) },
    canRedo: () => { return !!(actionStackRef.current && actionIndexRef.current < actionStackRef.current.length) },
    // recolor helpers: recolor by material id or per mesh uuid
    recolorMaterial: (materialId, hexColor) => {
      try {
        if (!group) return false
        group.children.forEach((ch) => {
          if (!ch.isMesh) return
          const mats = Array.isArray(ch.material) ? ch.material : [ch.material]
          let did = false
          mats.forEach((m, idx) => {
            if (!m) return
            const id = m.uuid || (m.name || '') + '::' + (m.type || '')
            if (id === materialId) {
              const newMat = m.clone ? m.clone() : new THREE.MeshStandardMaterial({ color: hexColor })
              try { newMat.color = new THREE.Color(hexColor); newMat.needsUpdate = true } catch (e) {}
              if (Array.isArray(ch.material)) ch.material[idx] = newMat
              else ch.material = newMat
              did = true
            }
          })
          if (did) try { ch.material.needsUpdate = true } catch(e) {}
        })
        return true
      } catch(e) { return false }
    },
    recolorMesh: (meshUuid, hexColor) => {
      try {
        if (!group) return false
        const ch = group.children.find(c => c.uuid === meshUuid)
        if (!ch || !ch.isMesh) return false
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material]
        const newMats = mats.map(m => {
          if (!m) return m
          const nm = m.clone ? m.clone() : new THREE.MeshStandardMaterial({ color: hexColor })
          try { nm.color = new THREE.Color(hexColor); nm.needsUpdate = true } catch(e) {}
          return nm
        })
        ch.material = Array.isArray(ch.material) ? newMats : newMats[0]
        try { ch.material.needsUpdate = true } catch(e) {}
        return true
      } catch(e) { return false }
    },
    exportGLB: (filename = 'cleaned_bed.glb') => {
      try {
        const exporter = new GLTFExporter()
        if (!groupRef.current) groupRef.current = group
        const obj = groupRef.current || group
        exporter.parse(obj, (result) => {
          // result may be JSON or ArrayBuffer depending on options
          if (result instanceof ArrayBuffer) {
            const blob = new Blob([result], { type: 'application/octet-stream' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename
            document.body.appendChild(a)
            a.click()
            a.remove()
            URL.revokeObjectURL(url)
          } else {
            const text = JSON.stringify(result)
            const blob = new Blob([text], { type: 'text/plain' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename.replace(/\.glb$/, '.gltf')
            document.body.appendChild(a)
            a.click()
            a.remove()
            URL.revokeObjectURL(url)
          }
        }, { binary: true })
      } catch (e) { console.error('Export failed', e) }
    }
  }))

  // report diagnostics back to parent when ready (bounds and radius)
  const diagnosticsSentRef = React.useRef(false)

  React.useEffect(() => {
    if (!group) return
    try {
      const box = new THREE.Box3().setFromObject(group)
      const center = new THREE.Vector3(); box.getCenter(center)
      const sphere = new THREE.Sphere(); box.getBoundingSphere(sphere)
      const meshCount = group.children ? group.children.length : 0
      if (!diagnosticsSentRef.current) {
        diagnosticsSentRef.current = true
        // collect material diagnostics: count usages and reveal maps/colors
        const materialsMap = new Map()
        try {
          group.children.forEach((ch) => {
            if (!ch.isMesh) return
            const mats = Array.isArray(ch.material) ? ch.material : [ch.material]
            mats.forEach((m) => {
              if (!m) return
              const id = m.uuid || (m.name || '') + '::' + (m.type || '')
              const prev = materialsMap.get(id) || { id, name: m.name || '', type: m.type || '', count: 0, hasMap: !!m.map, color: m.color?.getHexString?.() }
              prev.count = (prev.count || 0) + 1
              // if map exists flip flag
              prev.hasMap = prev.hasMap || !!m.map
              materialsMap.set(id, prev)
            })
          })
        } catch (e) {}

        const materials = Array.from(materialsMap.values())
        try { console.info('[CleanBed] material summary', materials, 'loadedFrom', loadedFrom) } catch(e) {}
        // build mesh list for parent UI: name, uuid and material references
        const meshList = []
        try {
          group.children.forEach((ch) => {
            if (!ch.isMesh) return
            const mats = Array.isArray(ch.material) ? ch.material : [ch.material]
            const matIds = mats.map(m => m ? (m.uuid || (m.name || '') + '::' + (m.type || '')) : null).filter(Boolean)
            meshList.push({ name: ch.name || ch.uuid, uuid: ch.uuid, materialIds: matIds, isPillowPart: !!ch.userData?.isPillowPart })
          })
        } catch (e) {}
        if (typeof onReady === 'function') onReady({ meshCount, boundsCenter: center.toArray(), boundsSphereRadius: sphere.radius, normalized: false, materials, meshes: meshList, loadedFrom })
      }
    } catch (e) { /* ignore */ }
  }, [group, onReady])

  if (!group) return null
  return <primitive object={group} onPointerDown={handlePointerDown} onPointerOver={handlePointerOver} onPointerOut={handlePointerOut} />
  })

useGLTF.preload('/models/bed_02_2020.glb')
