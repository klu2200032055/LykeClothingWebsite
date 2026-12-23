import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ProductCard } from '../components/product/ProductCard';
import { QuickViewModal } from '../components/product/QuickViewModal';
import { BRAND_MEDIA } from '../data/catalog';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { fetchProducts } from '../services/catalogService';
import type { Product } from '../types';

export function CollectionPage() {
  const { slug = 'women' } = useParams();
  const isMen = slug === 'men';
  const title = isMen ? 'Menâ€™s Collection' : 'Womenâ€™s Collection';
  useDocumentTitle(title, `Explore LYKHÉ ${title} â€” architectural tailoring and natural fibers.`);

  const [products, setProducts] = useState<Product[]>([]);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  useEffect(() => {
    fetchProducts().then((list) => {
      const target = isMen ? 'men' : 'women';
      setProducts(list.filter((p) => p.gender === target || p.gender === 'unisex'));
    });
  }, [isMen]);

  const heroImage = isMen ? BRAND_MEDIA.collectionMen : BRAND_MEDIA.collectionWomen;

  return (
    <div className="min-h-screen bg-ivory">
      <section className="grid border-b border-sand bg-sand-pale lg:grid-cols-12">
        <div className="flex flex-col justify-center px-6 py-16 sm:px-12 lg:col-span-6 lg:px-16">
          <p className="eyebrow mb-3">Autumn / Winter 2026</p>
          <h1 className="font-serif text-5xl font-light text-obsidian sm:text-6xl">{title}</h1>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-graphite">
            {isMen
              ? 'Precision tailoring grounded in brushed slate wool, concealed plackets, fine-gauge Italian merino, and generous pleated trousers.'
              : 'Sculptural silhouettes crafted in double-faced virgin wool, Grade-A Scottish cashmere, and bias-cut mulberry silk satin.'}
          </p>
          <div className="mt-8">
            <Link to={`/shop?gender=${isMen ? 'men' : 'women'}`} className="btn-primary">
              Filter Full Department <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
        <div className="aspect-[4/3] overflow-hidden bg-sand lg:col-span-6 lg:aspect-auto lg:h-[580px]">
          <img src={heroImage} alt={title} className="h-full w-full object-cover object-top" />
        </div>
      </section>

      <section className="container-editorial py-16 lg:py-24">
        <div className="mb-10 flex items-end justify-between">
          <h2 className="font-serif text-3xl font-light text-obsidian">
            Curated Pieces ({products.length})
          </h2>
          <Link to="/shop" className="nav-link">
            Shop All
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
          ))}
        </div>
      </section>

      <QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} />
    </div>
  );
}
