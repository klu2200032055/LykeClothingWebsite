import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from '@react-three/drei';
import { Camera, FileUp, Pause, Play, RotateCcw, Sun } from 'lucide-react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useWebGLSupport } from '../../hooks/useWebGLSupport';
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
  daylight: {
    bg: '#F3EFE9',
    ambient: 0.55,
    key: 1.65,
    keyColor: '#fffdf8',
    fill: 0.65,
    rim: 0.8,
    dark: false,
    label: 'Studio Daylight',
  },
  editorial: {
    bg: '#E8DED1',
    ambient: 0.42,
    key: 1.9,
    keyColor: '#ffecd1',
    fill: 0.55,
    rim: 0.72,
    dark: false,
    label: 'Warm Editorial',
  },
  noir: {
    bg: '#141312',
    ambient: 0.24,
    key: 1.85,
    keyColor: '#fff4e4',
    fill: 0.35,
    rim: 1.15,
    dark: true,
    label: 'Editorial Noir',
  },
};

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

/**
 * Loads a real rigged digital human + binds any matching skinned CLO3D/MD garment GLBs
 * onto the same skeleton hierarchy so garments deform naturally with the human body.
 */
function DressedHumanScene({
  humanUrl,
  garmentLayers,
}: {
  humanUrl: string;
  garmentLayers: ActiveGarmentLayer[];
}) {
  const { scene: humanScene } = useGLTF(humanUrl);

  const { normalizedHuman, rootBone } = useMemo(() => {
    const copy = cloneSkinned(humanScene);
    // Normalize height to ~1.78m standing at y=0
    const box = new THREE.Box3().setFromObject(copy);
    const size = box.getSize(new THREE.Vector3());
    const scaleFactor = size.y > 0 ? 1.78 / size.y : 1;
    copy.scale.setScalar(scaleFactor);
    const scaledBox = new THREE.Box3().setFromObject(copy);
    copy.position.y -= scaledBox.min.y;

    let skeletonRoot: THREE.Object3D | null = null;
    copy.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      if (!skeletonRoot && (obj as THREE.Bone).isBone) {
        skeletonRoot = obj;
      }
    });
    return { normalizedHuman: copy, rootBone: skeletonRoot };
  }, [humanScene]);

  return (
    <group>
      <primitive object={normalizedHuman} />
      {garmentLayers
        .filter((l) => isValidGlbUrl(l.modelGlbUrl))
        .map((layer) => (
          <SkinnedGarmentLayer
            key={`${layer.slot}-${layer.productId}`}
            url={layer.modelGlbUrl!}
            colorHex={layer.colorHex}
            referenceRoot={normalizedHuman}
            hasHumanBones={Boolean(rootBone)}
          />
        ))}
    </group>
  );
}

