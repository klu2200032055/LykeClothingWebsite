import { HUMAN_MODEL_REGISTRY } from '../data/studioRegistry';
import { validate3DModelFile } from '../lib/glbValidator';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Garment3DAsset, HumanModelAsset, Product } from '../types';

export const FASHION_3D_BUCKET = 'fashion-3d-assets';

async function resolveStorageUrl(
  storagePath: string | null | undefined,
  fallbackUrl: string | null | undefined,
  signedRequired: boolean
): Promise<string | null> {
  if (isSupabaseConfigured && supabase && storagePath && signedRequired) {
    const { data, error } = await supabase.storage
      .from(FASHION_3D_BUCKET)
      .createSignedUrl(storagePath, 3600);
    if (!error && data?.signedUrl) return data.signedUrl;
  }
  return fallbackUrl && isValidGlbUrl(fallbackUrl) ? fallbackUrl : null;
}

export async function fetchHumanModels(): Promise<HumanModelAsset[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('human_models')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (!error && data && data.length > 0) {
      return Promise.all(
        data.map(async (row) => {
          const url = await resolveStorageUrl(
            row.storage_path as string | null,
            row.model_glb_url as string | null,
            Boolean(row.is_signed_url_required)
          );
          return {
            id: String(row.id),
            slug: String(row.slug),
            name: String(row.name),
            gender: row.gender === 'male' ? 'male' : 'female',
            description: String(row.description ?? ''),
            modelGlbUrl: url,
            posterImageUrl: String(row.poster_image_url),
            heightCm: Number(row.height_cm ?? 178),
            measurements: { chestCm: 92, waistCm: 72, hipCm: 95 },
            rigStandard: String(row.rig_standard ?? 'cc4-humanoid'),
            textureResolution: String(row.texture_resolution ?? '2K PBR'),
            licenseProvider: String(row.license_provider ?? 'Pending'),
            licenseType: String(row.license_type ?? 'Commercial License'),
            licenseVerified: Boolean(row.license_verified),
          };
        })
      );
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
      const results = await Promise.all(
        data.map(async (row) => {
          const asset = row.garment_3d_assets as unknown as Record<string, unknown> | null;
          if (!asset) return null;
          const url = await resolveStorageUrl(
            asset.storage_path as string | null,
            asset.model_glb_url as string | null,
            Boolean(asset.is_signed_url_required)
          );
          return {
            id: String(asset.id),
            slug: String(asset.slug),
            productId: String(row.product_id),
            name: String(asset.name),
            targetGender: asset.target_gender as Garment3DAsset['targetGender'],
            layerSlot: asset.layer_slot as Garment3DAsset['layerSlot'],
            modelGlbUrl: url,
            hasSkinWeights: Boolean(asset.has_skin_weights),
            authoringTool: String(asset.authoring_tool ?? 'CLO3D'),
            licenseProvider: String(asset.license_provider ?? ''),
            licenseType: String(asset.license_type ?? ''),
            licenseVerified: Boolean(asset.license_verified),
          };
        })
      );
      return results.filter((x): x is Garment3DAsset => x !== null);
    }
  }
  return [];
}

/**
 * Validated upload of a real licensed .glb / .gltf file to Supabase `fashion-3d-assets` bucket.
 * Verifies extension, 50 MB cap, and binary glTF 2.0 magic bytes before uploading.
 */
export async function upload3DAssetFile(
  file: File,
  folder: 'humans' | 'garments'
): Promise<{ publicUrl: string; storagePath: string; sizeBytes: number; format: 'glb' | 'gltf' }> {
  const check = await validate3DModelFile(file);
  if (!check.valid || !check.format) {
    throw new Error(check.error || 'Invalid 3D model file.');
  }

  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to upload persistent 3D assets—or use local .glb preview inside /virtual-studio.'
    );
  }

  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  const storagePath = `${folder}/${Date.now()}-${safeName}`;
  const contentType = check.format === 'glb' ? 'model/gltf-binary' : 'model/gltf+json';

  const { error } = await supabase.storage
    .from(FASHION_3D_BUCKET)
    .upload(storagePath, file, { contentType, cacheControl: '3600', upsert: false });

  if (error) throw new Error(`Upload failed: ${error.message}`);

  const { data } = supabase.storage.from(FASHION_3D_BUCKET).getPublicUrl(storagePath);
  return {
    publicUrl: data.publicUrl,
    storagePath,
    sizeBytes: file.size,
    format: check.format,
  };
}

