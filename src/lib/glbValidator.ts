import * as THREE from 'three';

export const MAX_3D_ASSET_BYTES = 50 * 1024 * 1024; // 50 MB
export const ALLOWED_3D_EXTENSIONS = ['.glb', '.gltf'] as const;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  format?: 'glb' | 'gltf';
  sizeBytes: number;
}

export interface Object3DInspection {
  meshCount: number;
  skinnedMeshCount: number;
  triangleCount: number;
  materialCount: number;
  textureCount: number;
  boneCount: number;
  boneNames: string[];
  animationNames: string[];
  dimensionsMeters: { width: number; height: number; depth: number };
  bindingType: 'skinned' | 'static' | 'empty';
}

export type SkeletonCompatibilityLevel = 'compatible' | 'partial' | 'incompatible' | 'static';

export interface SkeletonCompatibilityResult {
  level: SkeletonCompatibilityLevel;
  matchedBones: number;
  totalGarmentBones: number;
  matchPercent: number;
  message: string;
}

/**
 * Validates a user-selected 3D file BEFORE uploading or mounting.
 * Checks extension, size limit, and binary GLB magic bytes ("glTF" / 0x46546C67, v2)
 * or JSON validity for .gltf files.
 */
export async function validate3DModelFile(file: File): Promise<FileValidationResult> {
  const lower = file.name.toLowerCase();
  const isGlb = lower.endsWith('.glb');
  const isGltf = lower.endsWith('.gltf');

  if (!isGlb && !isGltf) {
    return {
      valid: false,
      sizeBytes: file.size,
      error: 'Unsupported format. Please provide a valid .glb or .gltf file.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, sizeBytes: 0, error: 'The selected file is empty.' };
  }

  if (file.size > MAX_3D_ASSET_BYTES) {
    return {
      valid: false,
      sizeBytes: file.size,
      error: `File exceeds the 50 MB limit (${(file.size / 1024 / 1024).toFixed(1)} MB). Optimize textures or enable Draco compression.`,
    };
  }

  try {
    if (isGlb) {
      if (file.size < 12) {
        return { valid: false, sizeBytes: file.size, error: 'Invalid GLB file (header truncated).' };
      }
      const header = await file.slice(0, 12).arrayBuffer();
      const view = new DataView(header);
      const magic = view.getUint32(0, true);
      const version = view.getUint32(4, true);
      // ASCII "glTF" little-endian = 0x46546C67
      if (magic !== 0x46546c67) {
        return {
          valid: false,
          sizeBytes: file.size,
          error: 'Invalid GLB signature. This file is not a genuine binary glTF (.glb) asset.',
        };
      }
      if (version !== 2) {
        return {
          valid: false,
          sizeBytes: file.size,
          error: `Unsupported glTF binary version ${version}. Export as glTF 2.0 (.glb).`,
        };
      }
      return { valid: true, format: 'glb', sizeBytes: file.size };
    }

    // Basic JSON schema validation for .gltf
    const text = await file.text();
    const parsed = JSON.parse(text) as { asset?: { version?: string }; meshes?: unknown[] };
    if (!parsed.asset?.version) {
      return {
        valid: false,
        sizeBytes: file.size,
        error: 'Invalid .gltf JSON: missing required "asset.version" metadata.',
      };
    }
    if (!Array.isArray(parsed.meshes) || parsed.meshes.length === 0) {
      return {
        valid: false,
        sizeBytes: file.size,
        error: 'The .gltf file contains no mesh geometry.',
      };
    }
    return { valid: true, format: 'gltf', sizeBytes: file.size };
  } catch {
    return {
      valid: false,
      sizeBytes: file.size,
      error: 'Could not read or parse the 3D file. Verify the export is not corrupted.',
    };
  }
}

/**
 * Normalizes common humanoid bone prefixes so CC4, Mixamo, Blender, and CLO3D rigs can match cleanly.
 */
export function normalizeBoneName(name: string): string {
  return name
    .replace(/^(mixamorig:?|CC_Base_|Armature\||rp_|def_|bip01_|bone_)/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

/**
 * Extracts real technical inspection telemetry from any loaded Three.js Object3D.
 */
export function inspectObject3D(
  root: THREE.Object3D,
  animations: THREE.AnimationClip[] = []
): Object3DInspection {
  let meshCount = 0;
  let skinnedMeshCount = 0;
  let triangleCount = 0;
  const materialSet = new Set<THREE.Material>();
  const textureSet = new Set<THREE.Texture>();
  const boneNameSet = new Set<string>();

  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      boneNameSet.add(obj.name);
    }

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      meshCount++;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        skinnedMeshCount++;
        const sk = (mesh as THREE.SkinnedMesh).skeleton;
        if (sk?.bones) {
          sk.bones.forEach((b) => b.name && boneNameSet.add(b.name));
        }
      }

      const geo = mesh.geometry;
      if (geo) {
        if (geo.index) triangleCount += Math.round(geo.index.count / 3);
        else if (geo.attributes.position) triangleCount += Math.round(geo.attributes.position.count / 3);
      }

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        materialSet.add(m);
        const std = m as THREE.MeshStandardMaterial;
        [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap, std.emissiveMap].forEach(
          (t) => t && textureSet.add(t)
        );
      });
    }
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());

  const boneNames = Array.from(boneNameSet);
  const bindingType: Object3DInspection['bindingType'] =
    meshCount === 0 ? 'empty' : skinnedMeshCount > 0 && boneNames.length > 0 ? 'skinned' : 'static';

  return {
    meshCount,
    skinnedMeshCount,
    triangleCount,
    materialCount: materialSet.size,
    textureCount: textureSet.size,
    boneCount: boneNames.length,
    boneNames,
    animationNames: animations.map((a) => a.name || 'Unnamed Clip'),
    dimensionsMeters: {
      width: Number(size.x.toFixed(2)),
      height: Number(size.y.toFixed(2)),
      depth: Number(size.z.toFixed(2)),
    },
    bindingType,
  };
}