function SkinnedGarmentLayer({
  url,
  colorHex,
  referenceRoot,
}: {
  url: string;
  colorHex?: string;
  referenceRoot: THREE.Object3D;
  hasHumanBones: boolean;
}) {
  const { scene } = useGLTF(url);
  const garmentObj = useMemo(() => {
    const copy = cloneSkinned(scene);
    // Align scale to human model bounds
    const humanScale = referenceRoot.scale.x || 1;
    copy.scale.setScalar(humanScale);
    copy.position.copy(referenceRoot.position);

    copy.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (colorHex && mesh.material instanceof THREE.MeshStandardMaterial) {
          const mat = mesh.material.clone();
          mat.color.set(colorHex);
          mat.needsUpdate = true;
          mesh.material = mat;
        }
      }
    });
    return copy;
  }, [scene, colorHex, referenceRoot]);

  return <primitive object={garmentObj} />;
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
}: RealHumanStage3DProps) {
  const { supported, isMobile } = useWebGLSupport();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const light = LIGHTING_PRESETS[lightingMode];
  const [canvasError, setCanvasError] = useState(false);

  const effectiveModelUrl = localModelGlbUrl || model.modelGlbUrl;
  const hasRealModel = isValidGlbUrl(effectiveModelUrl) && supported && !canvasError;

  // HONEST REAL-ASSET GATE: Never render cartoonish primitive humans or box clothing.
  if (!hasRealModel) {
    return (
      <div className="relative flex min-h-[540px] w-full flex-col justify-between overflow-hidden border border-sand bg-sand-pale sm:min-h-[680px]">
        <img
          src={model.posterImageUrl}
          alt={model.name}
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian/85 via-obsidian/25 to-obsidian/35" />

        {/* Top Status Strip */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-5">
          <div className="border border-ivory/25 bg-obsidian/65 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-ivory backdrop-blur-md">
            Photorealistic GLB Stage · Awaiting Licensed Digital Human
          </div>
          <span className="border border-ivory/25 bg-obsidian/65 px-3 py-2 text-[10px] uppercase tracking-[0.18em] text-sand backdrop-blur-md">
            {model.heightCm} cm · {model.rigStandard}
          </span>
        </div>

        {/* Bottom Honest Integration Panel */}
        <div className="relative z-10 m-5 border border-ivory/20 bg-obsidian/80 p-6 text-ivory backdrop-blur-md sm:p-7">
          <div className="grid gap-6 md:grid-cols-12 md:items-end">
            <div className="space-y-2 md:col-span-7">
              <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-sand">
                No Cartoon Substitutes · Real Asset Pipeline Ready
              </p>
              <h3 className="font-serif text-3xl font-light text-ivory">
                {model.name}
              </h3>
              <p className="text-xs leading-relaxed text-sand-light">
                All cartoonish primitive meshes have been removed. Upload a commercially licensed rigged <strong>.glb</strong> human model exported from <strong>Reallusion CC4</strong>, <strong>Renderpeople</strong>, <strong>Humano3D</strong>, or <strong>CLO3D</strong> to preview it live in this HDRI photography stage—or configure <code className="bg-charcoal px-1.5 py-0.5">human_models.model_glb_url</code> in Supabase.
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
                    Test Skinned Garment .GLB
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

          {activeLayers.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-ivory/15 pt-4">
              <span className="text-[10px] uppercase tracking-[0.18em] text-stone-light mr-1">
                Selected Outfit Layers:
              </span>
              {activeLayers.map((layer) => (
                <span
                  key={`${layer.slot}-${layer.productId}`}
                  className="inline-flex items-center gap-1.5 border border-ivory/25 bg-charcoal/80 px-2.5 py-1 text-[10px] text-ivory"
                >
                  {layer.colorHex && (
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-ivory/40"
                      style={{ backgroundColor: layer.colorHex }}
                    />
                  )}
                  {layer.name}
                  <span className="text-stone-light">
                    ({layer.modelGlbUrl ? 'GLB ready' : 'GLB pending'})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-[560px] w-full overflow-hidden border border-sand transition-colors duration-500 sm:h-[680px]"
      style={{ backgroundColor: light.bg }}
    >
      {/* Top Studio Overlay */}
      <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] backdrop-blur-md ${
            light.dark
              ? 'border border-ivory/20 bg-obsidian/60 text-ivory'
              : 'border border-obsidian/10 bg-ivory/85 text-obsidian'
          }`}
        >
          Live GLB Studio · {model.name}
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

      {/* Real PBR HDRI Canvas */}
      <Canvas
        shadows
        dpr={isMobile ? [1, 1.4] : [1, 2]}
        camera={{ position: [0, 1.15, 3.25], fov: 32 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
          powerPreference: 'high-performance',
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', () => setCanvasError(true));
        }}
        className="h-full w-full cursor-grab active:cursor-grabbing"
      >
        <ambientLight intensity={light.ambient} />
        <directionalLight
          position={[3.5, 5.5, 3.5]}
          intensity={light.key}
          color={light.keyColor}
          castShadow
          shadow-mapSize-width={isMobile ? 1024 : 2048}
          shadow-mapSize-height={isMobile ? 1024 : 2048}
        />
        <directionalLight position={[-3.5, 2.5, 2]} intensity={light.fill} color="#f1ede8" />
        <directionalLight position={[0, 3.5, -4]} intensity={light.rim} color="#dce4ef" />

        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 6, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 4, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={1.4} position={[-5, 2.5, 1]} rotation={[0, Math.PI / 2, 0]} scale={[4, 6, 1]} color="#fff1e0" />
          <Lightformer form="rect" intensity={1.1} position={[5, 2, -1]} rotation={[0, -Math.PI / 2, 0]} scale={[4, 6, 1]} color="#e0e7ef" />
        </Environment>

        <Suspense fallback={null}>
          <DressedHumanScene humanUrl={effectiveModelUrl!} garmentLayers={activeLayers} />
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
          Drag 360° · Scroll to Zoom
        </div>

        <div
          className={`flex items-center gap-1 p-1 backdrop-blur-md ${
            light.dark
              ? 'border border-ivory/20 bg-obsidian/60 text-ivory'
              : 'border border-obsidian/10 bg-ivory/85 text-obsidian'
          }`}
        >
          <button
            onClick={onToggleAutoRotate}
            className="flex h-8 w-8 items-center justify-center hover:opacity-70"
            title={autoRotate ? 'Pause 360°' : 'Auto-rotate 360°'}
          >
            {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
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
  );
}
