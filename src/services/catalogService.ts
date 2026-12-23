import { CATEGORIES, INITIAL_COUPONS, INITIAL_PRODUCTS } from '../data/catalog';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Category, Coupon, Product, ProductVariant } from '../types';

const LOCAL_PRODUCTS_KEY = 'lore_catalog_products_v1';

function getLocalProducts(): Product[] {
  try {
    const raw = localStorage.getItem(LOCAL_PRODUCTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Product[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_PRODUCTS;
}

export function saveLocalProducts(products: Product[]): void {
  try {
    localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(products));
  } catch {
    // ignore storage errors
  }
}

function mapDbProduct(row: Record<string, unknown>): Product {
  const category = row.categories as Record<string, unknown> | null;
  const imagesRaw = (row.product_images as Record<string, unknown>[]) ?? [];
  const variantsRaw = (row.product_variants as Record<string, unknown>[]) ?? [];

  const images = imagesRaw
    .map((img) => ({
      id: String(img.id),
      url: String(img.url),
      alt: String(img.alt || row.name),
      sortOrder: Number(img.sort_order ?? 0),
      colorName: img.color_name ? String(img.color_name) : undefined,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const variants: ProductVariant[] = variantsRaw.map((v) => {
    const inv = Array.isArray(v.inventory)
      ? (v.inventory[0] as Record<string, unknown> | undefined)
      : (v.inventory as Record<string, unknown> | undefined);
    return {
      id: String(v.id),
      productId: String(v.product_id),
      sku: String(v.sku),
      size: String(v.size),
      colorName: String(v.color_name),
      colorHex: String(v.color_hex || '#141413'),
      stock: Number(inv?.quantity_available ?? 0),
      priceAdjustment: Number(v.price_adjustment ?? 0),
    };
  });

  const colorMap = new Map<string, { name: string; hex: string; fabric?: Product['fabric'] }>();
  const sizeSet = new Set<string>();
  for (const v of variants) {
    if (!colorMap.has(v.colorName)) {
      colorMap.set(v.colorName, {
        name: v.colorName,
        hex: v.colorHex,
        fabric: (row.fabric as Product['fabric']) || 'wool',
      });
    }
    sizeSet.add(v.size);
  }

  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    subtitle: String(row.subtitle ?? ''),
    description: String(row.description ?? ''),
    details: (row.details as string[]) ?? [],
    careInstructions: (row.care_instructions as string[]) ?? [],
    composition: String(row.composition ?? ''),
    origin: String(row.origin ?? 'Made in Italy'),
    fitNote: String(row.fit_note ?? ''),
    categoryId: String(row.category_id ?? ''),
    categorySlug: String(category?.slug ?? 'outerwear'),
    categoryName: String(category?.name ?? 'Outerwear'),
    gender: (row.gender as Product['gender']) ?? 'unisex',
    price: Number(row.price),
    compareAtPrice: row.compare_at_price ? Number(row.compare_at_price) : undefined,
    currency: String(row.currency ?? 'USD'),
    featured: Boolean(row.featured),
    isNewArrival: Boolean(row.is_new_arrival),
    isBestSeller: Boolean(row.is_best_seller),
    isTrending: Boolean(row.is_trending),
    silhouette: (row.silhouette as Product['silhouette']) ?? 'coat',
    fabric: (row.fabric as Product['fabric']) ?? 'wool',
    model3dUrl: row.model_3d_url ? String(row.model_3d_url) : null,
    tags: (row.tags as string[]) ?? [],
    rating: Number(row.rating ?? 4.9),
    reviewCount: Number(row.review_count ?? 0),
    images: images.length > 0 ? images : [{ id: 'fallback', url: '/images/campaign-atelier.jpg', alt: String(row.name), sortOrder: 1 }],
    colors: Array.from(colorMap.values()),
    sizes: Array.from(sizeSet),
    variants,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function fetchCategories(): Promise<Category[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true });
    if (!error && data && data.length > 0) {
      return data.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        description: c.description,
        gender: c.gender,
        imageUrl: c.image_url || '/images/campaign-atelier.jpg',
        sortOrder: c.sort_order,
      }));
    }
  }
  return CATEGORIES;
}

export async function fetchProducts(): Promise<Product[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('products')
      .select(
        `
        *,
        categories (id, slug, name),
        product_images (id, url, alt, color_name, sort_order),
        product_variants (
          id, product_id, sku, size, color_name, color_hex, price_adjustment,
          inventory (quantity_available, low_stock_threshold)
        )
      `
      )
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (!error && data && data.length > 0) {
      return data.map((row) => mapDbProduct(row as Record<string, unknown>));
    }
  }
  return getLocalProducts();
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  const products = await fetchProducts();
  return products.find((p) => p.slug === slug) ?? null;
}

export async function validateCoupon(code: string, subtotal: number): Promise<{ coupon: Coupon | null; error?: string }> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return { coupon: null, error: 'Please enter a privilege code.' };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .ilike('code', normalized)
      .eq('active', true)
      .maybeSingle();

    if (!error && data) {
      if (data.expires_at && new Date(data.expires_at) < new Date()) {
        return { coupon: null, error: 'This code has expired.' };
      }
      if (subtotal < Number(data.min_order_amount)) {
        return { coupon: null, error: `Minimum order of $${data.min_order_amount} required.` };
      }
      return {
        coupon: {
          id: data.id,
          code: data.code,
          description: data.description,
          discountType: data.discount_type,
          discountValue: Number(data.discount_value),
          minOrderAmount: Number(data.min_order_amount),
          active: data.active,
          expiresAt: data.expires_at ?? undefined,
        },
      };
    }
  }

  const found = INITIAL_COUPONS.find((c) => c.code === normalized && c.active);
  if (!found) return { coupon: null, error: 'Privilege code not recognized. Try LYKHE10 or ATELIER150.' };
  if (subtotal < found.minOrderAmount) {
    return { coupon: null, error: `Minimum order of $${found.minOrderAmount} required for ${found.code}.` };
  }
  return { coupon: found };
}

export async function subscribeNewsletter(email: string): Promise<{ success: boolean; message: string }> {
  const trimmed = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { success: false, message: 'Please enter a valid email address.' };
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('newsletter_subscribers').insert({ email: trimmed });
    if (error && error.code !== '23505') {
      return { success: false, message: 'Unable to subscribe right now. Please try again.' };
    }
    return { success: true, message: 'Welcome to the LYKHÉ Journal. Your invitation is confirmed.' };
  }

  try {
    const existing = JSON.parse(localStorage.getItem('lore_newsletter_emails') || '[]') as string[];
    if (!existing.includes(trimmed)) {
      localStorage.setItem('lore_newsletter_emails', JSON.stringify([...existing, trimmed]));
    }
  } catch {
    // ignore storage errors
  }
  return { success: true, message: 'Thank you for joining the LYKHÉ Journal.' };
}