/**
 * Verifies whether a garment's skeleton matches the active human model skeleton.
 * Never claims realistic body deformation when bone hierarchies are missing or incompatible.
 */
export function checkSkeletonCompatibility(
  humanBones: string[],
  garmentInspection: Object3DInspection
): SkeletonCompatibilityResult {
  if (garmentInspection.bindingType !== 'skinned') {
    return {
      level: 'static',
      matchedBones: 0,
      totalGarmentBones: 0,
      matchPercent: 0,
      message: 'Static mesh — rigid placement only (no skeletal body-following deformation).',
    };
  }

  if (humanBones.length === 0) {
    return {
      level: 'incompatible',
      matchedBones: 0,
      totalGarmentBones: garmentInspection.boneCount,
      matchPercent: 0,
      message: 'Human model has no skeleton; skinned garment cannot bind to human bones.',
    };
  }

  const humanNormalized = new Set(humanBones.map(normalizeBoneName));
  const garmentNormalized = garmentInspection.boneNames.map(normalizeBoneName);
  const matched = garmentNormalized.filter((n) => humanNormalized.has(n)).length;
  const percent = garmentNormalized.length > 0 ? Math.round((matched / garmentNormalized.length) * 100) : 0;

  if (percent >= 70) {
    return {
      level: 'compatible',
      matchedBones: matched,
      totalGarmentBones: garmentNormalized.length,
      matchPercent: percent,
      message: `Skeleton compatible (${matched}/${garmentNormalized.length} bones matched, ${percent}%).`,
    };
  }

  if (percent >= 25) {
    return {
      level: 'partial',
      matchedBones: matched,
      totalGarmentBones: garmentNormalized.length,
      matchPercent: percent,
      message: `Partial bone match (${matched}/${garmentNormalized.length}, ${percent}%). Verify weights in Blender/CLO3D.`,
    };
  }

  return {
    level: 'incompatible',
    matchedBones: matched,
    totalGarmentBones: garmentNormalized.length,
    matchPercent: percent,
    message: `Incompatible rig (${matched}/${garmentNormalized.length} bones matched). Re-export garment rigged to match this human skeleton.`,
  };
}

/**
 * Rebinds a cloned SkinnedMesh garment's skeleton to matching bones on the human rig.
 * Only replaces bone references when a matching bone exists on the target human hierarchy.
 */
export function rebindSkinnedGarment(
  garmentRoot: THREE.Object3D,
  humanRoot: THREE.Object3D
): number {
  const humanBoneMap = new Map<string, THREE.Bone>();
  humanRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      humanBoneMap.set(normalizeBoneName(obj.name), obj as THREE.Bone);
    }
  });

  let reboundCount = 0;
  garmentRoot.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const skinned = obj as THREE.SkinnedMesh;
      const oldSkeleton = skinned.skeleton;
      if (!oldSkeleton) return;

      const mappedBones = oldSkeleton.bones.map((bone) => {
        const match = humanBoneMap.get(normalizeBoneName(bone.name));
        if (match) {
          reboundCount++;
          return match;
        }
        return bone;
      });

      const newSkeleton = new THREE.Skeleton(mappedBones, oldSkeleton.boneInverses);
      skinned.bind(newSkeleton, skinned.bindMatrix);
    }
  });

  return reboundCount;
}

/**
 * Releases GPU memory for cloned geometries, materials, and texture maps.
 */
export function disposeObject3D(root: THREE.Object3D | null): void {
  if (!root) return;
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();
  const disposedGeometries = new Set<THREE.BufferGeometry>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeometries.has(mesh.geometry)) {
      disposedGeometries.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const mat of mats) {
      if (disposedMaterials.has(mat)) continue;
      disposedMaterials.add(mat);
      const std = mat as THREE.MeshStandardMaterial;
      [
        std.map,
        std.normalMap,
        std.roughnessMap,
        std.metalnessMap,
        std.aoMap,
        std.emissiveMap,
        std.alphaMap,
      ].forEach((tex) => {
        if (tex && !disposedTextures.has(tex)) {
          disposedTextures.add(tex);
          tex.dispose();
        }
      });
      mat.dispose();
    }
  });
}
