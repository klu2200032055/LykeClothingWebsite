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

export type TryOnErrorCode =
  | 'QUOTA_EXHAUSTED'
  | 'QUEUE_BUSY'
  | 'SPACE_UNAVAILABLE'
  | 'AUTH_FAILED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'RESULT_DOWNLOAD_FAILED'
  | 'INVALID_INPUT'
  | 'DUPLICATE_REQUEST'
  | 'PROD_PROXY_REQUIRED'
  | 'UNKNOWN_INFERENCE_ERROR';

export interface TryOnErrorInfo {
  code: TryOnErrorCode;
  title: string;
  message: string;
  hint: string;
  httpStatus?: number;
  retryable: boolean;
  retryAfterSeconds?: number;
}

class TryOnStructuredError extends Error {
  readonly code: TryOnErrorCode;
  readonly httpStatus?: number;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;

  constructor(
    code: TryOnErrorCode,
    message: string,
    opts?: { httpStatus?: number; retryable?: boolean; retryAfterSeconds?: number }
  ) {
    super(message);
    this.name = 'TryOnStructuredError';
    this.code = code;
    this.httpStatus = opts?.httpStatus;
    this.retryable = opts?.retryable ?? false;
    this.retryAfterSeconds = opts?.retryAfterSeconds;
  }
}

export function getTryOnErrorMeta(code?: TryOnErrorCode | string): {
  title: string;
  hint: string;
} {
  switch (code) {
    case 'QUOTA_EXHAUSTED':
      return {
        title: 'Hugging Face GPU Quota Reached',
        hint: 'Hugging Face has temporarily limited further ZeroGPU usage. Retrying immediately may not help — wait for your quota window to reset (or try again later).',
      };
    case 'QUEUE_BUSY':
      return {
        title: 'ZeroGPU Queue Busy',
        hint: 'The shared Hugging Face A10G queue is temporarily overloaded. Wait 15–30 seconds and click Retry.',
      };
    case 'SPACE_UNAVAILABLE':
      return {
        title: 'Hugging Face Space Unavailable',
        hint: 'The official Space appears to be sleeping, restarting, or temporarily unreachable. Open the Space status page briefly, then retry.',
      };
    case 'AUTH_FAILED':
      return {
        title: 'Hugging Face Authentication Failed',
        hint: 'Check your server-side HF_TOKEN in .env (or Supabase Edge Function secrets) and restart the server after updating it.',
      };
    case 'TIMEOUT':
      return {
        title: 'Inference Request Timed Out',
        hint: 'The ZeroGPU queue took longer than expected to respond. Check the Space status and retry once when the queue eases.',
      };
    case 'NETWORK_ERROR':
      return {
        title: 'Network Connection Error',
        hint: 'Could not reach the server proxy or Hugging Face. Check your internet connection and retry.',
      };
    case 'RESULT_DOWNLOAD_FAILED':
      return {
        title: 'Result Download Failed',
        hint: 'The model may have finished generating, but fetching the output image failed. Please retry.',
      };
    case 'DUPLICATE_REQUEST':
      return {
        title: 'Request Already Running',
        hint: 'Wait for the current AI Try-On request to finish before starting another one.',
      };
    case 'PROD_PROXY_REQUIRED':
      return {
        title: 'Server Proxy Required',
        hint: 'Configure Supabase and deploy supabase/functions/ai-try-on with your HF_TOKEN secret for live production inference.',
      };
    case 'INVALID_INPUT':
      return {
        title: 'Invalid Input Image',
        hint: 'Ensure both the person/model image and garment image are valid non-empty photos.',
      };
    default:
      return {
        title: 'Unspecified Inference Error',
        hint: 'Hugging Face did not include a specific error reason. This may be a transient queue reset, an internal Space exception, or a temporary GPU limit.',
      };
  }
}

