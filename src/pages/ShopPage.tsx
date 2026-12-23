import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/product/ProductCard';
import { ProductFilters } from '../components/product/ProductFilters';
import { QuickViewModal } from '../components/product/QuickViewModal';
import { ProductCardSkeleton } from '../components/ui/Skeleton';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { fetchCategories, fetchProducts } from '../services/catalogService';
import type { Category, Gender, Product, ShopFilters } from '../types';

const DEFAULT_FILTERS: ShopFilters = {
  search: '',
  category: 'all',
  gender: 'all',
  minPrice: 0,
  maxPrice: 2000,
  sizes: [],
  colors: [],
  sortBy: 'featured',
  onlyInStock: false,
};

export function ShopPage() {
  useDocumentTitle('Shop All Collections', 'Explore architectural outerwear, tailoring, cashmere, and leather objects by LYKHÉ.');
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(8);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  const [filters, setFilters] = useState<ShopFilters>(() => ({
    ...DEFAULT_FILTERS,
    search: searchParams.get('search') || '',
    category: searchParams.get('category') || 'all',
    gender: (searchParams.get('gender') as Gender) || 'all',
    sortBy: (searchParams.get('sort') as ShopFilters['sortBy']) || 'featured',
  }));

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      search: searchParams.get('search') || '',
      category: searchParams.get('category') || 'all',
      gender: (searchParams.get('gender') as Gender) || 'all',
      sortBy: (searchParams.get('sort') as ShopFilters['sortBy']) || prev.sortBy,
    }));
  }, [searchParams]);

  useEffect(() => {
    Promise.all([fetchProducts(), fetchCategories()])
      .then(([p, c]) => {
        setProducts(p);
        setCategories(c);
      })
      .finally(() => setLoading(false));
  }, []);

  const availableSizes = useMemo(() => {
    const s = new Set<string>();
    products.forEach((p) => p.sizes.forEach((sz) => s.add(sz)));
    return Array.from(s);
  }, [products]);

  const availableColors = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => p.colors.forEach((c) => map.set(c.name, c.hex)));
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (q) {
        const hay = `${p.name} ${p.subtitle} ${p.categoryName} ${p.tags.join(' ')} ${p.fabric}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.category !== 'all' && p.categorySlug !== filters.category) return false;
      if (filters.gender !== 'all' && p.gender !== filters.gender && p.gender !== 'unisex') return false;
      if (p.price > filters.maxPrice) return false;
      if (filters.sizes.length > 0 && !filters.sizes.some((sz) => p.sizes.includes(sz))) return false;
      if (
        filters.colors.length > 0 &&
        !filters.colors.some((col) => p.colors.some((pc) => pc.name === col))
      )
        return false;
      if (filters.onlyInStock && !p.variants.some((v) => v.stock > 0)) return false;
      return true;
    });

    switch (filters.sortBy) {
      case 'price-asc':
        return [...list].sort((a, b) => a.price - b.price);
      case 'price-desc':
        return [...list].sort((a, b) => b.price - a.price);
      case 'newest':
        return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      case 'bestselling':
        return [...list].sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller) || b.reviewCount - a.reviewCount);
      default:
        return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }
  }, [products, filters]);

  const updateFilters = (next: Partial<ShopFilters>) => {
    setFilters((prev) => ({ ...prev, ...next }));
    setVisibleCount(8);
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearchParams({});
  };

  const displayed = filteredProducts.slice(0, visibleCount);

  return (
    <div className="min-h-screen bg-ivory">
      {/* Header */}
      <section className="border-b border-sand bg-sand-pale/60 py-14 lg:py-20">
        <div className="container-editorial flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="eyebrow mb-2">Autumn / Winter 2026 Archive</p>
            <h1 className="font-serif text-5xl font-light text-obsidian sm:text-6xl">
              {filters.category !== 'all'
                ? categories.find((c) => c.slug === filters.category)?.name || 'Collection'
                : filters.gender !== 'all'
                  ? `${filters.gender.charAt(0).toUpperCase() + filters.gender.slice(1)}â€™s Collection`
                  : 'Shop All'}
            </h1>
          </div>
          <p className="max-w-sm text-sm text-stone">
            Timeless ready-to-wear silhouettes crafted in limited runs across Milan, Florence, and Scotland.
          </p>
        </div>
      </section>

      <div className="container-editorial py-10 lg:py-14">
        {/* Toolbar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-sand pb-5">
          <div className="flex flex-1 items-center gap-3 min-w-[220px] max-w-md">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-light" />
              <input
                type="search"
                value={filters.search}
                onChange={(e) => updateFilters({ search: e.target.value })}
                placeholder="Search garments, fabrics..."
                className="w-full border border-sand bg-porcelain py-2.5 pl-10 pr-4 text-xs focus:border-obsidian focus:outline-none"
              />
            </div>
            <button
              onClick={() => setMobileFilterOpen(true)}
              className="inline-flex items-center gap-2 border border-obsidian px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.18em] text-obsidian lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </button>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs text-stone">{filteredProducts.length} pieces</span>
            <select
              aria-label="Sort products"
              value={filters.sortBy}
              onChange={(e) => updateFilters({ sortBy: e.target.value as ShopFilters['sortBy'] })}
              className="border border-sand bg-porcelain px-3 py-2.5 text-xs text-obsidian focus:border-obsidian focus:outline-none"
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest Arrivals</option>
              <option value="bestselling">Best Sellers</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Main Grid + Sidebar */}
        <div className="grid gap-10 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-28">
              <ProductFilters
                filters={filters}
                categories={categories}
                availableSizes={availableSizes}
                availableColors={availableColors}
                onChange={updateFilters}
                onReset={resetFilters}
              />
            </div>
          </aside>

          <div className="lg:col-span-9">
            {loading ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : displayed.length === 0 ? (
              <div className="flex flex-col items-center justify-center border border-sand bg-porcelain py-24 px-6 text-center">
                <p className="font-serif text-3xl text-obsidian">No garments match your selection.</p>
                <p className="mt-2 max-w-sm text-sm text-stone">
                  Try widening your price range, clearing color filters, or exploring the full archive.
                </p>
                <button onClick={resetFilters} className="btn-outline mt-6">
                  Reset All Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3">
                  {displayed.map((product) => (
                    <ProductCard key={product.id} product={product} onQuickView={setQuickViewProduct} />
                  ))}
                </div>

                {visibleCount < filteredProducts.length && (
                  <div className="mt-14 text-center">
                    <button
                      onClick={() => setVisibleCount((c) => c + 6)}
                      className="btn-outline"
                    >
                      Load More Pieces ({filteredProducts.length - visibleCount} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <AnimatePresence>
        {mobileFilterOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileFilterOpen(false)}
              className="absolute inset-0 bg-obsidian/55"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-full w-[86vw] max-w-sm overflow-y-auto bg-ivory p-6 shadow-2xl"
            >
              <ProductFilters
                filters={filters}
                categories={categories}
                availableSizes={availableSizes}
                availableColors={availableColors}
                onChange={updateFilters}
                onReset={resetFilters}
                onCloseMobile={() => setMobileFilterOpen(false)}
              />
              <button
                onClick={() => setMobileFilterOpen(false)}
                className="btn-primary mt-8 w-full"
              >
                Show {filteredProducts.length} Pieces
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} />
    </div>
  );
}
