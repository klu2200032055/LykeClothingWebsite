import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, FileUp, Layers } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { inferLayerSlot, LAYER_LABELS } from '../../data/studioRegistry';
import { validate3DModelFile } from '../../lib/glbValidator';
import { isSupabaseConfigured } from '../../lib/supabase';
import {
  fetchGarment3DAssets,
  fetchHumanModels,
  registerGarment3DAndMap,
  saveHumanModelUrl,
  upload3DAssetFile,
} from '../../services/studioService';
import type { Garment3DAsset, GarmentLayerSlot, HumanModelAsset, Product } from '../../types';

const Admin3DPreviewModal = lazy(() =>
  import('./Admin3DPreviewModal').then((m) => ({ default: m.Admin3DPreviewModal }))
);

export function Admin3DAssets({
  products,
  onProductsChanged,
}: {
  products: Product[];
  onProductsChanged: () => void;
}) {
  const { showToast } = useToast();
  const [models, setModels] = useState<HumanModelAsset[]>([]);
  const [garmentAssets, setGarmentAssets] = useState<Garment3DAsset[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [signedRequired, setSignedRequired] = useState(false);
  const [slotOverrides, setSlotOverrides] = useState<Record<string, GarmentLayerSlot>>({});
  const [genderOverrides, setGenderOverrides] = useState<Record<string, 'male' | 'female' | 'unisex'>>({});
  const [colorOverrides, setColorOverrides] = useState<Record<string, string>>({});
  const [previewTarget, setPreviewTarget] = useState<{
    title: string;
    subtitle?: string;
    url: string;
    isBlob?: boolean;
  } | null>(null);

  const mappedCount = useMemo(() => {
    return products.filter((p) => {
      const m = garmentAssets.find((g) => g.productId === p.id);
      return Boolean(m?.modelGlbUrl || p.model3dUrl);
    }).length;
  }, [products, garmentAssets]);

  const missingCount = Math.max(0, products.length - mappedCount);
  const staticHumanCount = models.filter((m) => m.rigStandard.toLowerCase().includes('static')).length;

  const closePreview = () => {
    if (previewTarget?.isBlob) URL.revokeObjectURL(previewTarget.url);
    setPreviewTarget(null);
  };

  const reload = async () => {
    const [m, g] = await Promise.all([fetchHumanModels(), fetchGarment3DAssets()]);
    setModels(m);
    setGarmentAssets(g);
  };

  useEffect(() => {
    reload();
  }, []);

  const handleUploadHuman = async (model: HumanModelAsset, file: File) => {
    setBusyId(model.id);
    try {
      const check = await validate3DModelFile(file);
      if (!check.valid) throw new Error(check.error);

      if (!isSupabaseConfigured) {
        const blobUrl = URL.createObjectURL(file);
        setPreviewTarget({
          title: `${model.name} — Local Preview`,
          subtitle: `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB) · Validated glTF 2.0 (not saved to DB)`,
          url: blobUrl,
          isBlob: true,
        });
        showToast(
          `Validated ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB glTF 2.0). Opened local inspector — connect Supabase to persist uploads.`
        );
        return;
      }

      const uploaded = await upload3DAssetFile(file, 'humans');
      await saveHumanModelUrl({
        slug: model.slug,
        name: model.name,
        gender: model.gender,
        posterImageUrl: model.posterImageUrl,
        heightCm: model.heightCm,
        storagePath: uploaded.storagePath,
        modelGlbUrl: uploaded.publicUrl,
        licenseProvider: model.licenseProvider,
        licenseType: model.licenseType,
        isSignedUrlRequired: signedRequired,
        fileSizeBytes: uploaded.sizeBytes,
      });
      await reload();
      showToast(`Uploaded & validated human model "${file.name}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadGarment = async (product: Product, file: File) => {
    setBusyId(product.id);
    try {
      const check = await validate3DModelFile(file);
      if (!check.valid) throw new Error(check.error);

      if (!isSupabaseConfigured) {
        const blobUrl = URL.createObjectURL(file);
        setPreviewTarget({
          title: `${product.name} — Local Preview`,
          subtitle: `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB) · Validated glTF 2.0 (not saved to DB)`,
          url: blobUrl,
          isBlob: true,
        });
        showToast(
          `Validated garment ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB glTF 2.0). Opened local inspector — connect Supabase to save mapping permanently.`
        );
        return;
      }

      const uploaded = await upload3DAssetFile(file, 'garments');
      await registerGarment3DAndMap({
        productId: product.id,
        slug: `${product.slug}-3d`,
        name: `${product.name} (3D GLB)`,
        targetGender:
          genderOverrides[product.id] ||
          (product.gender === 'men' ? 'male' : product.gender === 'women' ? 'female' : 'unisex'),
        layerSlot: slotOverrides[product.id] || inferLayerSlot(product),
        modelGlbUrl: uploaded.publicUrl,
        storagePath: uploaded.storagePath,
        fileSizeBytes: uploaded.sizeBytes,
        licenseProvider: 'Store Licensed Asset',
        licenseType: 'Commercial Licence Supplied by Owner',
        hasSkinWeights: true,
        isSignedUrlRequired: signedRequired,
      });
      await reload();
      onProductsChanged();
      showToast(`Uploaded & mapped "${file.name}" to ${product.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h3 className="font-serif text-2xl text-obsidian">Licensed 3D Assets Registry</h3>
          <p className="text-xs text-stone">
            Reuses Supabase <code className="bg-sand-pale px-1">human_models</code>,{' '}
            <code className="bg-sand-pale px-1">garment_3d_assets</code>, and{' '}
            <code className="bg-sand-pale px-1">product_garment_mappings</code> tables. Validates glTF 2.0 magic bytes &amp; 50 MB limit before upload.
          </p>
        </div>

        <label className="flex items-center gap-2 border border-sand bg-porcelain px-3.5 py-2 text-xs text-obsidian">
          <input
            type="checkbox"
            checked={signedRequired}
            onChange={(e) => setSignedRequired(e.target.checked)}
            className="accent-obsidian"
          />
          Require Signed URL (private licence)
        </label>
      </div>

      {!isSupabaseConfigured && (
        <div className="flex items-start gap-2.5 border border-sand bg-sand-pale p-4 text-xs text-espresso">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Supabase is not connected yet. Selecting a file here still runs full <strong>glTF 2.0 binary validation</strong> without faking an uploaded database record. Connect <code className="bg-ivory px-1">.env</code> to persist files in the <code className="bg-ivory px-1">fashion-3d-assets</code> bucket.
          </span>
        </div>
      )}

      {/* Diagnostics Summary */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="border border-sand bg-porcelain p-4">
          <p className="text-[10px] uppercase tracking-[0.18em] text-stone">Mapped 3D Garments</p>
          <p className="mt-1 font-serif text-3xl text-obsidian">
            {mappedCount} <span className="text-base text-stone">/ {products.length}</span>
          </p>
        </div>
        <div className="border border-sand bg-porcelain p-4">
          <p className="text-[10px] uppercase tracking-[0.18em] text-stone">Missing 3D Assets</p>
          <p className="mt-1 font-serif text-3xl text-amber-900">{missingCount}</p>
        </div>
        <div className="border border-sand bg-porcelain p-4">
          <p className="text-[10px] uppercase tracking-[0.18em] text-stone">Static Base Avatars</p>
          <p className="mt-1 font-serif text-3xl text-obsidian">
            {staticHumanCount} <span className="text-xs text-stone">(rig needed for fitting)</span>
          </p>
        </div>
      </div>

      {/* Human Models */}
      <div className="space-y-3">
        <h4 className="eyebrow">Human Fashion Models ({models.length})</h4>
        <div className="grid gap-4 md:grid-cols-2">
          {models.map((m) => (
            <div key={m.id} className="flex gap-4 border border-sand bg-porcelain p-5">
              <img src={m.posterImageUrl} alt={m.name} className="h-28 object-cover bg-sand-pale" style={{ width: 84 }} />
              <div className="flex flex-1 flex-col justify-between text-xs">
                <div>
                  <p className="font-serif text-xl text-obsidian">{m.name}</p>
                  <p className="text-stone">{m.rigStandard} · {m.heightCm} cm</p>
                  <p className="mt-1 flex items-center gap-1.5">
                    {m.modelGlbUrl ? (
                      <span className="inline-flex items-center gap-1 text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" /> GLB Connected
                      </span>
                    ) : (
                      <span className="text-amber-800">Missing .glb file</span>
                    )}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {m.modelGlbUrl && (
                    <button
                      onClick={() =>
                        setPreviewTarget({
                          title: m.name,
                          subtitle: `${m.rigStandard} · ${m.licenseType}`,
                          url: m.modelGlbUrl!,
                        })
                      }
                      className="inline-flex items-center gap-1.5 border border-sand px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-obsidian hover:border-obsidian"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview 3D
                    </button>
                  )}
                  <label className="inline-flex w-fit cursor-pointer items-center gap-1.5 border border-obsidian px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-obsidian hover:bg-obsidian hover:text-ivory">
                    <FileUp className="h-3.5 w-3.5" />
                    {busyId === m.id ? 'Validating...' : 'Upload .GLB'}
                    <input
                      type="file"
                      accept=".glb,.gltf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadHuman(m, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Product Garment Mappings */}
      <div className="space-y-3">
        <h4 className="eyebrow">Product → Garment 3D Mappings ({products.length} products)</h4>
        <div className="overflow-x-auto border border-sand bg-porcelain">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sand bg-sand-pale/50 text-[10px] uppercase tracking-[0.18em] text-stone">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category / Slot</th>
                <th className="px-4 py-3">Target Model</th>
                <th className="px-4 py-3">Colour Variant</th>
                <th className="px-4 py-3">3D Asset Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-light">
              {products.map((p) => {
                const mapped = garmentAssets.find((g) => g.productId === p.id);
                const assetUrl = mapped?.modelGlbUrl || p.model3dUrl || null;
                const hasUrl = Boolean(assetUrl);
                const defaultGender = p.gender === 'men' ? 'male' : p.gender === 'women' ? 'female' : 'unisex';
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img src={p.images[0]?.url} alt="" className="h-10 w-8 object-cover bg-sand-pale" />
                        <div>
                          <p className="font-medium text-obsidian">{p.name}</p>
                          <p className="text-[10px] text-stone">{p.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={slotOverrides[p.id] || inferLayerSlot(p)}
                        onChange={(e) =>
                          setSlotOverrides((prev) => ({
                            ...prev,
                            [p.id]: e.target.value as GarmentLayerSlot,
                          }))
                        }
                        className="border border-sand bg-ivory px-2 py-1 text-[10px] uppercase tracking-[0.1em]"
                      >
                        {(Object.keys(LAYER_LABELS) as GarmentLayerSlot[]).map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={genderOverrides[p.id] || defaultGender}
                        onChange={(e) =>
                          setGenderOverrides((prev) => ({
                            ...prev,
                            [p.id]: e.target.value as 'male' | 'female' | 'unisex',
                          }))
                        }
                        className="border border-sand bg-ivory px-2 py-1 text-[10px] uppercase tracking-[0.1em]"
                      >
                        <option value="female">female (Elena)</option>
                        <option value="male">male (Julien)</option>
                        <option value="unisex">unisex</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={colorOverrides[p.id] || p.colors[0]?.name || ''}
                        onChange={(e) =>
                          setColorOverrides((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className="border border-sand bg-ivory px-2 py-1 text-[10px]"
                      >
                        {p.colors.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name} ({c.hex})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {hasUrl ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800">
                          <Layers className="h-3.5 w-3.5" /> GLB Mapped
                        </span>
                      ) : (
                        <span className="text-stone">3D asset unavailable</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {assetUrl && (
                          <button
                            onClick={() =>
                              setPreviewTarget({
                                title: p.name,
                                subtitle: `Mapped 3D Garment (${mapped ? (mapped.hasSkinWeights ? 'skinned' : 'static') : 'verify rig'})`,
                                url: assetUrl,
                              })
                            }
                            className="inline-flex items-center gap-1 border border-sand px-2.5 py-1.5 text-[10px] uppercase tracking-[0.12em] text-obsidian hover:border-obsidian"
                          >
                            <Eye className="h-3 w-3" /> Preview
                          </button>
                        )}
                        <label className="inline-flex cursor-pointer items-center gap-1.5 border border-sand px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-obsidian hover:border-obsidian">
                          <FileUp className="h-3 w-3" />
                          {busyId === p.id ? 'Validating...' : 'Inspect / Upload'}
                          <input
                            type="file"
                            accept=".glb,.gltf"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadGarment(p, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {previewTarget && (
        <Suspense fallback={null}>
          <Admin3DPreviewModal
            title={previewTarget.title}
            subtitle={previewTarget.subtitle}
            url={previewTarget.url}
            onClose={closePreview}
          />
        </Suspense>
      )}
    </div>
  );
}
