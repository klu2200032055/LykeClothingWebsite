-- =============================================================================
-- LYKHÉ â€” Photorealistic 3D Studio, AI Virtual Try-On & Style Recommendations
-- Migration: 004_virtual_tryon_studio.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. HUMAN MODELS (Commercially licensed photorealistic rigged GLB avatars)
-- -----------------------------------------------------------------------------
create table if not exists public.human_models (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  gender text not null check (gender in ('male', 'female')),
  description text not null default '',
  model_glb_url text, -- Must point to a real verified GLB asset (CC4 / Renderpeople / Humano3D / custom)
  poster_image_url text not null,
  height_cm integer not null default 178,
  rig_standard text not null default 'cc4-humanoid',
  polygon_count integer,
  texture_resolution text not null default '2K PBR',
  license_provider text not null,
  license_type text not null,
  license_verified boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_human_models_updated_at
  before update on public.human_models
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. GARMENT 3D ASSETS (CLO3D / Marvelous Designer rigged GLB clothing)
-- -----------------------------------------------------------------------------
create table if not exists public.garment_3d_assets (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  target_gender text not null check (target_gender in ('male', 'female', 'unisex')),
  layer_slot text not null check (
    layer_slot in ('base_top', 'outerwear', 'bottom', 'dress', 'footwear', 'accessory')
  ),
  model_glb_url text not null,
  draco_compressed boolean not null default true,
  has_skin_weights boolean not null default true,
  rig_standard text not null default 'cc4-humanoid',
  authoring_tool text not null default 'CLO3D / Marvelous Designer',
  material_notes text not null default '',
  license_provider text not null,
  license_type text not null,
  license_verified boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_garment_3d_assets_updated_at
  before update on public.garment_3d_assets
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. PRODUCT-TO-GARMENT 3D MAPPINGS
-- -----------------------------------------------------------------------------
create table if not exists public.product_garment_mappings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  garment_asset_id uuid not null references public.garment_3d_assets (id) on delete cascade,
  compatible_model_id uuid references public.human_models (id) on delete set null,
  color_tint_hex text,
  size_scale_factor numeric(4, 3) not null default 1.000,
  layer_order integer not null default 1,
  created_at timestamptz not null default timezone('utc', now()),
  unique (product_id, garment_asset_id, compatible_model_id)
);

create index if not exists idx_pgm_product on public.product_garment_mappings (product_id);

-- -----------------------------------------------------------------------------
-- 4. CUSTOMER UPLOADED PHOTOS (Private, expiring TTL, explicit consent)
-- -----------------------------------------------------------------------------
create table if not exists public.customer_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  session_id text,
  storage_path text not null unique,
  original_filename text not null default 'photo.jpg',
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes integer not null check (file_size_bytes > 0 and file_size_bytes <= 15728640),
  width_px integer,
  height_px integer,
  consent_processing boolean not null default false check (consent_processing = true),
  consent_model_training boolean not null default false,
  consent_recorded_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null default (timezone('utc', now()) + interval '24 hours'),
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_customer_photos_user on public.customer_photos (user_id);
create index if not exists idx_customer_photos_expires on public.customer_photos (expires_at) where deleted_at is null;

-- -----------------------------------------------------------------------------
-- 5. AI VIRTUAL TRY-ON JOBS (Async queue backed by FASHN VTON 1.5)
-- -----------------------------------------------------------------------------
create table if not exists public.tryon_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  session_id text,
  customer_photo_id uuid not null references public.customer_photos (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  garment_image_url text not null,
  garment_category text not null check (garment_category in ('tops', 'bottoms', 'one-pieces')),
  color_name text,
  provider text not null default 'fashn-vton-1.5',
  provider_prediction_id text,
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed', 'deleted')),
  result_storage_path text,
  error_message text,
  retry_count integer not null default 0,
  inference_time_ms integer,
  expires_at timestamptz not null default (timezone('utc', now()) + interval '24 hours'),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tryon_jobs_user on public.tryon_jobs (user_id, created_at desc);
create index if not exists idx_tryon_jobs_status on public.tryon_jobs (status);

create trigger trg_tryon_jobs_updated_at
  before update on public.tryon_jobs
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. USER STYLE PREFERENCES & RECOMMENDATION HISTORY
-- -----------------------------------------------------------------------------
create table if not exists public.user_style_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  gender_preference text not null default 'unisex' check (gender_preference in ('women', 'men', 'unisex')),
  preferred_size text,
  height_cm integer,
  chest_cm integer,
  waist_cm integer,
  hip_cm integer,
  preferred_colors text[] not null default '{}',
  preferred_styles text[] not null default '{}',
  default_budget_max numeric(10, 2),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.recommendation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  input_preferences jsonb not null,
  recommended_product_ids text[] not null default '{}',
  outfit_summary jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_rec_history_user on public.recommendation_history (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 7. AUTOMATIC TTL CLEANUP FUNCTION (Call via pg_cron or Edge Function)
-- -----------------------------------------------------------------------------
create or replace function public.cleanup_expired_tryon_data()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed_count integer := 0;
begin
  update public.tryon_jobs
    set status = 'deleted', result_storage_path = null
    where expires_at < timezone('utc', now()) and status <> 'deleted';

  delete from public.customer_photos
    where expires_at < timezone('utc', now()) or deleted_at is not null;

  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY POLICIES
-- -----------------------------------------------------------------------------
alter table public.human_models enable row level security;
alter table public.garment_3d_assets enable row level security;
alter table public.product_garment_mappings enable row level security;
alter table public.customer_photos enable row level security;
alter table public.tryon_jobs enable row level security;
alter table public.user_style_preferences enable row level security;
alter table public.recommendation_history enable row level security;

-- Public read on active 3D asset registries; Admin write
create policy "Public read active human models"
  on public.human_models for select using (is_active = true or public.is_admin());
create policy "Admins manage human models"
  on public.human_models for all using (public.is_admin());

create policy "Public read garment 3D assets"
  on public.garment_3d_assets for select using (true);
create policy "Admins manage garment 3D assets"
  on public.garment_3d_assets for all using (public.is_admin());

create policy "Public read product garment mappings"
  on public.product_garment_mappings for select using (true);
create policy "Admins manage product garment mappings"
  on public.product_garment_mappings for all using (public.is_admin());

-- Strict owner-only access on private customer photos
create policy "Users view own photos"
  on public.customer_photos for select
  using (auth.uid() = user_id or public.is_admin());
create policy "Users upload own photos"
  on public.customer_photos for insert
  with check (auth.uid() = user_id and consent_processing = true);
create policy "Users delete own photos"
  on public.customer_photos for delete
  using (auth.uid() = user_id or public.is_admin());

-- Strict owner-only access on try-on jobs
create policy "Users view own tryon jobs"
  on public.tryon_jobs for select
  using (auth.uid() = user_id or public.is_admin());
create policy "Users create own tryon jobs"
  on public.tryon_jobs for insert
  with check (auth.uid() = user_id);
create policy "Users delete own tryon jobs"
  on public.tryon_jobs for delete
  using (auth.uid() = user_id or public.is_admin());

-- Preferences & Recommendation history
create policy "Users manage own style preferences"
  on public.user_style_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own recommendation history"
  on public.recommendation_history for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
