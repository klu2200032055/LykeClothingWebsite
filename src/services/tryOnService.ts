import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CustomerPhoto, TryOnCategory, TryOnJob } from '../types';

export type TryOnExecutionMode = 'hf-free-space' | 'fashn-direct' | 'custom-gpu' | 'supabase';
export type GarmentPhotoType = 'model' | 'flat-lay';

export const HF_SPACE_OFFICIAL_URL = 'https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5';
export const HF_SPACE_HOST = 'https://fashn-ai-fashn-vton-1-5.hf.space';
export const HF_SPACE_ENDPOINT = '/try_on';

export interface TryOnConnectionConfig {
  mode: TryOnExecutionMode;
  fashnApiKey?: string;
  customGpuUrl?: string;
  customGpuToken?: string;
}

export interface HfSpaceStatus {
  reachable: boolean;
  stage: string;
  hardware: string;
  endpointVerified: boolean;
  endpointName: string;
  checkedAt: string;
  message: string;
}

const CONFIG_SESSION_KEY = 'lykhe_vton_config_v2';

export function loadTryOnConfig(): TryOnConnectionConfig {
  try {
    const raw = sessionStorage.getItem(CONFIG_SESSION_KEY);
    if (raw) return JSON.parse(raw) as TryOnConnectionConfig;
  } catch {
    // ignore
  }
  // FREE official Hugging Face FASHN VTON 1.5 Space is ALWAYS the active default.
  // Never automatically switches to a paid provider.
  return { mode: 'hf-free-space' };
}

export function saveTryOnConfig(cfg: TryOnConnectionConfig): void {
  try {
    sessionStorage.setItem(CONFIG_SESSION_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function clearTryOnConfig(): void {
  try {
    sessionStorage.removeItem(CONFIG_SESSION_KEY);
  } catch {
    // ignore
  }
}

/**
 * Tests live connectivity to the official Hugging Face FASHN VTON 1.5 Space
 * and confirms the exact `/try_on` Gradio API endpoint is exposed.
 */
export async function testHuggingFaceConnection(): Promise<HfSpaceStatus> {
  const checkedAt = new Date().toISOString();
  if (import.meta.env.PROD && !isSupabaseConfigured) {
    return {
      reachable: false,
      stage: 'PROXY_REQUIRED',
      hardware: 'zero-a10g',
      endpointVerified: false,
      endpointName: HF_SPACE_ENDPOINT,
      checkedAt,
      message:
        'Vite dev proxy (/api/hf-vton) runs only during local development. For production hosting, connect Supabase and deploy supabase/functions/ai-try-on with your HF_TOKEN secret.',
    };
  }
  try {
    const [metaRes, infoRes] = await Promise.all([
      fetch('/api/hf-meta', { signal: AbortSignal.timeout(12000) }),
      fetch('/api/hf-vton/gradio_api/info', { signal: AbortSignal.timeout(12000) }),
    ]);

    let stage = 'UNKNOWN';
    let hardware = 'zero-a10g';
    if (metaRes.ok) {
      const meta = (await metaRes.json()) as {
        runtime?: { stage?: string; hardware?: { current?: string } };
      };
      stage = meta.runtime?.stage || 'UNKNOWN';
      hardware = meta.runtime?.hardware?.current || 'unknown';
    }

    let endpointVerified = false;
    if (infoRes.ok) {
      const info = (await infoRes.json()) as {
        named_endpoints?: Record<string, unknown>;
      };
      endpointVerified = Boolean(info.named_endpoints?.[HF_SPACE_ENDPOINT]);
    }

    if (stage === 'SLEEPING' || stage === 'PAUSED') {
      return {
        reachable: true,
        stage,
        hardware,
        endpointVerified,
        endpointName: HF_SPACE_ENDPOINT,
        checkedAt,
        message: `Space is currently ${stage.toLowerCase()}. Open the official Space briefly to wake it up, then retry.`,
      };
    }

    if (!endpointVerified) {
      return {
        reachable: metaRes.ok || infoRes.ok,
        stage,
        hardware,
        endpointVerified: false,
        endpointName: HF_SPACE_ENDPOINT,
        checkedAt,
        message: 'Connected to Hugging Face, but could not verify the /try_on Gradio endpoint right now.',
      };
    }

    return {
      reachable: true,
      stage,
      hardware,
      endpointVerified: true,
      endpointName: HF_SPACE_ENDPOINT,
      checkedAt,
      message: `Connected to official FASHN VTON 1.5 Space (${stage} · ${hardware}). Ready for free inference.`,
    };
  } catch (err) {
    return {
      reachable: false,
      stage: 'UNREACHABLE',
      hardware: 'unknown',
      endpointVerified: false,
      endpointName: HF_SPACE_ENDPOINT,
      checkedAt,
      message:
        err instanceof Error
          ? `Could not reach Hugging Face Space: ${err.message}`
          : 'Could not reach Hugging Face Space. Check your internet connection.',
    };
  }
}

export interface TryOnResultResponse {
  job: TryOnJob;
  resultUrl?: string;
  error?: string;
  code?: string;
}

export interface TryOnProgressUpdate {
  phase: 'encoding' | 'uploading' | 'queued' | 'generating' | 'downloading' | 'completed';
  message: string;
  percent: number;
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function fileToOptimizedDataUrl(source: File | string, maxDim = 1024): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const objectUrl = source instanceof File ? URL.createObjectURL(source) : source;
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not load image for encoding.'));
      img.src = objectUrl;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || maxDim, img.naturalHeight || maxDim));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    if (source instanceof File) URL.revokeObjectURL(objectUrl);
  }
}

