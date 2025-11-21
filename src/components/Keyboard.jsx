import React, { useEffect, useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
// Fixed imports: Added .js extension
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// We instantiate the example geometries/post-processing directly — do not call extend()
// (calling extend can cause JSX host resolution issues and nested-Canvas problems).

/**
 * Helper: Create Border Texture for the Switch Lights
 */
function createBorderTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 64, 64);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 60, 60);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Helper: Create Text Labels
 */
  

function createLabel(text, fontSize = 40, worldW = 0.75, worldH = 0.5) {
  // match the original keboard.html label style: moderate-resolution canvas
  // (256x128) with bold (900) font and plain black fill — no stroke/blur.
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const context = canvas.getContext('2d')

  // bold, high-contrast font — Rajdhani loaded in index.html
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#000'
  context.font = `900 ${fontSize}px Rajdhani, Verdana, sans-serif`
  // no shadow or stroke — original used plain black bold text for crispness
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  // vertical offset tweaks for punctuation-only labels
  let yOffset = canvas.height / 2
  if (text === ',' || text === '.') yOffset -= 20
  context.fillText(text, canvas.width / 2, yOffset)

  const texture = new THREE.CanvasTexture(canvas)
  // avoid mipmap blurring at a distance and favor anisotropic filtering
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 16
  texture.needsUpdate = true

  const labelMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false })
  const labelGeo = new THREE.PlaneGeometry(Math.max(0.1, worldW), Math.max(0.1, worldH))
  const mesh = new THREE.Mesh(labelGeo, labelMat)
  // plane faces upward (text lying on top of the key)
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = 2000
  return mesh
}

/**
 * The Main Keyboard Generation Logic
 * (Preserved exactly from the vanilla version for 1:1 match)
 */
