-- =============================================================================
-- LYKHÉ â€” Private Storage Buckets for Customer Photos, Try-On Results & 3D Assets
-- Migration: 005_private_tryon_storage.sql
-- =============================================================================

-- Private bucket for uploaded customer photographs (24-hour TTL enforced by cleanup)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'customer-photos',
  'customer-photos',
  false, -- STRICTLY PRIVATE
  15728640, -- 15 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- Private bucket for generated AI try-on results (accessed via short-lived signed URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tryon-results',
  'tryon-results',
  false, -- STRICTLY PRIVATE
  20971520, -- 20 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- Public read bucket for licensed optimized 3D human & CLO3D garment GLB assets
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fashion-3d-assets',
  'fashion-3d-assets',
  true,
  52428800, -- 50 MB
  array['model/gltf-binary', 'model/gltf+json', 'application/octet-stream']
)
on conflict (id) do nothing;

-- Customer Photos: owner folder isolation (<user_id>/<filename>)
create policy "Users upload own customer photo"
  on storage.objects for insert
  with check (
    bucket_id = 'customer-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users read own customer photo"
  on storage.objects for select
  using (
    bucket_id = 'customer-photos'
    and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin())
  );

create policy "Users delete own customer photo"
  on storage.objects for delete
  using (
    bucket_id = 'customer-photos'
    and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin())
  );

-- Try-On Results: owner read/delete; service role Edge Function writes
create policy "Users read own tryon result"
  on storage.objects for select
  using (
    bucket_id = 'tryon-results'
    and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin())
  );

create policy "Users delete own tryon result"
  on storage.objects for delete
  using (
    bucket_id = 'tryon-results'
    and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin())
  );

-- 3D Assets: public read, admin write
create policy "Public read fashion 3d assets"
  on storage.objects for select
  using (bucket_id = 'fashion-3d-assets');

create policy "Admins manage fashion 3d assets"
  on storage.objects for all
  using (bucket_id = 'fashion-3d-assets' and public.is_admin());