export async function cropPhotoDataUrl(
  previewUrl: string,
  zoom = 1,
  offsetYPercent = 50
): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not read photograph.'));
    img.src = previewUrl;
  });
  const targetRatio = 3 / 4;
  const outW = 768;
  const outH = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F2EFEA';
  ctx.fillRect(0, 0, outW, outH);

  let srcW = img.naturalWidth;
  let srcH = img.naturalHeight;
  if (srcW / srcH > targetRatio) {
    srcW = srcH * targetRatio;
  } else {
    srcH = srcW / targetRatio;
  }
  srcW /= zoom;
  srcH /= zoom;

  const sx = (img.naturalWidth - srcW) / 2;
  const maxSy = Math.max(0, img.naturalHeight - srcH);
  const sy = (offsetYPercent / 100) * maxSy;

  ctx.drawImage(img, sx, sy, srcW, srcH, 0, 0, outW, outH);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Uploads a single image to Gradio 5's `/gradio_api/upload` endpoint and returns a FileData dict.
 */
async function uploadImageToGradio(blob: Blob, filename: string) {
  const form = new FormData();
  form.append('files', blob, filename);

  const res = await fetch('/api/hf-vton/gradio_api/upload', {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Image upload to Hugging Face failed (HTTP ${res.status}): ${errText || 'Unknown error'}`);
  }

  const paths = (await res.json()) as string[];
  const path = paths[0];
  if (!path) throw new Error('Hugging Face upload did not return a file path.');

  return {
    path,
    url: `${HF_SPACE_HOST}/gradio_api/file=${path}`,
    size: blob.size,
    orig_name: filename,
    mime_type: blob.type || 'image/jpeg',
    is_stream: false,
    meta: { _type: 'gradio.FileData' },
  };
}

/**
 * Parses Gradio 5 SSE stream (`event: complete | error | heartbeat | generating`).
 */
async function readGradioSseResult(
  eventId: string,
  onProgress?: (update: TryOnProgressUpdate) => void,
  timeoutMs = 150000
): Promise<{ path?: string; url?: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`/api/hf-vton/gradio_api/call/try_on/${eventId}`, {
      method: 'GET',
      headers: { Accept: 'text/event-stream' },
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`Could not subscribe to Hugging Face queue stream (HTTP ${res.status}).`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
          if (currentEvent === 'generating') {
            onProgress?.({
              phase: 'generating',
              message: 'ZeroGPU A10G is synthesizing your virtual try-on...',
              percent: 68,
            });
          } else if (currentEvent === 'heartbeat') {
            onProgress?.({
              phase: 'queued',
              message: 'Waiting in free Hugging Face ZeroGPU queue...',
              percent: 45,
            });
          }
          continue;
        }

        if (line.startsWith('data:')) {
          const payloadStr = line.slice(5).trim();
          if (currentEvent === 'error') {
            let msg = payloadStr;
            try {
              const parsed = JSON.parse(payloadStr);
              msg = parsed?.error || parsed?.message || JSON.stringify(parsed);
            } catch {
              // keep raw string
            }
            throw new Error(formatFriendlyHfError(msg));
          }

          if (currentEvent === 'complete') {
            const parsed = JSON.parse(payloadStr) as Array<{ path?: string; url?: string } | null>;
            const first = parsed?.[0];
            if (!first || (!first.path && !first.url)) {
              throw new Error('Model completed without returning a generated image.');
            }
            return first;
          }
        }
      }
    }

    throw new Error('Queue stream ended before the model returned a result. Please retry.');
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Request timed out waiting for the free Hugging Face ZeroGPU queue. Please try again in a moment.'
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

function formatFriendlyHfError(raw: string): string {
  const cleaned = (raw || '').trim();
  const lower = cleaned.toLowerCase();
  if (!cleaned || lower === 'null' || lower === 'undefined') {
    return 'The free Hugging Face ZeroGPU Space returned an empty error (typically daily unauthenticated GPU quota reached or transient queue reset). Wait briefly and click Retry, or add a free HF_TOKEN in .env (server-side) for higher quota.';
  }
  if (lower.includes('quota') || lower.includes('zerogpu')) {
    return 'Free Hugging Face ZeroGPU daily quota reached for your IP. Retry later or add an optional free HF_TOKEN secret on the server for higher priority.';
  }
  if (lower.includes('queue') || lower.includes('capacity') || lower.includes('busy')) {
    return 'The free Hugging Face GPU queue is currently busy. Please wait a moment and click Retry.';
  }
  if (lower.includes('sleeping') || lower.includes('paused')) {
    return 'The official Hugging Face Space is currently sleeping. Open it briefly to wake it up, then retry.';
  }
  return cleaned;
}

export async function uploadCustomerPhoto(
  file: File,
  consentProcessing: boolean,
  consentModelTraining: boolean,
  userId?: string
): Promise<CustomerPhoto> {
  if (!consentProcessing) {
    throw new Error('Explicit consent for temporary AI try-on processing is required.');
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP photograph.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Photograph must be smaller than 15 MB.');
  }

  const dims = await readImageDimensions(file);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  if (isSupabaseConfigured && supabase && userId) {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('customer-photos')
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadErr) throw new Error(uploadErr.message);

    const { data: row, error: dbErr } = await supabase
      .from('customer_photos')
      .insert({
        user_id: userId,
        storage_path: path,
        original_filename: file.name,
        mime_type: file.type,
        file_size_bytes: file.size,
        width_px: dims.width,
        height_px: dims.height,
        consent_processing: true,
        consent_model_training: consentModelTraining,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (dbErr || !row) throw new Error(dbErr?.message || 'Failed to record photograph metadata.');

    const { data: signed } = await supabase.storage
      .from('customer-photos')
      .createSignedUrl(path, 3600);

    return {
      id: row.id,
      storagePath: path,
      previewUrl: signed?.signedUrl || URL.createObjectURL(file),
      originalFilename: file.name,
      mimeType: file.type,
      fileSizeBytes: file.size,
      widthPx: dims.width,
      heightPx: dims.height,
      consentProcessing: true,
      consentModelTraining,
      expiresAt,
      isLocalOnly: false,
    };
  }

  return {
    id: `local-photo-${Date.now()}`,
    previewUrl: URL.createObjectURL(file),
    originalFilename: file.name,
    mimeType: file.type,
    fileSizeBytes: file.size,
    widthPx: dims.width,
    heightPx: dims.height,
    consentProcessing: true,
    consentModelTraining,
    expiresAt,
    isLocalOnly: true,
  };
}

export async function deleteCustomerPhoto(photo: CustomerPhoto): Promise<void> {
  if (!photo.isLocalOnly && isSupabaseConfigured && supabase) {
    await supabase.functions.invoke('ai-try-on', {
      body: { action: 'delete', customerPhotoId: photo.id },
    });
    return;
  }
  if (photo.previewUrl.startsWith('blob:')) {
    URL.revokeObjectURL(photo.previewUrl);
  }
}

/**
 * Executes a real FASHN VTON 1.5 try-on request.
 * Default active provider: FREE official Hugging Face Space (`fashn-ai/fashn-vton-1.5`, `/try_on`).
 * Never automatically switches to a paid service. Never fakes results.
 */
export async function createTryOnJob(params: {
  photo: CustomerPhoto;
  productId: string;
  productName: string;
  variantId?: string;
  garmentImageUrl: string;
  garmentCategory: TryOnCategory;
  garmentPhotoType?: GarmentPhotoType;
  numTimesteps?: number;
  guidanceScale?: number;
  seed?: number;
  colorName?: string;
  segmentationFree?: boolean;
  config?: TryOnConnectionConfig;
  personDataUrlOverride?: string;
  onProgress?: (update: TryOnProgressUpdate) => void;
}): Promise<TryOnResultResponse> {
  const cfg = params.config || loadTryOnConfig();

  const baseJob: TryOnJob = {
    id: `job-${Date.now()}`,
    customerPhotoId: params.photo.id,
    productId: params.productId,
    productName: params.productName,
    garmentImageUrl: params.garmentImageUrl,
    garmentCategory: params.garmentCategory,
    colorName: params.colorName,
    provider: cfg.mode === 'hf-free-space' ? 'huggingface-free (fashn-vton-1.5)' : `fashn-vton-1.5 (${cfg.mode})`,
    status: 'failed',
    createdAt: new Date().toISOString(),
  };

  // =========================================================================
  // ACTIVE FREE PROVIDER: Official Hugging Face Space Gradio API (`/try_on`)
  // =========================================================================
  if (cfg.mode === 'hf-free-space') {
    if (import.meta.env.PROD && !isSupabaseConfigured) {
      const msg =
        'Local Vite proxy (/api/hf-vton) is disabled in static production builds. Deploy supabase/functions/ai-try-on with your HF_TOKEN secret for live production try-on.';
      return { job: { ...baseJob, status: 'failed', errorMessage: msg }, error: msg, code: 'PROD_PROXY_REQUIRED' };
    }
    const startedAt = Date.now();
    try {
      params.onProgress?.({ phase: 'encoding', message: 'Preparing your 3:4 photo and garment image...', percent: 12 });
      const personDataUrl =
        params.personDataUrlOverride || (await fileToOptimizedDataUrl(params.photo.previewUrl, 1024));
      if (!personDataUrl || !personDataUrl.startsWith('data:image/') || personDataUrl.length < 1000) {
        throw new Error('Model/person image was empty or invalid. Please re-capture or switch to Studio Portrait mode.');
      }
      const garmentDataUrl = await fileToOptimizedDataUrl(params.garmentImageUrl, 1024);
      if (!garmentDataUrl || !garmentDataUrl.startsWith('data:image/') || garmentDataUrl.length < 1000) {
        throw new Error('Selected garment photograph could not be loaded for AI Try-On.');
      }

      const [personBlob, garmentBlob] = await Promise.all([
        dataUrlToBlob(personDataUrl),
        dataUrlToBlob(garmentDataUrl),
      ]);
      if (personBlob.size === 0 || garmentBlob.size === 0) {
        throw new Error('Prepared image payload was empty. Please select another image or retry.');
      }

      params.onProgress?.({
        phase: 'uploading',
        message: 'Uploading images to fashn-ai/fashn-vton-1.5...',
        percent: 28,
      });

      const [personFile, garmentFile] = await Promise.all([
        uploadImageToGradio(personBlob, 'person.jpg'),
        uploadImageToGradio(garmentBlob, 'garment.jpg'),
      ]);

      params.onProgress?.({
        phase: 'queued',
        message: 'Joining free ZeroGPU A10G queue (/try_on)...',
        percent: 42,
      });

      // Exact verified parameter order from https://fashn-ai-fashn-vton-1-5.hf.space/gradio_api/info
      const submitRes = await fetch('/api/hf-vton/gradio_api/call/try_on', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          data: [
            personFile,
            garmentFile,
            params.garmentCategory, // Literal['tops', 'bottoms', 'one-pieces']
            params.garmentPhotoType ?? 'model', // Literal['model', 'flat-lay']
            params.numTimesteps ?? 30, // Sampling Steps
            params.guidanceScale ?? 1.5, // Guidance Scale
            params.seed ?? 42, // Seed
            params.segmentationFree ?? true, // Segmentation Free
          ],
        }),
      });

      if (!submitRes.ok) {
        const errTxt = await submitRes.text().catch(() => '');
        throw new Error(formatFriendlyHfError(`HTTP ${submitRes.status}: ${errTxt}`));
      }

      const submitJson = (await submitRes.json()) as { event_id?: string };
      if (!submitJson.event_id) {
        throw new Error('Hugging Face Space did not return a queue event_id.');
      }

      const outputFile = await readGradioSseResult(submitJson.event_id, params.onProgress, 150000);

      params.onProgress?.({ phase: 'downloading', message: 'Fetching generated try-on photograph...', percent: 90 });

      // Proxy generated file through /api/hf-vton so download & canvas comparison have zero CORS issues
      const proxiedUrl = outputFile.path
        ? `/api/hf-vton/gradio_api/file=${outputFile.path}`
        : outputFile.url!.replace(HF_SPACE_HOST, '/api/hf-vton');

      const imgRes = await fetch(proxiedUrl, { signal: AbortSignal.timeout(30000) });
      let finalResultUrl = proxiedUrl;
      if (imgRes.ok) {
        const outBlob = await imgRes.blob();
        finalResultUrl = URL.createObjectURL(outBlob);
      }

      params.onProgress?.({ phase: 'completed', message: 'Try-on complete.', percent: 100 });

      return {
        job: {
          ...baseJob,
          id: submitJson.event_id,
          status: 'completed',
          resultUrl: finalResultUrl,
          inferenceTimeMs: Date.now() - startedAt,
        },
        resultUrl: finalResultUrl,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Hugging Face try-on request failed.';
      return {
        job: { ...baseJob, status: 'failed', errorMessage: msg },
        error: msg,
        code: 'HF_SPACE_ERROR',
      };
    }
  }

  // =========================================================================
  // INACTIVE FUTURE OPTION: Paid FASHN.ai API (never used automatically)
  // =========================================================================
  if (cfg.mode === 'fashn-direct') {
    const apiKey = cfg.fashnApiKey?.trim();
    if (!apiKey) {
      return {
        job: { ...baseJob, errorMessage: 'No paid FASHN.ai API key entered.' },
        code: 'KEY_REQUIRED',
        error: 'No paid FASHN.ai API key entered. Switch back to "Hugging Face Free Space" for zero-cost inference.',
      };
    }
    const startedAt = Date.now();
    const personData = params.personDataUrlOverride || (await fileToOptimizedDataUrl(params.photo.previewUrl, 1024));
    const garmentData = await fileToOptimizedDataUrl(params.garmentImageUrl, 1024);
    const runRes = await fetch('/api/fashn/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model_name: 'tryon-v1.6',
        inputs: {
          model_image: personData,
          garment_image: garmentData,
          category: params.garmentCategory,
          segmentation_free: params.segmentationFree ?? true,
        },
      }),
    });
    const runJson = await runRes.json().catch(() => ({}));
    if (!runRes.ok || !runJson.id) {
      return { job: { ...baseJob, errorMessage: runJson.error || `HTTP ${runRes.status}` }, error: runJson.error || `HTTP ${runRes.status}` };
    }
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const pollRes = await fetch(`/api/fashn/status/${runJson.id}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const pollJson = await pollRes.json().catch(() => ({}));
      if (pollJson.status === 'completed' && pollJson.output?.[0]) {
        return {
          job: { ...baseJob, id: runJson.id, status: 'completed', resultUrl: pollJson.output[0], inferenceTimeMs: Date.now() - startedAt },
          resultUrl: pollJson.output[0],
        };
      }
      if (pollJson.status === 'failed') {
        return { job: { ...baseJob, id: runJson.id, status: 'failed', errorMessage: pollJson.error }, error: pollJson.error };
      }
    }
    return { job: { ...baseJob, id: runJson.id, status: 'processing' }, error: 'Still processing.' };
  }

  // =========================================================================
  // INACTIVE FUTURE OPTION: Self-hosted GPU FastAPI server
  // =========================================================================
  if (cfg.mode === 'custom-gpu') {
    const endpoint = cfg.customGpuUrl?.trim();
    if (!endpoint) {
      return {
        job: { ...baseJob, errorMessage: 'No self-hosted GPU URL entered.' },
        code: 'URL_REQUIRED',
        error: 'Enter your self-hosted GPU endpoint or switch back to "Hugging Face Free Space".',
      };
    }
    const startedAt = Date.now();
    const personData = params.personDataUrlOverride || (await fileToOptimizedDataUrl(params.photo.previewUrl, 1024));
    const garmentData = await fileToOptimizedDataUrl(params.garmentImageUrl, 1024);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.customGpuToken ? { Authorization: `Bearer ${cfg.customGpuToken}` } : {}),
      },
      body: JSON.stringify({
        model_image_url: personData,
        garment_image_url: garmentData,
        category: params.garmentCategory,
        segmentation_free: params.segmentationFree ?? true,
      }),
    });
    if (!res.ok) {
      const msg = await res.text();
      return { job: { ...baseJob, errorMessage: msg }, error: msg };
    }
    const blob = await res.blob();
    const resultUrl = URL.createObjectURL(blob);
    return { job: { ...baseJob, status: 'completed', resultUrl, inferenceTimeMs: Date.now() - startedAt }, resultUrl };
  }

  // =========================================================================
  // SUPABASE EDGE FUNCTION MODE (when Supabase is connected in production)
  // =========================================================================
  if (!isSupabaseConfigured || !supabase || params.photo.isLocalOnly) {
    return {
      job: { ...baseJob, errorMessage: 'Supabase is not connected. Use Hugging Face Free Space mode.' },
      code: 'BACKEND_NOT_CONFIGURED',
      error: 'Switch Connection Settings to "Hugging Face Free Space" to run without Supabase.',
    };
  }
  const absoluteGarmentUrl = params.garmentImageUrl.startsWith('http')
    ? params.garmentImageUrl
    : `${window.location.origin}${params.garmentImageUrl}`;

  const { data, error } = await supabase.functions.invoke('ai-try-on', {
    body: {
      action: 'create',
      customerPhotoId: params.photo.id,
      productId: params.productId,
      variantId: params.variantId,
      garmentImageUrl: absoluteGarmentUrl,
      garmentCategory: params.garmentCategory,
      colorName: params.colorName,
      segmentationFree: params.segmentationFree ?? true,
    },
  });
  if (error || data?.error) {
    return { job: { ...baseJob, errorMessage: data?.error || error?.message }, error: data?.error || error?.message };
  }
  const row = data.job as Record<string, unknown>;
  return {
    job: {
      ...baseJob,
      id: String(row.id),
      status: row.status as TryOnJob['status'],
      resultUrl: data.resultUrl,
    },
    resultUrl: data.resultUrl,
  };
}

export async function pollTryOnJob(jobId: string, template: TryOnJob): Promise<TryOnResultResponse> {
  if (!isSupabaseConfigured || !supabase) return { job: template };
  const { data, error } = await supabase.functions.invoke('ai-try-on', { body: { action: 'poll', jobId } });
  if (error || data?.error) return { job: { ...template, status: 'failed', errorMessage: data?.error || error?.message } };
  const row = data.job as Record<string, unknown>;
  return { job: { ...template, status: row.status as TryOnJob['status'], resultUrl: data.resultUrl }, resultUrl: data.resultUrl };
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 0, height: 0 });
    };
    img.src = url;
  });
}
