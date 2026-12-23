import React, { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { disposeObject3D } from '../../lib/glbValidator';

interface ExternalGLBProps {
  url: string;
  colorHex?: string;
  wireframe?: boolean;
  scale?: number;
}

/**
 * STRICT REAL-ASSET GLB LOADER SLOT.
 * Zero cartoonish procedural geometry, boxes, cylinders, or mannequin primitives.
 * Loads verified photorealistic rigged human models (CC4 / Renderpeople / Humano3D)
 * and CLO3D / Marvelous Designer skinned garment GLB files using SkeletonUtils
 * and properly disposes cloned GPU resources on unmount.
 */
export function GarmentModelSlot({ url, colorHex, wireframe = false, scale = 1 }: ExternalGLBProps) {
  const { scene } = useGLTF(url);

  const cloned = useMemo(() => {
    const copy = cloneSkinned(scene);
    copy.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = materials.map((m) => {
          if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
            const mat = m.clone();
            if (colorHex) mat.color.set(colorHex);
            mat.wireframe = wireframe;
            mat.needsUpdate = true;
            return mat;
          }
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      }
    });
    return copy;
  }, [scene, colorHex, wireframe]);

  useEffect(() => {
    return () => {
      disposeObject3D(cloned);
    };
  }, [cloned]);

  return <primitive object={cloned} scale={scale} />;
}