function generateKeyboardGroup() {
  const group = new THREE.Group();
  const keys = [];
  const switches = [];

  // --- CONFIGURATION ---
  const u = 1.0;
  const keySize = 0.85;
  const gap = u - keySize;
  const keyHeight = 0.6;
  const switchHeight = 0.05;

  const borderTex = createBorderTexture();

  // Materials
  const keyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.1,
  });

  const switchMat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    emissive: 0xffffff,
    emissiveMap: borderTex,
    emissiveIntensity: 1.2, // Matches refined vanilla version
    roughness: 0.5,
  });

  const keyGeoBase = new RoundedBoxGeometry(keySize, keyHeight, keySize, 4, 0.05);
  const switchGeoBase = new THREE.BoxGeometry(u * 0.98, switchHeight, u * 0.98);

  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };

  function addKey(label, widthUnits, xPos, zPos) {
    const centerX = xPos + (widthUnits * u) / 2;
    const centerZ = zPos + u / 2;
    const visualWidth = widthUnits * u - gap;

    bounds.minX = Math.min(bounds.minX, centerX - visualWidth / 2);
    bounds.maxX = Math.max(bounds.maxX, centerX + visualWidth / 2);
    bounds.minZ = Math.min(bounds.minZ, centerZ - keySize / 2);
    bounds.maxZ = Math.max(bounds.maxZ, centerZ + keySize / 2);

    // 1. Backlight Strip
    const sw = new THREE.Mesh(switchGeoBase, switchMat.clone());
    if (widthUnits !== 1) sw.scale.set(widthUnits, 1, 1);
    sw.position.set(centerX, -0.02, centerZ);
    sw.userData = { initX: centerX, initZ: centerZ };
    group.add(sw);
    switches.push(sw);

    // 2. Keycap
    const k = new THREE.Mesh(keyGeoBase, keyMat);
    if (widthUnits !== 1) k.scale.set(visualWidth / keySize, 1, 1);
    k.position.set(centerX, keyHeight / 2, centerZ);
    k.castShadow = true;
    k.receiveShadow = true;
    group.add(k);
    keys.push(k);

    // 3. Label
      if (label) {
        // compute a clean font size and plane size based on computed visualWidth
        // (use the visualWidth local variable; using k.visualWidth was undefined)
        const w = Math.min(0.9, Math.max(0.1, visualWidth))
        const h = 0.35
        // fonts tuned to match the original keyboard HTML rendering
        // keep the canvas font size moderate (we use 256x128 canvas) and
        // scale the plane in world units so legends remain legible.
        // choose base font size by character count
        let font = label.length >= 3 ? 36 : label.length === 2 ? 52 : 72
        // scale up font & plane for wide keys (e.g. Shift, Enter, Back)
        const wideScale = Math.max(1, visualWidth / 1.0)
        const scaledFont = Math.round(font * Math.min(1.6, wideScale))
        const planeH = label.length === 1 ? 0.5 : Math.min(0.9, 0.35 * wideScale)
        const planeW = Math.max(0.35, w * 0.95)
        const l = createLabel(label, scaledFont, planeW, planeH)
        l.position.copy(k.position)
        l.position.y += keyHeight / 2 + 0.06
        group.add(l)
      }
  }

  // --- LAYOUT DEFINITION ---
  let rz = 0; let rx = 0;
  // F-Row
  addKey("Esc", 1, rx, rz); rx += 2;
  ["F1","F2","F3","F4"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; }); rx += 0.5;
  ["F5","F6","F7","F8"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; }); rx += 0.5;
  ["F9","F10","F11","F12"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });

  // Numbers
  rz += 1.5; rx = 0;
  ["`","1","2","3","4","5","6","7","8","9","0","-","="].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });
  addKey("Back", 2, rx, rz);

  // Tab Row
  rz += 1; rx = 0;
  addKey("Tab", 1.5, rx, rz); rx += 1.5;
  ["Q","W","E","R","T","Y","U","I","O","P","[","]"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });
  addKey("\\", 1.5, rx, rz);

  // Caps Row
  rz += 1; rx = 0;
  addKey("Caps", 1.75, rx, rz); rx += 1.75;
  ["A","S","D","F","G","H","J","K","L",";","'"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });
  addKey("Enter", 2.25, rx, rz);

  // Shift Row
  rz += 1; rx = 0;
  addKey("Shift", 2.25, rx, rz); rx += 2.25;
  ["Z","X","C","V","B","N","M",",",".","/"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });
  addKey("Shift", 2.75, rx, rz);

  // Bottom Row
  rz += 1; rx = 0;
  addKey("Ctrl", 1.25, rx, rz); rx += 1.25;
  addKey("Win", 1.25, rx, rz); rx += 1.25;
  addKey("Alt", 1.25, rx, rz); rx += 1.25;
  addKey("", 6.25, rx, rz); rx += 6.25;
  addKey("Alt", 1.25, rx, rz); rx += 1.25;
  addKey("Fn", 1.25, rx, rz); rx += 1.25;
  addKey("Menu", 1.25, rx, rz); rx += 1.25;
  addKey("Ctrl", 1.25, rx, rz);

  const mainBlockWidth = 15;
  
  // Navigation Block
  const navOffset = mainBlockWidth + 0.5;
  rx = navOffset; rz = 0;
  ["PrtSc", "ScrLk", "Pause"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });

  rz = 1.5;
  rx = navOffset; ["Ins", "Home", "PgUp"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });
  rx = navOffset; ["Del", "End", "PgDn"].forEach(t => { addKey(t, 1, rx, rz+1); rx += 1; });

  rz = 5.5;
  addKey("↑", 1, navOffset + 1, rz - 1);
  addKey("←", 1, navOffset, rz);
  addKey("↓", 1, navOffset + 1, rz);
  addKey("→", 1, navOffset + 2, rz);

  // Numpad Block
  const numOffset = navOffset + 3 + 0.5;
  rz = 1.5;
  rx = numOffset; ["Num", "/", "*", "-"].forEach(t => { addKey(t, 1, rx, rz); rx += 1; });
  rx = numOffset; ["7","8","9"].forEach(t => { addKey(t, 1, rx, rz+1); rx += 1; });
  
  // Tall + Key
  let plusX = numOffset + 3; let plusZ = rz + 1;
  const kPlus = new THREE.Mesh(new RoundedBoxGeometry(keySize, keyHeight, 2*u - gap, 4, 0.05), keyMat);
  kPlus.position.set(plusX + u/2, keyHeight/2, plusZ + u);
  kPlus.castShadow = true; kPlus.receiveShadow = true; group.add(kPlus); keys.push(kPlus);
  const swPlus = new THREE.Mesh(new THREE.BoxGeometry(u*0.99, switchHeight, u*2 - 0.02), switchMat.clone());
  swPlus.position.set(plusX + u/2, -0.02, plusZ + u);
  swPlus.userData = { initX: plusX, initZ: plusZ }; group.add(swPlus); switches.push(swPlus);
  // use original style small label for the tall '+' key
  group.add(createLabel('+')).position.copy(kPlus.position).add(new THREE.Vector3(0, keyHeight/2+0.01, 0));
  bounds.maxX = Math.max(bounds.maxX, plusX + u);

  rx = numOffset; ["4","5","6"].forEach(t => { addKey(t, 1, rx, rz+2); rx += 1; });
  rx = numOffset; ["1","2","3"].forEach(t => { addKey(t, 1, rx, rz+3); rx += 1; });

  // Tall Enter Key
  let entX = numOffset + 3; let entZ = rz + 3;
  const kEnt = new THREE.Mesh(new RoundedBoxGeometry(keySize, keyHeight, 2*u - gap, 4, 0.05), keyMat);
  kEnt.position.set(entX + u/2, keyHeight/2, entZ + u); 
  kEnt.castShadow = true; kEnt.receiveShadow = true; group.add(kEnt); keys.push(kEnt);
  const swEnt = new THREE.Mesh(new THREE.BoxGeometry(u*0.99, switchHeight, u*2 - 0.02), switchMat.clone());
  swEnt.position.set(entX + u/2, -0.02, entZ + u);
  swEnt.userData = { initX: entX, initZ: entZ }; group.add(swEnt); switches.push(swEnt);
  // keep Enter label consistent with original (smaller text)
  group.add(createLabel('Ent', 25)).position.copy(kEnt.position).add(new THREE.Vector3(0, keyHeight/2+0.01, 0));

  rx = numOffset; addKey("0", 2, rx, rz+4); rx += 2; addKey(".", 1, rx, rz+4);

  // --- CHASSIS CONSTRUCTION (Fixed Gap Version) ---
  const margin = 0.3;
  const wallThickness = 0.4;
  
  const innerWidth = (bounds.maxX - bounds.minX) + margin * 2;
  const innerDepth = (bounds.maxZ - bounds.minZ) + margin * 2;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0xeeeeee, roughness: 0.6, metalness: 0.2
  });

  // 1. Floor Plate (Expanded)
  const floorGeo = new RoundedBoxGeometry(innerWidth + wallThickness*2, 0.5, innerDepth + wallThickness*2, 4, 0.1);
  const floor = new THREE.Mesh(floorGeo, chassisMat);
  floor.position.set(centerX, -0.26, centerZ);
  group.add(floor);

  // 2. Bezel Walls
  const bezelHeight = keyHeight * 0.7;
  const bezelY = bezelHeight / 2 - 0.1;
  
  const topWall = new THREE.Mesh(new RoundedBoxGeometry(innerWidth + wallThickness*2, bezelHeight, wallThickness, 2, 0.1), chassisMat);
  topWall.position.set(centerX, bezelY, bounds.minZ - margin - wallThickness/2);
  group.add(topWall);

  const botWall = new THREE.Mesh(new RoundedBoxGeometry(innerWidth + wallThickness*2, bezelHeight, wallThickness, 2, 0.1), chassisMat);
  botWall.position.set(centerX, bezelY, bounds.maxZ + margin + wallThickness/2);
  group.add(botWall);

  const leftWall = new THREE.Mesh(new RoundedBoxGeometry(wallThickness, bezelHeight, innerDepth + wallThickness * 2, 2, 0.1), chassisMat);
  leftWall.position.set(bounds.minX - margin - wallThickness/2, bezelY, centerZ);
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new RoundedBoxGeometry(wallThickness, bezelHeight, innerDepth + wallThickness * 2, 2, 0.1), chassisMat);
  rightWall.position.set(bounds.maxX + margin + wallThickness/2, bezelY, centerZ);
  group.add(rightWall);

  // Center the group
  group.position.set(-centerX, 0, -centerZ);
  
  // Attach switches to userData so we can animate them
  group.userData = { switches };
  
  return group;
}