/**
 * Updates a human_models row in Supabase after a real validated GLB upload.
 */
export async function saveHumanModelUrl(params: {
  slug: string;
  name: string;
  gender: 'male' | 'female';
  posterImageUrl: string;
  heightCm: number;
  storagePath?: string;
  modelGlbUrl: string;
  licenseProvider: string;
  licenseType: string;
  isSignedUrlRequired?: boolean;
  fileSizeBytes?: number;
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is required to persist human model records.');
  }

  const { error } = await supabase.from('human_models').upsert(
    {
      slug: params.slug,
      name: params.name,
      gender: params.gender,
      poster_image_url: params.posterImageUrl,
      height_cm: params.heightCm,
      storage_path: params.storagePath ?? null,
      model_glb_url: params.modelGlbUrl,
      license_provider: params.licenseProvider,
      license_type: params.licenseType,
      license_verified: true,
      is_signed_url_required: Boolean(params.isSignedUrlRequired),
      file_size_bytes: params.fileSizeBytes ?? null,
      asset_status: 'validated',
      is_active: true,
    },
    { onConflict: 'slug' }
  );

  if (error) throw new Error(error.message);
}

/**
 * Registers a real validated garment GLB and maps it directly to a store product.
 */
export async function registerGarment3DAndMap(params: {
  productId: string;
  slug: string;
  name: string;
  targetGender: 'male' | 'female' | 'unisex';
  layerSlot: Garment3DAsset['layerSlot'];
  modelGlbUrl: string;
  storagePath?: string;
  fileSizeBytes?: number;
  licenseProvider: string;
  licenseType: string;
  hasSkinWeights?: boolean;
  isSignedUrlRequired?: boolean;
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is required to persist garment 3D asset mappings.');
  }

  const { data: asset, error: assetErr } = await supabase
    .from('garment_3d_assets')
    .upsert(
      {
        slug: params.slug,
        name: params.name,
        target_gender: params.targetGender,
        layer_slot: params.layerSlot,
        model_glb_url: params.modelGlbUrl,
        storage_path: params.storagePath ?? null,
        file_size_bytes: params.fileSizeBytes ?? null,
        license_provider: params.licenseProvider,
        license_type: params.licenseType,
        license_verified: true,
        has_skin_weights: Boolean(params.hasSkinWeights),
        binding_type: params.hasSkinWeights ? 'skinned' : 'static',
        is_signed_url_required: Boolean(params.isSignedUrlRequired),
        asset_status: 'validated',
      },
      { onConflict: 'slug' }
    )
    .select('id')
    .single();

  if (assetErr || !asset) throw new Error(assetErr?.message || 'Failed to save garment 3D asset.');

  await supabase.from('product_garment_mappings').upsert(
    {
      product_id: params.productId,
      garment_asset_id: asset.id,
      layer_order: 1,
    },
    { onConflict: 'product_id,garment_asset_id,compatible_model_id' }
  );
  await supabase.from('products').update({ model_3d_url: params.modelGlbUrl }).eq('id', params.productId);
}

/**
 * Single source of truth: returns true ONLY if a product actually has a valid 3D garment asset URL.
 */
export function resolveProductGlbUrl(
  product: Pick<Product, 'id' | 'model3dUrl'> | null | undefined,
  mappedAssets: Garment3DAsset[] = []
): string | null {
  if (!product) return null;
  const mapped = mappedAssets.find((a) => a.productId === product.id && isValidGlbUrl(a.modelGlbUrl));
  if (mapped?.modelGlbUrl) return mapped.modelGlbUrl;
  return isValidGlbUrl(product.model3dUrl) ? product.model3dUrl! : null;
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