function sanitizeErrorText(raw: string): string {
  return (raw || '')
    .replace(/hf_[A-Za-z0-9]{10,}/g, '[redacted-token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .trim();
}

function parseRetryAfter(headerVal: string | null): number | undefined {
  if (!headerVal) return undefined;
  const num = Number(headerVal.trim());
  if (Number.isFinite(num) && num > 0 && num < 86400) return Math.round(num);
  const dt = Date.parse(headerVal);
  if (!Number.isNaN(dt)) {
    const secs = Math.round((dt - Date.now()) / 1000);
    if (secs > 0 && secs < 86400) return secs;
  }
  return undefined;
}

/**
 * Classifies actual Hugging Face HTTP / Gradio SSE errors honestly.
 * Never blames "unauthenticated quota" when the cause is unknown or the user is authenticated.
 */
function classifyHfError(
  rawMessage: string,
  opts?: { httpStatus?: number; retryAfterSeconds?: number; authenticated?: boolean; stage?: string }
): TryOnStructuredError {
  const cleaned = sanitizeErrorText(rawMessage);
  const lower = cleaned.toLowerCase();
  const status = opts?.httpStatus;
  const retryAfter = opts?.retryAfterSeconds;

  // 1) Explicit Authentication errors
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('invalid token') ||
    lower.includes('unauthorized') ||
    lower.includes('authentication failed') ||
    lower.includes('bad credentials')
  ) {
    return new TryOnStructuredError(
      'AUTH_FAILED',
      cleaned
        ? `Hugging Face rejected authentication${status ? ` (HTTP ${status})` : ''}: ${cleaned}`
        : `Hugging Face rejected authentication${status ? ` (HTTP ${status})` : ''}. Verify your server-side HF_TOKEN and restart the server.`,
      { httpStatus: status, retryable: false }
    );
  }

  // 2) Explicit ZeroGPU Quota / Rate Limit errors
  if (
    status === 429 ||
    lower.includes('quota') ||
    lower.includes('exceeded your') ||
    lower.includes('rate limit') ||
    lower.includes('daily limit') ||
    lower.includes('gpu duration') ||
    lower.includes('free gpu')
  ) {
    const who = opts?.authenticated
      ? 'your authenticated Hugging Face account'
      : 'this connection';
    const waitNote = retryAfter
      ? ` Suggested wait: ~${retryAfter >= 60 ? `${Math.ceil(retryAfter / 60)} min` : `${retryAfter}s`}.`
      : '';
    return new TryOnStructuredError(
      'QUOTA_EXHAUSTED',
      `Hugging Face has limited further ZeroGPU usage for ${who}.${cleaned && cleaned !== 'null' ? ` (${cleaned})` : ''}${waitNote} Retrying immediately may not help.`,
      { httpStatus: status, retryable: false, retryAfterSeconds: retryAfter }
    );
  }

  // 3) Queue overload / full / busy
  if (
    lower.includes('queue is full') ||
    lower.includes('queue full') ||
    lower.includes('capacity') ||
    lower.includes('overloaded') ||
    lower.includes('too many concurrent') ||
    lower.includes('currently busy')
  ) {
    return new TryOnStructuredError(
      'QUEUE_BUSY',
      `The shared Hugging Face ZeroGPU queue is currently busy${cleaned ? `: ${cleaned}` : '.'} Wait briefly and click Retry.`,
      { httpStatus: status, retryable: true, retryAfterSeconds: retryAfter ?? 20 }
    );
  }

  // 4) Space sleeping / restarting / proxy upstream down
  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    lower.includes('sleeping') ||
    lower.includes('paused') ||
    lower.includes('restarting') ||
    lower.includes('building') ||
    lower.includes('upstream_proxy_error') ||
    lower.includes('space is not running')
  ) {
    return new TryOnStructuredError(
      'SPACE_UNAVAILABLE',
      `The official Hugging Face Space is temporarily unavailable${status ? ` (HTTP ${status})` : ''}${cleaned ? `: ${cleaned}` : '.'} It may be sleeping or restarting.`,
      { httpStatus: status, retryable: true, retryAfterSeconds: retryAfter ?? 15 }
    );
  }

  // 5) Timeout
  if (lower.includes('timed out') || lower.includes('timeout') || lower.includes('aborted')) {
    return new TryOnStructuredError(
      'TIMEOUT',
      cleaned || 'Timed out waiting for Hugging Face ZeroGPU to finish inference. Please retry later.',
      { httpStatus: status, retryable: false }
    );
  }

  // 6) Network error
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('err_network')
  ) {
    return new TryOnStructuredError(
      'NETWORK_ERROR',
      'Network failure reaching the local proxy or Hugging Face Space. Check your connection and retry.',
      { httpStatus: status, retryable: true }
    );
  }

  // 7) Empty / null / unspecified Gradio SSE error — stay strictly honest!
  if (!cleaned || cleaned === 'null' || cleaned === 'undefined' || cleaned === '{}') {
    const context = opts?.stage ? ` during ${opts.stage}` : '';
    const authNote = opts?.authenticated
      ? ' Your server-side HF_TOKEN is authenticated, so this empty response does not indicate a missing token.'
      : '';
    return new TryOnStructuredError(
      'UNKNOWN_INFERENCE_ERROR',
      `Hugging Face returned an empty error payload${context} (no diagnostic message was provided by the Space).${authNote} Possible causes include a transient queue reset, an internal Space runtime error, or a temporary ZeroGPU usage limit.`,
      { httpStatus: status, retryable: false }
    );
  }

  return new TryOnStructuredError(
    'UNKNOWN_INFERENCE_ERROR',
    `Hugging Face inference failed${status ? ` (HTTP ${status})` : ''}: ${cleaned}`,
    { httpStatus: status, retryable: false }
  );
}

