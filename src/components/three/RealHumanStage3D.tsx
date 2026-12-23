import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  useAnimations,
  useGLTF,
} from '@react-three/drei';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileUp,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from 'lucide-react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useWebGLSupport } from '../../hooks/useWebGLSupport';
import {
  checkSkeletonCompatibility,
  disposeObject3D,
  inspectObject3D,
  type Object3DInspection,
  rebindSkinnedGarment,
  type SkeletonCompatibilityResult,
} from '../../lib/glbValidator';
import { isValidGlbUrl } from '../../services/studioService';
import type { GarmentLayerSlot, HumanModelAsset } from '../../types';

export type CameraViewPreset =
  | 'front'
  | 'three-quarter'
  | 'left'
  | 'right'
  | 'side'
  | 'back'
  | 'closeup';
export type StudioLightingMode = 'daylight' | 'editorial' | 'noir';

export interface ActiveGarmentLayer {
  slot: GarmentLayerSlot;
  productId: string;
  name: string;
  modelGlbUrl: string | null;
  colorHex?: string;
}

export interface GarmentTelemetry {
  productId: string;
  name: string;
  inspection: Object3DInspection;
  compatibility: SkeletonCompatibilityResult;
}

export type CanvasCapturePhase =
  | 'initializing'
  | 'loading-model'
  | 'rendering-frame'
  | 'ready'
  | 'error'
  | 'unavailable';

export interface CanvasReadinessState {
  phase: CanvasCapturePhase;
  modelId: string;
  modelName: string;
  message: string;
  frameCount: number;
}

export interface CanvasSnapshotResult {
  dataUrl: string | null;
  width?: number;
  height?: number;
  mimeType?: 'image/jpeg';
  reason?: string;
}

export type CanvasSnapshotFn = () => Promise<CanvasSnapshotResult>;

interface StageBridgeHandle {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
}

interface RealHumanStage3DProps {
  model: HumanModelAsset;
  localModelGlbUrl?: string | null;
  activeLayers: ActiveGarmentLayer[];
  cameraPreset: CameraViewPreset;
  lightingMode: StudioLightingMode;
  autoRotate: boolean;
  /** True when the 3D Studio tab is hidden (keeps WebGL canvas alive & ready for capture). */
  paused?: boolean;
  onToggleAutoRotate: () => void;
  onChangeCameraPreset: (preset: CameraViewPreset) => void;
  onChangeLighting: () => void;
  onUploadLocalGlb?: (file: File, target: 'model' | 'garment') => void;
  onRegisterSnapshot?: (captureFn: CanvasSnapshotFn | null) => void;
  onCanvasStatusChange?: (status: CanvasReadinessState) => void;
}

const CAMERA_TARGETS: Record<CameraViewPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [0, 1.06, 3.65], target: [0, 0.92, 0] },
  'three-quarter': { pos: [2.15, 1.12, 2.95], target: [0, 0.92, 0] },
  right: { pos: [3.6, 1.06, 0.05], target: [0, 0.92, 0] },
  left: { pos: [-3.6, 1.06, 0.05], target: [0, 0.92, 0] },
  side: { pos: [3.6, 1.06, 0.05], target: [0, 0.92, 0] },
  back: { pos: [0, 1.06, -3.65], target: [0, 0.92, 0] },
  closeup: { pos: [0.32, 1.4, 1.55], target: [0, 1.3, 0] },
};

const LIGHTING_PRESETS: Record<
  StudioLightingMode,
  { bg: string; floor: string; ambient: number; key: number; keyColor: string; fill: number; rim: number; dark: boolean; label: string }
> = {
  daylight: { bg: '#F3EFE9', floor: '#EAE4DB', ambient: 0.55, key: 1.65, keyColor: '#fffdf8', fill: 0.65, rim: 0.8, dark: false, label: 'Studio Daylight' },
  editorial: { bg: '#E8DED1', floor: '#DDD1C2', ambient: 0.42, key: 1.9, keyColor: '#ffecd1', fill: 0.55, rim: 0.72, dark: false, label: 'Warm Editorial' },
  noir: { bg: '#141312', floor: '#1C1B19', ambient: 0.24, key: 1.85, keyColor: '#fff4e4', fill: 0.35, rim: 1.15, dark: true, label: 'Editorial Noir' },
};

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}

