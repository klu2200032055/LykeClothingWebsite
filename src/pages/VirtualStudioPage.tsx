import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  Download,
  FileUp,
  Layers,
  Link2,
  ShoppingBag,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AiDressPreviewPanel, type SelectedStudioGarment } from '../components/studio/AiDressPreviewPanel';
import {
  type ActiveGarmentLayer,
  type CameraViewPreset,
  type CanvasReadinessState,
  type CanvasSnapshotFn,
  RealHumanStage3D,
  type StudioLightingMode,
} from '../components/three/RealHumanStage3D';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { HUMAN_MODEL_REGISTRY, inferLayerSlot, LAYER_LABELS } from '../data/studioRegistry';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatCurrency } from '../lib/utils';
import { fetchProducts } from '../services/catalogService';
import { fetchGarment3DAssets, fetchHumanModels, resolveProductGlbUrl } from '../services/studioService';
import { validate3DModelFile } from '../lib/glbValidator';
import type { Garment3DAsset, GarmentLayerSlot, HumanModelAsset, Product } from '../types';

type SavedLook = {
  id: string;
  name: string;
  modelGender: 'male' | 'female';
  productIds: string[];
  total: number;
};

const SAVED_LOOKS_KEY = 'lykhe_saved_looks_v1';

export function VirtualStudioPage() {
  useDocumentTitle('Virtual Fashion Studio', 'Compose outfits on editorial fashion models, export downloadable style cards, or load live rigged GLB 3D models.');
  const [searchParams] = useSearchParams();
  const { addItem } = useCart();
  const { showToast } = useToast();

  const [models, setModels] = useState<HumanModelAsset[]>(HUMAN_MODEL_REGISTRY);
  const [garmentAssets, setGarmentAssets] = useState<Garment3DAsset[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>(HUMAN_MODEL_REGISTRY[0].id);
  const [studioTab, setStudioTab] = useState<'glb3d' | 'ai-preview' | 'lookbook'>('glb3d');
  const [aiTargetProductId, setAiTargetProductId] = useState<string | null>(null);
  const snapshotFnRef = useRef<CanvasSnapshotFn | null>(null);
  const [canvasStatus, setCanvasStatus] = useState<CanvasReadinessState>({
    phase: 'initializing',
    modelId: HUMAN_MODEL_REGISTRY[0].id,
    modelName: HUMAN_MODEL_REGISTRY[0].name.split('—')[0].trim(),
    message: 'Initializing 3D Studio canvas...',
    frameCount: 0,
  });

  const registerSnapshot = useCallback((fn: CanvasSnapshotFn | null) => {
    snapshotFnRef.current = fn;
  }, []);

  const captureCanvas: CanvasSnapshotFn = useCallback(async () => {
    if (!snapshotFnRef.current) {
      return {
        dataUrl: null,
        reason: '3D Studio canvas is initializing. Wait a moment for the model to finish loading or use Studio Portrait mode.',
      };
    }
    return snapshotFnRef.current();
  }, []);
  const [activeCategory, setActiveCategory] = useState<GarmentLayerSlot | 'all'>('all');
  const [outfit, setOutfit] = useState<Partial<Record<GarmentLayerSlot, { product: Product; colorName: string; colorHex: string; size: string; localGlb?: string }>>>({});
  const [cameraPreset, setCameraPreset] = useState<CameraViewPreset>('front');
  const [lightingMode, setLightingMode] = useState<StudioLightingMode>('daylight');
  const [autoRotate, setAutoRotate] = useState(false);
  const [localModelGlbs, setLocalModelGlbs] = useState<Record<string, string>>({});
  const [customGlbUrl, setCustomGlbUrl] = useState('');
  const [localTestGarmentGlb, setLocalTestGarmentGlb] = useState<string | null>(null);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED_LOOKS_KEY) || '[]') as SavedLook[];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    Promise.all([fetchHumanModels(), fetchProducts(), fetchGarment3DAssets()]).then(([m, p, g]) => {
      setModels(m);
      setProducts(p);
      setGarmentAssets(g);

      const paramModel = searchParams.get('model');
      if (paramModel) {
        const matched = m.find((x) => x.gender === paramModel);
        if (matched) setSelectedModelId(matched.id);
      }

      const paramProductSlug = searchParams.get('product');
      if (paramProductSlug) {
        const matchedProd = p.find((x) => x.slug === paramProductSlug);
        if (matchedProd) {
          const slot = inferLayerSlot(matchedProd);
          const color = matchedProd.colors[0] || { name: 'Obsidian', hex: '#141413' };
          setOutfit({
            [slot]: { product: matchedProd, colorName: color.name, colorHex: color.hex, size: matchedProd.sizes[0] || 'M' },
          });
          const targetG = matchedProd.gender === 'men' ? 'male' : matchedProd.gender === 'women' ? 'female' : null;
          if (targetG) {
            const matchModel = m.find((x) => x.gender === targetG);
            if (matchModel) setSelectedModelId(matchModel.id);
          }
        }
      } else {
        // Default curated starter look so the studio feels alive immediately
        const defaultCoat = p.find((x) => x.slug === 'sorbonne-double-breasted-overcoat');
        const defaultKnit = p.find((x) => x.slug === 'kildare-ribbed-cashmere-turtleneck');
        const starter: typeof outfit = {};
        if (defaultCoat) {
          starter.outerwear = { product: defaultCoat, colorName: defaultCoat.colors[0].name, colorHex: defaultCoat.colors[0].hex, size: 'S' };
        }
        if (defaultKnit) {
          starter.base_top = { product: defaultKnit, colorName: defaultKnit.colors[0].name, colorHex: defaultKnit.colors[0].hex, size: 'S' };
        }
        setOutfit(starter);
      }
    });
  }, [searchParams]);

  const activeModel = models.find((m) => m.id === selectedModelId) || models[0];

  const compatibleProducts = useMemo(() => {
    const targetGender = activeModel.gender === 'male' ? 'men' : 'women';
    return products.filter((p) => {
      const genderOk = p.gender === targetGender || p.gender === 'unisex';
      if (!genderOk) return false;
      if (activeCategory !== 'all' && inferLayerSlot(p) !== activeCategory) return false;
      return true;
    });
  }, [products, activeModel.gender, activeCategory]);

  const activeLayers: ActiveGarmentLayer[] = useMemo(() => {
    const list: ActiveGarmentLayer[] = Object.entries(outfit).map(([slot, entry]) => ({
      slot: slot as GarmentLayerSlot,
      productId: entry!.product.id,
      name: `${entry!.product.name} (${entry!.colorName})`,
      modelGlbUrl: entry!.localGlb || resolveProductGlbUrl(entry!.product, garmentAssets),
      colorHex: entry!.colorHex,
    }));
    if (localTestGarmentGlb && list.every((l) => l.modelGlbUrl !== localTestGarmentGlb)) {
      list.push({ slot: 'outerwear', productId: 'local-glb-test', name: 'Local Garment GLB', modelGlbUrl: localTestGarmentGlb });
    }
    return list;
  }, [outfit, localTestGarmentGlb, garmentAssets]);

  const outfitItems = Object.values(outfit).filter(Boolean) as NonNullable<typeof outfit[GarmentLayerSlot]>[];
  const outfitTotal = outfitItems.reduce((sum, item) => sum + item.product.price, 0);

  // Eligible garments for FASHN VTON 1.5 (excludes bags/loafers)
  const eligibleAiGarments: SelectedStudioGarment[] = useMemo(() => {
    return Object.entries(outfit)
      .filter(([, entry]) => entry && entry.product.silhouette !== 'bag' && entry.product.silhouette !== 'loafer')
      .map(([slot, entry]) => ({
        slot: slot as GarmentLayerSlot,
        product: entry!.product,
        colorName: entry!.colorName,
        colorHex: entry!.colorHex,
        size: entry!.size,
      }));
  }, [outfit]);

  const toggleProductOnModel = (product: Product) => {
    const slot = inferLayerSlot(product);
    setOutfit((prev) => {
      const next = { ...prev };
      if (next[slot]?.product.id === product.id) {
        delete next[slot];
        return next;
      }
      if (slot === 'dress') {
        delete next.base_top;
        delete next.bottom;
      } else if (slot === 'base_top' || slot === 'bottom') {
        delete next.dress;
      }
      const c = product.colors[0] || { name: 'Obsidian', hex: '#141413' };
      next[slot] = { product, colorName: c.name, colorHex: c.hex, size: product.sizes[0] || 'M' };
      return next;
    });
    if (product.silhouette !== 'bag' && product.silhouette !== 'loafer') {
      setAiTargetProductId(product.id);
    }
  };

  const handleUploadLocalGlb = async (file: File, target: 'model' | 'garment') => {
    const check = await validate3DModelFile(file);
    if (!check.valid) {
      showToast(check.error || 'Invalid 3D model file.', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    if (target === 'model') {
      setLocalModelGlbs((prev) => ({ ...prev, [activeModel.id]: url }));
      setStudioTab('glb3d');
      showToast(`Validated & mounted "${file.name}" (${(file.size / 1024 / 1024).toFixed(2)} MB) in 3D GLB Stage.`);
    } else {
      setLocalTestGarmentGlb(url);
      setStudioTab('glb3d');
      showToast(`Validated & attached garment GLB "${file.name}".`);
    }
  };

  const handleLoadGlbUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customGlbUrl.trim()) return;
    setLocalModelGlbs((prev) => ({ ...prev, [activeModel.id]: customGlbUrl.trim() }));
    setStudioTab('glb3d');
    showToast('Loading external GLB into the 3D Studio...');
  };

  const handleSaveLook = () => {
    if (outfitItems.length === 0) return;
    const look: SavedLook = {
      id: `look-${Date.now()}`,
      name: `${activeModel.gender === 'female' ? 'Elena' : 'Julien'} Edit ${savedLooks.length + 1}`,
      modelGender: activeModel.gender,
      productIds: outfitItems.map((i) => i.product.id),
      total: outfitTotal,
    };
    const next = [look, ...savedLooks].slice(0, 6);
    setSavedLooks(next);
    try {
      localStorage.setItem(SAVED_LOOKS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(`Saved "${look.name}" to your studio lookbook.`);
  };

  const handleExportStyleCard = async () => {
    if (outfitItems.length === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1400;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0E0E0D';
    ctx.fillRect(0, 0, canvas.width, 130);
    ctx.fillStyle = '#FAF8F5';
    ctx.font = '400 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('L Y K H É', 600, 76);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#D8CFC2';
    ctx.fillText('CURATED STUDIO STYLE CARD', 600, 106);

    const cols = Math.min(outfitItems.length, 3);
    const cardW = 340;
    const gap = 36;
    const startX = (1200 - (cols * cardW + (cols - 1) * gap)) / 2;

    for (let i = 0; i < Math.min(outfitItems.length, 3); i++) {
      const item = outfitItems[i];
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = item.product.images[0]?.url || '';
      await new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
      });
      const x = startX + i * (cardW + gap);
      ctx.drawImage(img, x, 200, cardW, 455);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0E0E0D';
      ctx.font = '400 28px Georgia, serif';
      ctx.fillText(item.product.name, x, 700);
      ctx.fillStyle = '#7A756C';
      ctx.font = '16px sans-serif';
      ctx.fillText(`${item.colorName} · Size ${item.size} · ${formatCurrency(item.product.price)}`, x, 730);
      ctx.fillStyle = item.colorHex;
      ctx.beginPath();
      ctx.arc(x + 12, 760, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0E0E0D';
    ctx.font = '400 32px Georgia, serif';
    ctx.fillText(`Complete Look Total: ${formatCurrency(outfitTotal)}`, 600, 920);
    ctx.fillStyle = '#7A756C';
    ctx.font = '14px sans-serif';
    ctx.fillText('Model Reference: ' + activeModel.name + ' · lykhe-atelier.com', 600, 1340);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `lykhe-style-card-${activeModel.gender}.png`;
    a.click();
    showToast('Downloaded LYKHÉ Style Card PNG.');
  };

  const handleAddOutfitToBag = () => {
    let added = 0;
    for (const item of outfitItems) {
      const variant =
        item.product.variants.find((v) => v.colorName === item.colorName && v.size === item.size) ||
        item.product.variants.find((v) => v.stock > 0);
      if (variant) {
        addItem(item.product, variant, 1);
        added++;
      }
    }
    if (added > 0) showToast(`Added ${added} outfit piece(s) to your bag.`);
  };

  const cycleLighting = () => {
    const order: StudioLightingMode[] = ['daylight', 'editorial', 'noir'];
    setLightingMode(order[(order.indexOf(lightingMode) + 1) % order.length]);
  };

  const filterMood =
    lightingMode === 'noir'
      ? 'brightness(0.76) contrast(1.16) saturate(0.82)'
      : lightingMode === 'editorial'
        ? 'sepia(0.14) saturate(1.06) brightness(0.98)'
        : 'none';

  return (
    <div className="min-h-screen bg-ivory">
      <section className="border-b border-sand bg-sand-pale/70 py-10">
        <div className="container-editorial flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="eyebrow">LYKHÉ Styling &amp; Real-GLB Stage</p>
            <h1 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
              Virtual Fashion Studio
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-graphite">
              Compose complete layered outfits right now in the <strong>Editorial Lookbook Board</strong>, export downloadable PNG style cards, or drop in any rigged <strong>.GLB</strong> model/garment in the <strong>3D GLB Stage</strong>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/ai-try-on" className="btn-primary">
              <Sparkles className="h-3.5 w-3.5" /> Try On My Photo (AI)
            </Link>
            <Link to="/style-recommendation" className="btn-outline">
              AI Style Advisor
            </Link>
          </div>
        </div>
      </section>

      <div className="container-editorial py-8 lg:py-12">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* LEFT: Workspace Canvas */}
          <div className="space-y-4 lg:col-span-7 xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border border-sand bg-porcelain p-3">
              <div className="flex flex-wrap items-center gap-2">
                {models.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setSelectedModelId(m.id)}
                    className={`px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] transition-colors ${
                      m.id === activeModel.id ? 'bg-obsidian text-ivory' : 'border border-sand text-obsidian hover:border-obsidian'
                    }`}
                  >
                    {m.gender === 'female' ? 'Female' : 'Male'} · {m.name.split('—')[0].trim()}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap border border-sand p-0.5 text-[10px] font-medium uppercase tracking-[0.16em]">
                <button
                  onClick={() => setStudioTab('glb3d')}
                  className={`px-3 py-1.5 transition-colors ${studioTab === 'glb3d' ? 'bg-obsidian text-ivory' : 'text-stone hover:text-obsidian'}`}
                >
                  3D Studio
                </button>
                <button
                  onClick={() => setStudioTab('ai-preview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 transition-colors ${studioTab === 'ai-preview' ? 'bg-obsidian text-ivory' : 'text-stone hover:text-obsidian'}`}
                >
                  <Sparkles className="h-3 w-3" />
                  AI Dress Preview
                </button>
                <button
                  onClick={() => setStudioTab('lookbook')}
                  className={`px-3 py-1.5 transition-colors ${studioTab === 'lookbook' ? 'bg-obsidian text-ivory' : 'text-stone hover:text-obsidian'}`}
                >
                  Lookbook
                </button>
              </div>
            </div>

            <div className="relative">
              {/* Keep RealHumanStage3D mounted across tab switches so WebGL canvas stays alive for instant Studio Capture */}
              <div
                className={
                  studioTab === 'glb3d'
                    ? 'space-y-4'
                    : 'pointer-events-none invisible absolute inset-x-0 top-0 -z-10 h-[560px] overflow-hidden opacity-0 sm:h-[680px]'
                }
                aria-hidden={studioTab !== 'glb3d'}
              >
                <RealHumanStage3D
                  model={activeModel}
                  localModelGlbUrl={localModelGlbs[activeModel.id] || null}
                  activeLayers={activeLayers}
                  cameraPreset={cameraPreset}
                  lightingMode={lightingMode}
                  autoRotate={autoRotate}
                  paused={studioTab !== 'glb3d'}
                  onToggleAutoRotate={() => setAutoRotate((v) => !v)}
                  onChangeCameraPreset={setCameraPreset}
                  onChangeLighting={cycleLighting}
                  onUploadLocalGlb={handleUploadLocalGlb}
                  onRegisterSnapshot={registerSnapshot}
                  onCanvasStatusChange={setCanvasStatus}
                />
              </div>

              {studioTab === 'glb3d' && (
                /* Load GLB from Direct URL */
                <form onSubmit={handleLoadGlbUrl} className="mt-4 flex flex-col gap-2 border border-sand bg-porcelain p-4 sm:flex-row">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-light" />
                    <input
                      type="url"
                      value={customGlbUrl}
                      onChange={(e) => setCustomGlbUrl(e.target.value)}
                      placeholder="Paste direct .glb URL (CC4 / Renderpeople / CLO3D)..."
                      className="input-boxed py-2.5 pl-9 text-xs"
                    />
                  </div>
                  <button type="submit" className="btn-primary py-2.5">Load .GLB</button>
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-obsidian px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.18em] text-obsidian hover:bg-obsidian hover:text-ivory">
                    <FileUp className="h-3.5 w-3.5" /> Browse File
                    <input type="file" accept=".glb,.gltf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUploadLocalGlb(f, 'model'); e.target.value = ''; }} />
                  </label>
                </form>
              )}

              {studioTab === 'ai-preview' && (
                <AiDressPreviewPanel
                  model={activeModel}
                  eligibleGarments={eligibleAiGarments}
                  activeTargetProductId={aiTargetProductId}
                  onSelectTargetProduct={setAiTargetProductId}
                  onCaptureCanvas={captureCanvas}
                  canvasStatus={canvasStatus}
                  cameraPreset={cameraPreset}
                  onBackTo3D={() => setStudioTab('glb3d')}
                  onAddToBag={(entry) => {
                    const variant =
                      entry.product.variants.find((v) => v.colorName === entry.colorName && v.size === entry.size) ||
                      entry.product.variants.find((v) => v.stock > 0);
                    if (variant) addItem(entry.product, variant, 1);
                  }}
                />
              )}

              {studioTab === 'lookbook' && (
                <div className="border border-sand bg-porcelain p-5 sm:p-7 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-stone">
                      Live Styling Canvas · {outfitItems.length} Layer(s) Selected
                    </p>
                    <button onClick={cycleLighting} className="inline-flex items-center gap-1.5 border border-sand px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-obsidian hover:border-obsidian">
                      <Sun className="h-3.5 w-3.5" /> Mood: {lightingMode}
                    </button>
                  </div>

                  <div className="grid gap-5 md:grid-cols-12">
                    {/* Editorial Model Plate */}
                    <div className="relative aspect-[3/4] overflow-hidden border border-sand bg-sand-pale md:col-span-5">
                      <img
                        src={activeModel.posterImageUrl}
                        alt={activeModel.name}
                        className="h-full w-full object-cover object-top transition-all duration-500"
                        style={{ filter: filterMood }}
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-obsidian/80 to-transparent p-4 text-ivory">
                        <p className="text-[9px] uppercase tracking-[0.2em] text-sand">Reference Model</p>
                        <p className="font-serif text-xl">{activeModel.name}</p>
                        <p className="text-[11px] text-sand-light">
                          {activeModel.heightCm} cm · {activeModel.measurements.chestCm}/{activeModel.measurements.waistCm}/{activeModel.measurements.hipCm}
                        </p>
                      </div>
                    </div>

                    {/* Interactive Multi-Layer Outfit Flat-Lay */}
                    <div className="grid grid-cols-2 gap-3.5 md:col-span-7 content-start">
                      {outfitItems.length === 0 ? (
                        <div className="col-span-2 flex min-h-[280px] flex-col items-center justify-center border border-dashed border-sand p-8 text-center">
                          <Layers className="mb-3 h-7 w-7 text-stone-light" />
                          <p className="font-serif text-2xl text-obsidian">Select garments on the right</p>
                          <p className="mt-1 text-xs text-stone">Compose coats, knitwear, trousers, dresses, and bags into a complete look.</p>
                        </div>
                      ) : (
                        outfitItems.map((entry) => (
                          <div key={entry.product.id} className="group border border-sand-light bg-ivory overflow-hidden">
                            <div className="relative aspect-[3/4] bg-sand-pale">
                              <img
                                src={entry.product.images.find((i) => i.colorName === entry.colorName)?.url || entry.product.images[0]?.url}
                                alt={entry.product.name}
                                className="h-full w-full object-cover transition-all duration-500"
                                style={{ filter: filterMood }}
                              />
                              <span
                                className="absolute bottom-2 right-2 h-4 w-4 rounded-full border border-ivory shadow"
                                style={{ backgroundColor: entry.colorHex }}
                                title={entry.colorName}
                              />
                            </div>
                            <div className="p-3">
                              <p className="font-serif text-base leading-tight text-obsidian">{entry.product.name}</p>
                              <p className="mt-0.5 text-[10px] text-stone">
                                {entry.colorName} · Size {entry.size} · {formatCurrency(entry.product.price)}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Working Studio Export Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sand-light pt-4">
                    <div className="flex flex-wrap gap-2">
                      <button onClick={handleSaveLook} disabled={outfitItems.length === 0} className="btn-outline py-2.5">
                        <Bookmark className="h-3.5 w-3.5" /> Save Look
                      </button>
                      <button onClick={handleExportStyleCard} disabled={outfitItems.length === 0} className="btn-outline py-2.5">
                        <Download className="h-3.5 w-3.5" /> Export Style Card PNG
                      </button>
                    </div>
                    <button onClick={() => setStudioTab('glb3d')} className="btn-ghost text-xs">
                      Switch to Real 3D .GLB Stage →
                    </button>
                  </div>

                  {/* Saved Looks Strip */}
                  {savedLooks.length > 0 && (
                    <div className="space-y-2 border-t border-sand-light pt-4">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-stone">Saved Studio Looks ({savedLooks.length})</p>
                      <div className="flex gap-2.5 overflow-x-auto pb-1">
                        {savedLooks.map((look) => (
                          <button
                            key={look.id}
                            onClick={() => {
                              const restored: typeof outfit = {};
                              look.productIds.forEach((pid) => {
                                const found = products.find((p) => p.id === pid);
                                if (found) {
                                  const slot = inferLayerSlot(found);
                                  restored[slot] = { product: found, colorName: found.colors[0].name, colorHex: found.colors[0].hex, size: found.sizes[0] || 'M' };
                                }
                              });
                              setOutfit(restored);
                              showToast(`Loaded "${look.name}".`);
                            }}
                            className="shrink-0 border border-sand bg-ivory px-3.5 py-2 text-left text-xs hover:border-obsidian"
                          >
                            <p className="font-serif text-base text-obsidian">{look.name}</p>
                            <p className="text-[10px] text-stone">{look.productIds.length} pcs · {formatCurrency(look.total)}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Outfit Summary & Garment Picker */}
          <div className="space-y-6 lg:col-span-5 xl:col-span-4">
            <div className="border border-sand bg-porcelain p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-sand-light pb-3">
                <h2 className="font-serif text-2xl text-obsidian">Active Outfit</h2>
                {outfitItems.length > 0 && (
                  <button onClick={() => setOutfit({})} className="text-[10px] uppercase tracking-[0.16em] text-stone underline hover:text-obsidian">Clear</button>
                )}
              </div>

              {outfitItems.length === 0 ? (
                <p className="py-2 text-xs text-stone">Select garments below to dress this look.</p>
              ) : (
                <ul className="space-y-3">
                  {Object.entries(outfit).map(([slot, entry]) => {
                    if (!entry) return null;
                    return (
                      <li key={slot} className="space-y-2 border border-sand-light bg-ivory p-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex gap-3">
                            <img src={entry.product.images[0]?.url} alt="" className="h-14 w-11 object-cover bg-sand-pale" />
                            <div>
                              <p className="text-[9px] uppercase tracking-[0.18em] text-stone">{LAYER_LABELS[slot as GarmentLayerSlot]}</p>
                              <p className="font-serif text-base text-obsidian">{entry.product.name}</p>
                              <p className="text-stone">{formatCurrency(entry.product.price)}</p>
                              <p className="mt-0.5 text-[9px] uppercase tracking-[0.14em] text-stone">
                                {resolveProductGlbUrl(entry.product, garmentAssets) || entry.localGlb ? '3D GLB Ready' : '3D asset unavailable'}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => setOutfit((prev) => { const n = { ...prev }; delete n[slot as GarmentLayerSlot]; return n; })}
                            className="text-stone hover:text-obsidian"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex gap-1.5">
                            {entry.product.colors.map((c) => (
                              <button
                                key={c.name}
                                onClick={() => setOutfit((prev) => ({ ...prev, [slot]: { ...entry, colorName: c.name, colorHex: c.hex } }))}
                                className={`h-4 w-4 rounded-full border border-obsidian/20 ${entry.colorName === c.name ? 'ring-1 ring-obsidian ring-offset-1' : ''}`}
                                style={{ backgroundColor: c.hex }}
                              />
                            ))}
                          </div>
                          <select
                            value={entry.size}
                            onChange={(e) => setOutfit((prev) => ({ ...prev, [slot]: { ...entry, size: e.target.value } }))}
                            className="border border-sand bg-porcelain px-2 py-1 text-[10px]"
                          >
                            {entry.product.sizes.map((sz) => <option key={sz} value={sz}>Size {sz}</option>)}
                          </select>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {outfitItems.length > 0 && (
                <div className="space-y-2.5 border-t border-sand-light pt-3">
                  <div className="flex justify-between text-sm font-medium text-obsidian">
                    <span>Look Total</span>
                    <span>{formatCurrency(outfitTotal)}</span>
                  </div>
                  <button onClick={handleAddOutfitToBag} className="btn-primary w-full">
                    <ShoppingBag className="h-3.5 w-3.5" /> Add Complete Look to Bag
                  </button>
                  <button
                    onClick={() => setStudioTab('ai-preview')}
                    className="btn-outline w-full"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Preview on {activeModel.name.split('—')[0].trim()} (Free AI)
                  </button>
                  <Link to={`/ai-try-on?product=${outfitItems[0].product.slug}`} className="btn-ghost w-full text-[10px]">
                    <Camera className="h-3.5 w-3.5" /> Try On My Own Photo →
                  </Link>
                </div>
              )}
            </div>

            {/* Garment Picker */}
            <div className="border border-sand bg-porcelain p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-serif text-2xl text-obsidian">Store Garments</h3>
                <span className="text-[9px] uppercase tracking-[0.14em] text-stone">
                  {products.filter((p) => resolveProductGlbUrl(p, garmentAssets)).length}/{products.length} 3D GLB
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-stone">
                Products with a mapped <code className="bg-sand-pale px-1">.glb</code> fit directly onto the 3D stage. Other items use <strong>AI Dress Preview</strong> (2D photorealistic try-on) until rigged garment GLBs are uploaded.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'outerwear', 'base_top', 'bottom', 'dress', 'footwear', 'accessory'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`border px-2.5 py-1.5 text-[10px] uppercase tracking-[0.14em] ${
                      activeCategory === cat ? 'border-obsidian bg-obsidian text-ivory' : 'border-sand text-stone hover:border-obsidian'
                    }`}
                  >
                    {cat === 'all' ? 'All' : LAYER_LABELS[cat].split(' ')[0]}
                  </button>
                ))}
              </div>
              <div className="grid max-h-[440px] grid-cols-2 gap-3 overflow-y-auto pr-1">
                {compatibleProducts.map((product) => {
                  const slot = inferLayerSlot(product);
                  const isSelected = outfit[slot]?.product.id === product.id;
                  return (
                    <button
                      key={product.id}
                      onClick={() => toggleProductOnModel(product)}
                      className={`border text-left transition-colors ${isSelected ? 'border-obsidian bg-sand-pale' : 'border-sand-light hover:border-obsidian'}`}
                    >
                      <div className="relative aspect-[3/4] overflow-hidden bg-sand-pale">
                        <img src={product.images[0]?.url} alt={product.name} className="h-full w-full object-cover" />
                        {isSelected && (
                          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center bg-obsidian text-ivory">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="font-serif text-sm leading-tight text-obsidian">{product.name}</p>
                        <p className="mt-0.5 text-[11px] text-stone">{formatCurrency(product.price)}</p>
                        <p className="mt-1 text-[8px] uppercase tracking-[0.14em] text-stone-light">
                          {resolveProductGlbUrl(product, garmentAssets) ? '3D GLB Ready' : 'AI Preview · No 3D GLB'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