// Module-level synchronous guard to prevent duplicate simultaneous ZeroGPU requests
let activeFreeInferenceInFlight = false;

export interface HfSpaceStatus {
  reachable: boolean;
  stage: string;
  hardware: string;
  endpointVerified: boolean;
  endpointName: string;
  checkedAt: string;
  message: string;
  tokenConfigured?: boolean;
  authenticated?: boolean;
  accountTier?: 'free' | 'pro' | 'unauthenticated' | 'unknown';
  authMessage?: string;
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
    const [metaRes, infoRes, authRes] = await Promise.all([
      fetch('/api/hf-meta', { signal: AbortSignal.timeout(12000) }),
      fetch('/api/hf-vton/gradio_api/info', { signal: AbortSignal.timeout(12000) }),
      fetch('/api/hf-auth-check', { signal: AbortSignal.timeout(10000) }).catch(() => null),
    ]);

    let tokenConfigured: boolean | undefined;
    let authenticated: boolean | undefined;
    let accountTier: HfSpaceStatus['accountTier'];
    let authMessage: string | undefined;

    if (authRes && authRes.ok) {
      const authJson = (await authRes.json().catch(() => ({}))) as {
        tokenConfigured?: boolean;
        authenticated?: boolean;
        accountTier?: HfSpaceStatus['accountTier'];
        message?: string;
      };
      tokenConfigured = authJson.tokenConfigured;
      authenticated = authJson.authenticated;
      accountTier = authJson.accountTier;
      authMessage = authJson.message;
    }

    let stage = 'UNKNOWN';
    let hardware = 'zero-a10g';
    if (metaRes.ok) {
      const meta = (await metaRes.json()) as {
        runtime?: { stage?: string; hardware?: { current?: string } };
      };
      stage = meta.runtime?.stage || 'UNKNOWN';
      hardware = meta.runtime?.hardware?.current || 'unknown';
    } else if (metaRes.status === 401 || metaRes.status === 403) {
      stage = 'AUTH_ERROR';
    }

    let endpointVerified = false;
    if (infoRes.ok) {
      const info = (await infoRes.json()) as {
        named_endpoints?: Record<string, unknown>;
      };
      endpointVerified = Boolean(info.named_endpoints?.[HF_SPACE_ENDPOINT]);
    }