function enhanceMaterialTextures(material: THREE.Material, maxAnisotropy: number) {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  const maps = [
    material.map,
    material.normalMap,
    material.roughnessMap,
    material.metalnessMap,
    material.aoMap,
  ];
  maps.forEach((tex) => {
    if (!tex) return;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
  });
  // Preserve authored roughnessMap; only prevent plastic glare on untextured materials
  if (material.roughness < 0.45 && !material.roughnessMap) material.roughness = 0.65;
  if (material.envMapIntensity > 1) material.envMapIntensity = 0.75;
  material.needsUpdate = true;
}

class GLBErrorBoundary extends React.Component<
  { children: React.ReactNode; onError: (msg: string) => void; resetKey: string },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    this.props.onError(err.message || 'Failed to parse or load the .glb asset.');
  }
  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function CameraRig({
  preset,
  controlsRef,
  snapImmediately = false,
  cancelAnimRef,
}: {
  preset: CameraViewPreset;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  snapImmediately?: boolean;
  cancelAnimRef: React.MutableRefObject<boolean>;
}) {
  const { camera } = useThree();
  const desiredOffset = useRef(new THREE.Vector3());
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_TARGETS[preset].target));
  const currentOffset = useRef(new THREE.Vector3());
  const currentSph = useRef(new THREE.Spherical());
  const desiredSph = useRef(new THREE.Spherical());
  const animating = useRef(true);

  useEffect(() => {
    const t = CAMERA_TARGETS[preset].target;
    const p = CAMERA_TARGETS[preset].pos;
    desiredTarget.current.set(t[0], t[1], t[2]);
    desiredOffset.current.set(p[0] - t[0], p[1] - t[1], p[2] - t[2]);
    cancelAnimRef.current = false;

    if (snapImmediately && controlsRef.current) {
      camera.position.set(p[0], p[1], p[2]);
      controlsRef.current.target.copy(desiredTarget.current);
      controlsRef.current.update();
      animating.current = false;
    } else {
      animating.current = true;
    }
  }, [preset, snapImmediately, camera, controlsRef, cancelAnimRef]);

  useFrame(() => {
    if (!animating.current || cancelAnimRef.current || !controlsRef.current) {
      if (cancelAnimRef.current) animating.current = false;
      return;
    }

    if (snapImmediately) {
      camera.position.copy(desiredTarget.current).add(desiredOffset.current);
      controlsRef.current.target.copy(desiredTarget.current);
      controlsRef.current.update();
      animating.current = false;
      return;
    }

    // Orbit in SPHERICAL coordinates so Front -> Back smoothly circles around the model
    // instead of clipping straight through the torso!
    const tgt = controlsRef.current.target;
    tgt.lerp(desiredTarget.current, 0.12);
    currentOffset.current.copy(camera.position).sub(tgt);
    currentSph.current.setFromVector3(currentOffset.current);
    desiredSph.current.setFromVector3(desiredOffset.current);

    let dTheta = desiredSph.current.theta - currentSph.current.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;

    currentSph.current.radius = THREE.MathUtils.lerp(
      currentSph.current.radius,
      desiredSph.current.radius,
      0.12
    );
    currentSph.current.phi = THREE.MathUtils.lerp(
      currentSph.current.phi,
      desiredSph.current.phi,
      0.12
    );
    currentSph.current.theta += dTheta * 0.12;

    currentOffset.current.setFromSpherical(currentSph.current);
    camera.position.copy(tgt).add(currentOffset.current);
    controlsRef.current.update();

    if (
      Math.abs(dTheta) < 0.01 &&
      Math.abs(currentSph.current.radius - desiredSph.current.radius) < 0.02 &&
      tgt.distanceTo(desiredTarget.current) < 0.01
    ) {
      animating.current = false;
    }
  });

  return null;
}

/**
 * Exposes live R3F renderer/scene/camera refs and notifies parent after valid frames
 * have rendered for the currently loaded human model.
 */
function StageCaptureBridge({
  modelKey,
  isModelLoaded,
  bridgeRef,
  onFramesReady,
}: {
  modelKey: string;
  isModelLoaded: boolean;
  bridgeRef: React.MutableRefObject<StageBridgeHandle | null>;
  onFramesReady: (key: string, frames: number) => void;
}) {
  const { gl, scene, camera } = useThree();
  const frameCountRef = useRef(0);
  const reportedRef = useRef('');

  useEffect(() => {
    bridgeRef.current = { gl, scene, camera };
    return () => {
      bridgeRef.current = null;
    };
  }, [gl, scene, camera, bridgeRef]);

  useEffect(() => {
    frameCountRef.current = 0;
    reportedRef.current = '';
  }, [modelKey, isModelLoaded]);

  useFrame(() => {
    if (!isModelLoaded) return;
    if (frameCountRef.current < 3) {
      frameCountRef.current += 1;
      if (frameCountRef.current >= 2 && reportedRef.current !== modelKey) {
        reportedRef.current = modelKey;
        onFramesReady(modelKey, frameCountRef.current);
      }
    }
  });

  return null;
}

