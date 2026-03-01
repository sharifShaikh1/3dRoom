import React, { useMemo } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';

export default function SimpleBed() {
  const { scene } = useGLTF('/models/bed_02_2020.glb');
  const albedoMap = useTexture('/models/xfeced0qx_2K_Albedo.jpg', (texture) => {
    console.log('Albedo texture loaded successfully.');
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace; // Fixed: Use colorSpace instead of encoding
  });

  const bedGroup = useMemo(() => {
    const clonedScene = scene.clone();
    
    // --- Mesh Filtering Logic ---
    const meshInfos = [];
    clonedScene.traverse((child) => {
      if (child.isMesh) {
        meshInfos.push({
          mesh: child,
          vertexCount: child.geometry?.attributes?.position?.count || 0,
        });
      }
    });

    if (meshInfos.length === 0) return clonedScene;
    
    meshInfos.sort((a, b) => b.vertexCount - a.vertexCount);
    const mainBedMesh = meshInfos.length > 0 ? meshInfos[0].mesh : null;

    if (!mainBedMesh) return clonedScene;

    // --- Material Application Logic ---
    // Using MeshBasicMaterial to rule out lighting/normal issues.
    // If this appears textured, the issue is lighting.
    // If this is solid green, the issue is UVs or the texture object.
    const newMaterial = new THREE.MeshBasicMaterial({
      map: albedoMap || null,
      color: albedoMap ? 0xffffff : 0x00ff00, // White if texture is available, GREEN if not.
    });
    
    mainBedMesh.material = newMaterial;
    
    const group = new THREE.Group();
    group.add(mainBedMesh);
    return group;

  }, [scene, albedoMap]);

  return <primitive object={bedGroup} />;
}
