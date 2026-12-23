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

export type CameraViewPreset = 'front' | 'back' | 'side' | 'closeup' | 'three-quarter';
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

interface RealHumanStage3DProps {
  model: HumanModelAsset;
  localModelGlbUrl?: string | null;
  activeLayers: ActiveGarmentLayer[];
  cameraPreset: CameraViewPreset;
  lightingMode: StudioLightingMode;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  onChangeCameraPreset: (preset: CameraViewPreset) => void;
  onChangeLighting: () => void;
  onUploadLocalGlb?: (file: File, target: 'model' | 'garment') => void;
  onRegisterSnapshot?: (captureFn: () => { dataUrl: string | null; reason?: string }) => void;
}

const CAMERA_TARGETS: Record<CameraViewPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [0, 1.15, 3.25], target: [0, 0.92, 0] },
  'three-quarter': { pos: [1.85, 1.2, 2.75], target: [0, 0.92, 0] },
  side: { pos: [3.2, 1.12, 0.1], target: [0, 0.92, 0] },
  back: { pos: [0, 1.15, -3.25], target: [0, 0.92, 0] },
  closeup: { pos: [0.35, 1.48, 1.45], target: [0, 1.4, 0] },
};

const LIGHTING_PRESETS: Record<
  StudioLightingMode,
  { bg: string; ambient: number; key: number; keyColor: string; fill: number; rim: number; dark: boolean; label: string }