function SkinnedGarmentLayer({
  layer,
  referenceHuman,
  humanBoneNames,
  onInspected,
}: {
  layer: ActiveGarmentLayer;
  referenceHuman: THREE.Object3D;
  humanBoneNames: string[];
  onInspected: (telemetry: GarmentTelemetry) => void;
}) {
  const { scene, animations } = useGLTF(layer.modelGlbUrl!);
  const { gl } = useThree();
  const maxAniso = gl.capabilities.getMaxAnisotropy();

  const { garmentObj, compatibility, inspection } = useMemo(() => {
    const copy = cloneSkinned(scene);
    const info = inspectObject3D(copy, animations);
    const compat = checkSkeletonCompatibility(humanBoneNames, info);

    // Match reference human scale & standing origin
    const humanScale = referenceHuman.scale.x || 1;
    copy.scale.setScalar(humanScale);
    copy.position.copy(referenceHuman.position);

    copy.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            const mat = m.clone();
            if (layer.colorHex) mat.color.set(layer.colorHex);
            enhanceMaterialTextures(mat, maxAniso);
            return mat;
          }
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      }
    });

    // Only bind skeleton when compatibility is verified (>= 70% or partial bone match)
    if (compat.level === 'compatible' || compat.level === 'partial') {
      rebindSkinnedGarment(copy, referenceHuman);
    }

    return { garmentObj: copy, compatibility: compat, inspection: info };
  }, [scene, animations, layer.colorHex, referenceHuman, humanBoneNames, maxAniso]);

  useEffect(() => {
    onInspected({ productId: layer.productId, name: layer.name, inspection, compatibility });
  }, [layer.productId, layer.name, inspection, compatibility, onInspected]);

  useEffect(() => {
    return () => {
      disposeObject3D(garmentObj);
    };
  }, [garmentObj]);

  // Only block a skinned garment if the HUMAN has a skeleton that genuinely mismatches.
  // When the human is a static PBR mesh, allow rigid placement and disclose honestly.
  if (compatibility.level === 'incompatible' && humanBoneNames.length > 0) {
    return null;
  }

  return <primitive object={garmentObj} />;
}

function DressedHumanScene({
  humanUrl,
  targetHeightMeters,
  garmentLayers,
  playAnimation,
  selectedClipName,
  onHumanInspected,
  onGarmentInspected,
}: {
  humanUrl: string;
  targetHeightMeters: number;
  garmentLayers: ActiveGarmentLayer[];
  playAnimation: boolean;
  selectedClipName: string;
  onHumanInspected: (inspection: Object3DInspection) => void;
  onGarmentInspected: (telemetry: GarmentTelemetry) => void;
}) {
  const { scene: humanScene, animations } = useGLTF(humanUrl);
  const { gl } = useThree();
  const maxAniso = gl.capabilities.getMaxAnisotropy();

  const { normalizedHuman, inspection } = useMemo(() => {
    const copy = cloneSkinned(humanScene);
    const box = new THREE.Box3().setFromObject(copy);
    const size = box.isEmpty() ? new THREE.Vector3(0, targetHeightMeters, 0) : box.getSize(new THREE.Vector3());
    const scaleFactor = size.y > 0.001 ? targetHeightMeters / size.y : 1;
    copy.scale.setScalar(scaleFactor);
    const scaledBox = new THREE.Box3().setFromObject(copy);
    // Center horizontally at X/Z=0 and stand flush at Y=0
    if (!scaledBox.isEmpty()) {
      const center = scaledBox.getCenter(new THREE.Vector3());
      copy.position.x -= center.x;
      copy.position.z -= center.z;
      copy.position.y -= scaledBox.min.y;
    }

    // Apply anisotropic texture filtering & skin-friendly PBR tuning
    copy.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => enhanceMaterialTextures(m, maxAniso));
      }
    });

    return {
      normalizedHuman: copy,
      inspection: inspectObject3D(copy, animations),
    };
  }, [humanScene, animations, targetHeightMeters, maxAniso]);

  const { actions } = useAnimations(animations, normalizedHuman);

  useEffect(() => {
    onHumanInspected(inspection);
  }, [inspection, onHumanInspected]);

  useEffect(() => {
    return () => {
      disposeObject3D(normalizedHuman);
    };
  }, [normalizedHuman]);

  useEffect(() => {
    Object.values(actions).forEach((a) => a?.stop());
    if (playAnimation && selectedClipName && actions[selectedClipName]) {
      actions[selectedClipName]?.reset().fadeIn(0.25).play();
    }
    return () => {
      Object.values(actions).forEach((a) => a?.stop());
    };
  }, [actions, playAnimation, selectedClipName]);

  return (
    <group>
      <primitive object={normalizedHuman} />
      {garmentLayers
        .filter((l) => isValidGlbUrl(l.modelGlbUrl))
        .map((layer) => (
          <SkinnedGarmentLayer
            key={`${layer.slot}-${layer.productId}-${layer.modelGlbUrl}`}
            layer={layer}
            referenceHuman={normalizedHuman}
            humanBoneNames={inspection.boneNames}
            onInspected={onGarmentInspected}
          />
        ))}
    </group>
  );
}

