-- =============================================================================
-- LYKHÉ Architectural Ready-to-Wear â€” Seed Data (Optional Sample Catalog)
-- Run after 001_initial_schema.sql, 002_rls_policies.sql, 003_storage_buckets.sql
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

-- Note: To promote a registered user to admin in Supabase SQL Editor:
-- update public.profiles set role = 'admin' where email = 'admin@yourdomain.com';