/**
 * COMPONENT: Effects
 * Manually manages EffectComposer to match the vanilla look perfectly
 */
const Effects = () => {
  const { gl, scene, camera, size } = useThree();
  const composer = useRef();

  useEffect(() => {
    const renderScene = new RenderPass(scene, camera);
    // Exact bloom parameters from the vanilla code:
    // Strength: 0.4, Radius: 0.5, Threshold: 0.1
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      0.4,
      0.5,
      0.1
    );

    const comp = new EffectComposer(gl);
    comp.addPass(renderScene);
    comp.addPass(bloomPass);
    composer.current = comp;

    return () => {
      comp.dispose();
    };
  }, [gl, scene, camera, size]);

  // Take over the render loop
  useFrame(() => {
    if (composer.current) {
      composer.current.render();
    }
  }, 1); // Priority 1 ensures this runs over default render

  return null;
};

/**
 * COMPONENT: Keyboard
 * The actual object component that can be placed in a scene
 */
const Keyboard = React.forwardRef((props, ref) => {
  // Generate the keyboard once and memorize it
  const keyboardGroup = useMemo(() => generateKeyboardGroup(), []);
  
  // Animation Logic (RGB Wave)
  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    if (keyboardGroup.userData.switches) {
      keyboardGroup.userData.switches.forEach((sw) => {
        const hue = ((sw.userData.initX * 0.06) + (sw.userData.initZ * 0.04) - time * 0.4) % 1;
        sw.material.emissive.setHSL(hue, 1.0, 0.5);
      });
    }
  });

  return <primitive ref={ref} object={keyboardGroup} {...props} />;
});

/**
 * MAIN APP COMPONENT
 */
// Export the primitive `Keyboard` so it can be used inside a parent <Canvas/>.
// Having a nested <Canvas/> here was causing the R3F runtime error.
export default Keyboard;