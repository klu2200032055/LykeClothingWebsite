import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from '@react-three/drei';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  disposeObject3D,
  inspectObject3D,
  type Object3DInspection,
} from '../../lib/glbValidator';

interface Admin3DPreviewModalProps {
  title: string;
  url: string;
  subtitle?: string;
  onClose: () => void;
}

class PreviewErrorBoundary extends React.Component<
  { children: React.ReactNode; onError: (msg: string) => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    this.props.onError(err.message || 'Could not parse 3D model.');
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function PreviewMesh({
  url,
  onInspected,
}: {
  url: string;
  onInspected: (info: Object3DInspection) => void;
}) {
  const { scene, animations } = useGLTF(url);

  const { obj, info } = useMemo(() => {
    const copy = cloneSkinned(scene);
    const box = new THREE.Box3().setFromObject(copy);
    const size = box.isEmpty() ? new THREE.Vector3(1, 1.75, 1) : box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 1.75 / maxDim;
    copy.scale.setScalar(scale);
    const scaled = new THREE.Box3().setFromObject(copy);
    if (!scaled.isEmpty()) {
      const center = scaled.getCenter(new THREE.Vector3());
      copy.position.x -= center.x;
      copy.position.z -= center.z;
      copy.position.y -= scaled.min.y;
    }
    copy.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    return { obj: copy, info: inspectObject3D(copy, animations) };
  }, [scene, animations]);

  useEffect(() => {
    onInspected(info);
  }, [info, onInspected]);

  useEffect(() => {
    return () => {
      disposeObject3D(obj);
    };
  }, [obj]);

  return <primitive object={obj} />;
}

export function Admin3DPreviewModal({ title, url, subtitle, onClose }: Admin3DPreviewModalProps) {
  const [inspection, setInspection] = useState<Object3DInspection | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleInspected = useCallback((info: Object3DInspection) => {
    setInspection(info);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/70 p-4 backdrop-blur-sm">
      <div className="relative flex w-full max-w-3xl flex-col overflow-hidden border border-sand bg-porcelain shadow-2xl">
        <div className="flex items-center justify-between border-b border-sand px-5 py-3.5 bg-ivory">
          <div>
            <p className="text-[9px] uppercase tracking-[0.2em] text-stone">
              3D Asset Inspector · glTF 2.0
            </p>
            <h3 className="font-serif text-xl text-obsidian">{title}</h3>
            {subtitle && <p className="text-[11px] text-stone">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-sand text-obsidian hover:border-obsidian"
            aria-label="Close preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative h-[420px] w-full bg-sand-pale">
          {!inspection && !error && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-sand-pale/75">
              <Loader2 className="h-6 w-6 animate-spin text-obsidian" />
              <span className="text-[10px] uppercase tracking-[0.18em] text-obsidian">
                Loading &amp; Inspecting GLB...
              </span>
            </div>
          )}

          {error ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
              <AlertCircle className="h-7 w-7 text-amber-700" />
              <p className="font-serif text-xl text-obsidian">Failed to Load 3D Model</p>
              <p className="max-w-md text-xs text-graphite">{error}</p>
            </div>
          ) : (
            <PreviewErrorBoundary onError={setError}>
              <Canvas
                shadows
                dpr={[1, 2]}
                camera={{ position: [0, 1.05, 3.0], fov: 32 }}
                gl={{
                  antialias: true,
                  toneMapping: THREE.ACESFilmicToneMapping,
                  toneMappingExposure: 0.92,
                }}
              >
                <ambientLight intensity={0.5} />
                <directionalLight position={[3, 5, 3]} intensity={1.5} castShadow />
                <directionalLight position={[-3, 2, 2]} intensity={0.6} />
                <Environment resolution={128} frames={1}>
                  <Lightformer form="rect" intensity={2} position={[0, 5, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[6, 4, 1]} color="#fff" />
                </Environment>
                <Suspense fallback={null}>
                  <PreviewMesh url={url} onInspected={handleInspected} />
                </Suspense>
                <ContactShadows position={[0, 0, 0]} opacity={0.32} scale={4} blur={2} />
                <OrbitControls enablePan={false} enableDamping minDistance={0.9} maxDistance={5} target={[0, 0.88, 0]} />
              </Canvas>
            </PreviewErrorBoundary>
          )}
        </div>

        <div className="border-t border-sand bg-ivory px-5 py-3.5 text-xs">
          {inspection ? (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Valid glTF 2.0 Scene
                </span>
                <span className="text-[11px] text-graphite">
                  {inspection.meshCount} meshes · {inspection.triangleCount.toLocaleString()} tris ·{' '}
                  {inspection.materialCount} mats · {inspection.textureCount} textures ·{' '}
                  {inspection.boneCount} bones · {inspection.animationNames.length} anims
                </span>
              </div>
              <p className="text-[11px] text-stone">
                Binding: <strong>{inspection.bindingType}</strong> · Bounding box:{' '}
                {inspection.dimensionsMeters.width}m × {inspection.dimensionsMeters.height}m ×{' '}
                {inspection.dimensionsMeters.depth}m.{' '}
                {inspection.bindingType === 'static'
                  ? 'No skeleton found — compatible for rigid placement only, not animated skeletal fitting.'
                  : 'Skinned mesh detected — verify bone-name match against target human avatar before publishing.'}
              </p>
            </div>
          ) : (
            <p className="text-[11px] text-stone">Drag to rotate 360° · Scroll to zoom · Press Esc to close.</p>
          )}
        </div>
      </div>
    </div>
  );
}
