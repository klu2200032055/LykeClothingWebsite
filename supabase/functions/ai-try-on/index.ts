// Supabase Edge Function: AI Virtual Try-On Orchestrator
// DEFAULT FREE PROVIDER: Official Hugging Face Space `fashn-ai/fashn-vton-1.5`
//   Host: https://fashn-ai-fashn-vton-1-5.hf.space
//   Gradio API endpoint: /try_on (Apache 2.0, zero paid API credits required)
// Optional Secrets (NEVER expose in VITE_* frontend env):
//   HF_TOKEN=hf_...                                 (Optional free HF token for ZeroGPU priority)
//   FASHN_API_KEY=...                               (Inactive future paid option)
//   VTON_INFERENCE_URL=https://your-gpu/v1/try-on   (Inactive future self-hosted GPU)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const HF_HOST = 'https://fashn-ai-fashn-vton-1-5.hf.space';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TryOnRequestBody {
  action: 'create' | 'poll' | 'delete';
  jobId?: string;
  customerPhotoId?: string;
  productId?: string;
  variantId?: string;
  garmentImageUrl?: string;
  garmentCategory?: 'tops' | 'bottoms' | 'one-pieces';
  garmentPhotoType?: 'model' | 'flat-lay';
  numTimesteps?: number;
  guidanceScale?: number;
  seed?: number;
  colorName?: string;
  segmentationFree?: boolean;
}

async function uploadToGradio(imageUrl: string, filename: string, hfToken?: string) {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error(`Could not fetch source image (${res.status})`);
  const blob = await res.blob();
  const form = new FormData();
  form.append('files', blob, filename);

  const upRes = await fetch(`${HF_HOST}/gradio_api/upload`, {
    method: 'POST',
    headers: hfToken ? { Authorization: `Bearer ${hfToken}` } : undefined,
    body: form,
  });
  if (!upRes.ok) throw new Error(`HF Gradio upload failed (${upRes.status})`);
  const paths = (await upRes.json()) as string[];
  const path = paths[0];
  return {
    path,
    url: `${HF_HOST}/gradio_api/file=${path}`,
    size: blob.size,
    orig_name: filename,
    mime_type: blob.type || 'image/jpeg',
    is_stream: false,
    meta: { _type: 'gradio.FileData' },
  };
}

