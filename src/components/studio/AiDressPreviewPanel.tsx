import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { inferTryOnCategory } from '../../data/studioRegistry';
import { formatCurrency } from '../../lib/utils';
import {
  createTryOnJob,
  type GarmentPhotoType,
  getTryOnErrorMeta,
  HF_SPACE_ENDPOINT,
  HF_SPACE_OFFICIAL_URL,
  type HfSpaceStatus,
  loadTryOnConfig,
  testHuggingFaceConnection,
  type TryOnErrorCode,
  type TryOnProgressUpdate,
} from '../../services/tryOnService';
import type {
  CameraViewPreset,
  CanvasReadinessState,
  CanvasSnapshotFn,
} from '../three/RealHumanStage3D';
import type { CustomerPhoto, GarmentLayerSlot, HumanModelAsset, Product, TryOnJob } from '../../types';

export interface SelectedStudioGarment {
  slot: GarmentLayerSlot;
  product: Product;
  colorName: string;
  colorHex: string;
  size: string;
}

interface AiDressPreviewPanelProps {
  model: HumanModelAsset;
  eligibleGarments: SelectedStudioGarment[];
  activeTargetProductId: string | null;
  onSelectTargetProduct: (productId: string) => void;
  onCaptureCanvas: CanvasSnapshotFn;
  canvasStatus: CanvasReadinessState;
  cameraPreset: CameraViewPreset;
  onBackTo3D: () => void;
  onAddToBag: (entry: SelectedStudioGarment) => void;
}

