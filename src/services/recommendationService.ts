import { STORE_SIZE_CHART } from '../data/studioRegistry';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { OutfitRecommendation, Product, StylePreferenceInput } from '../types';

function suggestSize(prefs: StylePreferenceInput): string {
  if (prefs.size) return `Based on your selected size ${prefs.size} and our store chart.`;
  if (prefs.chestCm || prefs.waistCm) {
    const target = prefs.gender === 'men' ? 'men' : 'women';
    const chart = STORE_SIZE_CHART[target];
    const chest = prefs.chestCm ?? (target === 'men' ? 98 : 88);
    const match = chart.find((row) => {
      const [lo, hi] = row.chestCm.split('–').map(Number);
      return chest >= lo && chest <= hi;
    });
    if (match) {
      return `Estimated Size ${match.size} from your chest measurement (${chest} cm) using our garment chart. Verify final fit per silhouette note.`;
    }
  }
  return 'Refer to each garment’s fit note and store size chart. Sizing cannot be guaranteed from photographs alone.';
}

function scoreProduct(product: Product, prefs: StylePreferenceInput): number {
  let score = 0;

  if (prefs.gender !== 'unisex') {
    if (product.gender === prefs.gender) score += 30;
    else if (product.gender === 'unisex') score += 20;
    else score -= 40;
  } else {
    score += 18;
  }

  if (product.price <= prefs.budgetMax) score += 15;
  else score -= 12;

  if (prefs.preferredColors.length > 0) {
    const match = product.colors.some((c) =>
      prefs.preferredColors.some((pc) => c.name.toLowerCase().includes(pc.toLowerCase()))
    );
    if (match) score += 22;
  }

  const hay = `${product.name} ${product.subtitle} ${product.description} ${product.tags.join(' ')}`.toLowerCase();

  if (prefs.occasion === 'office' && (product.categorySlug === 'tailoring' || product.categorySlug === 'shirting')) score += 24;
  if (prefs.occasion === 'evening' && (product.categorySlug === 'dresses' || product.fabric === 'silk')) score += 28;
  if (prefs.occasion === 'formal' && (product.categorySlug === 'tailoring' || product.categorySlug === 'outerwear' || product.categorySlug === 'dresses')) score += 26;
  if (prefs.occasion === 'wedding' && (product.categorySlug === 'dresses' || product.categorySlug === 'tailoring')) score += 26;
  if (prefs.occasion === 'everyday' && (product.categorySlug === 'knitwear' || product.categorySlug === 'shirting' || product.categorySlug === 'outerwear')) score += 20;
  if (prefs.occasion === 'streetwear' && (product.silhouette === 'trench' || product.silhouette === 'trouser' || product.silhouette === 'bag')) score += 22;

  if (prefs.season === 'autumn-winter' && (product.fabric === 'wool' || product.fabric === 'cashmere')) score += 18;
  if (prefs.season === 'spring-summer' && (product.fabric === 'cotton' || product.fabric === 'silk' || product.fabric === 'linen')) score += 18;

  for (const style of prefs.preferredStyles) {
    if (hay.includes(style.toLowerCase())) score += 10;
  }

  if (product.isBestSeller) score += 6;
  if (product.isFeaturedMatch) score += 4;
  return score;
}

declare module '../types' {
  interface Product {
    isFeaturedMatch?: boolean;
  }
}

export async function generateRecommendations(
  catalog: Product[],
  prefs: StylePreferenceInput,
  userId?: string
): Promise<OutfitRecommendation[]> {
  const scored = catalog
    .map((p) => ({ product: p, score: scoreProduct(p, prefs) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const pool = scored.map((s) => s.product);
  const outerwear = pool.filter((p) => p.silhouette === 'coat' || p.silhouette === 'trench' || p.silhouette === 'blazer');
  const tops = pool.filter((p) => p.silhouette === 'knit' || p.silhouette === 'shirt');
  const bottoms = pool.filter((p) => p.silhouette === 'trouser');
  const dresses = pool.filter((p) => p.silhouette === 'dress');
  const objects = pool.filter((p) => p.silhouette === 'bag' || p.silhouette === 'loafer');

  const sizeNote = suggestSize(prefs);
  const recs: OutfitRecommendation[] = [];

  // Outfit 1: Architectural Hero Look
  const look1: Product[] = [];
  if (prefs.occasion === 'evening' || prefs.occasion === 'wedding') {
    if (dresses[0]) look1.push(dresses[0]);
    if (outerwear[0]) look1.push(outerwear[0]);
    if (objects[0]) look1.push(objects[0]);
  } else {
    if (outerwear[0]) look1.push(outerwear[0]);
    if (tops[0]) look1.push(tops[0]);
    if (bottoms[0]) look1.push(bottoms[0]);
  }
  const unique1 = Array.from(new Map(look1.map((p) => [p.id, p])).values());
  if (unique1.length > 0) {
    recs.push({
      id: 'rec-1',
      title: `Primary ${prefs.occasion.charAt(0).toUpperCase() + prefs.occasion.slice(1)} Silhouette`,
      occasion: prefs.occasion,
      colorHarmony: unique1.map((p) => p.colors[0]?.name || 'Neutral').join(' · '),
      suggestedSizeNote: sizeNote,
      reasoning: `Pairs high-scoring ${unique1.map((p) => p.fabric).join(' and ')} textures calibrated for ${prefs.season.replace('-', ' / ')} layering.`,
      totalPrice: unique1.reduce((sum, p) => sum + p.price, 0),
      products: unique1,
    });
  }

  // Outfit 2: Monochrome Capsule Alternative
  const look2 = [
    outerwear[1] || outerwear[0],
    tops[1] || tops[0],
    objects[1] || objects[0],
  ].filter((p): p is Product => Boolean(p));
  const unique2 = Array.from(new Map(look2.map((p) => [p.id, p])).values());
  if (unique2.length > 0) {
    recs.push({
      id: 'rec-2',
      title: 'Minimalist Tonal Capsule',
      occasion: 'Transitional',
      colorHarmony: unique2.map((p) => p.colors[0]?.name || 'Stone').join(' · '),
      suggestedSizeNote: sizeNote,
      reasoning: `Grounded tonal pairing built to transition seamlessly between weekday appointments and evening settings within a balanced wardrobe palette.`,
      totalPrice: unique2.reduce((sum, p) => sum + p.price, 0),
      products: unique2,
    });
  }

  // Outfit 3: Tailored Essential Edit
  const look3 = pool.slice(0, 3);
  if (look3.length > 0) {
    recs.push({
      id: 'rec-3',
      title: 'Curated Wardrobe Foundation',
      occasion: prefs.season.replace('-', ' / '),
      colorHarmony: prefs.preferredColors.length > 0 ? prefs.preferredColors.join(' · ') : 'Obsidian · Sand · Stone',
      suggestedSizeNote: sizeNote,
      reasoning: `Top-ranked individual pieces matching your department (${prefs.gender}), preferred styles, and budget ceiling of $${prefs.budgetMax}.`,
      totalPrice: look3.reduce((sum, p) => sum + p.price, 0),
      products: look3,
    });
  }

  // Persist recommendation history when Supabase is live and user is authenticated
  if (isSupabaseConfigured && supabase && userId) {
    const productIds = Array.from(new Set(recs.flatMap((r) => r.products.map((p) => p.id))));
    await supabase.from('recommendation_history').insert({
      user_id: userId,
      input_preferences: prefs,
      recommended_product_ids: productIds,
      outfit_summary: recs.map((r) => ({ title: r.title, totalPrice: r.totalPrice })),
    });
  }

  return recs;
}
