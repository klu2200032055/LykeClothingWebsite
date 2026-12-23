import { HUMAN_MODEL_REGISTRY } from '../data/studioRegistry';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Garment3DAsset, HumanModelAsset } from '../types';

export async function fetchHumanModels(): Promise<HumanModelAsset[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('human_models')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((row) => ({
        id: String(row.id),
        slug: String(row.slug),
        name: String(row.name),
        gender: row.gender === 'male' ? 'male' : 'female',
        description: String(row.description ?? ''),
        modelGlbUrl: row.model_glb_url ? String(row.model_glb_url) : null,
        posterImageUrl: String(row.poster_image_url),
        heightCm: Number(row.height_cm ?? 178),
        measurements: { chestCm: 92, waistCm: 72, hipCm: 95 },
        rigStandard: String(row.rig_standard ?? 'cc4-humanoid'),
        textureResolution: String(row.texture_resolution ?? '2K PBR'),
        licenseProvider: String(row.license_provider ?? 'Pending'),
        licenseType: String(row.license_type ?? 'Commercial License'),
        licenseVerified: Boolean(row.license_verified),
      }));
    }
  }
  return HUMAN_MODEL_REGISTRY;
}

export async function fetchGarment3DAssets(): Promise<Garment3DAsset[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.from('product_garment_mappings').select(`
      product_id,
      garment_3d_assets (*)
    `);
    if (!error && data) {
      return data
        .map((row) => {
          const asset = row.garment_3d_assets as unknown as Record<string, unknown> | null;
          if (!asset) return null;
          return {
            id: String(asset.id),
            slug: String(asset.slug),
            productId: String(row.product_id),
            name: String(asset.name),
            targetGender: asset.target_gender as Garment3DAsset['targetGender'],
            layerSlot: asset.layer_slot as Garment3DAsset['layerSlot'],
            modelGlbUrl: asset.model_glb_url ? String(asset.model_glb_url) : null,
            hasSkinWeights: Boolean(asset.has_skin_weights),
            authoringTool: String(asset.authoring_tool ?? 'CLO3D'),
            licenseProvider: String(asset.license_provider ?? ''),
            licenseType: String(asset.license_type ?? ''),
            licenseVerified: Boolean(asset.license_verified),
          };
        })
        .filter((x): x is Garment3DAsset => x !== null);
    }
  }
  return [];
}

export function isValidGlbUrl(url?: string | null): boolean {
  if (!url) return false;
  return (
    url.startsWith('blob:') ||
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/')
  );
}
