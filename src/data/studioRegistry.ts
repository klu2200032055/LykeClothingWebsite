import type { GarmentLayerSlot, HumanModelAsset, Product, TryOnCategory } from '../types';

/**
 * Registry of locally installed, verified CC0 1.0 adult fashion models.
 * Full binary inspection & attribution documented in:
 *   public/models/humans/ASSET_CREDITS.md
 */
export const HUMAN_MODEL_REGISTRY: HumanModelAsset[] = [
  {
    id: 'model-female-01',
    slug: 'elena-female-editorial',
    name: 'Elena — Female Model',
    gender: 'female',
    description:
      'Realistic adult female 3D model (CC0 1.0, Mint) wearing a white blouse, black tailored trousers, and minimalist flats. Embedded PBR albedo, normal, and metallic-roughness maps (19,840 triangles, static mesh).',
    modelGlbUrl: '/models/humans/elena.glb',
    posterImageUrl: '/images/collection-women.jpg',
    heightCm: 177,
    measurements: { chestCm: 86, waistCm: 64, hipCm: 92 },
    rigStandard: 'static-mesh (CC0 PBR)',
    textureResolution: '3 Embedded PBR Maps (Albedo / Normal / Roughness)',
    licenseProvider: 'Mint (mint.gg) — Realistic Young Woman',
    licenseType: 'CC0 1.0 Universal (Public Domain — Commercial Use OK)',
    licenseVerified: true,
  },
  {
    id: 'model-male-01',
    slug: 'julien-male-editorial',
    name: 'Julien — Male Model',
    gender: 'male',
    description:
      'Realistic adult male 3D model (CC0 1.0, Mint) wearing a slate grey tee, blue denim jeans, and white sneakers. Embedded PBR albedo, normal, and metallic-roughness maps (19,988 triangles, static mesh).',
    modelGlbUrl: '/models/humans/julien.glb',
    posterImageUrl: '/images/collection-men.jpg',
    heightCm: 186,
    measurements: { chestCm: 98, waistCm: 80, hipCm: 96 },
    rigStandard: 'static-mesh (CC0 PBR)',
    textureResolution: '3 Embedded PBR Maps (Albedo / Normal / Roughness)',
    licenseProvider: 'Mint (mint.gg) — Realistic Young Man',
    licenseType: 'CC0 1.0 Universal (Public Domain — Commercial Use OK)',
    licenseVerified: true,
  },
];

export const LAYER_LABELS: Record<GarmentLayerSlot, string> = {
  base_top: 'Tops & Knitwear',
  outerwear: 'Outerwear & Blazers',
  bottom: 'Trousers & Skirts',
  dress: 'Dresses & One-Pieces',
  footwear: 'Footwear',
  accessory: 'Bags & Objects',
};

export function inferLayerSlot(product: Product): GarmentLayerSlot {
  if (product.silhouette === 'dress') return 'dress';
  if (product.silhouette === 'trouser') return 'bottom';
  if (product.silhouette === 'coat' || product.silhouette === 'trench' || product.silhouette === 'blazer') {
    return 'outerwear';
  }
  if (product.silhouette === 'loafer') return 'footwear';
  if (product.silhouette === 'bag') return 'accessory';
  return 'base_top';
}

export function inferTryOnCategory(product: Product): TryOnCategory {
  if (product.silhouette === 'dress') return 'one-pieces';
  if (product.silhouette === 'trouser') return 'bottoms';
  return 'tops';
}

export const STORE_SIZE_CHART = {
  women: [
    { size: 'XS', chestCm: '80–84', waistCm: '60–64', hipCm: '86–90', heightCm: '158–168' },
    { size: 'S', chestCm: '84–88', waistCm: '64–68', hipCm: '90–94', heightCm: '164–172' },
    { size: 'M', chestCm: '88–93', waistCm: '68–73', hipCm: '94–99', heightCm: '168–176' },
    { size: 'L', chestCm: '93–99', waistCm: '73–79', hipCm: '99–105', heightCm: '172–182' },
  ],
  men: [
    { size: 'S', chestCm: '90–95', waistCm: '74–79', hipCm: '90–95', heightCm: '168–176' },
    { size: 'M', chestCm: '95–100', waistCm: '79–84', hipCm: '95–100', heightCm: '174–182' },
    { size: 'L', chestCm: '100–106', waistCm: '84–90', hipCm: '100–106', heightCm: '178–186' },
    { size: 'XL', chestCm: '106–113', waistCm: '90–97', hipCm: '106–113', heightCm: '182–192' },
  ],
};

export const AI_TRYON_PIPELINE_SPEC = {
  modelName: 'FASHN VTON v1.5',
  license: 'Apache 2.0 (Commercial Use Permitted)',
  githubUrl: 'https://github.com/fashn-AI/fashn-vton-1.5',
  huggingFaceUrl: 'https://huggingface.co/fashn-ai/fashn-vton-1.5',
  managedApiUrl: 'https://api.fashn.ai',
  gpuRequirement: 'NVIDIA CUDA GPU with ~8 GB VRAM (bfloat16 on Ampere+; ~5s on H100)',
  pricingNote: 'Free Hugging Face ZeroGPU Space active by default (no API credits required).',
};
