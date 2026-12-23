import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Crop,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  RefreshCw,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { inferTryOnCategory } from '../data/studioRegistry';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatCurrency } from '../lib/utils';
import { fetchProducts } from '../services/catalogService';
import {
  clearTryOnConfig,
  createTryOnJob,
  cropPhotoDataUrl,
  deleteCustomerPhoto,
  type GarmentPhotoType,
  getTryOnErrorMeta,
  HF_SPACE_ENDPOINT,
  HF_SPACE_OFFICIAL_URL,
  type HfSpaceStatus,
  loadTryOnConfig,
  saveTryOnConfig,
  testHuggingFaceConnection,
  type TryOnConnectionConfig,
  type TryOnErrorCode,
  type TryOnExecutionMode,
  type TryOnProgressUpdate,
  uploadCustomerPhoto,
} from '../services/tryOnService';
import type { CustomerPhoto, Product, TryOnCategory, TryOnJob } from '../types';

export function AiTryOnPage() {
  useDocumentTitle(
    'AI Virtual Try-On — Free Hugging Face FASHN VTON 1.5',
    'Upload your photo and try on LYKHÉ garments using the free official Hugging Face fashn-ai/fashn-vton-1.5 ZeroGPU Space.'
  );
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { addItem } = useCart();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [categoryOverride, setCategoryOverride] = useState<TryOnCategory>('tops');
  const [garmentPhotoType, setGarmentPhotoType] = useState<GarmentPhotoType>('model');
  const [numTimesteps, setNumTimesteps] = useState<number>(30);
  const [segmentationFree, setSegmentationFree] = useState(true);

  const [photo, setPhoto] = useState<CustomerPhoto | null>(null);
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoOffsetY, setPhotoOffsetY] = useState(30);
  const [consentProcessing, setConsentProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [connConfig, setConnConfig] = useState<TryOnConnectionConfig>(() => loadTryOnConfig());
  const [hfStatus, setHfStatus] = useState<HfSpaceStatus | null>(null);
  const [testingConn, setTestingConn] = useState(false);

  const [activeJob, setActiveJob] = useState<TryOnJob | null>(null);
  const [jobHistory, setJobHistory] = useState<TryOnJob[]>([]);
  const [progress, setProgress] = useState<TryOnProgressUpdate | null>(null);
  const [jobError, setJobError] = useState<{ code?: TryOnErrorCode | string; message: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const inFlightRef = useRef(false);

  useEffect(() => {
    fetchProducts().then((list) => {
      setProducts(list);
      const slug = searchParams.get('product');
      const matched = slug ? list.find((p) => p.slug === slug) : list[0];
      if (matched) {
        setSelectedProduct(matched);
        setSelectedColor(matched.colors[0]?.name || '');
        setCategoryOverride(inferTryOnCategory(matched));
      }
    });
    // Auto-check free HF Space connection status on page load
    runConnectionTest(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const tryOnEligibleProducts = useMemo(
    () => products.filter((p) => p.silhouette !== 'bag' && p.silhouette !== 'loafer'),
    [products]
  );

  const selectedGarmentImage = useMemo(() => {
    if (!selectedProduct) return '';
    return (
      selectedProduct.images.find((i) => i.colorName === selectedColor)?.url ||
      selectedProduct.images[0]?.url ||
      ''
    );
  }, [selectedProduct, selectedColor]);

  const runConnectionTest = async (notify = true) => {
    setTestingConn(true);
    try {
      const status = await testHuggingFaceConnection();
      setHfStatus(status);
      if (notify) {
        showToast(status.message, status.reachable && status.endpointVerified ? 'success' : 'error');
      }
    } finally {
      setTestingConn(false);
    }
  };

  const handleSaveConfig = () => {
    saveTryOnConfig(connConfig);
    setShowSettings(false);
    showToast(
      connConfig.mode === 'hf-free-space'
        ? 'Active Provider: Hugging Face Free Space (ZeroGPU).'
        : 'AI connection setting saved for this session.'
    );
  };

  const handleFileSelected = async (file?: File | null) => {
    if (!file) return;
    if (!consentProcessing) {
      showToast('Please check the temporary processing consent box first.', 'error');
      return;
    }
    setUploading(true);
    setJobError(null);
    setActiveJob(null);
    setPhotoZoom(1);
    setPhotoOffsetY(30);
    try {
      const uploaded = await uploadCustomerPhoto(file, true, false, user?.id);
      setPhoto(uploaded);
      showToast('Photo loaded securely. Adjust framing if needed and choose any garment.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!photo) return;
    await deleteCustomerPhoto(photo);
    setPhoto(null);
    setActiveJob(null);
    setJobHistory([]);
    setJobError(null);
    setProgress(null);
    showToast('Your photograph and try-on history have been cleared.', 'info');
  };

  const handleRunTryOn = async () => {
    if (!photo || !selectedProduct || inFlightRef.current) return;
    inFlightRef.current = true;
    setGenerating(true);
    setJobError(null);
    setProgress({ phase: 'encoding', message: 'Preparing AI Try-On request...', percent: 8 });
    try {
      const croppedPerson = await cropPhotoDataUrl(photo.previewUrl, photoZoom, photoOffsetY);
      const res = await createTryOnJob({
        photo,
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        garmentImageUrl: selectedGarmentImage,
        garmentCategory: categoryOverride,
        garmentPhotoType,
        numTimesteps,
        guidanceScale: 1.5,
        seed: 42,
        colorName: selectedColor,
        segmentationFree,
        config: connConfig,
        personDataUrlOverride: croppedPerson,
        onProgress: setProgress,
      });

      if (res.job.status === 'completed' && res.resultUrl) {
        setActiveJob(res.job);
        setJobHistory((prev) => [res.job, ...prev.filter((j) => j.id !== res.job.id)]);
        showToast(`AI try-on complete for ${selectedProduct.name}.`);
      } else if (res.error) {
        // Preserve any previous successful result on screen while showing the new error clearly!
        setJobError({ code: res.code, message: res.error });
        const meta = getTryOnErrorMeta(res.code);
        showToast(meta.title, 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected error submitting job.';
      setJobError({ code: 'UNKNOWN_INFERENCE_ERROR', message: msg });
    } finally {
      inFlightRef.current = false;
      setGenerating(false);
    }
  };

  const handleAddSelectedToBag = () => {
    if (!selectedProduct) return;
    const variant =
      selectedProduct.variants.find((v) => v.colorName === selectedColor && v.stock > 0) ||
      selectedProduct.variants.find((v) => v.stock > 0);
    if (variant) addItem(selectedProduct, variant, 1);
  };

  const isHfReady = hfStatus?.reachable && hfStatus?.endpointVerified && hfStatus?.stage === 'RUNNING';

  return (
    <div className="min-h-screen bg-ivory">
      {/* Header */}
      <section className="border-b border-sand bg-sand-pale/70 py-10">
        <div className="container-editorial flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="eyebrow">Hugging Face Free Space · FASHN VTON 1.5 (Apache 2.0)</p>
              {hfStatus && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.18em] ${
                    isHfReady
                      ? 'bg-emerald-900 text-ivory'
                      : 'bg-sand text-espresso'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isHfReady ? 'bg-emerald-300' : 'bg-amber-700'}`} />
                  {hfStatus.stage} · {hfStatus.hardware}
                </span>
              )}
            </div>
            <h1 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
              AI Virtual Try-On Studio
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-graphite">
              Connected directly to the official <strong>free</strong> <code className="bg-ivory px-1">fashn-ai/fashn-vton-1.5</code> Gradio API (<code className="bg-ivory px-1">{HF_SPACE_ENDPOINT}</code>). Zero API credits, zero Stripe charges, and zero self-hosted GPU required.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => setShowSettings((v) => !v)} className="btn-outline">
              <Settings2 className="h-3.5 w-3.5" />
              AI Connection Settings
            </button>
            <Link
              to={selectedProduct ? `/virtual-studio?product=${selectedProduct.slug}` : '/virtual-studio'}
              className="btn-primary"
            >
              <Layers className="h-3.5 w-3.5" /> 3D Studio
            </Link>
          </div>
        </div>
      </section>

      <div className="container-editorial py-10 lg:py-14 space-y-8">
        {/* AI Connection Settings Panel */}
        {showSettings && (
          <div className="border border-obsidian bg-porcelain p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-light pb-3">
              <div>
                <p className="eyebrow">Provider Configuration</p>
                <h2 className="font-serif text-2xl text-obsidian">AI Connection Settings</h2>
              </div>
              <button
                onClick={() => runConnectionTest(true)}
                disabled={testingConn}
                className="btn-outline py-2"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testingConn ? 'animate-spin' : ''}`} />
                Test Connection
              </button>
            </div>

            {/* Provider Cards */}
            <div className="grid gap-3 md:grid-cols-3">
              {(
                [
                  {
                    id: 'hf-free-space',
                    badge: 'Active · Free',
                    title: 'Hugging Face Free Space',
                    desc: 'Official fashn-ai/fashn-vton-1.5 ZeroGPU Space via live Gradio /try_on API. No credits or GPU needed.',
                  },
                  {
                    id: 'fashn-direct',
                    badge: 'Inactive · Paid Option',
                    title: 'FASHN.ai Paid API',
                    desc: 'Optional future upgrade (~$0.075/image). Never activated automatically.',
                  },
                  {
                    id: 'custom-gpu',
                    badge: 'Inactive · Self-Hosted',
                    title: 'Self-Hosted GPU Server',
                    desc: 'Optional future upgrade for services/vton-server/ (8 GB+ NVIDIA CUDA GPU).',
                  },
                ] as { id: TryOnExecutionMode; badge: string; title: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConnConfig({ ...connConfig, mode: opt.id })}
                  className={`border p-4 text-left transition-colors ${
                    connConfig.mode === opt.id ? 'border-obsidian bg-sand-pale' : 'border-sand hover:border-obsidian'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className={`text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 ${opt.id === 'hf-free-space' ? 'bg-obsidian text-ivory' : 'bg-sand-light text-stone'}`}>
                      {opt.badge}
                    </span>
                    {connConfig.mode === opt.id && <Check className="h-4 w-4 text-obsidian" />}
                  </div>
                  <p className="text-xs font-medium text-obsidian">{opt.title}</p>
                  <p className="mt-1 text-[11px] text-stone leading-relaxed">{opt.desc}</p>
                </button>
              ))}
            </div>

            {/* Active Free Space Live Diagnostics */}
            {connConfig.mode === 'hf-free-space' && (
              <div className="grid gap-4 border border-sand-light bg-ivory p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.18em] text-stone">Official Model URL</p>
                  <a
                    href={HF_SPACE_OFFICIAL_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-medium text-obsidian underline"
                  >
                    fashn-ai/fashn-vton-1.5 <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.18em] text-stone">Gradio Endpoint</p>
                  <p className="mt-1 font-mono text-obsidian">{HF_SPACE_ENDPOINT}</p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.18em] text-stone">Connection Status</p>
                  <p className="mt-1 flex items-center gap-1.5 font-medium text-obsidian">
                    {hfStatus?.endpointVerified ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                    )}
                    {hfStatus ? `${hfStatus.stage} (${hfStatus.hardware})` : 'Checking...'}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.18em] text-stone">Inference Status</p>
                  <p className="mt-1 text-obsidian">
                    {generating ? progress?.message || 'Processing...' : activeJob?.status === 'completed' ? 'Last run succeeded' : 'Idle · Ready'}
                  </p>
                </div>
                {hfStatus && (
                  <p className="sm:col-span-2 lg:col-span-4 text-[11px] text-stone border-t border-sand-light pt-2.5">
                    {hfStatus.message}{' '}
                    {hfStatus.authMessage && <span className="block mt-1 text-obsidian">{hfStatus.authMessage}</span>}
                    <span className="block mt-1">
                      Note: A free Hugging Face token does not provide unlimited ZeroGPU usage; daily GPU duration limits and shared queues still apply.
                    </span>
                  </p>
                )}
              </div>
            )}

            {connConfig.mode === 'fashn-direct' && (
              <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-9">
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">
                    Paid FASHN.ai API Key (Inactive unless you choose to enter one)
                  </label>
                  <input
                    type="password"
                    value={connConfig.fashnApiKey || ''}
                    onChange={(e) => setConnConfig({ ...connConfig, fashnApiKey: e.target.value })}
                    placeholder="fa-..."
                    className="input-boxed"
                  />
                </div>
                <button onClick={handleSaveConfig} className="btn-primary sm:col-span-3">Save</button>
              </div>
            )}

            {connConfig.mode === 'custom-gpu' && (
              <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-6">
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">GPU Server URL</label>
                  <input
                    type="url"
                    value={connConfig.customGpuUrl || ''}
                    onChange={(e) => setConnConfig({ ...connConfig, customGpuUrl: e.target.value })}
                    placeholder="http://localhost:8080/v1/try-on"
                    className="input-boxed"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Token (Optional)</label>
                  <input
                    type="password"
                    value={connConfig.customGpuToken || ''}
                    onChange={(e) => setConnConfig({ ...connConfig, customGpuToken: e.target.value })}
                    className="input-boxed"
                  />
                </div>
                <button onClick={handleSaveConfig} className="btn-primary sm:col-span-3">Save</button>
              </div>
            )}

            <div className="flex justify-between items-center border-t border-sand-light pt-3">
              <button
                onClick={() => {
                  clearTryOnConfig();
                  setConnConfig({ mode: 'hf-free-space' });
                  showToast('Reset to Hugging Face Free Space (default).');
                }}
                className="text-[10px] uppercase tracking-[0.16em] text-stone underline hover:text-obsidian"
              >
                Reset to Free Default
              </button>
              <button onClick={handleSaveConfig} className="btn-primary py-2">
                Apply Settings
              </button>
            </div>
          </div>
        )}

        {/* 3-Step Workflow */}
        <div className="grid gap-8 lg:grid-cols-12">
          {/* STEP 1: PHOTO UPLOAD & FRAMING */}
          <div className="space-y-5 lg:col-span-4">
            <div className="border border-sand bg-porcelain p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-sand-light pb-3">
                <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-obsidian">
                  Step 1 · Your Photograph
                </span>
                {photo && (
                  <button onClick={handleDeletePhoto} className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-red-800 hover:underline">
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                )}
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 border border-sand-light bg-ivory p-3 text-[11px] leading-relaxed text-graphite">
                <input
                  type="checkbox"
                  checked={consentProcessing}
                  onChange={(e) => setConsentProcessing(e.target.checked)}
                  className="mt-0.5 accent-obsidian"
                />
                <span>
                  I consent to sending this photograph to the official Hugging Face <strong>fashn-ai/fashn-vton-1.5</strong> Space strictly to generate my try-on image. <strong>Never used for training.</strong>
                </span>
              </label>

              {photo ? (
                <div className="space-y-3">
                  <div className="relative aspect-[3/4] w-full overflow-hidden border border-sand bg-sand-pale">
                    <img
                      src={photo.previewUrl}
                      alt="Uploaded customer preview"
                      className="h-full w-full object-cover transition-transform duration-200"
                      style={{ objectPosition: `50% ${photoOffsetY}%`, transform: `scale(${photoZoom})` }}
                    />
                    <span className="absolute bottom-2 left-2 bg-obsidian/75 px-2.5 py-1 text-[9px] uppercase tracking-[0.18em] text-ivory backdrop-blur-sm">
                      Reusable Across Garments
                    </span>
                  </div>

                  <div className="space-y-2 border border-sand-light bg-ivory p-3 text-[11px]">
                    <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-obsidian">
                      <Crop className="h-3 w-3" /> Crop &amp; Framing (3:4)
                    </p>
                    <div className="flex items-center gap-3">
                      <span className="w-12 text-stone">Zoom</span>
                      <input type="range" min={1} max={2} step={0.05} value={photoZoom} onChange={(e) => setPhotoZoom(Number(e.target.value))} className="flex-1 accent-obsidian" />
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="w-12 text-stone">Vertical</span>
                      <input type="range" min={0} max={100} step={1} value={photoOffsetY} onChange={(e) => setPhotoOffsetY(Number(e.target.value))} className="flex-1 accent-obsidian" />
                    </div>
                  </div>

                  <button onClick={() => fileInputRef.current?.click()} className="btn-outline w-full py-2.5">
                    Replace Photo
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex aspect-[4/5] w-full flex-col items-center justify-center border border-dashed border-stone bg-sand-pale/60 px-6 text-center transition-colors hover:border-obsidian hover:bg-sand-pale"
                  >
                    {uploading ? (
                      <Loader2 className="h-7 w-7 animate-spin text-obsidian" />
                    ) : (
                      <>
                        <Upload className="mb-3 h-7 w-7 stroke-[1.3] text-obsidian" />
                        <span className="font-serif text-xl text-obsidian">Upload Your Photograph</span>
                        <span className="mt-1.5 text-[11px] text-stone">JPG, PNG, or WebP · Max 15 MB</span>
                      </>
                    )}
                  </button>

                  <label className="flex cursor-pointer items-center justify-center gap-2 border border-obsidian py-2.5 text-[10px] font-medium uppercase tracking-[0.18em] text-obsidian hover:bg-obsidian hover:text-ivory transition-colors">
                    <Camera className="h-3.5 w-3.5" />
                    Take Photo (Mobile Camera)
                    <input type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => handleFileSelected(e.target.files?.[0])} />
                  </label>
                </div>
              )}

              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleFileSelected(e.target.files?.[0])} />

              <div className="space-y-1.5 border-t border-sand-light pt-4 text-[11px] text-stone">
                <p className="font-medium uppercase tracking-[0.16em] text-obsidian flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> Photo Guidelines
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Front-facing pose, even natural light.</li>
                  <li>Full-body or clear upper-body framing.</li>
                  <li>Clear shoulders and torso without obstructions.</li>
                </ul>
              </div>
            </div>
          </div>

          {/* STEP 2: GARMENT & GRADIO PARAMETERS */}
          <div className="space-y-5 lg:col-span-4">
            <div className="border border-sand bg-porcelain p-6 space-y-5">
              <div className="border-b border-sand-light pb-3">
                <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-obsidian">
                  Step 2 · Select LYKHÉ Garment
                </span>
              </div>

              {selectedProduct && (
                <div className="flex gap-4 border border-sand-light bg-ivory p-3.5">
                  <img src={selectedGarmentImage} alt={selectedProduct.name} className="h-24 w-20 object-cover bg-sand-pale" />
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.18em] text-stone">{selectedProduct.categoryName}</p>
                      <p className="font-serif text-lg text-obsidian">{selectedProduct.name}</p>
                      <p className="text-xs text-stone">{formatCurrency(selectedProduct.price)}</p>
                    </div>
                    <div className="flex gap-1.5 pt-2">
                      {selectedProduct.colors.map((c) => (
                        <button
                          key={c.name}
                          onClick={() => setSelectedColor(c.name)}
                          title={c.name}
                          className={`h-4 w-4 rounded-full border border-obsidian/20 ${
                            selectedColor === c.name ? 'ring-1 ring-obsidian ring-offset-1' : ''
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Exact verified /try_on parameters */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Category</label>
                  <select value={categoryOverride} onChange={(e) => setCategoryOverride(e.target.value as TryOnCategory)} className="input-boxed py-2 text-xs">
                    <option value="tops">tops (Shirts / Coats / Knits)</option>
                    <option value="bottoms">bottoms (Trousers / Skirts)</option>
                    <option value="one-pieces">one-pieces (Dresses)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Photo Type</label>
                  <select value={garmentPhotoType} onChange={(e) => setGarmentPhotoType(e.target.value as GarmentPhotoType)} className="input-boxed py-2 text-xs">
                    <option value="model">model (On Model)</option>
                    <option value="flat-lay">flat-lay (Product Flat)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Sampling Steps</label>
                  <select value={numTimesteps} onChange={(e) => setNumTimesteps(Number(e.target.value))} className="input-boxed py-2 text-xs">
                    <option value={20}>20 — Fast</option>
                    <option value={30}>30 — Balanced</option>
                    <option value={50}>50 — Highest Quality</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 pt-5 text-[11px] text-obsidian">
                  <input type="checkbox" checked={segmentationFree} onChange={(e) => setSegmentationFree(e.target.checked)} className="accent-obsidian" />
                  Segmentation Free
                </label>
              </div>

              <div className="grid max-h-[300px] grid-cols-2 gap-2.5 overflow-y-auto pr-1">
                {tryOnEligibleProducts.map((p) => {
                  const active = selectedProduct?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => {
                        setSelectedProduct(p);
                        setSelectedColor(p.colors[0]?.name || '');
                        setCategoryOverride(inferTryOnCategory(p));
                      }}
                      className={`border text-left transition-colors ${
                        active ? 'border-obsidian bg-sand-pale' : 'border-sand-light hover:border-obsidian'
                      }`}
                    >
                      <div className="aspect-[3/4] overflow-hidden bg-sand-pale">
                        <img src={p.images[0]?.url} alt={p.name} className="h-full w-full object-cover" />
                      </div>
                      <p className="p-2 font-serif text-sm leading-tight text-obsidian">{p.name}</p>
                    </button>
                  );
                })}
              </div>

              <button disabled={!photo || !selectedProduct || generating} onClick={handleRunTryOn} className="btn-primary w-full">
                {generating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {progress?.message || 'Processing on ZeroGPU...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" /> Generate Free AI Try-On
                  </>
                )}
              </button>
            </div>
          </div>

          {/* STEP 3: BEFORE / AFTER RESULT */}
          <div className="space-y-5 lg:col-span-4">
            <div className="border border-sand bg-porcelain p-6 space-y-5">
              <div className="border-b border-sand-light pb-3">
                <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-obsidian">
                  Step 3 · Before &amp; After Result
                </span>
              </div>

              {activeJob?.status === 'completed' && activeJob.resultUrl && photo ? (
                <div className="space-y-4">
                  <div className="relative aspect-[3/4] w-full overflow-hidden border border-sand bg-sand-pale select-none">
                    <img src={activeJob.resultUrl} alt="Generated FASHN VTON 1.5 try-on result" className="h-full w-full object-cover" />
                    <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}>
                      <img
                        src={photo.previewUrl}
                        alt="Original"
                        className="h-full w-full object-cover"
                        style={{ objectPosition: `50% ${photoOffsetY}%`, transform: `scale(${photoZoom})` }}
                      />
                    </div>
                    <div className="absolute bottom-0 top-0 w-0.5 bg-ivory shadow" style={{ left: `${compareSplit}%` }} />
                    <span className="absolute left-2 top-2 bg-obsidian/70 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-ivory">Before</span>
                    <span className="absolute right-2 top-2 bg-obsidian/70 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-ivory">After (AI)</span>
                  </div>
                  <input type="range" min={0} max={100} value={compareSplit} onChange={(e) => setCompareSplit(Number(e.target.value))} className="w-full accent-obsidian" aria-label="Compare before and after" />

                  {activeJob.inferenceTimeMs && (
                    <p className="text-center text-[10px] uppercase tracking-[0.16em] text-stone">
                      Generated in {(activeJob.inferenceTimeMs / 1000).toFixed(1)}s via fashn-ai/fashn-vton-1.5
                    </p>
                  )}

                  <div className="flex flex-col gap-2">
                    <button onClick={handleAddSelectedToBag} className="btn-primary w-full">
                      <ShoppingBag className="h-3.5 w-3.5" /> Add Garment to Bag
                    </button>
                    <a
                      href={activeJob.resultUrl}
                      download={`lykhe-tryon-${selectedProduct?.slug || 'result'}.png`}
                      className="btn-outline w-full"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Result PNG
                    </a>
                  </div>

                  {/* Keep previous successful result visible if a subsequent request fails */}
                  {jobError && (
                    <div className="space-y-2 border border-amber-200 bg-amber-50/70 p-3.5 text-xs">
                      <p className="flex items-center gap-1.5 font-medium text-amber-950">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {getTryOnErrorMeta(jobError.code).title}
                      </p>
                      <p className="leading-relaxed text-amber-900">{jobError.message}</p>
                      <p className="text-[11px] text-amber-800">{getTryOnErrorMeta(jobError.code).hint}</p>
                      <button
                        disabled={generating}
                        onClick={handleRunTryOn}
                        className="btn-outline py-1.5 text-[10px]"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry Latest Selection
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex aspect-[4/5] flex-col items-center justify-center border border-sand-light bg-sand-pale/50 p-6 text-center space-y-4">
                  {generating ? (
                    <>
                      <Loader2 className="h-8 w-8 animate-spin text-obsidian" />
                      <p className="font-serif text-xl text-obsidian">{progress?.message || 'Processing...'}</p>
                      {(progress?.queuePosition || progress?.etaSeconds) && (
                        <p className="text-[11px] text-graphite">
                          {progress.queuePosition ? `Queue #${progress.queuePosition}` : ''}
                          {progress.queuePosition && progress.etaSeconds ? ' · ' : ''}
                          {progress.etaSeconds ? `Est. wait ~${progress.etaSeconds}s` : ''}
                        </p>
                      )}
                      <div className="w-full max-w-[220px] h-1 bg-sand overflow-hidden">
                        <div className="h-full bg-obsidian transition-all duration-500" style={{ width: `${progress?.percent || 20}%` }} />
                      </div>
                      <p className="text-[11px] text-stone">Free ZeroGPU A10G queues typically take 15–60 seconds.</p>
                    </>
                  ) : jobError ? (
                    <>
                      <AlertCircle className="h-7 w-7 text-espresso" />
                      <p className="font-serif text-xl text-obsidian">{getTryOnErrorMeta(jobError.code).title}</p>
                      <p className="text-xs leading-relaxed text-graphite">{jobError.message}</p>
                      <p className="text-[11px] leading-relaxed text-stone">{getTryOnErrorMeta(jobError.code).hint}</p>
                      <button disabled={generating} onClick={handleRunTryOn} className="btn-primary py-2">
                        <RefreshCw className="h-3.5 w-3.5" /> Retry Request
                      </button>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-7 w-7 stroke-[1.3] text-stone-light" />
                      <p className="font-serif text-xl text-obsidian">Your AI Try-On Appears Here</p>
                      <p className="text-xs leading-relaxed text-stone">
                        Upload your photo, choose any LYKHÉ garment, and click <strong>Generate Free AI Try-On</strong>. Your uploaded photo stays ready to test multiple garments in a row.
                      </p>
                    </>
                  )}
                </div>
              )}

              {jobHistory.length > 0 && (
                <div className="space-y-2 border-t border-sand-light pt-4">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-stone">Session Results ({jobHistory.length})</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {jobHistory.map((h) => (
                      <button key={h.id} onClick={() => setActiveJob(h)} className="h-20 w-16 shrink-0 overflow-hidden border border-sand">
                        <img src={h.resultUrl} alt={h.productName} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
