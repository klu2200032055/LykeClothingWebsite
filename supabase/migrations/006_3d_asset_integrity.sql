-- =============================================================================
-- LYKHÉ — Additive 3D Asset Integrity, Validation & Signed URL Metadata
-- Migration: 006_3d_asset_integrity.sql
-- Non-destructive extension to existing tables created in 004_virtual_tryon_studio.sql
-- =============================================================================

alter table public.human_models
  add column if not exists storage_path text,
  add column if not exists file_size_bytes integer,
  add column if not exists bone_count integer,
  add column if not exists animation_count integer,
  add column if not exists is_signed_url_required boolean not null default false,
  add column if not exists asset_status text not null default 'pending'
    check (asset_status in ('pending', 'validated', 'active', 'incompatible', 'error')),
  add column if not exists validation_notes text;

alter table public.garment_3d_assets
  add column if not exists storage_path text,
  add column if not exists file_size_bytes integer,
  add column if not exists triangle_count integer,
  add column if not exists bone_count integer,
  add column if not exists binding_type text not null default 'skinned'
    check (binding_type in ('skinned', 'static', 'empty')),
  add column if not exists is_signed_url_required boolean not null default false,
  add column if not exists asset_status text not null default 'pending'
    check (asset_status in ('pending', 'validated', 'active', 'incompatible', 'error')),
  add column if not exists validation_notes text;

-- NOTE ON LICENCE & BUCKET VISIBILITY:
-- Existing bucket `fashion-3d-assets` in 005_private_tryon_storage.sql is `public = true`.
-- If your commercial licence (e.g., Renderpeople / Humano3D / CC4) prohibits public
-- raw-file redistribution, switch the bucket to private:
--   update storage.buckets set public = false where id = 'fashion-3d-assets';
-- and set `is_signed_url_required = true` on those asset rows so studioService.ts
-- requests short-lived signed URLs instead of public URLs.
