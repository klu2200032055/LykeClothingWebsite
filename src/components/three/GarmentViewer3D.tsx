import React, { Suspense, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Layers, Pause, Play, RotateCcw, Sparkles, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useWebGLSupport } from '../../hooks/useWebGLSupport';
import { isValidGlbUrl } from '../../services/studioService';
import type { FabricType, GarmentSilhouette, ProductColor } from '../../types';
import { GarmentModelSlot } from './GarmentModelSlot';

type LightingPreset = 'daylight' | 'editorial' | 'noir';

interface GarmentViewer3DProps {
  silhouette?: GarmentSilhouette;
  fabric?: FabricType;
  colors: ProductColor[];
  selectedColorHex?: string;
  onColorSelect?: (color: ProductColor) => void;
  model3dUrl?: string | null;
  fallbackImageUrl?: string;
  productSlug?: string;
  productName?: string;
  composition?: string;
  origin?: string;
  heightClass?: string;
  showControls?: boolean;
}

const LIGHTING: Record<LightingPreset, { bg: string; label: string; dark: boolean }> = {
  daylight: { bg: '#F2EFEA', label: 'Gallery', dark: false },
  editorial: { bg: '#E8DED1', label: 'Warm', dark: false },
  noir: { bg: '#151413', label: 'Noir', dark: true },
};

/**
 * STRICT REAL-GLB PRODUCT VIEWER.
 * Never renders primitive/cartoon geometry. When `model3dUrl` is null or pending
 * CLO3D / Marvelous Designer export, presents crisp high-res editorial photography
 * with direct actions to open the Virtual 3D Studio or FASHN VTON 1.5 AI Try-On.
 */
export function GarmentViewer3D({
  colors,
  selectedColorHex,
  onColorSelect,
  model3dUrl = null,
  fallbackImageUrl = '/images/prod-overcoat-black.jpg',
  productSlug,
  productName = 'Garment',
  heightClass = 'h-[480px] sm:h-[580px]',
}: GarmentViewer3DProps) {
  const { supported, isMobile } = useWebGLSupport();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [lighting, setLighting] = useState<LightingPreset>('daylight');

  const activeHex = selectedColorHex || colors[0]?.hex || '#141413';
  const hasRealGlb = isValidGlbUrl(model3dUrl) && supported;
  const light = LIGHTING[lighting];

  if (!hasRealGlb) {
    return (
      <div className={`relative w-full overflow-hidden border border-sand bg-sand-pale ${heightClass}`}>
        <img
          src={fallbackImageUrl}
          alt={productName}
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian/80 via-obsidian/15 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-ivory sm:p-6 space-y-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-sand">
            No Cartoon Meshes · CLO3D / GLB Asset Pending
          </p>
          <p className="max-w-md text-xs leading-relaxed text-sand-light">
            Attach a skinned CLO3D or Marvelous Designer <code className="bg-charcoal px-1">.glb</code> file to this product in the Admin Console to activate real-time 360° WebGL garment inspection.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to={productSlug ? `/ai-try-on?product=${productSlug}` : '/ai-try-on'}
              className="inline-flex items-center gap-1.5 bg-ivory px-4 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-obsidian hover:bg-sand transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try On My Photo (AI)
            </Link>
            <Link
              to={productSlug ? `/virtual-studio?product=${productSlug}` : '/virtual-studio'}
              className="inline-flex items-center gap-1.5 border border-ivory/60 px-4 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-ivory hover:bg-ivory hover:text-obsidian transition-colors"
            >
              <Layers className="h-3.5 w-3.5" />
              Open 3D Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden border border-sand ${heightClass}`}
      style={{ backgroundColor: light.bg }}
    >
      <div className="pointer-events-none absolute left-4 top-4 z-10 border border-obsidian/10 bg-ivory/85 px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] text-obsidian backdrop-blur-md">
        Real GLB Garment · 360° Interactive
      </div>

      <Canvas
        shadows
        dpr={isMobile ? [1, 1.4] : [1, 2]}
        camera={{ position: [0.3, 0.4, 3.6], fov: 34 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, powerPreference: 'high-performance' }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[4, 6, 4]} intensity={1.7} castShadow />
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2} position={[0, 5, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 4, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={1.2} position={[-5, 2, 0]} rotation={[0, Math.PI / 2, 0]} scale={[4, 6, 1]} color="#f4ece2" />
        </Environment>
        <Suspense fallback={null}>
          <GarmentModelSlot url={model3dUrl!} colorHex={activeHex} />
        </Suspense>
        <ContactShadows position={[0, -1.2, 0]} opacity={0.3} scale={5} blur={2.2} far={2.6} />
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableDamping
          autoRotate={autoRotate}
          autoRotateSpeed={0.85}
          minDistance={1.8}
          maxDistance={6}
        />
      </Canvas>

      <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 border border-obsidian/10 bg-ivory/85 px-3 py-2 backdrop-blur-md">
          {colors.map((c) => (
            <button
              key={c.name}
              onClick={() => onColorSelect?.(c)}
              title={c.name}
              className={`h-5 w-5 rounded-full border border-obsidian/20 ${
                c.hex.toLowerCase() === activeHex.toLowerCase() ? 'ring-1 ring-obsidian ring-offset-2' : ''
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1 border border-obsidian/10 bg-ivory/85 p-1 backdrop-blur-md text-obsidian">
          <button onClick={() => setAutoRotate((v) => !v)} className="h-8 w-8 flex items-center justify-center">
            {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={() => {
              const order: LightingPreset[] = ['daylight', 'editorial', 'noir'];
              setLighting(order[(order.indexOf(lighting) + 1) % order.length]);
            }}
            className="flex h-8 items-center gap-1 px-2 text-[10px] uppercase tracking-[0.14em]"
          >
            <Sun className="h-3.5 w-3.5" />
            {light.label}
          </button>
          <button onClick={() => controlsRef.current?.reset()} className="h-8 w-8 flex items-center justify-center">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
