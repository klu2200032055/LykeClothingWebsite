import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ChevronDown,
  Heart,
  Layers,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ProductCard } from '../components/product/ProductCard';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { Skeleton } from '../components/ui/Skeleton';
import { useCart } from '../contexts/CartContext';
import { useWishlist } from '../contexts/WishlistContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { cn, formatCurrency, getDiscountPercent } from '../lib/utils';
import { fetchProductBySlug, fetchProducts } from '../services/catalogService';
import { fetchGarment3DAssets, resolveProductGlbUrl } from '../services/studioService';
import type { Garment3DAsset, Product, ProductColor } from '../types';

const GarmentViewer3D = lazy(() =>
  import('../components/three/GarmentViewer3D').then((m) => ({ default: m.GarmentViewer3D }))
);

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();

  const [product, setProduct] = useState<Product | null>(null);
  const [garmentAssets, setGarmentAssets] = useState<Garment3DAsset[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState<ProductColor | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [openAccordion, setOpenAccordion] = useState<string | null>('details');

  useDocumentTitle(product ? `${product.name} — ${product.subtitle}` : 'Product Details');

  useEffect(() => {
    setLoading(true);
    setViewMode('gallery');
    setActiveImageIdx(0);
    setQuantity(1);
    Promise.all([fetchProductBySlug(slug || ''), fetchProducts(), fetchGarment3DAssets()])
      .then(([found, all, assets]) => {
        setProduct(found);
        setGarmentAssets(assets);
        if (found) {
          setSelectedColor(found.colors[0] || null);
          setSelectedSize(found.sizes[0] || '');
          setRelated(
            all
              .filter((p) => p.id !== found.id && (p.categorySlug === found.categorySlug || p.gender === found.gender))
              .slice(0, 4)
          );
        }
      })
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="container-editorial py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          <Skeleton className="aspect-[3/4] w-full lg:col-span-7" />
          <div className="space-y-4 lg:col-span-5">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-6 w-1/4" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container-editorial py-28 text-center">
        <p className="eyebrow mb-3">Archive Notice</p>
        <h1 className="font-serif text-4xl text-obsidian">This piece could not be found.</h1>
        <Link to="/shop" className="btn-primary mt-8">
          Return to Shop
        </Link>
      </div>
    );
  }

  const activeColorName = selectedColor?.name || product.colors[0]?.name || '';
  const activeColorHex = selectedColor?.hex || product.colors[0]?.hex || '#141413';
  const variant =
    product.variants.find((v) => v.colorName === activeColorName && v.size === selectedSize) ||
    product.variants.find((v) => v.size === selectedSize) ||
    product.variants[0];

  const stockCount = variant?.stock ?? 0;
  const discountPct = getDiscountPercent(product.price, product.compareAtPrice);
  const wishlisted = isWishlisted(product.id);
  const resolvedGlbUrl = resolveProductGlbUrl(product, garmentAssets);
  const hasReal3DAsset = Boolean(resolvedGlbUrl);

  const handleColorSelect = (color: ProductColor) => {
    setSelectedColor(color);
    const matchingImgIdx = product.images.findIndex((i) => i.colorName === color.name);
    if (matchingImgIdx >= 0) setActiveImageIdx(matchingImgIdx);
  };

  const handleBuyNow = () => {
    if (!variant || stockCount <= 0) return;
    addItem(product, variant, quantity);
    navigate('/checkout');
  };

  const accordions = [
    {
      id: 'details',
      title: 'Design & Construction',
      content: (
        <ul className="space-y-2 text-sm text-graphite">
          {product.details.map((d) => (
            <li key={d} className="flex items-start gap-2.5">
              <span className="mt-2 h-1 w-1 rounded-full bg-obsidian shrink-0" />
              <span>{d}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'composition',
      title: 'Fabric & Care',
      content: (
        <div className="space-y-2 text-sm text-graphite">
          <p><strong className="text-obsidian">Composition:</strong> {product.composition}</p>
          <p><strong className="text-obsidian">Origin:</strong> {product.origin}</p>
          <p className="pt-1 text-stone">{product.careInstructions.join(' · ')}</p>
        </div>
      ),
    },
    {
      id: 'shipping',
      title: 'Shipping & Returns',
      content: (
        <p className="text-sm leading-relaxed text-graphite">
          Complimentary express shipping on orders over $500. Orders are wrapped in archival cotton garment bags and dispatched within 24–48 business hours. Returns are accepted within 14 days in unworn condition with original tags.
        </p>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-ivory">
      {/* Breadcrumb */}
      <div className="container-editorial border-b border-sand-light py-4 text-[11px] uppercase tracking-[0.16em] text-stone">
        <Link to="/" className="hover:text-obsidian">Home</Link>
        <span className="mx-2">/</span>
        <Link to={`/shop?category=${product.categorySlug}`} className="hover:text-obsidian">
          {product.categoryName}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-obsidian">{product.name}</span>
      </div>

      <section className="container-editorial py-10 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
          {/* LEFT: Gallery + 3D Studio Toggle */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between border border-sand bg-porcelain p-1">
              <button
                onClick={() => setViewMode('gallery')}
                className={cn(
                  'flex-1 py-2.5 text-[10px] font-medium uppercase tracking-[0.2em] transition-colors',
                  viewMode === 'gallery' ? 'bg-obsidian text-ivory' : 'text-stone hover:text-obsidian'
                )}
              >
                Editorial Gallery ({product.images.length})
              </button>
              {hasReal3DAsset ? (
                <button
                  onClick={() => setViewMode('3d')}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-2 py-2.5 text-[10px] font-medium uppercase tracking-[0.2em] transition-colors',
                    viewMode === '3d' ? 'bg-obsidian text-ivory' : 'text-stone hover:text-obsidian'
                  )}
                >
                  <Layers className="h-3.5 w-3.5" />
                  View in 3D Studio
                </button>
              ) : (
                <span className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[10px] uppercase tracking-[0.18em] text-stone-light">
                  <Layers className="h-3.5 w-3.5" />
                  3D asset unavailable
                </span>
              )}
            </div>

            {viewMode === '3d' && hasReal3DAsset ? (
              <ErrorBoundary
                fallback={
                  <img
                    src={product.images[0]?.url}
                    alt={product.name}
                    className="aspect-[3/4] w-full object-cover"
                  />
                }
              >
                <Suspense
                  fallback={
                    <div className="flex h-[580px] items-center justify-center border border-sand bg-sand-pale">
                      <span className="eyebrow animate-pulse">Initializing 3D Studio...</span>
                    </div>
                  }
                >
                  <GarmentViewer3D
                    silhouette={product.silhouette}
                    fabric={product.fabric}
                    colors={product.colors}
                    selectedColorHex={activeColorHex}
                    onColorSelect={handleColorSelect}
                    model3dUrl={resolvedGlbUrl}
                    fallbackImageUrl={product.images[activeImageIdx]?.url}
                    productSlug={product.slug}
                    productName={product.name}
                    composition={product.composition}
                    origin={product.origin}
                    heightClass="h-[460px] sm:h-[640px]"
                  />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <div className="space-y-4">
                <div className="aspect-[3/4] w-full overflow-hidden bg-sand-pale sm:max-h-[760px]">
                  <img
                    src={product.images[activeImageIdx]?.url || product.images[0]?.url}
                    alt={product.images[activeImageIdx]?.alt || product.name}
                    className="h-full w-full object-cover object-center"
                  />
                </div>
                <div className="grid grid-cols-4 gap-3">
                  {product.images.map((img, i) => (
                    <button
                      key={img.id}
                      onClick={() => setActiveImageIdx(i)}
                      className={cn(
                        'aspect-[3/4] overflow-hidden border bg-sand-pale transition-opacity',
                        i === activeImageIdx ? 'border-obsidian opacity-100' : 'border-transparent opacity-65 hover:opacity-100'
                      )}
                    >
                      <img src={img.url} alt={img.alt} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Details & Purchase */}
          <div className="lg:col-span-5">
            <div className="sticky top-28 space-y-7">
              <div className="space-y-2 border-b border-sand pb-6">
                <div className="flex items-center justify-between">
                  <p className="eyebrow">{product.categoryName}</p>
                  <span className="text-[11px] text-stone">
                    {product.rating.toFixed(1)} ★ ({product.reviewCount})
                  </span>
                </div>
                <h1 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
                  {product.name}
                </h1>
                <p className="text-sm text-stone">{product.subtitle}</p>
                <div className="flex items-baseline gap-3 pt-2">
                  <span className="text-2xl font-light text-obsidian">
                    {formatCurrency(product.price)}
                  </span>
                  {product.compareAtPrice && (
                    <>
                      <span className="text-sm text-stone-light line-through">
                        {formatCurrency(product.compareAtPrice)}
                      </span>
                      <span className="bg-obsidian px-2 py-0.5 text-[10px] uppercase tracking-[0.16em] text-ivory">
                        Save {discountPct}%
                      </span>
                    </>
                  )}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-graphite">{product.description}</p>

              {/* Color Selection */}
              <div className="space-y-3">
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-stone">
                  Shade — <span className="text-obsidian">{activeColorName}</span>
                </p>
                <div className="flex flex-wrap gap-3">
                  {product.colors.map((c) => {
                    const active = c.name === activeColorName;
                    return (
                      <button
                        key={c.name}
                        onClick={() => handleColorSelect(c)}
                        title={c.name}
                        aria-label={`Select color ${c.name}`}
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-full border border-obsidian/20 transition-transform',
                          active ? 'scale-110 ring-1 ring-obsidian ring-offset-2 ring-offset-ivory' : 'hover:scale-105'
                        )}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Size Selection */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.22em]">
                  <span className="text-stone">
                    Size — <span className="text-obsidian">{selectedSize}</span>
                  </span>
                  <span className={cn(stockCount <= 3 && stockCount > 0 ? 'text-espresso' : 'text-stone')}>
                    {stockCount > 5
                      ? 'In Stock'
                      : stockCount > 0
                        ? `Only ${stockCount} left`
                        : 'Out of Stock'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {product.sizes.map((size) => {
                    const v = product.variants.find((x) => x.colorName === activeColorName && x.size === size);
                    const inStock = (v?.stock ?? 0) > 0;
                    return (
                      <button
                        key={size}
                        disabled={!inStock}
                        onClick={() => setSelectedSize(size)}
                        className={cn(
                          'border py-3 text-xs tracking-[0.1em] transition-colors',
                          selectedSize === size
                            ? 'border-obsidian bg-obsidian text-ivory'
                            : 'border-sand text-obsidian hover:border-obsidian disabled:opacity-30 disabled:line-through'
                        )}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs italic text-stone">{product.fitNote}</p>
              </div>

              {/* Quantity & Actions */}
              <div className="space-y-3 pt-2">
                <div className="flex gap-3">
                  <div className="flex items-center border border-sand bg-porcelain">
                    <button
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="px-3.5 py-3 text-obsidian hover:bg-sand-light"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[34px] text-center text-sm">{quantity}</span>
                    <button
                      onClick={() => setQuantity((q) => Math.min(stockCount || 10, q + 1))}
                      className="px-3.5 py-3 text-obsidian hover:bg-sand-light"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    disabled={!variant || stockCount <= 0}
                    onClick={() => variant && addItem(product, variant, quantity)}
                    className="btn-primary flex-1"
                  >
                    {stockCount > 0 ? 'Add to Bag' : 'Out of Stock'}
                  </button>

                  <button
                    onClick={() => toggleWishlist(product.id, product.name)}
                    aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                    className={cn(
                      'flex w-12 items-center justify-center border transition-colors',
                      wishlisted
                        ? 'border-obsidian bg-obsidian text-ivory'
                        : 'border-sand text-obsidian hover:border-obsidian'
                    )}
                  >
                    <Heart className={cn('h-4 w-4', wishlisted && 'fill-current')} />
                  </button>
                </div>

                <button
                  disabled={!variant || stockCount <= 0}
                  onClick={handleBuyNow}
                  className="btn-outline w-full"
                >
                  Buy Now
                </button>

                {/* Virtual Try-On & Real 3D Asset Deep Links */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  {hasReal3DAsset ? (
                    <Link
                      to={`/virtual-studio?product=${product.slug}`}
                      className="flex items-center justify-center gap-1.5 border border-sand bg-sand-pale/70 py-3 text-[10px] font-medium uppercase tracking-[0.16em] text-obsidian transition-colors hover:border-obsidian"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      View in 3D Studio
                    </Link>
                  ) : (
                    <div
                      title="No licensed .glb garment asset is mapped to this product yet."
                      className="flex items-center justify-center gap-1.5 border border-sand-light bg-sand-pale/40 py-3 text-[10px] uppercase tracking-[0.14em] text-stone-light"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      3D asset unavailable
                    </div>
                  )}
                  <Link
                    to={`/ai-try-on?product=${product.slug}`}
                    className="flex items-center justify-center gap-1.5 border border-sand bg-sand-pale/70 py-3 text-[10px] font-medium uppercase tracking-[0.16em] text-obsidian transition-colors hover:border-obsidian"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Try On My Photo
                  </Link>
                </div>
              </div>

              {/* Assurance Strip */}
              <div className="grid grid-cols-2 gap-4 border-y border-sand-light py-4 text-xs text-stone">
                <div className="flex items-center gap-2.5">
                  <Truck className="h-4 w-4 text-obsidian shrink-0" />
                  <span>Complimentary express shipping over $500</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-obsidian shrink-0" />
                  <span>Authenticity &amp; natural fiber certified</span>
                </div>
              </div>

              {/* Accordions */}
              <div className="divide-y divide-sand border-b border-sand">
                {accordions.map((acc) => {
                  const open = openAccordion === acc.id;
                  return (
                    <div key={acc.id}>
                      <button
                        onClick={() => setOpenAccordion(open ? null : acc.id)}
                        className="flex w-full items-center justify-between py-4 text-left text-xs font-medium uppercase tracking-[0.2em] text-obsidian"
                      >
                        <span>{acc.title}</span>
                        <ChevronDown
                          className={cn('h-4 w-4 transition-transform duration-300', open && 'rotate-180')}
                        />
                      </button>
                      {open && <div className="pb-5">{acc.content}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="border-t border-sand bg-porcelain py-20">
          <div className="container-editorial">
            <h2 className="mb-10 font-serif text-3xl font-light text-obsidian sm:text-4xl">
              Complete the Silhouette
            </h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
