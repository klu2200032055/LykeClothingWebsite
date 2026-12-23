// Scheduled Edge Function: Auto-purge expired customer photos & try-on results
// Schedule via Supabase Dashboard Cron (e.g., hourly: "0 * * * *")

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

Deno.serve(async () => {
  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const nowIso = new Date().toISOString();

  const { data: expiredPhotos } = await adminClient
    .from('customer_photos')
    .select('id, storage_path')
    .lt('expires_at', nowIso);

  if (expiredPhotos && expiredPhotos.length > 0) {
    await adminClient.storage
      .from('customer-photos')
      .remove(expiredPhotos.map((p) => p.storage_path));
  }

  const { data: expiredJobs } = await adminClient
    .from('tryon_jobs')
    .select('id, result_storage_path')
    .lt('expires_at', nowIso)
    .not('result_storage_path', 'is', null);

  if (expiredJobs && expiredJobs.length > 0) {
    const paths = expiredJobs
      .map((j) => j.result_storage_path)
      .filter((p): p is string => Boolean(p));
    if (paths.length > 0) {
      await adminClient.storage.from('tryon-results').remove(paths);
    }
  }

  const { data: deletedCount } = await adminClient.rpc('cleanup_expired_tryon_data');

  return new Response(
    JSON.stringify({
      purgedPhotos: expiredPhotos?.length ?? 0,
      purgedResults: expiredJobs?.length ?? 0,
      dbRowsRemoved: deletedCount ?? 0,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