export function AiDressPreviewPanel({
  model,
  eligibleGarments,
  activeTargetProductId,
  onSelectTargetProduct,
  onCaptureCanvas,
  canvasStatus,
  cameraPreset,
  onBackTo3D,
  onAddToBag,
}: AiDressPreviewPanelProps) {
  const [sourceMode, setSourceMode] = useState<'portrait' | 'canvas'>('portrait');
  const [garmentPhotoType, setGarmentPhotoType] = useState<GarmentPhotoType>('model');
  const [numTimesteps, setNumTimesteps] = useState<number>(20);
  const [seed, setSeed] = useState<number>(42);

  const [hfStatus, setHfStatus] = useState<HfSpaceStatus | null>(null);
  const [generating, setGenerating] = useState(false);
  const inFlightRef = useRef(false);
  const [capturingSnapshot, setCapturingSnapshot] = useState(false);
  const [snapshotPreview, setSnapshotPreview] = useState<{
    modelId: string;
    dataUrl: string;
  } | null>(null);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [progress, setProgress] = useState<TryOnProgressUpdate | null>(null);
  const [error, setError] = useState<{ code?: TryOnErrorCode | string; message: string } | null>(null);

  const [previewResult, setPreviewResult] = useState<{
    key: string;
    job: TryOnJob;
    personUsedUrl: string;
    resultUrl: string;
  } | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);

  const shortModelName = model.name.split('—')[0].trim();
  const isCanvasForCurrentModel = canvasStatus.modelId === model.id;
  const isCanvasReady = isCanvasForCurrentModel && canvasStatus.phase === 'ready';
  const isCanvasLoading =
    sourceMode === 'canvas' &&
    (!isCanvasForCurrentModel ||
      canvasStatus.phase === 'initializing' ||
      canvasStatus.phase === 'loading-model' ||
      canvasStatus.phase === 'rendering-frame');
  const isCanvasUnavailable =
    sourceMode === 'canvas' &&
    isCanvasForCurrentModel &&
    (canvasStatus.phase === 'error' || canvasStatus.phase === 'unavailable');

  const refreshSnapshotPreview = useCallback(async () => {
    setCapturingSnapshot(true);
    setSnapshotError(null);
    const snap = await onCaptureCanvas();
    setCapturingSnapshot(false);
    if (snap.dataUrl) {
      setSnapshotPreview({ modelId: model.id, dataUrl: snap.dataUrl });
    } else {
      setSnapshotPreview(null);
      setSnapshotError(
        snap.reason ||
          `Could not capture ${shortModelName} from the 3D stage. Use Studio Portrait mode instead.`
      );
    }
  }, [onCaptureCanvas, model.id, shortModelName]);

  // Auto-capture a live preview frame whenever 3D Snapshot mode is active and the selected model finishes rendering
  useEffect(() => {
    if (sourceMode !== 'canvas') {
      setSnapshotError(null);
      return;
    }
    if (!isCanvasReady) {
      setSnapshotPreview((prev) => (prev?.modelId === model.id ? prev : null));
      return;
    }
    let cancelled = false;
    setCapturingSnapshot(true);
    setSnapshotError(null);
    onCaptureCanvas().then((snap) => {
      if (cancelled) return;
      setCapturingSnapshot(false);
      if (snap.dataUrl) {
        setSnapshotPreview({ modelId: model.id, dataUrl: snap.dataUrl });
      } else {
        setSnapshotPreview(null);
        setSnapshotError(snap.reason || 'Could not capture 3D frame.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sourceMode, isCanvasReady, model.id, cameraPreset, onCaptureCanvas]);

  const targetEntry = useMemo(() => {
    if (eligibleGarments.length === 0) return null;
    return (
      eligibleGarments.find((g) => g.product.id === activeTargetProductId) ||
      eligibleGarments[0]
    );
  }, [eligibleGarments, activeTargetProductId]);

  const garmentImageUrl = useMemo(() => {
    if (!targetEntry) return '';
    return (
      targetEntry.product.images.find((i) => i.colorName === targetEntry.colorName)?.url ||
      targetEntry.product.images[0]?.url ||
      ''
    );
  }, [targetEntry]);

  // Unique cache-invalidation key tied to model + garment + color + image source
  const currentKey = targetEntry
    ? `${model.id}::${targetEntry.product.id}::${targetEntry.colorName}::${sourceMode}`
    : '';

  const isPreviewCurrent = Boolean(previewResult && previewResult.key === currentKey);

  // Immediately invalidate stale result when user switches model, product, color, or source
  useEffect(() => {
    if (previewResult && previewResult.key !== currentKey) {
      if (previewResult.resultUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewResult.resultUrl);
      }
      setPreviewResult(null);
      setCompareMode(false);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey]);

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      if (previewResult?.resultUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewResult.resultUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Check free Hugging Face Space status on mount
  useEffect(() => {
    testHuggingFaceConnection().then(setHfStatus).catch(() => null);
  }, []);

  const handleGenerate = async (regenerate = false) => {
    if (!targetEntry || !garmentImageUrl || inFlightRef.current) return;
    inFlightRef.current = true;
    setGenerating(true);
    setError(null);

    const runSeed = regenerate ? Math.floor(Math.random() * 99999) + 1 : seed;
    if (regenerate) setSeed(runSeed);

    try {
      let personImageUrl = model.posterImageUrl;
      let personOverride: string | undefined;

      if (sourceMode === 'canvas') {
        if (!isCanvasReady) {
          setError({
            code: canvasStatus.phase === 'error' || canvasStatus.phase === 'unavailable' ? 'INVALID_INPUT' : 'UNKNOWN_INFERENCE_ERROR',
            message:
              canvasStatus.phase === 'error' || canvasStatus.phase === 'unavailable'
                ? `${canvasStatus.message}`
                : `Still ${canvasStatus.phase === 'rendering-frame' ? 'preparing studio capture' : 'loading 3D model'} for ${shortModelName}. Wait a moment for "Ready to capture" or switch to Studio Portrait.`,
          });
          return;
        }

        setProgress({
          phase: 'encoding',
          message: `Preparing studio capture for ${shortModelName}...`,
          percent: 8,
        });
        const snap = await onCaptureCanvas();
        if (!snap.dataUrl) {
          setError({
            code: 'INVALID_INPUT',
            message:
              snap.reason ||
              `Could not capture a valid 3D frame for ${shortModelName}. Switch to Studio Portrait mode or wait for the 3D model to finish loading.`,
          });
          return;
        }
        setSnapshotPreview({ modelId: model.id, dataUrl: snap.dataUrl });
        personOverride = snap.dataUrl;
        personImageUrl = snap.dataUrl;
      }

      setProgress({
        phase: 'encoding',
        message: `Preparing AI Try-On for ${shortModelName} & ${targetEntry.product.name}...`,
        percent: 14,
      });

      // Reuse exact existing free Hugging Face FASHN VTON 1.5 service (zero duplicate API code)
      const config = loadTryOnConfig();
      const syntheticPhoto: CustomerPhoto = {
        id: `studio-model-${model.id}`,
        previewUrl: personImageUrl,
        originalFilename: `${model.slug}.jpg`,
        mimeType: 'image/jpeg',
        fileSizeBytes: 0,
        consentProcessing: true,
        consentModelTraining: false,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        isLocalOnly: true,
      };

      const res = await createTryOnJob({
        photo: syntheticPhoto,
        productId: targetEntry.product.id,
        productName: targetEntry.product.name,
        garmentImageUrl,
        garmentCategory: inferTryOnCategory(targetEntry.product),
        garmentPhotoType,
        numTimesteps,
        guidanceScale: 1.5,
        seed: runSeed,
        colorName: targetEntry.colorName,
        segmentationFree: true,
        // Keep free HF Space active; never silently switch to paid provider
        config: { mode: config.mode === 'hf-free-space' ? 'hf-free-space' : 'hf-free-space' },
        personDataUrlOverride: personOverride,
        onProgress: setProgress,
      });

      if (res.job.status === 'completed' && res.resultUrl) {
        setPreviewResult({
          key: currentKey,
          job: res.job,
          personUsedUrl: personImageUrl,
          resultUrl: res.resultUrl,
        });
      } else {
        // Keep any existing valid previewResult visible when a regeneration fails!
        setError({
          code: res.code,
          message: res.error || res.job.errorMessage || 'Hugging Face inference could not complete.',
        });
      }
    } catch (err) {
      setError({
        code: 'UNKNOWN_INFERENCE_ERROR',
        message: err instanceof Error ? err.message : 'Unexpected error generating AI preview.',
      });
    } finally {
      inFlightRef.current = false;
      setGenerating(false);
    }
  };

  const activeInputPreviewUrl =
    sourceMode === 'canvas'
      ? snapshotPreview?.modelId === model.id
        ? snapshotPreview.dataUrl
        : null
      : model.posterImageUrl;

  const generateButtonLabel = generating
    ? progress?.phase === 'encoding' || progress?.phase === 'uploading'
      ? 'Preparing AI Try-On...'
      : 'Generating result...'
    : sourceMode === 'canvas' && isCanvasLoading
      ? canvasStatus.phase === 'rendering-frame'
        ? 'Preparing studio capture...'
        : 'Loading 3D model...'
      : sourceMode === 'canvas' && isCanvasUnavailable
        ? '3D Capture Unavailable'
        : 'Generate Preview';

  return (
    <div className="border border-sand bg-porcelain overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand bg-ivory px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 bg-obsidian px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.2em] text-ivory">
            <Sparkles className="h-3 w-3" /> 2D AI Dress Preview
          </span>
          <span className="text-[11px] text-stone">
            Static generated image · Powered by free{' '}
            <a
              href={HF_SPACE_OFFICIAL_URL}
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-obsidian"
            >
              fashn-ai/fashn-vton-1.5
            </a>{' '}
            (<code className="text-[10px]">{HF_SPACE_ENDPOINT}</code>)
          </span>
        </div>

        <button
          onClick={onBackTo3D}
          className="inline-flex items-center gap-1.5 border border-sand px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-obsidian hover:border-obsidian transition-colors"
        >
          <ArrowLeft className="h-3 w-3" />
          Return to 3D Studio
        </button>
      </div>

      {/* Main Viewing Area */}
      <div className="grid lg:grid-cols-12">
        {/* Large Preview Canvas */}
        <div className="relative flex min-h-[500px] items-center justify-center bg-sand-pale p-5 sm:min-h-[600px] lg:col-span-8">
          {generating ? (
            <div className="flex flex-col items-center justify-center gap-4 px-6 text-center max-w-sm">
              <Loader2 className="h-9 w-9 animate-spin text-obsidian" />
              <div className="space-y-1.5">
                <p className="font-serif text-2xl font-light text-obsidian">
                  Dressing {model.name.split('—')[0].trim()}...
                </p>
                <p className="text-xs text-graphite">
                  {progress?.message || 'Waiting in free Hugging Face ZeroGPU queue...'}
                </p>
                {(progress?.queuePosition || progress?.etaSeconds) && (
                  <p className="text-[11px] text-stone">
                    {progress.queuePosition ? `Queue #${progress.queuePosition}` : ''}
                    {progress.queuePosition && progress.etaSeconds ? ' · ' : ''}
                    {progress.etaSeconds ? `Est. wait ~${progress.etaSeconds}s` : ''}
                  </p>
                )}
              </div>
              <div className="h-1 w-full max-w-[240px] bg-sand overflow-hidden">
                <div
                  className="h-full bg-obsidian transition-all duration-500"
                  style={{ width: `${progress?.percent || 20}%` }}
                />
              </div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-stone">
                Free ZeroGPU A10G · Typically 15–55 seconds
              </p>
            </div>
          ) : isPreviewCurrent && previewResult ? (
            <div className="w-full max-w-md space-y-3">
              <div className="relative aspect-[3/4] w-full overflow-hidden border border-sand bg-ivory shadow-sm select-none">
                <img
                  src={previewResult.resultUrl}
                  alt={`${model.name} wearing ${targetEntry?.product.name}`}
                  className="h-full w-full object-cover"
                />
                {compareMode && (
                  <>
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                    >
                      <img
                        src={previewResult.personUsedUrl}
                        alt={model.name}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div
                      className="absolute bottom-0 top-0 w-0.5 bg-ivory shadow"
                      style={{ left: `${compareSplit}%` }}
                    />
                    <span className="absolute left-2 top-2 bg-obsidian/70 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-ivory">
                      Before
                    </span>
                    <span className="absolute right-2 top-2 bg-obsidian/70 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-ivory">
                      After (AI)
                    </span>
                  </>
                )}
              </div>

              {compareMode && (
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={compareSplit}
                  onChange={(e) => setCompareSplit(Number(e.target.value))}
                  className="w-full accent-obsidian"
                  aria-label="Compare before and after"
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-[0.16em] text-stone">
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Result ready · 2D AI
                  {previewResult.job.inferenceTimeMs
                    ? ` · ${(previewResult.job.inferenceTimeMs / 1000).toFixed(1)}s`
                    : ''}
                </span>
                <button
                  onClick={() => setCompareMode((v) => !v)}
                  className="text-obsidian underline underline-offset-4 hover:text-stone"
                >
                  {compareMode ? 'Hide Comparison' : 'Compare Before / After'}
                </button>
              </div>

              {/* Preserve successful image while reporting if a later regeneration failed */}
              {error && (
                <div className="space-y-2 border border-amber-200 bg-amber-50/85 p-3.5 text-left text-xs">
                  <p className="flex items-center gap-1.5 font-medium text-amber-950">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {getTryOnErrorMeta(error.code).title}
                  </p>
                  <p className="leading-relaxed text-amber-900">{error.message}</p>
                  <p className="text-[11px] text-amber-800">{getTryOnErrorMeta(error.code).hint}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      disabled={generating}
                      onClick={() => handleGenerate(true)}
                      className="btn-outline py-1.5 text-[10px]"
                    >
                      <RefreshCw className="h-3 w-3" /> Retry Regeneration
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : error ? (
            <div className="flex max-w-md flex-col items-center justify-center gap-3 border border-sand bg-porcelain p-8 text-center">
              <AlertCircle className="h-8 w-8 text-espresso" />
              <p className="font-serif text-2xl font-light text-obsidian">
                {getTryOnErrorMeta(error.code).title}
              </p>
              <p className="text-xs leading-relaxed text-graphite">{error.message}</p>
              <p className="text-[11px] leading-relaxed text-stone">
                {getTryOnErrorMeta(error.code).hint}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button disabled={generating} onClick={() => handleGenerate(false)} className="btn-primary py-2.5">
                  <RefreshCw className="h-3.5 w-3.5" /> Retry Preview
                </button>
                {sourceMode === 'canvas' && (
                  <button
                    onClick={() => {
                      setSourceMode('portrait');
                      setError(null);
                    }}
                    className="btn-outline py-2.5"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Use Studio Portrait
                  </button>
                )}
                <a
                  href={HF_SPACE_OFFICIAL_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline py-2.5"
                >
                  Check HF Space <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : (
            <div className="flex w-full max-w-lg flex-col items-center gap-6 text-center">
              {/* Honest Side-by-Side Input Preview (Model + Selected Garment) */}
              <div className="grid w-full grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="relative aspect-[3/4] overflow-hidden border border-sand bg-ivory">
                    {activeInputPreviewUrl ? (
                      <img
                        src={activeInputPreviewUrl}
                        alt={
                          sourceMode === 'canvas'
                            ? `${shortModelName} 3D studio snapshot`
                            : model.name
                        }
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                        {isCanvasLoading || capturingSnapshot ? (
                          <>
                            <Loader2 className="h-6 w-6 animate-spin text-obsidian" />
                            <p className="text-[11px] font-medium text-obsidian">
                              {canvasStatus.phase === 'rendering-frame' || capturingSnapshot
                                ? 'Preparing studio capture'
                                : 'Loading 3D model'}
                            </p>
                            <p className="text-[10px] text-stone">
                              {shortModelName} is rendering in the 3D stage...
                            </p>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-6 w-6 text-amber-700" />
                            <p className="text-[11px] text-obsidian">
                              {snapshotError || canvasStatus.message}
                            </p>
                            <button
                              onClick={() => setSourceMode('portrait')}
                              className="mt-1 border border-obsidian px-3 py-1.5 text-[9px] uppercase tracking-[0.16em] text-obsidian hover:bg-obsidian hover:text-ivory"
                            >
                              Use Studio Portrait
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    {sourceMode === 'canvas' && activeInputPreviewUrl && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 bg-obsidian/75 px-2 py-0.5 text-[9px] uppercase tracking-[0.14em] text-ivory">
                        <CheckCircle2 className="h-2.5 w-2.5" /> 3D Capture
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-stone">
                    {sourceMode === 'canvas'
                      ? `3D Capture: ${shortModelName}`
                      : `Portrait: ${shortModelName}`}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="aspect-[3/4] overflow-hidden border border-sand bg-ivory">
                    {targetEntry ? (
                      <img
                        src={garmentImageUrl}
                        alt={targetEntry.product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center p-4 text-xs text-stone">
                        Select a clothing item
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-stone truncate">
                    {targetEntry ? targetEntry.product.name : 'No garment selected'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-serif text-2xl font-light text-obsidian">
                  {sourceMode === 'canvas' && isCanvasLoading
                    ? canvasStatus.phase === 'rendering-frame'
                      ? 'Preparing studio capture'
                      : 'Loading 3D model'
                    : sourceMode === 'canvas' && isCanvasUnavailable
                      ? '3D Capture Unavailable'
                      : 'Ready to capture & generate'}
                </p>
                <p className="text-xs text-graphite">
                  {sourceMode === 'canvas' && isCanvasLoading ? (
                    <>
                      Waiting for <strong>{shortModelName}</strong> to finish rendering a valid WebGL frame, or switch to{' '}
                      <button
                        onClick={() => setSourceMode('portrait')}
                        className="underline underline-offset-2 text-obsidian"
                      >
                        Studio Portrait
                      </button>{' '}
                      to generate immediately.
                    </>
                  ) : (
                    <>
                      Click <strong>Generate Preview</strong> to dress{' '}
                      <strong>{shortModelName}</strong> in the selected catalogue photograph using the free official FASHN VTON 1.5 Space.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Controls Sidebar */}
        <div className="flex flex-col justify-between gap-6 border-t border-sand bg-porcelain p-5 lg:col-span-4 lg:border-l lg:border-t-0">
          <div className="space-y-5">
            {/* Active Selection Summary */}
            <div className="space-y-2 border-b border-sand-light pb-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-stone">
                Active Model &amp; Garment
              </p>
              <p className="font-serif text-2xl text-obsidian">{model.name}</p>
              {targetEntry ? (
                <div className="flex items-center gap-3 pt-1">
                  <img
                    src={garmentImageUrl}
                    alt={targetEntry.product.name}
                    className="h-14 w-11 object-cover bg-sand-pale border border-sand-light"
                  />
                  <div className="text-xs">
                    <p className="font-medium text-obsidian">{targetEntry.product.name}</p>
                    <div className="flex items-center gap-1.5 text-stone">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-obsidian/20"
                        style={{ backgroundColor: targetEntry.colorHex }}
                      />
                      <span>{targetEntry.colorName}</span>
                    </div>
                    <p className="text-obsidian">{formatCurrency(targetEntry.product.price)}</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-amber-800">
                  Select a dress, coat, knit, shirt, or trouser from the panel on the right. (Bags and footwear are not supported by FASHN VTON 1.5.)
                </p>
              )}
            </div>

            {/* Multiple layer selector */}
            {eligibleGarments.length > 1 && (
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-[0.18em] text-stone">
                  Choose Layer to Preview
                </p>
                <div className="flex flex-col gap-1.5">
                  {eligibleGarments.map((g) => {
                    const active = targetEntry?.product.id === g.product.id;
                    return (
                      <button
                        key={g.product.id}
                        onClick={() => onSelectTargetProduct(g.product.id)}
                        className={`flex items-center justify-between border px-3 py-2 text-left text-xs transition-colors ${
                          active ? 'border-obsidian bg-sand-pale text-obsidian' : 'border-sand-light text-stone hover:border-obsidian'
                        }`}
                      >
                        <span className="truncate">{g.product.name}</span>
                        <span className="ml-2 text-[9px] uppercase tracking-[0.14em]">{g.colorName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Human Source Image Mode */}
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.18em] text-stone">
                Model Image Source
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <button
                  onClick={() => setSourceMode('portrait')}
                  className={`flex items-center justify-center gap-1.5 border py-2 uppercase tracking-[0.12em] ${
                    sourceMode === 'portrait' ? 'border-obsidian bg-obsidian text-ivory' : 'border-sand text-stone hover:border-obsidian'
                  }`}
                >
                  <ImageIcon className="h-3 w-3" /> Studio Portrait
                </button>
                <button
                  onClick={() => setSourceMode('canvas')}
                  className={`flex items-center justify-center gap-1.5 border py-2 uppercase tracking-[0.12em] ${
                    sourceMode === 'canvas' ? 'border-obsidian bg-obsidian text-ivory' : 'border-sand text-stone hover:border-obsidian'
                  }`}
                >
                  <Camera className="h-3 w-3" /> 3D Snapshot
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] text-stone leading-relaxed">
                <span>
                  {sourceMode === 'portrait'
                    ? `Uses ${shortModelName}’s dedicated editorial portrait (no 3D canvas needed).`
                    : isCanvasReady
                      ? `Ready to capture ${shortModelName} (${cameraPreset} view) on a matching opaque studio backdrop.`
                      : canvasStatus.message}
                </span>
                {sourceMode === 'canvas' && isCanvasReady && (
                  <button
                    onClick={refreshSnapshotPreview}
                    disabled={capturingSnapshot}
                    className="shrink-0 text-obsidian underline underline-offset-2 hover:text-stone"
                  >
                    Refresh
                  </button>
                )}
              </div>
              {sourceMode === 'canvas' && (
                <div
                  className={`flex items-center gap-2 border px-2.5 py-1.5 text-[10px] ${
                    isCanvasReady
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                      : isCanvasUnavailable
                        ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                        : 'border-sand-light bg-ivory text-graphite'
                  }`}
                >
                  {isCanvasReady ? (
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                  ) : isCanvasUnavailable ? (
                    <AlertCircle className="h-3 w-3 shrink-0" />
                  ) : (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                  )}
                  <span className="truncate">
                    {isCanvasReady
                      ? 'Ready to capture'
                      : isCanvasUnavailable
                        ? canvasStatus.message
                        : canvasStatus.phase === 'rendering-frame'
                          ? 'Preparing studio capture'
                          : 'Loading 3D model'}
                  </span>
                </div>
              )}
            </div>

            {/* Inference Controls */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="mb-1 block text-[9px] uppercase tracking-[0.16em] text-stone">
                  Photo Type
                </label>
                <select
                  value={garmentPhotoType}
                  onChange={(e) => setGarmentPhotoType(e.target.value as GarmentPhotoType)}
                  className="input-boxed py-1.5 text-xs"
                >
                  <option value="model">model</option>
                  <option value="flat-lay">flat-lay</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[9px] uppercase tracking-[0.16em] text-stone">
                  Steps
                </label>
                <select
                  value={numTimesteps}
                  onChange={(e) => setNumTimesteps(Number(e.target.value))}
                  className="input-boxed py-1.5 text-xs"
                >
                  <option value={20}>20 (Fast)</option>
                  <option value={30}>30 (Balanced)</option>
                  <option value={50}>50 (Quality)</option>
                </select>
              </div>
            </div>

            {/* Live Space Status */}
            {hfStatus && (
              <div className="space-y-1 border border-sand-light bg-ivory px-3 py-2 text-[10px] text-graphite">
                <div className="flex items-center gap-2">
                  {hfStatus.endpointVerified && hfStatus.stage === 'RUNNING' && hfStatus.authenticated !== false ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  )}
                  <span>
                    HF Space: <strong>{hfStatus.stage}</strong> ({hfStatus.hardware})
                  </span>
                </div>
                {typeof hfStatus.tokenConfigured === 'boolean' && (
                  <p className="pl-5 text-[9px] text-stone">
                    {hfStatus.authenticated
                      ? `Token authenticated (${hfStatus.accountTier === 'pro' ? 'Pro' : 'Free'} tier — ZeroGPU limits apply)`
                      : hfStatus.tokenConfigured
                        ? 'HF_TOKEN authentication failed — verify .env'
                        : 'Unauthenticated (shared IP limits)'}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="space-y-2.5 border-t border-sand-light pt-4">
            <button
              disabled={
                !targetEntry ||
                generating ||
                (sourceMode === 'canvas' && (!isCanvasReady || capturingSnapshot))
              }
              onClick={() => handleGenerate(false)}
              className="btn-primary w-full"
            >
              {generating || (sourceMode === 'canvas' && (isCanvasLoading || capturingSnapshot)) ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {generateButtonLabel}
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" /> {generateButtonLabel}
                </>
              )}
            </button>

            {isPreviewCurrent && previewResult && (
              <>
                <button
                  disabled={generating}
                  onClick={() => handleGenerate(true)}
                  className="btn-outline w-full py-2.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </button>
                <a
                  href={previewResult.resultUrl}
                  download={`lykhe-${model.gender}-${targetEntry?.product.slug || 'preview'}.png`}
                  className="btn-outline w-full py-2.5"
                >
                  <Download className="h-3.5 w-3.5" /> Download Image
                </a>
                {targetEntry && (
                  <button
                    onClick={() => onAddToBag(targetEntry)}
                    className="btn-outline w-full py-2.5"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" /> Add Garment to Bag
                  </button>
                )}
              </>
            )}

            <button onClick={onBackTo3D} className="btn-ghost w-full text-[10px]">
              ← Back to 3D Studio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
