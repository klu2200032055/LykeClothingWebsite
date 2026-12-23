export type Gender = 'women' | 'men' | 'unisex';

export type GarmentSilhouette =
  | 'coat'
  | 'blazer'
  | 'knit'
  | 'dress'
  | 'trouser'
  | 'shirt'
  | 'trench'
  | 'bag'
  | 'loafer';

export type FabricType = 'wool' | 'cashmere' | 'silk' | 'cotton' | 'leather' | 'linen';

export interface ProductColor {
  name: string;
  hex: string;
  fabric?: FabricType;
}

export interface ProductImage {
  id: string;
  url: string;
  alt: string;
  sortOrder: number;
  colorName?: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  stock: number;
  priceAdjustment: number;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  gender: Gender;
  imageUrl: string;
  sortOrder: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  details: string[];
  careInstructions: string[];
  composition: string;
  origin: string;
  fitNote: string;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  gender: Gender;
  price: number;
  compareAtPrice?: number;
  currency: string;
  featured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  silhouette: GarmentSilhouette;
  fabric: FabricType;
  model3dUrl?: string | null; // Optional real .glb URL slot; procedural 3D studio renders when null
  tags: string[];
  rating: number;
  reviewCount: number;
  images: ProductImage[];
  colors: ProductColor[];
  sizes: string[];
  variants: ProductVariant[];
  createdAt: string;
}

export interface CartItem {
  id: string;
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  imageUrl: string;
  size: string;
  colorName: string;
  colorHex: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  active: boolean;
  expiresAt?: string;
}

export interface Address {
  id: string;
  userId?: string;
  label: string;
  fullName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  isDefault: boolean;
}

export type OrderStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  imageUrl: string;
  size: string;
  colorName: string;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  customerEmail: string;
  customerName: string;
  status: OrderStatus;
  paymentStatus: 'pending_configuration' | 'awaiting_payment' | 'paid' | 'failed';
  paymentProvider: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  tax: number;
  total: number;
  couponCode?: string;
  shippingMethod: 'standard' | 'express' | 'atelier_courier';
  shippingAddress: Omit<Address, 'id' | 'userId' | 'label' | 'isDefault'>;
  items: OrderItem[];
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: 'customer' | 'admin';
  avatarUrl?: string;
  createdAt: string;
}

export interface Testimonial {
  id: string;
  author: string;
  location: string;
  role: string;
  quote: string;
  productName: string;
  rating: number;
}

export interface ShopFilters {
  search: string;
  category: string;
  gender: Gender | 'all';
  minPrice: number;
  maxPrice: number;
  sizes: string[];
  colors: string[];
  sortBy: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'bestselling';
  onlyInStock: boolean;
}

export interface AdminMetrics {
  totalRevenue: number;
  totalOrders: number;
  averageOrderValue: number;
  lowStockCount: number;
  totalCustomers: number;
  totalProducts: number;
  monthlyRevenue: { month: string; revenue: number; orders: number }[];
}

// =============================================================================
// Photorealistic 3D Studio, AI Virtual Try-On (FASHN VTON 1.5) & Style AI
// =============================================================================

export type ModelGender = 'male' | 'female';

export type GarmentLayerSlot =
  | 'base_top'
  | 'outerwear'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'accessory';

export type TryOnCategory = 'tops' | 'bottoms' | 'one-pieces';

export interface HumanModelAsset {
  id: string;
  slug: string;
  name: string;
  gender: ModelGender;
  description: string;
  /** Verified real rigged GLB URL (e.g., CC4 / Renderpeople / Humano3D). Null until uploaded. */
  modelGlbUrl: string | null;
  posterImageUrl: string;
  heightCm: number;
  measurements: { chestCm: number; waistCm: number; hipCm: number };
  rigStandard: string;
  textureResolution: string;
  licenseProvider: string;
  licenseType: string;
  licenseVerified: boolean;
}

export interface Garment3DAsset {
  id: string;
  slug: string;
  productId: string;
  name: string;
  targetGender: 'male' | 'female' | 'unisex';
  layerSlot: GarmentLayerSlot;
  modelGlbUrl: string | null;
  hasSkinWeights: boolean;
  authoringTool: string;
  licenseProvider: string;
  licenseType: string;
  licenseVerified: boolean;
}

export interface CustomerPhoto {
  id: string;
  storagePath?: string;
  previewUrl: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  widthPx?: number;
  heightPx?: number;
  consentProcessing: boolean;
  consentModelTraining: boolean;
  expiresAt: string;
  isLocalOnly: boolean;
}

export interface TryOnJob {
  id: string;
  customerPhotoId: string;
  productId: string;
  productName: string;
  garmentImageUrl: string;
  garmentCategory: TryOnCategory;
  colorName?: string;
  provider: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'deleted';
  resultUrl?: string;
  errorMessage?: string;
  inferenceTimeMs?: number;
  createdAt: string;
}

export interface StylePreferenceInput {
  gender: 'women' | 'men' | 'unisex';
  size?: string;
  heightCm?: number;
  chestCm?: number;
  waistCm?: number;
  hipCm?: number;
  preferredColors: string[];
  preferredStyles: string[];
  occasion: 'everyday' | 'office' | 'evening' | 'formal' | 'streetwear' | 'wedding';
  season: 'autumn-winter' | 'spring-summer' | 'all-season';
  budgetMax: number;
}

export interface OutfitRecommendation {
  id: string;
  title: string;
  occasion: string;
  colorHarmony: string;
  suggestedSizeNote: string;
  reasoning: string;
  totalPrice: number;
  products: Product[];
}
