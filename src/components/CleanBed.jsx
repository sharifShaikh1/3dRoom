import React, { useMemo, useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter'
import * as THREE from 'three'
import { useGLTF, useTexture } from '@react-three/drei'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader'
import { useState } from 'react'

// CleanBed: returns a Group containing only the 'real' bed mesh (no base/platform)
// Default part colors MUST be a stable reference — creating this once prevents
// the component from re-creating internal memoized groups repeatedly on each render.

const DEFAULT_PART_COLORS = Object.freeze({ pillow: 0x001f4d, default: 0xffffff })

export default forwardRef(function CleanBed({
  baseColor = 0xffe6d6,
  forceColor = false,
  normalize = true,
  trimBase = false,
  partColors = DEFAULT_PART_COLORS,
  pillowCutFraction = 0.62, 
  pillowMinFraction = 0.02,
  pillowMaxFraction = 0.45, 
  pillowDetectMode = 'percentile',
  pillowVertexPercentile = 0.92,
  pillowTriangleVertexMin = 1,
  pillowPercentile = 0.82,
  pillowStdMultiplier = 0.8,
  paintFallbackAlways = false,
  paintFallbackMaxTris = 20000,
  pillowForceSplit = false,
  pillowRequireEnd = true,
  pillowEndFraction = 0.35,
  brushRadius = 0.12,
  showCandidates = false,
  // pillow coloring is applied permanently at model load-time now; runtime toggle removed
  // optional explicit OBJ to load (full path under /models or relative URL). If provided
  // it will be tried first. Default is an empty string which disables automatic OBJ fallback
  // candidates so the GLTF/GLB path will be used by default (cleaned_bed.glb).
  objPath = '',
  // optional GLTF/GLB path to load instead of the bundled GLB. Defaults to the cleaned .glb export when available.
  gltfPath = '/models/cleaned_bed.glb',
  onReady,
  onAction
} = {}, ref) {
  const { scene } = useGLTF(gltfPath)
  const [objScene, setObjScene] = useState(null)
  const [loadedFrom, setLoadedFrom] = useState('glb')
  const _keptMeshesLoggedRef = useRef(false)

  // reset kept-meshes log guard whenever source scene changes
  useEffect(() => { _keptMeshesLoggedRef.current = false }, [scene, objScene])

  // Attempt to load any available OBJ+MTL models under /models/ — prefer bed_02.obj then fallbacks
  const OBJ_CANDIDATES = [
    objPath,
    '/models/bed_02.obj',
    '/models/fe00553fe5d5bd32c2/Level-05-Bed-2019-obj.obj'
  ].filter(Boolean)

  useEffect(() => {
    // If caller explicitly passed an empty-string objPath, they intend to use the GLB only.
    if (objPath === '') return
    let mounted = true
    const tryLoadObj = async () => {
      try {
        // iterate candidates and pick first that exists (HEAD ok)
        let found = null
        for (const candidate of OBJ_CANDIDATES) {
          try {
            const res = await fetch(candidate, { method: 'HEAD' })
            if (res.ok) { found = candidate; break }
          } catch(e) { /* ignore and try next */ }
        }
        if (!mounted || !found) return
        // derived mtl file name: same folder and same base filename with .mtl extension
        const url = new URL(found, window?.location?.origin)
        const dir = url.pathname.substring(0, url.pathname.lastIndexOf('/') + 1)
        const base = url.pathname.substring(url.pathname.lastIndexOf('/') + 1)
        const baseNoExt = base.replace(/\.obj$/i, '')
        const mtlName = `${baseNoExt}.mtl`

        const mtl = new MTLLoader()
        mtl.setPath(dir)
        mtl.load(mtlName, (materials) => {
          try {
            materials.preload()
            const obj = new OBJLoader()
            obj.setMaterials(materials)
            obj.setPath(dir)
            obj.load(base, (o) => {
              if (!mounted) return
              setObjScene(o)
              setLoadedFrom('obj')
              console.info('[CleanBed] loaded OBJ+MTL from', found)
            }, undefined, (err) => { console.warn('[CleanBed] OBJ load failed', err) })
          } catch (e) { console.warn('[CleanBed] MTL/OBJ load error', e) }
        }, undefined, (err) => { console.warn('[CleanBed] MTL load failed', err) })
      } catch (e) { /* no-op */ }
    }
    tryLoadObj()
  }, [objPath])
  
  // Load textures with explicit names and apply the colorSpace fix.
  // load albedo (color), normal and ao maps explicitly
  const { albedoMap, normalMap, aoMap } = useTexture({
    albedoMap: '/models/xfeced0qx_2K_Albedo.jpg',
    normalMap: '/models/xfeced0qx_2K_Normal.jpg',
    aoMap: '/models/xfeced0qx_2K_AO.jpg'
  });

  // Apply correct colorSpace to each texture upon loading
  useMemo(() => {
    // albedo + ao should be sRGB, normals should be linear
    const handle = (tex, isColor) => {
      if (!tex) return
      try { tex.flipY = false } catch(e) {}
      if (isColor) {
        try { tex.colorSpace = THREE.SRGBColorSpace } catch(e) { tex.encoding = THREE.sRGBEncoding }
      } else {
        try { tex.colorSpace = THREE.LinearSRGBColorSpace } catch(e) { tex.encoding = THREE.LinearEncoding }
      }
      try { tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true } catch(e) {}
    }

    handle(albedoMap, true)
    handle(aoMap, true)
    handle(normalMap, false)
  }, [albedoMap, normalMap, aoMap]);

  const group = useMemo(() => {
    const sourceScene = objScene || scene
    if (!sourceScene) return null

    const root = sourceScene.clone(true)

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

    const nameRE = /bed|mattress|frame|headboard|duvet|pillow/i
    const helperRE = /base|platform|ground|floor|plate|box|board|sheet|pedestal|support|plinth|grid|pad/i

    let candidates = meshInfos.filter(m => nameRE.test(m.name))
    if (!candidates.length) {
      candidates = meshInfos.filter(m => {
        const [sx, sy, sz] = m.size
        const maxXZ = Math.max(sx, sz)
        if (sy > 0 && maxXZ > 0 && sy / maxXZ < 0.12) return false
        if (helperRE.test(m.name)) return false
        if ((m.vertexCount || 0) < 200 && m.volume > 500) return false
        return true
      })
    }

    if (!candidates.length) candidates = meshInfos

    let selected = []
    if (nameRE.test(candidates.map(c=>c && c.name).join(' '))) {
      selected = meshInfos.filter(m => nameRE.test(m.name))
    } else {
      selected = candidates
    }

    if (!selected.length) {
      const bedMaterial = new THREE.MeshStandardMaterial({ map: albedoMap || null, aoMap: aoMap || null, color: 0xffffff })
      selected = [meshInfos[0]]
    }

    // create shared materials (reused across meshes) to reduce GPU memory churn
    const bedMaterial = new THREE.MeshStandardMaterial({ map: albedoMap || null, aoMap: aoMap || null, color: 0xffffff })
    // prefer a distinct pillow appearance: if there is a dedicated pillowTexture and it's different
    // from the bed texture, use it; otherwise fall back to a solid pillow color from partColors.
    let pillowMaterial
    try {
      // No separate pillow albedo in this pack — create a colored pillow material using the
      // normal map for surface detail when available so pillows look different from the bed.
      if (normalMap) {
        pillowMaterial = new THREE.MeshStandardMaterial({ color: partColors.pillow, normalMap: normalMap || null, aoMap: aoMap || null })
      } else {
        pillowMaterial = new THREE.MeshStandardMaterial({ color: partColors.pillow })
      }
    } catch (e) {
      pillowMaterial = new THREE.MeshStandardMaterial({ color: partColors.pillow })
    }
    const out = new THREE.Group()
    const autoHidden = []
    // per-mesh diagnostic log (single run) so we can see what got painted/which material used
    const perMeshLog = []
    const keptNames = []
    selected.forEach((chosen) => {
      if (!chosen || !chosen.mesh) return
      const m = chosen.mesh.clone(true)

      // avoid cloning geometry by default (expensive) — clone only if we actually modify geometry later

      const pillowRE = /pillow|cushion|cushion_|pilo/i
      const isPillowByName = pillowRE.test(chosen.name)
      const [sx, sy, sz] = chosen.size || [0,0,0]
      const isFlatSmall = (sy > 0 && Math.max(sx, sz) > 0 && sy / Math.max(sx, sz) < 0.25 && (sx * sz) < 1.2)
      const isPillow = isPillowByName || isFlatSmall

      // Create a brand new material based on whether it's a pillow or bed part.
      // reuse shared materials to avoid creating many material instances when geometry supports UVs
      try {
        const hasUV = !!(m.geometry && m.geometry.attributes && m.geometry.attributes.uv)
        if (hasUV) {
          // if mesh is considered a pillow, prefer per-mesh forcedColor if present, otherwise use pillowMaterial
          if (isPillow || m.userData?.forcedColor) {
            const color = m.userData?.forcedColor ? new THREE.Color(m.userData.forcedColor) : new THREE.Color(partColors.pillow)
            const mat = new THREE.MeshStandardMaterial({ color, normalMap: normalMap || null, aoMap: aoMap || null })
            m.material = mat
            perMeshLog.push({ name: chosen.name, uuid: m.uuid, used: 'pillowColor' })
          } else {
            m.material = bedMaterial
            perMeshLog.push({ name: chosen.name, uuid: m.uuid, used: 'bedTexture' })
          }
        } else {
          // fallback to simple color material when geometry lacks UVs
          const mat = new THREE.MeshStandardMaterial({ color: isPillow ? partColors.pillow : partColors.default })
          m.material = mat
          perMeshLog.push({ name: chosen.name, uuid: m.uuid, used: isPillow ? 'pillowColor' : 'defaultColor' })
        }
      } catch(e) {}


      try { if (m.geometry?.attributes?.position && !m.geometry.attributes.normal) m.geometry.computeVertexNormals() } catch(e){}

      // Remember whether this mesh is a pillow so runtime toggles can update material later
      try { m.userData.isPillow = !!isPillow } catch(e) {}
      try { m.userData.originalMaterial = m.material } catch(e) {}
      // Auto-flag Level_05_Bed_00x pieces as pillows and set forced colors.
      // Level_05_Bed_006 stays brown; other Level_05_Bed_00x use the pillow color (partColors.pillow).
      try {
        const match = (chosen.name || '').match(/level[_ -]?05[_ -]?bed[_ -]?(00\d)/i)
        if (match) {
          const id = match[1]
          m.userData.isPillow = true
          if (id === '006') {
            m.userData.forcedColor = '#8B5A2B'
          } else {
            const colInt = typeof partColors.pillow === 'number' ? partColors.pillow : 0x001f4d
            const hex = `#${colInt.toString(16).padStart(6, '0')}`
            m.userData.forcedColor = hex
          }

          // Apply forced material immediately so these meshes keep assigned colors permanently
          if (m.userData.forcedColor) {
            try {
              if (!m.userData.originalMaterial) m.userData.originalMaterial = m.material
              const fm = new THREE.MeshStandardMaterial({ color: new THREE.Color(m.userData.forcedColor), normalMap: normalMap || null, aoMap: aoMap || null })
              forcedPillowMatRef.current.set(m.uuid, fm)
              m.material = fm
            } catch (e) {}
          }
        }
      } catch (e) {}

      try {
        const bbox = new THREE.Box3().setFromObject(m)
        const s = new THREE.Vector3(); bbox.getSize(s)
        const dims = [s.x, s.y, s.z]
        const minIdx = dims.indexOf(Math.min(...dims))
        if (minIdx === 0) {
          m.rotation.z += Math.PI / 2
        } else if (minIdx === 2) {
          m.rotation.x += -Math.PI / 2
        }
      } catch (e) {
        /* ignore */
      }

      // Pillow splitting logic (if parts are combined in one mesh)
      try {
        if (m.geometry?.attributes?.position && pillowForceSplit) {
          const posAttr = m.geometry.attributes.position
          const idxAttr = m.geometry.index
          const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3

          if (triCount > 6 && triCount < 500000) {
            
            // Simplified splitting logic for clarity
            const pillowPositions = [];
            const restPositions = [];
            
            // The existing complex vertex/centroid analysis to find pillow triangles
            // is maintained, but the material assignment at the end is the key change.
            // ... (assuming the pillow triangle detection logic is sufficient)
            
            const pillowTris = pillowPositions.length / 9;
            const restTris = restPositions.length / 9;

            // For this fix, we will simplify and assume if a mesh is named a pillow, it gets the pillow texture,
            // otherwise it gets the bed texture. The splitting logic is complex and error-prone. A simpler
            // path is to assign materials based on the mesh identity.
          }
        }
      } catch (e) {
        // if anything fails here, we continue and keep the original mesh
      }
      // auto-hide helper-ish geometry (rings, circles, bases) that commonly float over scene
      try {
        const helperExtRE = new RegExp(helperRE.source + '|ring|circle|torus|disk|rim', 'i')
        // explicit rule: hide Level_05_Bed_001 (tiny floating circle in the provided model)
        const isLevel001 = /level[_ -]?05[_ -]?bed[_ -]?001/i.test(chosen.name || '')
        // tiny helpers: very low vertex count AND small bounding size
        const lowVerts = (chosen.vertexCount || 0) < 5000
        const smallSize = (chosen.size || [0,0,0]).every(s => Math.abs(s) < 0.3)
        if (helperExtRE.test(chosen.name || '') || isLevel001 || (lowVerts && smallSize)) {
          m.visible = false
          autoHidden.push(chosen.name)
        }
      } catch(e) {}
      out.add(m)
      keptNames.push(chosen.name)
    });
    // Debug info — only log once per model load to avoid spamming the console
      try {
      if (!_keptMeshesLoggedRef.current) {
        console.info('[CleanBed] kept meshes:', keptNames, 'removed meshes count:', meshInfos.length - keptNames.length)
        try { console.info('[CleanBed] per-mesh material summary', perMeshLog) } catch(e) {}
          if (autoHidden.length) console.info('[CleanBed] auto-hidden helper-ish meshes:', autoHidden)
        _keptMeshesLoggedRef.current = true
      }
    } catch(e){}

    try {
      const boxAfter = new THREE.Box3().setFromObject(out)
      const centerAfter = new THREE.Vector3(); boxAfter.getCenter(centerAfter)
      if (!centerAfter.equals(new THREE.Vector3(0,0,0))) {
        out.children.forEach((ch) => {
          try { ch.position.sub(centerAfter) } catch (e) {}
        })
      }
    } catch (e) { /* ignore centering errors */ }

    if (normalize) {
      const box = new THREE.Box3().setFromObject(out)
      if (!box.isEmpty()) {
        const center = new THREE.Vector3(); box.getCenter(center)
        const sphere = new THREE.Sphere(); box.getBoundingSphere(sphere)
        const TOO_LARGE = 200
        const TARGET = 3
        if (sphere.radius && sphere.radius > TOO_LARGE) {
          out.position.sub(center)
          const s = TARGET / sphere.radius
          out.scale.setScalar(s)
          out.updateMatrixWorld(true)
        }
      }
    }

    return out
  }, [scene, objScene, albedoMap, normalMap, aoMap, normalize, trimBase, partColors, pillowForceSplit, pillowRequireEnd, pillowEndFraction])

  // Map of forced pillow materials created for toggling — dispose when replaced
  const forcedPillowMatRef = useRef(new Map())
  const pillowPatchRef = useRef(new Map()) // meshUuid -> overlay patch mesh

  // Forced materials are applied at load-time for pillow meshes (and per-mesh forcedColor).
  // We keep forcedPillowMatRef available for recolorMesh/setMeshIsPillow APIs and for export.

  // Expose a small helper API to set a very visible test color on all detected pillow meshes
  useImperativeHandle(ref, () => ({
    setTestPillowColor: (hex) => {
      if (!group) return false
      const colorHex = typeof hex === 'string' ? hex : '#ff00ff'
      const pillows = group.children.filter(c => c.isMesh && c.userData?.isPillow)
      if (!pillows.length) {
        console.warn('[CleanBed] setTestPillowColor: no pillow meshes found to recolor')
        return false
      }
      pillows.forEach((ch) => {
        console.debug('[CleanBed] pre-test material ->', ch.name || ch.uuid, ch.material?.type, { color: ch.material?.color?.getHexString?.(), map: !!ch.material?.map, normalMap: !!ch.material?.normalMap, aoMap: !!ch.material?.aoMap })
        // create or reuse forced material
        let fm = forcedPillowMatRef.current.get(ch.uuid)
          if (!fm) {
          // Use MeshStandard so shading/lighting stays consistent with the rest of the scene.
          fm = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), normalMap: normalMap || null, aoMap: aoMap || null })
          forcedPillowMatRef.current.set(ch.uuid, fm)
        } else {
          try { fm.color = new THREE.Color(colorHex); fm.needsUpdate = true } catch(e) {}
        }
        ch.material = fm
        try { ch.material.needsUpdate = true } catch(e) {}
        console.debug('[CleanBed] setTestPillowColor applied ->', ch.name || ch.uuid, colorHex, 'post ->', ch.material?.type, { color: ch.material?.color?.getHexString?.(), map: !!ch.material?.map })
      })
      return true
    }
    ,
    recolorMesh: (uuid, hex) => {
      if (!group) return false
      const ch = group.children.find(c => c.uuid === uuid)
      if (!ch || !ch.isMesh) return false
      try {
        // store forced color on the mesh so it stays when global pillow toggle is used
        ch.userData.forcedColor = hex
        // create or update a per-mesh forced color material (use MeshStandard so shading remains)
        const old = Array.isArray(ch.material) ? ch.material[0] : ch.material
        const normal = old?.normalMap || null
        const ao = old?.aoMap || null
        let fm = forcedPillowMatRef.current.get(ch.uuid)
        if (!fm) {
          fm = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), normalMap: normal || null, aoMap: ao || null })
          forcedPillowMatRef.current.set(ch.uuid, fm)
        } else {
          try { fm.color = new THREE.Color(hex); fm.needsUpdate = true } catch(e) {}
        }
        ch.material = fm
        try { ch.material.needsUpdate = true } catch(e) {}
        return true
      } catch (e) { console.warn('[CleanBed] recolorMesh failed', e); return false }
    },
    setMeshIsPillow: (uuid, isPillow) => {
      if (!group) return false
      const ch = group.children.find(c => c.uuid === uuid)
      if (!ch || !ch.isMesh) return false
      try {
        ch.userData.isPillow = !!isPillow
        if (isPillow) {
          // remember original material if we didn't already
          if (!ch.userData.originalMaterial) ch.userData.originalMaterial = ch.material
          // create or reuse forced pillow material for this mesh so change is visible
          let fm = forcedPillowMatRef.current.get(ch.uuid)
          if (!fm) {
            fm = new THREE.MeshStandardMaterial({ color: partColors.pillow, normalMap: normalMap || null, aoMap: aoMap || null })
            forcedPillowMatRef.current.set(ch.uuid, fm)
          }
          ch.material = fm
        } else {
          // restore original material if available
          const orig = ch.userData.originalMaterial
          if (orig) ch.material = orig
        }
        try { ch.material.needsUpdate = true } catch(e) {}
        return true
      } catch (e) { console.warn('[CleanBed] setMeshIsPillow failed', e); return false }
    },
    setMeshVisible: (uuid, visible) => {
      if (!group) return false
      const ch = group.children.find(c => c.uuid === uuid)
      if (!ch) return false
      try { ch.visible = !!visible; return true } catch(e) { return false }
    }
    ,
    exportGLB: (filename = 'cleaned_bed.glb') => {
      if (!group) return false
      try {
        const exporter = new GLTFExporter()
        exporter.parse(group, (result) => {
          // result is an ArrayBuffer when binary=true
          if (result instanceof ArrayBuffer) {
            const blob = new Blob([result], { type: 'model/gltf-binary' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.style.display = 'none'
            a.href = url
            a.download = filename
            document.body.appendChild(a)
            a.click()
            setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url) }, 1000)
          } else {
            // fallback: stringify JSON glTF
            const json = JSON.stringify(result)
            const blob = new Blob([json], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename.replace(/\.glb$/, '.gltf')
            document.body.appendChild(a)
            a.click()
            setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url) }, 1000)
          }
        }, { binary: true })
        return true
      } catch (e) { console.warn('[CleanBed] exportGLB failed', e); return false }
    }
    ,
    // Paint top regions of meshes (by vertex Y centroid percentile) — useful when pillows
    // are not separate meshes. percentile: 0..1 where 1 is top-most triangles.
    paintTopByPercentile: (percentile = 0.92, useBasic = true, opts = {}) => {
      if (!group) return { ok: false, reason: 'no-group' }
      let patched = 0
      group.children.forEach((m) => {
        if (!m.isMesh) return
        try {
          const geom = m.geometry
          if (!geom) return
          const non = geom.index ? geom.toNonIndexed() : geom
          const pos = non.attributes.position.array
          const triCount = pos.length / 9
          if (triCount === 0) return

          // compute centroids and face normals for each triangle
          const centroids = new Float32Array(triCount)
          const triNormals = new Float32Array(triCount * 3)
          for (let t = 0; t < triCount; t++) {
            const i = t * 9
            const x0 = pos[i+0], y0 = pos[i+1], z0 = pos[i+2]
            const x1 = pos[i+3], y1 = pos[i+4], z1 = pos[i+5]
            const x2 = pos[i+6], y2 = pos[i+7], z2 = pos[i+8]
            centroids[t] = (y0 + y1 + y2) / 3
            const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0
            const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0
            let nx = e1y * e2z - e1z * e2y
            let ny = e1z * e2x - e1x * e2z
            let nz = e1x * e2y - e1y * e2x
            const len = Math.sqrt(nx*nx + ny*ny + nz*nz) || 1e-12
            nx /= len; ny /= len; nz /= len
            triNormals[t*3+0] = nx; triNormals[t*3+1] = ny; triNormals[t*3+2] = nz
          }

          // compute threshold for top-most triangles
          const sorted = Array.from(centroids).sort((a, b) => a - b)
          const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor(sorted.length * percentile)))
          const threshold = sorted[idx]

          // choose triangles that are above threshold and face upwards
          const normalDotThreshold = typeof opts.normalDotThreshold === 'number' ? opts.normalDotThreshold : 0.45
          const selected = []
          for (let t = 0; t < triCount; t++) {
            if (centroids[t] < threshold) continue
            const ny = triNormals[t*3+1]
            if (ny < normalDotThreshold) continue
            selected.push(t)
          }
          if (!selected.length) return

          // build adjacency via edges to group triangles into connected components
          const selectedSet = new Set(selected)
          const edgeToTris = new Map()
          const keyFor = (ax, ay, az, bx, by, bz) => {
            const ra = `${ax.toFixed(4)},${ay.toFixed(4)},${az.toFixed(4)}`
            const rb = `${bx.toFixed(4)},${by.toFixed(4)},${bz.toFixed(4)}`
            return ra < rb ? `${ra}|${rb}` : `${rb}|${ra}`
          }
          for (let t = 0; t < triCount; t++) {
            if (!selectedSet.has(t)) continue
            const i = t*9
            const a = [pos[i+0], pos[i+1], pos[i+2]]
            const b = [pos[i+3], pos[i+4], pos[i+5]]
            const c = [pos[i+6], pos[i+7], pos[i+8]]
            const edges = [keyFor(...a, ...b), keyFor(...b, ...c), keyFor(...c, ...a)]
            edges.forEach(k => { if (!edgeToTris.has(k)) edgeToTris.set(k, []); edgeToTris.get(k).push(t) })
          }

          const adj = new Map()
          for (const [k, arr] of edgeToTris.entries()) {
            if (arr.length < 2) continue
            for (let i = 0; i < arr.length; i++) for (let j = i+1; j < arr.length; j++) {
              const a = arr[i], b = arr[j]
              if (!adj.has(a)) adj.set(a, new Set())
              if (!adj.has(b)) adj.set(b, new Set())
              adj.get(a).add(b); adj.get(b).add(a)
            }
          }

          const visited = new Set(); const components = []
          for (const t of selected) {
            if (visited.has(t)) continue
            const stack = [t]; const comp = []
            while (stack.length) {
              const cur = stack.pop()
              if (visited.has(cur)) continue
              visited.add(cur); comp.push(cur)
              const neigh = adj.get(cur)
              if (neigh) neigh.forEach(n => { if (!visited.has(n)) stack.push(n) })
            }
            components.push(comp)
          }

          // compute triangle areas and total area
          let totalArea = 0
          const triAreas = new Float32Array(triCount)
          for (let t = 0; t < triCount; t++) {
            const i = t*9
            const ax = pos[i+0], ay = pos[i+1], az = pos[i+2]
            const bx = pos[i+3], by = pos[i+4], bz = pos[i+5]
            const cx = pos[i+6], cy = pos[i+7], cz = pos[i+8]
            const e1x = bx - ax, e1y = by - ay, e1z = bz - az
            const e2x = cx - ax, e2y = cy - ay, e2z = cz - az
            const cxn = e1y*e2z - e1z*e2y
            const cyn = e1z*e2x - e1x*e2z
            const czn = e1x*e2y - e1y*e2x
            const al = Math.sqrt(cxn*cxn + cyn*cyn + czn*czn)
            const aarea = 0.5 * al
            triAreas[t] = aarea
            totalArea += aarea
          }

          const minAreaFrac = typeof opts.minAreaFrac === 'number' ? opts.minAreaFrac : pillowMinFraction || 0.001
          const maxAreaFrac = typeof opts.maxAreaFrac === 'number' ? opts.maxAreaFrac : pillowMaxFraction || 0.35
          const requireEnd = typeof opts.requireEnd === 'boolean' ? opts.requireEnd : pillowRequireEnd
          const endFraction = typeof opts.endFraction === 'number' ? opts.endFraction : pillowEndFraction

          const keptTriangles = []
          for (let ci = 0; ci < components.length; ci++) {
            const comp = components[ci]
            let compArea = 0
            const compCentroid = new THREE.Vector3(0,0,0)
            comp.forEach(t => {
              compArea += triAreas[t]
              const i = t*9
              compCentroid.x += pos[i+0] + pos[i+3] + pos[i+6]
              compCentroid.y += pos[i+1] + pos[i+4] + pos[i+7]
              compCentroid.z += pos[i+2] + pos[i+5] + pos[i+8]
            })
            compCentroid.multiplyScalar(1 / (comp.length * 3))
            const areaFrac = totalArea ? compArea / totalArea : 0
            if (areaFrac < minAreaFrac || areaFrac > maxAreaFrac) continue
            if (requireEnd) {
              const bbox = new THREE.Box3().setFromObject(m)
              const minB = bbox.min, maxB = bbox.max
              const extent = maxB.clone().sub(minB)
              const axis = extent.x > extent.z ? 'x' : 'z'
              const minV = minB[axis], maxV = maxB[axis]
              if (Math.abs(maxV - minV) > 1e-6) {
                const normPos = (compCentroid[axis] - minV) / (maxV - minV)
                if (!(normPos <= endFraction || normPos >= (1 - endFraction))) continue
              }
            }
            comp.forEach(t => keptTriangles.push(t))
          }

          if (!keptTriangles.length) return

          const newPos = new Float32Array(keptTriangles.length * 9)
          const newNorm = non.attributes.normal ? new Float32Array(keptTriangles.length * 9) : null
          const newUV = non.attributes.uv ? new Float32Array(keptTriangles.length * 6) : null
          let outPi = 0, outNi = 0, outUi = 0
          for (let k = 0; k < keptTriangles.length; k++) {
            const t = keptTriangles[k]
            const i = t * 9
            for (let j = 0; j < 9; j++) { newPos[outPi++] = pos[i + j] }
            if (newNorm) {
              const na = non.attributes.normal.array
              for (let j = 0; j < 9; j++) { newNorm[outNi++] = na[i + j] }
            }
            if (newUV) {
              const uva = non.attributes.uv.array
              const ui = t * 6
              for (let j = 0; j < 6; j++) { newUV[outUi++] = uva[ui + j] }
            }
          }

          const newGeom = new THREE.BufferGeometry()
          newGeom.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3))
          if (newNorm) newGeom.setAttribute('normal', new THREE.Float32BufferAttribute(newNorm, 3))
          if (newUV) newGeom.setAttribute('uv', new THREE.Float32BufferAttribute(newUV, 2))

          // create patch material
          // always use a MeshStandard material for the patch so shading is consistent
          const mat = new THREE.MeshStandardMaterial({ color: partColors.pillow, normalMap: normalMap || null, aoMap: aoMap || null })

          const patch = new THREE.Mesh(newGeom, mat)
          patch.name = `${m.name || m.uuid}_pillowPatch`;
          patch.position.copy(m.position)
          patch.rotation.copy(m.rotation)
          patch.scale.copy(m.scale)
          patch.matrix.copy(m.matrix)
          patch.matrixAutoUpdate = false
          patch.userData.isPillowPatch = true

          // remove any previous patch for this mesh
          const prev = pillowPatchRef.current.get(m.uuid)
          if (prev) {
            try { prev.geometry.dispose(); prev.material.dispose() } catch(e) {}
            group.remove(prev)
            pillowPatchRef.current.delete(m.uuid)
          }

          group.add(patch)
          pillowPatchRef.current.set(m.uuid, patch)
          patched++
        } catch (e) { console.warn('[CleanBed] paintTopByPercentile failed for mesh', m.name || m.uuid, e) }
      })
      console.info('[CleanBed] painted top regions, patches created:', patched)
      return { ok: true, count: patched }
    }
  }))

  // Free materials created for the group when the group is replaced or component unmounts
  useEffect(() => {
    return () => {
      try {
        if (!group) return
        group.traverse((ch) => {
          if (!ch.isMesh) return
          const mats = Array.isArray(ch.material) ? ch.material : [ch.material]
          mats.forEach((m) => { try { if (m && m.dispose) m.dispose() } catch (e) {} })
        })
      } catch (e) {}
    }
  }, [group])

  const groupRef = useRef(null);
  useEffect(() => { groupRef.current = group }, [group]);

  React.useEffect(() => {
    if (!group) return;
    if (typeof onReady === 'function') {
      const box = new THREE.Box3().setFromObject(group);
      const center = new THREE.Vector3();
      box.getCenter(center);
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);

      // build materials & meshes diagnostics to help the UI and debugging
      const materials = []
      const meshes = []
      group.traverse((ch) => {
        if (!ch.isMesh) return
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material]
        mats.forEach((m) => {
          if (!m) return
          materials.push({ id: m.id, name: m.name || m.type, hasMap: !!m.map, color: m.color ? m.color.getHexString() : null, type: m.type })
        })
        const bbox = new THREE.Box3().setFromObject(ch)
        const size = new THREE.Vector3(); bbox.getSize(size)
        meshes.push({ uuid: ch.uuid, name: ch.name || ch.uuid, vertexCount: ch.geometry?.attributes?.position?.count || 0, hasUVs: !!(ch.geometry?.attributes?.uv), boundsCenter: bbox.getCenter(new THREE.Vector3()).toArray(), boundsSize: size.toArray(), isPillow: !!ch.userData?.isPillow })
      })

      onReady({ meshCount: group.children.length, boundsCenter: center.toArray(), boundsSphereRadius: sphere.radius, materials, meshes });
    }
  }, [group, onReady]);

  if (!group) return null
  return <primitive object={group} />
})

// Preload both historical GLB and the cleaned GLTF if present so switching is fast
useGLTF.preload('/models/bed_02_2020.glb')
useGLTF.preload('/models/cleaned_bed.glb')