    if (tokenConfigured && authenticated === false) {
      return {
        reachable: metaRes.ok || infoRes.ok,
        stage,
        hardware,
        endpointVerified,
        endpointName: HF_SPACE_ENDPOINT,
        checkedAt,
        tokenConfigured,
        authenticated,
        accountTier,
        authMessage,
        message: authMessage || 'Server-side HF_TOKEN could not be authenticated with Hugging Face.',
      };
    }

    if (stage === 'SLEEPING' || stage === 'PAUSED' || stage === 'BUILDING' || stage === 'RUNTIME_ERROR') {
      return {
        reachable: true,
        stage,
        hardware,
        endpointVerified,
        endpointName: HF_SPACE_ENDPOINT,
        checkedAt,
        tokenConfigured,
        authenticated,
        accountTier,
        authMessage,
        message: `Space is currently ${stage.toLowerCase()}. Open the official Space briefly to wake or check it, then retry.`,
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
        tokenConfigured,
        authenticated,
        accountTier,
        authMessage,
        message: `Connected to Hugging Face (Space HTTP ${metaRes.status}, API HTTP ${infoRes.status}), but could not verify the /try_on Gradio endpoint right now.`,
      };
    }

    return {
      reachable: true,
      stage,
      hardware,
      endpointVerified: true,
      endpointName: HF_SPACE_ENDPOINT,
      checkedAt,
      tokenConfigured,
      authenticated,
      accountTier,
      authMessage,
      message: `Connected to official FASHN VTON 1.5 Space (${stage} · ${hardware}). ${
        authenticated
          ? `Server-side HF_TOKEN active (${accountTier === 'pro' ? 'Pro' : 'Free'} tier — subject to HF ZeroGPU limits).`
          : 'Running unauthenticated (shared IP limits).'
      }`,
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
  code?: TryOnErrorCode | string;
  retryable?: boolean;
  retryAfterSeconds?: number;
}

export interface TryOnProgressUpdate {
  phase: 'encoding' | 'uploading' | 'queued' | 'generating' | 'downloading' | 'completed';
  message: string;
  percent: number;
  queuePosition?: number;
  etaSeconds?: number;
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
 * Uploads a single image to Gradio's `/gradio_api/upload` endpoint and returns a FileData dict.
 * Uses a single transient retry ONLY for 502/503/504 or momentary network resets.
 */
async function uploadImageToGradio(blob: Blob, filename: string, authenticated?: boolean) {
  const attemptUpload = async () => {
    const form = new FormData();
    form.append('files', blob, filename);
    const res = await fetch('/api/hf-vton/gradio_api/upload', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw classifyHfError(errText, {
        httpStatus: res.status,
        retryAfterSeconds: parseRetryAfter(res.headers.get('retry-after')),
        authenticated,
        stage: 'image upload',
      });
    }
    const paths = (await res.json()) as string[];
    const path = paths?.[0];
    if (!path) {
      throw new TryOnStructuredError(
        'UNKNOWN_INFERENCE_ERROR',
        'Hugging Face upload succeeded but did not return a file path.'
      );
    }
    return {
      path,
      url: `${HF_SPACE_HOST}/gradio_api/file=${path}`,
      size: blob.size,
      orig_name: filename,
      mime_type: blob.type || 'image/jpeg',
      is_stream: false,
      meta: { _type: 'gradio.FileData' },
    };
  };

  try {
    return await attemptUpload();
  } catch (err) {
    // Only auto-retry transient upstream proxy/network glitches on upload (never quota/auth)
    const isTransient =
      err instanceof TryOnStructuredError &&
      (err.code === 'SPACE_UNAVAILABLE' || err.code === 'NETWORK_ERROR') &&
      err.httpStatus !== 429;
    if (isTransient) {
      await new Promise((r) => setTimeout(r, 1500));
      return await attemptUpload();
    }
    throw err;
  }
}

/**
 * Extracts human-readable diagnostic text from a Gradio SSE error payload.
 */
function extractSseErrorMessage(payloadStr: string): string {
  const trimmed = (payloadStr || '').trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return '';
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed == null) return '';
    if (typeof parsed === 'string') return parsed;
    if (typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const candidate =
        obj.error || obj.message || obj.title || obj.detail || obj.msg || obj.status_message;
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
      const serialized = JSON.stringify(parsed);
      return serialized === '{}' ? '' : serialized;
    }
    return String(parsed);
  } catch {
    return trimmed;
  }
}