> = {
  daylight: { bg: '#F3EFE9', ambient: 0.55, key: 1.65, keyColor: '#fffdf8', fill: 0.65, rim: 0.8, dark: false, label: 'Studio Daylight' },
  editorial: { bg: '#E8DED1', ambient: 0.42, key: 1.9, keyColor: '#ffecd1', fill: 0.55, rim: 0.72, dark: false, label: 'Warm Editorial' },
  noir: { bg: '#141312', ambient: 0.24, key: 1.85, keyColor: '#fff4e4', fill: 0.35, rim: 1.15, dark: true, label: 'Editorial Noir' },
};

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
}: {
  preset: CameraViewPreset;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3(...CAMERA_TARGETS[preset].pos));
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_TARGETS[preset].target));
  const animating = useRef(true);

  useEffect(() => {
    desiredPos.current.set(...CAMERA_TARGETS[preset].pos);
    desiredTarget.current.set(...CAMERA_TARGETS[preset].target);
    animating.current = true;
  }, [preset]);

  useFrame(() => {
    if (!animating.current || !controlsRef.current) return;
    camera.position.lerp(desiredPos.current, 0.08);
    controlsRef.current.target.lerp(desiredTarget.current, 0.08);
    controlsRef.current.update();
    if (camera.position.distanceTo(desiredPos.current) < 0.02) {
      animating.current = false;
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
        if (layer.colorHex && mesh.material instanceof THREE.MeshStandardMaterial) {
          const mat = mesh.material.clone();
          mat.color.set(layer.colorHex);
          mat.needsUpdate = true;
          mesh.material = mat;
        }
      }
    });

    // Only bind skeleton when compatibility is verified (>= 70% bone match)
    if (compat.level === 'compatible' || compat.level === 'partial') {
      rebindSkinnedGarment(copy, referenceHuman);
    }

    return { garmentObj: copy, compatibility: compat, inspection: info };
  }, [scene, animations, layer.colorHex, referenceHuman, humanBoneNames]);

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

  const { normalizedHuman, inspection } = useMemo(() => {
    const copy = cloneSkinned(humanScene);
    const box = new THREE.Box3().setFromObject(copy);
    const size = box.isEmpty() ? new THREE.Vector3(0, targetHeightMeters, 0) : box.getSize(new THREE.Vector3());
    const scaleFactor = size.y > 0.001 ? targetHeightMeters / size.y : 1;
    copy.scale.setScalar(scaleFactor);
    const scaledBox = new THREE.Box3().setFromObject(copy);
      // Ensure static human model centers horizontally at X/Z=0 and stands flush at Y=0
    if (!scaledBox.isEmpty()) {
      const center = scaledBox.getCenter(new THREE.Vector3());
      copy.position.x -= center.x;
      copy.position.z -= center.z;
      copy.position.y -= scaledBox.min.y;
    }

  // Natural skin-friendly PBR roughness adjustment (prevents plastic glare)
    copy.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (m.roughness < 0.45 && !m.roughnessMap) m.roughness = 0.65;
            if (m.envMapIntensity > 1) m.envMapIntensity = 0.72;
            m.needsUpdate = true;
          }
        });
      }
    });

    return {
      normalizedHuman: copy,
      inspection: inspectObject3D(copy, animations),
    };
  }, [humanScene, animations, targetHeightMeters]);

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
  onToggleAutoRotate,
  onChangeCameraPreset,
  onChangeLighting,
  onUploadLocalGlb,
  onRegisterSnapshot,
}: RealHumanStage3DProps) {
  const { supported, isMobile } = useWebGLSupport();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const light = LIGHTING_PRESETS[lightingMode];

  const [loadError, setLoadError] = useState<string | null>(null);
  const [humanInspection, setHumanInspection] = useState<Object3DInspection | null>(null);
  const [garmentTelemetry, setGarmentTelemetry] = useState<Record<string, GarmentTelemetry>>({});
  const [playAnimation, setPlayAnimation] = useState(true);
  const [selectedClipName, setSelectedClipName] = useState('');

  const effectiveModelUrl = localModelGlbUrl || model.modelGlbUrl;
  const hasRealModel = isValidGlbUrl(effectiveModelUrl) && supported && !loadError;

  useEffect(() => {
    setLoadError(null);
    setHumanInspection(null);
    setGarmentTelemetry({});
    setSelectedClipName('');
  }, [effectiveModelUrl]);

  const handleHumanInspected = useCallback((info: Object3DInspection) => {
    setHumanInspection(info);
    if (info.animationNames.length > 0) {
      setSelectedClipName((prev) => prev || info.animationNames[0]);
    }
  }, []);

  // Register a validated Three.js canvas snapshot capturer for AI Dress Preview
  useEffect(() => {
    if (!onRegisterSnapshot) return;
    const capture = (): { dataUrl: string | null; reason?: string } => {
      const glCanvas = stageWrapperRef.current?.querySelector('canvas');
      if (!glCanvas || glCanvas.width < 128 || glCanvas.height < 128) {
        return { dataUrl: null, reason: '3D canvas is not mounted yet. Wait for Elena/Julien to render or use Studio Portrait mode.' };
      }
      try {
        const out = document.createElement('canvas');
        out.width = 768;
        out.height = 1024;
        const ctx = out.getContext('2d');
        if (!ctx) return { dataUrl: null, reason: 'Could not initialize snapshot canvas.' };

        // Composite onto opaque warm ivory studio backdrop (never send transparent PNG)
        ctx.fillStyle = '#F3EFE9';
        ctx.fillRect(0, 0, out.width, out.height);

        const srcRatio = glCanvas.width / glCanvas.height;
        const dstRatio = out.width / out.height;
        let sx = 0, sy = 0, sw = glCanvas.width, sh = glCanvas.height;
        if (srcRatio > dstRatio) {
          sw = glCanvas.height * dstRatio;
          sx = (glCanvas.width - sw) / 2;
        } else {
          sh = glCanvas.width / dstRatio;
          sy = (glCanvas.height - sh) / 2;
        }
        ctx.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, out.width, out.height);

        // Verify the render is not blank / uniform color
        const sample = ctx.getImageData(256, 256, 256, 256).data;
        let variance = 0;
        const r0 = sample[0], g0 = sample[1], b0 = sample[2];
        for (let i = 0; i < sample.length; i += 64) {
          variance += Math.abs(sample[i] - r0) + Math.abs(sample[i + 1] - g0) + Math.abs(sample[i + 2] - b0);
        }
        if (variance < 800) {
          return { dataUrl: null, reason: 'Captured 3D frame appeared blank. Use Studio Portrait mode or wait for model textures to finish loading.' };
        }
        return { dataUrl: out.toDataURL('image/jpeg', 0.92) };
      } catch {
        return { dataUrl: null, reason: 'Browser blocked WebGL snapshot reading. Use Studio Portrait mode instead.' };
      }
    };
    onRegisterSnapshot(capture);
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

          <div className="pointer-events-auto flex items-center gap-1.5">
            {(['front', 'three-quarter', 'side', 'back', 'closeup'] as CameraViewPreset[]).map((preset) => (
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
                {preset === 'three-quarter' ? '3/4' : preset}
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
            camera={{ position: [0, 1.15, 3.25], fov: 32 }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 0.9,
              powerPreference: 'high-performance',
            }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener('webglcontextlost', () =>
                setLoadError('WebGL context was lost. Try reducing browser tabs or refreshing.')
              );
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
                playAnimation={playAnimation}
                selectedClipName={selectedClipName}
                onHumanInspected={handleHumanInspected}
                onGarmentInspected={handleGarmentInspected}
              />
            </Suspense>

            <ContactShadows position={[0, 0, 0]} opacity={light.dark ? 0.5 : 0.3} scale={5} blur={2} far={2.4} />
            <CameraRig preset={cameraPreset} controlsRef={controlsRef} />
            <OrbitControls
              ref={controlsRef}
              enablePan={false}
              enableDamping
              dampingFactor={0.05}
              autoRotate={autoRotate}
              autoRotateSpeed={0.8}
              minDistance={1.1}
              maxDistance={5.5}
              maxPolarAngle={Math.PI * 0.49}
              target={[0, 0.92, 0]}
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
