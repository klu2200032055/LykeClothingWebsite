-- =============================================================================
-- LYKHÉ Architectural Ready-to-Wear — Seed Data (Optional Sample Catalog)
-- Run after 001_initial_schema.sql .. 006_3d_asset_integrity.sql
-- =============================================================================

insert into public.categories (slug, name, description, gender, image_url, sort_order)
values
  ('outerwear', 'Outerwear', 'Architectural wool overcoats, double-faced cashmere, and weatherproof gabardine.', 'unisex', '/images/prod-overcoat-black.jpg', 1),
  ('tailoring', 'Tailoring', 'Precision-cut blazers and pleated wide-leg trousers woven in Biella, Italy.', 'unisex', '/images/prod-blazer-charcoal.jpg', 2),
  ('knitwear', 'Knitwear', 'Heavyweight Scottish cashmere and ultra-fine Italian merino essentials.', 'unisex', '/images/collection-essentials.jpg', 3),
  ('dresses', 'Dresses', 'Fluid bias-cut silk column silhouettes engineered for effortless drape.', 'women', '/images/prod-dress-espresso.jpg', 4),
  ('shirting', 'Shirting', 'Crisp organic cotton poplin shaped with elongated architectural cuffs.', 'unisex', '/images/campaign-atelier.jpg', 5),
  ('objects', 'Leather & Objects', 'Structured calfskin totes and square-toe footwear finished by hand.', 'unisex', '/images/collection-atelier.jpg', 6)
on conflict (slug) do nothing;

insert into public.coupons (code, description, discount_type, discount_value, min_order_amount, active)
values
  ('LYKHE10', '10% privilege on your first order', 'percentage', 10, 150, true),
  ('ATELIER150', '$150 off orders over $800', 'fixed', 150, 800, true),
  ('ARCHIVE15', '15% seasonal archive access', 'percentage', 15, 400, true)
on conflict (code) do nothing;

-- Verified CC0 1.0 local human models (public/models/humans/ASSET_CREDITS.md)
insert into public.human_models (
  slug, name, gender, description, model_glb_url, poster_image_url,
  height_cm, rig_standard, polygon_count, texture_resolution,
  license_provider, license_type, license_verified, is_active, sort_order
)
values
  (
    'elena-female-editorial',
    'Elena — Female Model',
    'female',
    'Realistic adult female 3D model (Mint CC0) wearing white blouse, black tailored trousers, and flats. Static mesh (0 bones).',
    '/models/humans/elena.glb',
    '/images/collection-women.jpg',
    177,
    'static-mesh',
    19840,
    '3 Embedded PBR Maps (Albedo / Normal / Roughness)',
    'Mint (mint.gg) — Realistic Young Woman',
    'CC0 1.0 Universal (Public Domain)',
    true,
    true,
    1
  ),
  (
    'julien-male-editorial',
    'Julien — Male Model',
    'male',
    'Realistic adult male 3D model (Mint CC0) wearing slate grey tee, blue denim jeans, and white sneakers. Static mesh (0 bones).',
    '/models/humans/julien.glb',
    '/images/collection-men.jpg',
    186,
    'static-mesh',
    19988,
    '3 Embedded PBR Maps (Albedo / Normal / Roughness)',
    'Mint (mint.gg) — Realistic Young Man',
    'CC0 1.0 Universal (Public Domain)',
    true,
    true,
    2
  )
on conflict (slug) do update set
  model_glb_url = excluded.model_glb_url,
  license_verified = excluded.license_verified,
  polygon_count = excluded.polygon_count;

-- Note: To promote a registered user to admin in Supabase SQL Editor:
-- update public.profiles set role = 'admin' where email = 'admin@yourdomain.com';