/**
 * Parses Gradio 5/6 SSE streams accurately:
 * - Resets `currentEvent` on every blank line (`\n\n`) per the SSE spec
 * - Buffers multiline `data:` fields
 * - Surfaces queue position (`rank`) and ETA (`rank_eta`) when emitted
 */
async function readGradioSseResult(
  eventId: string,
  onProgress?: (update: TryOnProgressUpdate) => void,
  opts?: { timeoutMs?: number; authenticated?: boolean }
): Promise<{ path?: string; url?: string }> {
  const timeoutMs = opts?.timeoutMs ?? 150000;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const handleSseBlock = (
    eventName: string,
    dataLines: string[]
  ): { done: true; file: { path?: string; url?: string } } | { done: false } => {
    const payloadStr = dataLines.join('\n').trim();

    if (eventName === 'error') {
      const msg = extractSseErrorMessage(payloadStr);
      throw classifyHfError(msg, {
        authenticated: opts?.authenticated,
        stage: 'SSE inference stream',
      });
    }

    if (eventName === 'queue_full') {
      throw classifyHfError('Queue is full', {
        authenticated: opts?.authenticated,
        stage: 'ZeroGPU queue',
      });
    }

    if (eventName === 'generating' || eventName === 'process_starts') {
      onProgress?.({
        phase: 'generating',
        message: 'ZeroGPU A10G is synthesizing your virtual try-on...',
        percent: 68,
      });
      return { done: false };
    }

    if (eventName === 'estimation') {
      try {
        const info = JSON.parse(payloadStr) as { rank?: number; rank_eta?: number; queue_size?: number };
        const pos = typeof info.rank === 'number' ? info.rank + 1 : undefined;
        const eta = typeof info.rank_eta === 'number' && info.rank_eta > 0 ? Math.round(info.rank_eta) : undefined;
        const parts: string[] = [];
        if (pos) parts.push(`Queue position #${pos}${info.queue_size ? ` of ${info.queue_size}` : ''}`);
        if (eta) parts.push(`~${eta}s est.`);
        onProgress?.({
          phase: 'queued',
          message: parts.length ? parts.join(' · ') : 'Waiting in free Hugging Face ZeroGPU queue...',
          percent: 48,
          queuePosition: pos,
          etaSeconds: eta,
        });
      } catch {
        onProgress?.({
          phase: 'queued',
          message: 'Waiting in free Hugging Face ZeroGPU queue...',
          percent: 45,
        });
      }
      return { done: false };
    }

    if (eventName === 'heartbeat') {
      onProgress?.({
        phase: 'queued',
        message: 'Waiting in free Hugging Face ZeroGPU queue...',
        percent: 50,
      });
      return { done: false };
    }

    if (eventName === 'complete') {
      const parsed = JSON.parse(payloadStr || '[]') as Array<{ path?: string; url?: string } | null>;
      const first = parsed?.[0];
      if (!first || (!first.path && !first.url)) {
        throw new TryOnStructuredError(
          'UNKNOWN_INFERENCE_ERROR',
          'Hugging Face completed the job without returning a generated image.'
        );
      }
      return { done: true, file: first };
    }

    return { done: false };
  };

  try {
    const res = await fetch(`/api/hf-vton/gradio_api/call/try_on/${eventId}`, {
      method: 'GET',
      headers: { Accept: 'text/event-stream' },
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      throw classifyHfError(errText || `Queue stream HTTP ${res.status}`, {
        httpStatus: res.status,
        retryAfterSeconds: parseRetryAfter(res.headers.get('retry-after')),
        authenticated: opts?.authenticated,
        stage: 'SSE subscription',
      });
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';
    let dataLines: string[] = [];

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        if (rawLine === '') {
          // Blank line terminates an SSE event block — process & reset state!
          if (currentEvent !== 'message' || dataLines.length > 0) {
            const outcome = handleSseBlock(currentEvent, dataLines);
            if (outcome.done) return outcome.file;
          }
          currentEvent = 'message';
          dataLines = [];
          continue;
        }
        if (rawLine.startsWith(':')) continue; // SSE comment
        if (rawLine.startsWith('event:')) {
          currentEvent = rawLine.slice(6).trim();
        } else if (rawLine.startsWith('data:')) {
          dataLines.push(rawLine.slice(5).trimStart());
        }
      }
    }

    // Flush trailing block if stream closed without a final blank line
    if (currentEvent !== 'message' || dataLines.length > 0) {
      const outcome = handleSseBlock(currentEvent, dataLines);
      if (outcome.done) return outcome.file;
    }

    throw new TryOnStructuredError(
      'UNKNOWN_INFERENCE_ERROR',
      'Hugging Face queue stream closed before returning a result. This may be a transient queue reset.',
      { retryable: false }
    );
  } catch (err) {
    if (err instanceof TryOnStructuredError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new TryOnStructuredError(
        'TIMEOUT',
        `Request timed out after ${Math.round(timeoutMs / 1000)}s waiting for the Hugging Face ZeroGPU queue. Try again when the queue is less busy.`,
        { retryable: false }
      );
    }
    throw classifyHfError(err instanceof Error ? err.message : String(err), {
      authenticated: opts?.authenticated,
      stage: 'SSE inference stream',
    });
  } finally {
    window.clearTimeout(timer);
  }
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
      return {
        job: { ...baseJob, status: 'failed', errorMessage: msg },
        error: msg,
        code: 'PROD_PROXY_REQUIRED',
        retryable: false,
      };
    }

    if (activeFreeInferenceInFlight) {
      const msg = 'Another AI Try-On request is already running. Please wait for it to finish.';
      return {
        job: { ...baseJob, status: 'failed', errorMessage: msg },
        error: msg,
        code: 'DUPLICATE_REQUEST',
        retryable: false,
      };
    }

    activeFreeInferenceInFlight = true;
    const startedAt = Date.now();
    let isAuthenticated: boolean | undefined;

    try {
      params.onProgress?.({ phase: 'encoding', message: 'Preparing your 3:4 photo and garment image...', percent: 12 });

      // Check safe server-side auth status in parallel (does not consume ZeroGPU quota or expose token)
      const authCheckPromise = fetch('/api/hf-auth-check', { signal: AbortSignal.timeout(5000) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      const personDataUrl =
        params.personDataUrlOverride || (await fileToOptimizedDataUrl(params.photo.previewUrl, 1024));
      if (!personDataUrl || !personDataUrl.startsWith('data:image/') || personDataUrl.length < 1000) {
        throw new TryOnStructuredError(
          'INVALID_INPUT',
          'Model/person image was empty or invalid. Please re-capture or switch to Studio Portrait mode.'
        );
      }
      const garmentDataUrl = await fileToOptimizedDataUrl(params.garmentImageUrl, 1024);
      if (!garmentDataUrl || !garmentDataUrl.startsWith('data:image/') || garmentDataUrl.length < 1000) {
        throw new TryOnStructuredError(
          'INVALID_INPUT',
          'Selected garment photograph could not be loaded for AI Try-On.'
        );
      }

      const [personBlob, garmentBlob, authInfo] = await Promise.all([
        dataUrlToBlob(personDataUrl),
        dataUrlToBlob(garmentDataUrl),
        authCheckPromise,
      ]);
      if (authInfo && typeof authInfo === 'object') {
        isAuthenticated = Boolean((authInfo as { authenticated?: boolean }).authenticated);
      }

      if (personBlob.size === 0 || garmentBlob.size === 0) {
        throw new TryOnStructuredError(
          'INVALID_INPUT',
          'Prepared image payload was empty. Please select another image or retry.'
        );
      }

      params.onProgress?.({
        phase: 'uploading',
        message: 'Uploading images to fashn-ai/fashn-vton-1.5...',
        percent: 28,
      });

      const [personFile, garmentFile] = await Promise.all([
        uploadImageToGradio(personBlob, 'person.jpg', isAuthenticated),
        uploadImageToGradio(garmentBlob, 'garment.jpg', isAuthenticated),
      ]);

      params.onProgress?.({
        phase: 'queued',
        message: 'Joining Hugging Face ZeroGPU A10G queue (/try_on)...',
        percent: 42,
      });

      const submitJob = async () => {
        const res = await fetch('/api/hf-vton/gradio_api/call/try_on', {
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
        if (!res.ok) {
          const errTxt = await res.text().catch(() => '');
          throw classifyHfError(errTxt, {
            httpStatus: res.status,
            retryAfterSeconds: parseRetryAfter(res.headers.get('retry-after')),
            authenticated: isAuthenticated,
            stage: 'job submission',
          });
        }
        const json = (await res.json()) as { event_id?: string };
        if (!json.event_id) {
          throw new TryOnStructuredError(
            'UNKNOWN_INFERENCE_ERROR',
            'Hugging Face Space did not return a queue event_id.'
          );
        }
        return json.event_id;
      };

      let eventId: string;
      try {
        eventId = await submitJob();
      } catch (err) {
        // Retry ONLY transient proxy/network glitches during submission (never quota or auth!)
        const isTransient =
          err instanceof TryOnStructuredError &&
          (err.code === 'SPACE_UNAVAILABLE' || err.code === 'NETWORK_ERROR') &&
          err.httpStatus !== 429;
        if (!isTransient) throw err;
        params.onProgress?.({
          phase: 'queued',
          message: 'Transient connection issue — retrying submission once...',
          percent: 44,
        });
        await new Promise((r) => setTimeout(r, 1500));
        eventId = await submitJob();
      }

      const outputFile = await readGradioSseResult(eventId, params.onProgress, {
        timeoutMs: 150000,
        authenticated: isAuthenticated,
      });

      params.onProgress?.({ phase: 'downloading', message: 'Fetching generated try-on photograph...', percent: 90 });

      // Proxy generated file through /api/hf-vton so download & canvas comparison have zero CORS issues
      const proxiedUrl = outputFile.path
        ? `/api/hf-vton/gradio_api/file=${outputFile.path}`
        : outputFile.url!.replace(HF_SPACE_HOST, '/api/hf-vton');

      const imgRes = await fetch(proxiedUrl, { signal: AbortSignal.timeout(30000) });
      if (!imgRes.ok) {
        throw new TryOnStructuredError(
          'RESULT_DOWNLOAD_FAILED',
          `Inference finished, but downloading the generated image failed (HTTP ${imgRes.status}).`,
          { httpStatus: imgRes.status, retryable: true }
        );
      }
      const outBlob = await imgRes.blob();
      if (outBlob.size === 0 || (outBlob.type && !outBlob.type.startsWith('image/'))) {
        throw new TryOnStructuredError(
          'RESULT_DOWNLOAD_FAILED',
          'Downloaded try-on output was empty or not a valid image file.',
          { retryable: true }
        );
      }
      const finalResultUrl = URL.createObjectURL(outBlob);

      params.onProgress?.({ phase: 'completed', message: 'Result ready.', percent: 100 });

      return {
        job: {
          ...baseJob,
          id: eventId,
          status: 'completed',
          resultUrl: finalResultUrl,
          inferenceTimeMs: Date.now() - startedAt,
        },
        resultUrl: finalResultUrl,
      };
    } catch (err) {
      const structured =
        err instanceof TryOnStructuredError
          ? err
          : classifyHfError(err instanceof Error ? err.message : String(err), {
              authenticated: isAuthenticated,
            });
      return {
        job: { ...baseJob, status: 'failed', errorMessage: structured.message },
        error: structured.message,
        code: structured.code,
        retryable: structured.retryable,
        retryAfterSeconds: structured.retryAfterSeconds,
      };
    } finally {
      activeFreeInferenceInFlight = false;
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