export function RealHumanStage3D({
  model,
  localModelGlbUrl,
  activeLayers,
  cameraPreset,
  lightingMode,
  autoRotate,
  paused = false,
  onToggleAutoRotate,
  onChangeCameraPreset,
  onChangeLighting,
  onUploadLocalGlb,
  onRegisterSnapshot,
  onCanvasStatusChange,
}: RealHumanStage3DProps) {
  const { supported, isMobile } = useWebGLSupport();
  const prefersReducedMotion = usePrefersReducedMotion();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const cancelCameraAnimRef = useRef(false);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const bridgeRef = useRef<StageBridgeHandle | null>(null);
  const contextCleanupRef = useRef<(() => void) | null>(null);
  const light = LIGHTING_PRESETS[lightingMode];

  const [loadError, setLoadError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [canvasMounted, setCanvasMounted] = useState(false);
  const [inspectedState, setInspectedState] = useState<{
    key: string;
    inspection: Object3DInspection;
  } | null>(null);
  const [readyFrameState, setReadyFrameState] = useState<{
    key: string;
    frames: number;
  } | null>(null);
  const [garmentTelemetry, setGarmentTelemetry] = useState<Record<string, GarmentTelemetry>>({});
  const [playAnimation, setPlayAnimation] = useState(true);
  const [selectedClipName, setSelectedClipName] = useState('');

  const effectiveModelUrl = localModelGlbUrl || model.modelGlbUrl;
  const currentModelKey = `${model.id}::${effectiveModelUrl || ''}`;
  const hasRealModel = isValidGlbUrl(effectiveModelUrl) && supported && !loadError;

  const humanInspection =
    inspectedState && inspectedState.key === currentModelKey ? inspectedState.inspection : null;
  const isModelLoaded = Boolean(humanInspection && hasRealModel && !contextLost);
  const framesReady = Boolean(
    readyFrameState && readyFrameState.key === currentModelKey && readyFrameState.frames >= 2
  );

  // Refs so capture callback always reads latest synchronous state across model switches
  const readinessRef = useRef({
    hasRealModel: false,
    isModelLoaded: false,
    framesReady: false,
    contextLost: false,
    loadError: null as string | null,
    currentModelKey: '',
    modelName: '',
    backdropHex: '#F3EFE9',
  });
  readinessRef.current = {
    hasRealModel,
    isModelLoaded,
    framesReady,
    contextLost,
    loadError,
    currentModelKey,
    modelName: model.name.split('—')[0].trim(),
    backdropHex: light.bg,
  };

  useEffect(() => {
    setLoadError(null);
    setInspectedState(null);
    setReadyFrameState(null);
    setGarmentTelemetry({});
    setSelectedClipName('');
  }, [currentModelKey]);

  useEffect(() => {
    if (!hasRealModel) {
      setCanvasMounted(false);
    }
  }, [hasRealModel]);

  // Clean up WebGL context listeners on unmount
  useEffect(() => {
    return () => {
      contextCleanupRef.current?.();
      contextCleanupRef.current = null;
      setCanvasMounted(false);
    };
  }, []);

  // Derive and publish explicit canvas readiness state
  const canvasPhase: CanvasCapturePhase = !supported
    ? 'unavailable'
    : !isValidGlbUrl(effectiveModelUrl)
      ? 'unavailable'
      : loadError || contextLost
        ? 'error'
        : !canvasMounted
          ? 'initializing'
          : !isModelLoaded
            ? 'loading-model'
            : !framesReady
              ? 'rendering-frame'
              : 'ready';

  const statusMessage = useMemo(() => {
    const shortName = model.name.split('—')[0].trim();
    switch (canvasPhase) {
      case 'unavailable':
        return !supported
          ? 'WebGL is unavailable on this browser/device. Use Studio Portrait mode.'
          : `No licensed .glb file is installed for ${shortName}. Use Studio Portrait mode.`;
      case 'error':
        return contextLost
          ? 'WebGL context was temporarily lost. Waiting to restore or use Studio Portrait mode.'
          : loadError || `Failed to load 3D model for ${shortName}.`;
      case 'initializing':
        return 'Initializing 3D Studio canvas...';
      case 'loading-model':
        return `Loading 3D model (${shortName})...`;
      case 'rendering-frame':
        return `Preparing studio capture (${shortName})...`;
      case 'ready':
        return `Ready to capture ${shortName}`;
    }
  }, [canvasPhase, model.name, supported, contextLost, loadError]);

  useEffect(() => {
    if (!onCanvasStatusChange) return;
    onCanvasStatusChange({
      phase: canvasPhase,
      modelId: model.id,
      modelName: model.name.split('—')[0].trim(),
      message: statusMessage,
      frameCount: framesReady && readyFrameState ? readyFrameState.frames : 0,
    });
  }, [canvasPhase, model.id, model.name, statusMessage, framesReady, readyFrameState, onCanvasStatusChange]);

  const handleHumanInspected = useCallback(
    (info: Object3DInspection) => {
      setInspectedState({ key: currentModelKey, inspection: info });
      if (info.animationNames.length > 0) {
        setSelectedClipName((prev) => prev || info.animationNames[0]);
      }
    },
    [currentModelKey]
  );

  const handleFramesReady = useCallback((key: string, frames: number) => {
    setReadyFrameState({ key, frames });
  }, []);

  // Register a validated, async-safe Three.js snapshot capturer for AI Dress Preview
  useEffect(() => {
    if (!onRegisterSnapshot) return;

    const capture: CanvasSnapshotFn = async () => {
      const state = readinessRef.current;

      if (state.loadError) {
        return { dataUrl: null, reason: `3D model error: ${state.loadError}. Switch to Studio Portrait mode.` };
      }
      if (state.contextLost) {
        return { dataUrl: null, reason: 'WebGL context is recovering. Wait a moment or use Studio Portrait mode.' };
      }
      if (!state.hasRealModel) {
        return { dataUrl: null, reason: `No licensed 3D model is available for ${state.modelName}. Use Studio Portrait mode.` };
      }
      if (!state.isModelLoaded) {
        return { dataUrl: null, reason: `Still loading ${state.modelName} 3D model. Please wait a moment for Ready to capture.` };
      }

      const bridge = bridgeRef.current;
      const glCanvas = bridge?.gl.domElement || stageWrapperRef.current?.querySelector('canvas');
      if (!bridge || !glCanvas || glCanvas.width < 128 || glCanvas.height < 128) {
        return { dataUrl: null, reason: 'WebGL renderer is still initializing. Wait for the model to finish rendering or use Studio Portrait mode.' };
      }

      try {
        // Force a clean synchronous render right before reading pixels so background/model-switch captures never read a stale or empty buffer
        bridge.gl.render(bridge.scene, bridge.camera);
        if (!readinessRef.current.framesReady) {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          bridge.gl.render(bridge.scene, bridge.camera);
        }

        const outW = 768;
        const outH = 1024;
        const out = document.createElement('canvas');
        out.width = outW;
        out.height = outH;
        const ctx = out.getContext('2d');
        if (!ctx) return { dataUrl: null, reason: 'Could not initialize 2D capture canvas.' };

        // Composite onto opaque studio backdrop matching current lighting mode (never send transparent PNG)
        ctx.fillStyle = state.backdropHex || '#F3EFE9';
        ctx.fillRect(0, 0, outW, outH);

        const srcW = glCanvas.width;
        const srcH = glCanvas.height;
        const srcRatio = srcW / srcH;
        const dstRatio = outW / outH;
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (srcRatio > dstRatio) {
          sw = srcH * dstRatio;
          sx = (srcW - sw) / 2;
        } else {
          sh = srcW / dstRatio;
          sy = (srcH - sh) / 2;
        }
        ctx.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

        // Verify the central silhouette region actually contains rendered model pixels (not blank backdrop)
        const sample = ctx.getImageData(192, 160, 384, 704).data;
        const r0 = sample[0];
        const g0 = sample[1];
        const b0 = sample[2];
        let variance = 0;
        for (let i = 0; i < sample.length; i += 64) {
          variance += Math.abs(sample[i] - r0) + Math.abs(sample[i + 1] - g0) + Math.abs(sample[i + 2] - b0);
        }
        if (variance < 1200) {
          return {
            dataUrl: null,
            reason: `Captured frame for ${state.modelName} appeared blank. Please wait for textures to finish rendering or use Studio Portrait mode.`,
          };
        }

        const dataUrl = out.toDataURL('image/jpeg', 0.92);
        if (!dataUrl || !dataUrl.startsWith('data:image/jpeg;base64,') || dataUrl.length < 5000) {
          return {
            dataUrl: null,
            reason: 'Encoded 3D snapshot was empty or invalid. Use Studio Portrait mode instead.',
          };
        }

        return { dataUrl, width: outW, height: outH, mimeType: 'image/jpeg' };
      } catch {
        return {
          dataUrl: null,
          reason: 'Browser blocked WebGL snapshot reading. Use Studio Portrait mode instead.',
        };
      }
    };

    onRegisterSnapshot(capture);
    return () => {
      onRegisterSnapshot(null);
    };
  }, [onRegisterSnapshot]);

  const handleGarmentInspected = useCallback((tel: GarmentTelemetry) => {
    setGarmentTelemetry((prev) => ({ ...prev, [tel.productId]: tel }));
  }, []);

  // HONEST MISSING-ASSET / ERROR STATE: Never substitute cartoons or primitive meshes.
  if (!hasRealModel) {
    return (
      <div className="relative flex min-h-[540px] w-full flex-col justify-between overflow-hidden border border-sand bg-sand-pale sm:min-h-[680px]">
        <img
          src={model.posterImageUrl}
          alt={model.name}
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian/88 via-obsidian/28 to-obsidian/35" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-5">
          <div className="border border-ivory/25 bg-obsidian/65 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-ivory backdrop-blur-md">
            {loadError ? 'GLB Load Error — See Details Below' : 'Licensed Human .GLB Not Installed'}
          </div>
          <span className="border border-ivory/25 bg-obsidian/65 px-3 py-2 text-[10px] uppercase tracking-[0.18em] text-sand backdrop-blur-md">
            {model.heightCm} cm · {model.rigStandard}
          </span>
        </div>

        <div className="relative z-10 m-5 border border-ivory/20 bg-obsidian/85 p-6 text-ivory backdrop-blur-md sm:p-7">
          {loadError ? (
            <div className="space-y-3" ref={stageWrapperRef}>
              <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-amber-300">
                <AlertCircle className="h-4 w-4" /> Could Not Load 3D Asset
              </p>
              <p className="text-xs leading-relaxed text-sand-light">{loadError}</p>
              <button onClick={() => setLoadError(null)} className="border border-ivory/40 px-4 py-2 text-[10px] uppercase tracking-[0.18em] hover:bg-ivory hover:text-obsidian">
                Dismiss &amp; Retry
              </button>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-12 md:items-end">
              <div className="space-y-2 md:col-span-7">
                <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-sand">
                  Real Asset Required · Zero Placeholder Humans
                </p>
                <h3 className="font-serif text-3xl font-light text-ivory">{model.name}</h3>
                <p className="text-xs leading-relaxed text-sand-light">
                  No licensed <strong>.glb/.gltf</strong> human file is currently present in <code className="bg-charcoal px-1.5 py-0.5">public/models/humans/</code> or Supabase <code className="bg-charcoal px-1.5 py-0.5">human_models</code>. Select a valid glTF 2.0 export to inspect it live with PBR HDRI lighting and skeleton validation.
                </p>
              </div>

              <div className="flex flex-col gap-2.5 md:col-span-5">
                {onUploadLocalGlb && (
                  <>
                    <label className="flex cursor-pointer items-center justify-center gap-2 bg-ivory px-4 py-3 text-[10px] font-medium uppercase tracking-[0.2em] text-obsidian transition-colors hover:bg-sand">
                      <FileUp className="h-3.5 w-3.5" />
                      Load Licensed Human .GLB
                      <input
                        type="file"
                        accept=".glb,.gltf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onUploadLocalGlb(file, 'model');
                        }}
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-center gap-2 border border-ivory/40 px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-ivory hover:text-obsidian">
                      <FileUp className="h-3.5 w-3.5" />
                      Load Garment .GLB
                      <input
                        type="file"
                        accept=".glb,.gltf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onUploadLocalGlb(file, 'garment');
                        }}
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3" ref={stageWrapperRef}>
      <div
        className="relative h-[560px] w-full overflow-hidden border border-sand transition-colors duration-500 sm:h-[680px]"
        style={{ backgroundColor: light.bg }}
      >
        {/* Top Overlay */}
        <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] backdrop-blur-md ${
              light.dark
                ? 'border border-ivory/20 bg-obsidian/60 text-ivory'
                : 'border border-obsidian/10 bg-ivory/85 text-obsidian'
            }`}
          >
            Live GLB · {model.name}
          </span>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1">
            {(['front', 'three-quarter', 'left', 'right', 'back', 'closeup'] as CameraViewPreset[]).map((preset) => (
              <button
                key={preset}
                onClick={() => onChangeCameraPreset(preset)}
                className={`px-2.5 py-1.5 text-[10px] uppercase tracking-[0.14em] backdrop-blur-md transition-colors ${
                  cameraPreset === preset
                    ? 'bg-obsidian text-ivory'
                    : light.dark
                      ? 'border border-ivory/20 bg-obsidian/55 text-ivory hover:bg-ivory hover:text-obsidian'
                      : 'border border-obsidian/10 bg-ivory/85 text-obsidian hover:bg-obsidian hover:text-ivory'
                }`}
              >
                {preset === 'three-quarter' ? '3/4' : preset === 'closeup' ? 'Detail' : preset}
              </button>
            ))}
          </div>
        </div>

        {/* Loading indicator while downloading GLB */}
        {!humanInspection && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-sand-pale/70 backdrop-blur-[2px]">
            <Loader2 className="h-7 w-7 animate-spin text-obsidian" />
            <span className="text-[10px] uppercase tracking-[0.22em] text-obsidian">
              Loading Licensed .GLB Asset...
            </span>
          </div>
        )}

        <GLBErrorBoundary resetKey={effectiveModelUrl!} onError={(msg) => setLoadError(msg)}>
          <Canvas
            shadows
            dpr={isMobile ? [1, 1.4] : [1, 2]}
            camera={{ position: [0, 1.06, 3.65], fov: 32 }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 0.9,
              powerPreference: 'high-performance',
            }}
            onCreated={({ gl }) => {
              setCanvasMounted(true);
              contextCleanupRef.current?.();
              const onLost = (e: Event) => {
                e.preventDefault();
                setContextLost(true);
              };
              const onRestored = () => {
                setContextLost(false);
                setReadyFrameState(null);
              };
              gl.domElement.addEventListener('webglcontextlost', onLost, false);
              gl.domElement.addEventListener('webglcontextrestored', onRestored, false);
              contextCleanupRef.current = () => {
                gl.domElement.removeEventListener('webglcontextlost', onLost, false);
                gl.domElement.removeEventListener('webglcontextrestored', onRestored, false);
              };
            }}
            className="h-full w-full cursor-grab active:cursor-grabbing"
          >
            <ambientLight intensity={light.ambient * 0.85} />
            <directionalLight
              position={[3.2, 5.2, 3.8]}
              intensity={light.key * 0.88}
              color={light.keyColor}
              castShadow
              shadow-mapSize-width={isMobile ? 1024 : 2048}
              shadow-mapSize-height={isMobile ? 1024 : 2048}
            />
            <directionalLight position={[-3.5, 2.5, 2.2]} intensity={light.fill * 0.9} color="#f5efe6" />
            <directionalLight position={[0, 3.5, -4]} intensity={light.rim * 0.9} color="#dce4ef" />

            <Environment resolution={256} frames={1}>
              <Lightformer form="rect" intensity={2.2} position={[0, 6, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 4, 1]} color="#ffffff" />
              <Lightformer form="rect" intensity={1.4} position={[-5, 2.5, 1]} rotation={[0, Math.PI / 2, 0]} scale={[4, 6, 1]} color="#fff1e0" />
              <Lightformer form="rect" intensity={1.1} position={[5, 2, -1]} rotation={[0, -Math.PI / 2, 0]} scale={[4, 6, 1]} color="#e0e7ef" />
            </Environment>

            <Suspense fallback={null}>
              <DressedHumanScene
                humanUrl={effectiveModelUrl!}
                targetHeightMeters={model.heightCm / 100}
                garmentLayers={activeLayers}
                playAnimation={playAnimation && !paused}
                selectedClipName={selectedClipName}
                onHumanInspected={handleHumanInspected}
                onGarmentInspected={handleGarmentInspected}
              />
            </Suspense>

            <StageCaptureBridge
              modelKey={currentModelKey}
              isModelLoaded={isModelLoaded}
              bridgeRef={bridgeRef}
              onFramesReady={handleFramesReady}
            />

            {/* Subtle editorial studio plinth disc for grounded luxury presentation */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
              <circleGeometry args={[1.65, 64]} />
              <meshStandardMaterial color={light.floor} roughness={0.92} metalness={0} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
              <ringGeometry args={[1.63, 1.655, 64]} />
              <meshStandardMaterial
                color={light.dark ? '#3A3631' : '#C9BFA9'}
                roughness={0.7}
                metalness={0.15}
              />
            </mesh>

            <ContactShadows position={[0, 0.001, 0]} opacity={light.dark ? 0.55 : 0.34} scale={4.2} blur={2.2} far={2.4} />
            <CameraRig
              preset={cameraPreset}
              controlsRef={controlsRef}
              snapImmediately={paused || prefersReducedMotion}
              cancelAnimRef={cancelCameraAnimRef}
            />
            <OrbitControls
              ref={controlsRef}
              enablePan={false}
              enableDamping={!prefersReducedMotion}
              dampingFactor={0.05}
              autoRotate={autoRotate && !paused && !prefersReducedMotion}
              autoRotateSpeed={0.65}
              minDistance={0.9}
              maxDistance={5.2}
              minPolarAngle={0.22}
              maxPolarAngle={Math.PI * 0.495}
              target={[0, 0.92, 0]}
              onStart={() => {
                cancelCameraAnimRef.current = true;
              }}
            />
          </Canvas>
        </GLBErrorBoundary>

        {/* Bottom Controls */}
        <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2">
          <div
            className={`inline-flex items-center gap-2 px-3 py-2 text-[10px] uppercase tracking-[0.16em] backdrop-blur-md ${
              light.dark
                ? 'border border-ivory/20 bg-obsidian/60 text-ivory'
                : 'border border-obsidian/10 bg-ivory/85 text-obsidian'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Drag 360° · Zoom · Reset
          </div>

          <div
            className={`flex items-center gap-1 p-1 backdrop-blur-md ${
              light.dark
                ? 'border border-ivory/20 bg-obsidian/60 text-ivory'
                : 'border border-obsidian/10 bg-ivory/85 text-obsidian'
            }`}
          >
            {humanInspection && humanInspection.animationNames.length > 0 && (
              <select
                value={selectedClipName}
                onChange={(e) => setSelectedClipName(e.target.value)}
                className="h-8 border border-sand bg-ivory px-2 text-[10px] text-obsidian"
                aria-label="Animation clip"
              >
                {humanInspection.animationNames.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            )}
            <button
              onClick={() => {
                if (humanInspection?.animationNames.length) setPlayAnimation((v) => !v);
                else onToggleAutoRotate();
              }}
              className="flex h-8 w-8 items-center justify-center hover:opacity-70"
              title="Toggle rotation / animation"
            >
              {(humanInspection?.animationNames.length ? playAnimation : autoRotate) ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              onClick={onChangeLighting}
              className="flex h-8 items-center gap-1.5 px-2.5 text-[10px] uppercase tracking-[0.14em] hover:opacity-70"
            >
              <Sun className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{light.label}</span>
            </button>
            <button
              onClick={() => onChangeCameraPreset('front')}
              className="flex h-8 w-8 items-center justify-center hover:opacity-70"
              title="Reset Camera"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Live Verified Asset Telemetry Bar */}
      {humanInspection && (
        <div className="border border-sand bg-porcelain p-4 text-[11px] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium text-obsidian uppercase tracking-[0.16em] text-[10px]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              Inspected Human GLB Telemetry
            </span>
            <span className="text-stone">
              {humanInspection.meshCount} meshes · {humanInspection.triangleCount.toLocaleString()} tris ·{' '}
              {humanInspection.materialCount} mats · {humanInspection.textureCount} textures ·{' '}
              {humanInspection.boneCount} bones · {humanInspection.dimensionsMeters.height}m tall
            </span>
          </div>
          {humanInspection.boneCount === 0 && (
            <p className="border-t border-sand-light pt-2 text-[11px] leading-relaxed text-amber-900">
              <strong>Static base scan notice:</strong> {model.name.split('—')[0].trim()} has <strong>0 bones</strong> and baked base clothing in a single mesh. You can rotate 360° and zoom cleanly, and dress {model.name.split('—')[0].trim()} in <strong>AI Dress Preview</strong>. True skeletal 3D garment swapping requires a rigged, un-dressed base avatar (CC4 / Daz / Blender) paired with matching CLO3D/Marvelous Designer garment .glb files.
            </p>
          )}
          {Object.values(garmentTelemetry).map((g) => (
            <div
              key={g.productId}
              className={`flex flex-wrap items-center justify-between gap-2 border-t border-sand-light pt-2 ${
                g.compatibility.level === 'incompatible' ? 'text-amber-900' : 'text-graphite'
              }`}
            >
              <span className="font-medium">{g.name}</span>
              <span>{g.compatibility.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