async function waitForGradioSse(eventId: string, hfToken?: string): Promise<{ path?: string; url?: string }> {
  const res = await fetch(`${HF_HOST}/gradio_api/call/try_on/${eventId}`, {
    headers: {
      Accept: 'text/event-stream',
      ...(hfToken ? { Authorization: `Bearer ${hfToken}` } : {}),
    },
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`Hugging Face SSE stream failed (HTTP ${res.status}): ${errTxt || 'Unknown error'}`);
  }
  const text = await res.text();
  const blocks = text.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const eventLine = lines.find((l) => l.startsWith('event:'));
    const eventName = eventLine ? eventLine.slice(6).trim() : 'message';
    const dataStr = lines
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n')
      .trim();

    if (eventName === 'error') {
      if (!dataStr || dataStr === 'null') {
        throw new Error('Hugging Face returned an empty error payload (queue reset, runtime error, or ZeroGPU limit).');
      }
      throw new Error(dataStr);
    }
    if (eventName === 'queue_full') {
      throw new Error('Hugging Face ZeroGPU queue is full. Please wait and retry.');
    }
    if (eventName === 'complete' && dataStr) {
      const parsed = JSON.parse(dataStr);
      if (parsed?.[0]) return parsed[0];
    }
  }
  throw new Error('Hugging Face queue ended without returning a generated image.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const hfToken = Deno.env.get('HF_TOKEN');

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Authentication required.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const userId = userData.user.id;
    const body = (await req.json()) as TryOnRequestBody;

    if (body.action === 'delete' && body.customerPhotoId) {
      const { data: photo } = await adminClient
        .from('customer_photos')
        .select('*')
        .eq('id', body.customerPhotoId)
        .eq('user_id', userId)
        .single();
      if (photo) {
        await adminClient.storage.from('customer-photos').remove([photo.storage_path]);
        const { data: jobs } = await adminClient
          .from('tryon_jobs')
          .select('result_storage_path')
          .eq('customer_photo_id', photo.id)
          .eq('user_id', userId);
        const resultPaths = (jobs || [])
          .map((j) => j.result_storage_path)
          .filter((p): p is string => Boolean(p));
        if (resultPaths.length > 0) {
          await adminClient.storage.from('tryon-results').remove(resultPaths);
        }
        await adminClient.from('customer_photos').delete().eq('id', photo.id);
      }
      return new Response(JSON.stringify({ deleted: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.action === 'poll' && body.jobId) {
      const { data: job } = await adminClient
        .from('tryon_jobs')
        .select('*')
        .eq('id', body.jobId)
        .eq('user_id', userId)
        .single();
      if (!job) {
        return new Response(JSON.stringify({ error: 'Job not found.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      let resultUrl: string | undefined;
      if (job.result_storage_path) {
        const { data: signed } = await adminClient.storage
          .from('tryon-results')
          .createSignedUrl(job.result_storage_path, 3600);
        resultUrl = signed?.signedUrl;
      }
      return new Response(JSON.stringify({ job, resultUrl }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // CREATE — Default FREE Hugging Face Space (`fashn-ai/fashn-vton-1.5`, `/try_on`)
    if (!body.customerPhotoId || !body.garmentImageUrl || !body.garmentCategory) {
      return new Response(JSON.stringify({ error: 'Missing required fields.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: photo } = await adminClient
      .from('customer_photos')
      .select('*')
      .eq('id', body.customerPhotoId)
      .eq('user_id', userId)
      .single();

    if (!photo || !photo.consent_processing) {
      return new Response(JSON.stringify({ error: 'Consent-verified photo required.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: signedPhoto } = await adminClient.storage
      .from('customer-photos')
      .createSignedUrl(photo.storage_path, 600);

    if (!signedPhoto?.signedUrl) {
      return new Response(JSON.stringify({ error: 'Could not generate private signed URL.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const startedAt = Date.now();
    const { data: job } = await adminClient
      .from('tryon_jobs')
      .insert({
        user_id: userId,
        customer_photo_id: photo.id,
        product_id: body.productId ?? null,
        variant_id: body.variantId ?? null,
        garment_image_url: body.garmentImageUrl,
        garment_category: body.garmentCategory,
        color_name: body.colorName ?? null,
        provider: 'huggingface-free (fashn-vton-1.5)',
        status: 'processing',
      })
      .select()
      .single();

    const [personFile, garmentFile] = await Promise.all([
      uploadToGradio(signedPhoto.signedUrl, 'person.jpg', hfToken),
      uploadToGradio(body.garmentImageUrl, 'garment.jpg', hfToken),
    ]);

    const callRes = await fetch(`${HF_HOST}/gradio_api/call/try_on`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(hfToken ? { Authorization: `Bearer ${hfToken}` } : {}),
      },
      body: JSON.stringify({
        data: [
          personFile,
          garmentFile,
          body.garmentCategory,
          body.garmentPhotoType ?? 'model',
          body.numTimesteps ?? 30,
          body.guidanceScale ?? 1.5,
          body.seed ?? 42,
          body.segmentationFree ?? true,
        ],
      }),
    });

    const callTxt = await callRes.text().catch(() => '');
    let callJson: { event_id?: string; error?: string; detail?: string } = {};
    try { callJson = JSON.parse(callTxt); } catch { /* raw text */ }
    if (!callRes.ok || !callJson.event_id) {
      throw new Error(
        callJson.error || callJson.detail || `Failed to queue job on Hugging Face Space (HTTP ${callRes.status}).`
      );
    }

    const out = await waitForGradioSse(callJson.event_id, hfToken);
    const outUrl = out.path ? `${HF_HOST}/gradio_api/file=${out.path}` : out.url!;
    const outImgRes = await fetch(outUrl, {
      headers: hfToken ? { Authorization: `Bearer ${hfToken}` } : undefined,
    });
    if (!outImgRes.ok) {
      throw new Error(`Inference finished, but downloading the generated image failed (HTTP ${outImgRes.status}).`);
    }
    const outBytes = new Uint8Array(await outImgRes.arrayBuffer());
    if (outBytes.byteLength === 0) {
      throw new Error('Downloaded try-on output image was empty.');
    }

    const storagePath = `${userId}/${job.id}.png`;
    await adminClient.storage
      .from('tryon-results')
      .upload(storagePath, outBytes, { contentType: 'image/png', upsert: true });

    const { data: updated } = await adminClient
      .from('tryon_jobs')
      .update({
        status: 'completed',
        provider_prediction_id: callJson.event_id,
        result_storage_path: storagePath,
        inference_time_ms: Date.now() - startedAt,
      })
      .eq('id', job.id)
      .select()
      .single();

    const { data: signedResult } = await adminClient.storage
      .from('tryon-results')
      .createSignedUrl(storagePath, 3600);

    return new Response(JSON.stringify({ job: updated, resultUrl: signedResult?.signedUrl }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
