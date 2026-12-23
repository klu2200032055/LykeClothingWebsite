-- =============================================================================
-- LYKHÉ Architectural Ready-to-Wear â€” Row Level Security Policies
-- Migration: 002_rls_policies.sql
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory enable row level security;
alter table public.addresses enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlists enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.newsletter_subscribers enable row level security;

-- PROFILES
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "Users can update own profile (not role)"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

create policy "Admins can manage all profiles"
  on public.profiles for all
  using (public.is_admin());

-- CATALOG (Public read, Admin write)
create policy "Public can read categories"
  on public.categories for select using (true);
create policy "Admins can manage categories"
  on public.categories for all using (public.is_admin());

create policy "Public can read active products"
  on public.products for select using (is_active = true or public.is_admin());
create policy "Admins can manage products"
  on public.products for all using (public.is_admin());

create policy "Public can read product images"
  on public.product_images for select using (true);
create policy "Admins can manage product images"
  on public.product_images for all using (public.is_admin());

create policy "Public can read active variants"
  on public.product_variants for select using (is_active = true or public.is_admin());
create policy "Admins can manage product variants"
  on public.product_variants for all using (public.is_admin());

create policy "Public can read inventory availability"
  on public.inventory for select using (true);
create policy "Admins can manage inventory"
  on public.inventory for all using (public.is_admin());

-- ADDRESSES (Owner or Admin)
create policy "Users manage own addresses"
  on public.addresses for all
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

-- CARTS & CART ITEMS (Owner only)
create policy "Users manage own cart"
  on public.carts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own cart items"
  on public.cart_items for all
  using (exists (
    select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()
  ));

-- WISHLISTS (Owner only)
create policy "Users manage own wishlist"
  on public.wishlists for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- COUPONS (Public can read active non-expired coupons; Admin manages)
create policy "Public can validate active coupons"
  on public.coupons for select
  using (active = true and (expires_at is null or expires_at > now()));
create policy "Admins can manage coupons"
  on public.coupons for all using (public.is_admin());

-- ORDERS (Owner can read own, anyone can insert pending order, Admin manages)
create policy "Users can view own orders"
  on public.orders for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Customers can create orders"
  on public.orders for insert
  with check (auth.uid() = user_id or user_id is null);

create policy "Admins can manage all orders"
  on public.orders for update using (public.is_admin());

create policy "Admins can delete orders"
  on public.orders for delete using (public.is_admin());

-- ORDER ITEMS
create policy "Users can view own order items"
  on public.order_items for select
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())
  ));

create policy "Customers can insert order items for own order"
  on public.order_items for insert
  with check (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.user_id = auth.uid() or o.user_id is null)
  ));

create policy "Admins can manage order items"
  on public.order_items for all using (public.is_admin());

-- NEWSLETTER (Public insert only; Admin reads)
create policy "Anyone can subscribe to newsletter"
  on public.newsletter_subscribers for insert with check (true);
create policy "Admins can view subscribers"
  on public.newsletter_subscribers for select using (public.is_admin());
