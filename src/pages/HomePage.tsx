import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, ArrowUpRight, Sparkles, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../components/product/ProductCard';
import { QuickViewModal } from '../components/product/QuickViewModal';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { Reveal } from '../components/ui/Reveal';
import { useToast } from '../contexts/ToastContext';
import { BRAND_MEDIA, CATEGORIES, TESTIMONIALS } from '../data/catalog';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { formatCurrency } from '../lib/utils';
import { fetchProducts, subscribeNewsletter } from '../services/catalogService';
import type { Product } from '../types';

gsap.registerPlugin(ScrollTrigger);

const HeroScene3D = lazy(() =>
  import('../components/three/HeroScene3D').then((m) => ({ default: m.HeroScene3D }))
);
const GarmentViewer3D = lazy(() =>
  import('../components/three/GarmentViewer3D').then((m) => ({ default: m.GarmentViewer3D }))
);

export function HomePage() {
  useDocumentTitle('LYKHÉ — Modern Luxury Streetwear & Architectural Tailoring');
  const prefersReduced = useReducedMotion();
  const { showToast } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [showcaseProductId, setShowcaseProductId] = useState<string>('prod-1');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNewsletter, setSubmittingNewsletter] = useState(false);

  const heroRef = useRef<HTMLDivElement>(null);
  const campaignImgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    fetchProducts().then((list) => {
      setProducts(list);
      if (list[0]) setShowcaseProductId(list[0].id);
    });
  }, []);

  // GSAP subtle editorial parallax on campaign imagery
  useEffect(() => {
    if (prefersReduced || !heroRef.current) return;
    const ctx = gsap.context(() => {
      if (campaignImgRef.current) {
        gsap.fromTo(
          campaignImgRef.current,
          { yPercent: -6, scale: 1.08 },
          {
            yPercent: 6,
            scale: 1.02,
            ease: 'none',
            scrollTrigger: {
              trigger: campaignImgRef.current.parentElement,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 1,
            },
          }
        );
      }
    }, heroRef);
    return () => ctx.revert();
  }, [prefersReduced]);

  const showcaseProduct = products.find((p) => p.id === showcaseProductId) || products[0];
  const showcaseChoices = products.slice(0, 4);
  const womensProducts = products.filter((p) => p.gender === 'women' || p.gender === 'unisex').slice(0, 4);
  const mensProducts = products.filter((p) => p.gender === 'men' || p.gender === 'unisex').slice(0, 4);
  const newArrivals = products.filter((p) => p.isNewArrival).slice(0, 4);
  const trendingProducts = products.filter((p) => p.isTrending).slice(0, 4);
  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 4);

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingNewsletter(true);
    const res = await subscribeNewsletter(newsletterEmail);
    showToast(res.message, res.success ? 'success' : 'error');
    if (res.success) setNewsletterEmail('');
    setSubmittingNewsletter(false);
  };

  return (
    <div ref={heroRef} className="bg-ivory">
      {/* 1. CINEMATIC HERO SECTION with Interactive 3D Atelier Split */}
      <section className="relative overflow-hidden border-b border-sand bg-sand-pale">
        <div className="grid min-h-[calc(100svh-104px)] lg:grid-cols-12">
          {/* Editorial Headline & Campaign CTA */}
          <div className="relative z-10 flex flex-col justify-between px-5 py-12 sm:px-8 lg:col-span-6 lg:px-14 lg:py-16 xl:px-20">
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.24em] text-stone">
              <span>Autumn / Winter 2026</span>
              <span>No. 04 — Architectural Form</span>
            </div>

            <div className="my-10 space-y-7 lg:my-0">
              <h1 className="font-serif text-[clamp(3.1rem,6.6vw,5.75rem)] font-light leading-[0.95] tracking-[-0.02em] text-obsidian">
                Quiet Structure,
                <br />
                <span className="italic text-espresso">Living</span> Tailoring.
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-graphite sm:text-[15px]">
                Double-faced Italian virgin wool, Scottish cashmere, and sculpted mulberry silk — crafted for effortless longevity and presented in real-time 3D.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link to="/shop" className="btn-primary">
                  Shop Collection
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link to="/virtual-studio" className="btn-outline">
                  <Sparkles className="h-3.5 w-3.5" />
                  3D Studio &amp; AI Try-On
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-sand pt-6 text-xs">
              <div>
                <p className="font-serif text-2xl text-obsidian">100%</p>
                <p className="text-[10px] uppercase tracking-[0.16em] text-stone">Natural Fibers</p>
              </div>
              <div>
                <p className="font-serif text-2xl text-obsidian">360°</p>
                <p className="text-[10px] uppercase tracking-[0.16em] text-stone">3D Inspection</p>
              </div>
              <div>
                <p className="font-serif text-2xl text-obsidian">48h</p>
                <p className="text-[10px] uppercase tracking-[0.16em] text-stone">Global Express</p>
              </div>
            </div>
          </div>

          {/* Interactive 3D Hero Stage */}
          <div className="relative min-h-[430px] border-t border-sand bg-[#ECE6DC] sm:min-h-[540px] lg:col-span-6 lg:border-l lg:border-t-0">
            <ErrorBoundary
              fallback={
                <img
                  src={BRAND_MEDIA.collectionWomen}
                  alt="LYKHÉ Autumn Winter Campaign"
                  className="h-full w-full object-cover"
                />
              }
            >
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center bg-[#ECE6DC]">
                    <span className="eyebrow animate-pulse">Preparing 3D Atelier...</span>
                  </div>
                }
              >
                <HeroScene3D />
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      </section>

      {/* 2. FASHION CAMPAIGN IMAGERY (Full-Width Editorial) */}
      <section className="relative h-[62vh] min-h-[440px] max-h-[780px] w-full overflow-hidden bg-obsidian">
        <img
          ref={campaignImgRef}
          src={BRAND_MEDIA.heroCampaign}
          alt="LYKHÉ Campaign — Two models wearing architectural overcoats inside a travertine gallery"
          className="h-full w-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian/70 via-obsidian/20 to-transparent" />
        <div className="container-editorial absolute inset-x-0 bottom-0 flex flex-col justify-between gap-6 pb-10 text-ivory sm:flex-row sm:items-end sm:pb-14">
          <Reveal className="max-w-xl space-y-3">
            <p className="text-[10px] uppercase tracking-[0.24em] text-sand">The Campaign Film &amp; Monograph</p>
            <h2 className="font-serif text-4xl font-light leading-tight sm:text-5xl">
              Studies in Travertine &amp; Wool
            </h2>
            <p className="text-sm text-sand-light">
              Photographed in Milan amidst raw limestone and diagonal winter daylight.
            </p>
          </Reveal>
          <Link
            to="/journal"
            className="inline-flex items-center gap-2 border border-ivory/70 px-6 py-3 text-[11px] uppercase tracking-[0.2em] text-ivory backdrop-blur-sm transition-colors hover:bg-ivory hover:text-obsidian self-start sm:self-auto"
          >
            Read Journal <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* 3. FEATURED COLLECTIONS */}
      <section className="container-editorial py-20 lg:py-28">
        <Reveal className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow mb-2">Curated Worlds</p>
            <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
              Featured Collections
            </h2>
          </div>
          <Link to="/shop" className="nav-link inline-flex items-center gap-1.5 self-start sm:self-auto">
            View Full Archive <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Reveal>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { title: 'Women', subtitle: 'Sculptural Outerwear & Silk', to: '/collections/women', image: BRAND_MEDIA.collectionWomen },
            { title: 'Men', subtitle: 'Minimalist Monochrome Tailoring', to: '/collections/men', image: BRAND_MEDIA.collectionMen },
            { title: 'Essentials', subtitle: '4-Ply Scottish Cashmere', to: '/shop?category=knitwear', image: BRAND_MEDIA.collectionEssentials },
            { title: 'Leather & Objects', subtitle: 'Hand-Finished Calfskin', to: '/shop?category=objects', image: BRAND_MEDIA.collectionAtelier },
          ].map((col, idx) => (
            <Reveal key={col.title} delay={idx * 0.07}>
              <Link to={col.to} className="group relative block aspect-[3/4] overflow-hidden bg-sand-pale">
                <img
                  src={col.image}
                  alt={col.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.05]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-obsidian/65 via-transparent to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-ivory">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-sand">{col.subtitle}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <h3 className="font-serif text-3xl font-light">{col.title}</h3>
                    <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 4. NEW ARRIVALS */}
      <section className="border-t border-sand-light bg-porcelain py-20 lg:py-28">
        <div className="container-editorial">
          <Reveal className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow mb-2">Just Arrived</p>
              <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
                New Arrivals
              </h2>
            </div>
            <Link to="/shop?sort=newest" className="nav-link inline-flex items-center gap-1.5 self-start sm:self-auto">
              Shop New Season <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Reveal>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
            {newArrivals.map((p) => (
              <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
            ))}
          </div>
        </div>
      </section>

      {/* 5. THREE CONNECTED FASHION TECH EXPERIENCES */}
      <section id="atelier-3d" className="border-y border-sand bg-sand-pale py-20 lg:py-28">
        <div className="container-editorial space-y-14">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <Reveal className="space-y-7 lg:col-span-5">
              <div className="space-y-3">
                <p className="eyebrow">Real-Asset Digital Atelier</p>
                <h2 className="font-serif text-4xl font-light leading-[1.05] text-obsidian sm:text-5xl">
                  Real 3D Models &amp; <span className="italic">AI Virtual Try-On</span>
                </h2>
                <p className="text-sm leading-relaxed text-graphite">
                  Zero cartoonish placeholders. Dress commercially licensed rigged digital humans in CLO3D garments, upload your own photo for FASHN VTON 1.5 try-on, or let our style engine compose complete outfits from live store inventory.
                </p>
              </div>

              {/* Piece Selector */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-stone">
                  Preview Catalog Piece
                </p>
                <div className="divide-y divide-sand border-y border-sand">
                  {showcaseChoices.map((item) => {
                    const active = showcaseProduct?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => setShowcaseProductId(item.id)}
                        className={`flex w-full items-center justify-between py-3.5 text-left transition-colors ${
                          active ? 'text-obsidian' : 'text-stone hover:text-obsidian'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`h-2 w-2 rounded-full transition-opacity ${
                              active ? 'bg-obsidian opacity-100' : 'bg-stone opacity-30'
                            }`}
                          />
                          <div>
                            <p className="font-serif text-xl">{item.name}</p>
                            <p className="text-[11px] uppercase tracking-[0.14em] text-stone">
                              {item.fabric} · {item.origin}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs">{formatCurrency(item.price)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {showcaseProduct && (
                <div className="flex flex-wrap gap-3 pt-2">
                  <Link to={`/ai-try-on?product=${showcaseProduct.slug}`} className="btn-primary">
                    <Sparkles className="h-3.5 w-3.5" />
                    Try On My Photo
                  </Link>
                  <Link to={`/virtual-studio?product=${showcaseProduct.slug}`} className="btn-outline">
                    Open 3D Studio
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </Reveal>

            <div className="lg:col-span-7">
              {showcaseProduct && (
                <ErrorBoundary
                  fallback={
                    <img
                      src={showcaseProduct.images[0]?.url}
                      alt={showcaseProduct.name}
                      className="h-[520px] w-full object-cover"
                    />
                  }
                >
                  <Suspense
                    fallback={
                      <div className="flex h-[520px] items-center justify-center border border-sand bg-[#F2EFEA]">
                        <span className="eyebrow animate-pulse">Loading Studio...</span>
                      </div>
                    }
                  >
                    <GarmentViewer3D
                      key={showcaseProduct.id}
                      silhouette={showcaseProduct.silhouette}
                      fabric={showcaseProduct.fabric}
                      colors={showcaseProduct.colors}
                      model3dUrl={showcaseProduct.model3dUrl}
                      fallbackImageUrl={showcaseProduct.images[0]?.url}
                      productSlug={showcaseProduct.slug}
                      productName={showcaseProduct.name}
                      composition={showcaseProduct.composition}
                      origin={showcaseProduct.origin}
                      heightClass="h-[460px] sm:h-[580px]"
                    />
                  </Suspense>
                </ErrorBoundary>
              )}
            </div>
          </div>

          {/* Connected Pillars Strip */}
          <div className="grid gap-5 border-t border-sand pt-10 md:grid-cols-3">
            {[
              {
                eyebrow: '01 · /virtual-studio',
                title: 'Photorealistic 3D Studio',
                desc: 'Male & female rigged GLB digital humans, layered CLO3D garments, front/back/side/360° studio camera presets, and live GLB test loader.',
                to: '/virtual-studio',
                cta: 'Launch Studio',
              },
              {
                eyebrow: '02 · /ai-try-on',
                title: 'FASHN VTON 1.5 AI Try-On',
                desc: 'Private encrypted photo upload with explicit consent, 24-hour TTL auto-cleanup, before/after comparison, and Apache-2.0 inference pipeline.',
                to: '/ai-try-on',
                cta: 'Try On My Photo',
              },
              {
                eyebrow: '03 · /style-recommendation',
                title: 'AI Style Recommendations',
                desc: 'Curated multi-piece outfits matching your size chart, palette, occasion, season, and budget—connected directly to both studios.',
                to: '/style-recommendation',
                cta: 'Get Recommendations',
              },
            ].map((card) => (
              <Link
                key={card.to}
                to={card.to}
                className="group flex flex-col justify-between border border-sand bg-ivory p-7 transition-colors hover:border-obsidian"
              >
                <div className="space-y-2.5">
                  <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-stone">{card.eyebrow}</p>
                  <h3 className="font-serif text-2xl text-obsidian">{card.title}</h3>
                  <p className="text-xs leading-relaxed text-graphite">{card.desc}</p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-obsidian group-hover:translate-x-0.5 transition-transform">
                  {card.cta} <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. WOMEN'S COLLECTION */}
      <section className="container-editorial py-20 lg:py-28">
        <div className="mb-12 grid gap-8 lg:grid-cols-12 lg:items-end">
          <Reveal className="lg:col-span-7">
            <p className="eyebrow mb-2">Department 01</p>
            <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
              Women’s Collection
            </h2>
          </Reveal>
          <Reveal className="flex flex-col items-start gap-4 lg:col-span-5 lg:items-end lg:text-right">
            <p className="max-w-md text-sm text-stone">
              Fluid mulberry silk, double-faced belted wool, and quiet evening silhouettes calibrated for effortless proportion.
            </p>
            <Link to="/collections/women" className="nav-link inline-flex items-center gap-1.5">
              Explore Women <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Reveal>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {womensProducts.map((p) => (
            <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
          ))}
        </div>
      </section>

      {/* 7. MEN'S COLLECTION */}
      <section className="border-t border-sand-light bg-porcelain py-20 lg:py-28">
        <div className="container-editorial">
          <div className="mb-12 grid gap-8 lg:grid-cols-12 lg:items-end">
            <Reveal className="lg:col-span-7">
              <p className="eyebrow mb-2">Department 02</p>
              <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
                Men’s Collection
              </h2>
            </Reveal>
            <Reveal className="flex flex-col items-start gap-4 lg:col-span-5 lg:items-end lg:text-right">
              <p className="max-w-md text-sm text-stone">
                Unstructured Italian tailoring, slate brushed topcoats, and fine-gauge merino knitwear grounded in monochrome calm.
              </p>
              <Link to="/collections/men" className="nav-link inline-flex items-center gap-1.5">
                Explore Men <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Reveal>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
            {mensProducts.map((p) => (
              <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
            ))}
          </div>
        </div>
      </section>

      {/* 8. PROMOTIONAL CAMPAIGN SECTION */}
      <section className="border-y border-sand bg-ivory">
        <div className="grid lg:grid-cols-2">
          <div className="aspect-[16/10] overflow-hidden bg-sand-pale lg:aspect-auto lg:min-h-[520px]">
            <img
              src={BRAND_MEDIA.campaignAtelier}
              alt="LYKHÉ Italian silk, cashmere, and wool textiles"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
          <Reveal className="flex flex-col justify-center px-6 py-16 sm:px-12 lg:px-20">
            <p className="eyebrow mb-4">Private Client Privilege</p>
            <h2 className="font-serif text-4xl font-light leading-tight text-obsidian sm:text-5xl">
              Complimentary Alteration &amp; 10% First Order
            </h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-graphite">
              Experience the permanence of natural Italian fabrics. Enter privilege code{' '}
              <strong className="font-medium tracking-[0.12em] text-obsidian">LYKHE10</strong> at checkout for 10% off your initial acquisition, or{' '}
              <strong className="font-medium tracking-[0.12em] text-obsidian">ATELIER150</strong> on orders exceeding $800.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/shop" className="btn-primary">
                Acquire Now <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link to="/about" className="btn-outline">
                Our Mills &amp; Craft
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 9. TRENDING PRODUCTS */}
      <section className="container-editorial py-20 lg:py-28">
        <Reveal className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow mb-2">Most Considered</p>
            <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
              Trending Now
            </h2>
          </div>
          <Link to="/shop?sort=featured" className="nav-link inline-flex items-center gap-1.5 self-start sm:self-auto">
            Explore All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Reveal>
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {trendingProducts.map((p) => (
            <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
          ))}
        </div>
      </section>

      {/* 10. BEST SELLERS */}
      <section className="border-t border-sand-light bg-porcelain py-20 lg:py-28">
        <div className="container-editorial">
          <Reveal className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow mb-2">Permanent Icons</p>
              <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
                Best Sellers
              </h2>
            </div>
            <Link to="/shop?sort=bestselling" className="nav-link inline-flex items-center gap-1.5 self-start sm:self-auto">
              Shop Icons <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Reveal>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
            {bestSellers.map((p) => (
              <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
            ))}
          </div>
        </div>
      </section>

      {/* 11. CATEGORY STRIP */}
      <section className="border-y border-sand bg-sand-pale/70 py-14">
        <div className="container-editorial">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {CATEGORIES.map((cat) => (
              <Link
                key={cat.id}
                to={`/shop?category=${cat.slug}`}
                className="group border border-sand bg-ivory px-4 py-5 text-center transition-colors hover:border-obsidian hover:bg-obsidian hover:text-ivory"
              >
                <p className="font-serif text-xl">{cat.name}</p>
                <p className="mt-1 text-[9px] uppercase tracking-[0.2em] text-stone group-hover:text-sand">
                  Explore
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 12. CUSTOMER TESTIMONIALS */}
      <section className="container-editorial py-20 lg:py-28">
        <Reveal className="mb-14 text-center">
          <p className="eyebrow mb-2">Client Reflections</p>
          <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
            Worn Across Capitals
          </h2>
        </Reveal>
        <div className="grid gap-8 md:grid-cols-3">
          {TESTIMONIALS.map((t, idx) => (
            <Reveal key={t.id} delay={idx * 0.08}>
              <blockquote className="flex h-full flex-col justify-between border border-sand bg-porcelain p-8">
                <div>
                  <div className="mb-5 flex gap-1 text-obsidian">
                    {Array.from({ length: t.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="font-serif text-xl font-light leading-relaxed text-obsidian">
                    “{t.quote}”
                  </p>
                </div>
                <footer className="mt-8 border-t border-sand-light pt-4">
                  <p className="text-xs font-medium uppercase tracking-[0.16em] text-obsidian">
                    {t.author}
                  </p>
                  <p className="mt-0.5 text-xs text-stone">
                    {t.role}, {t.location} · {t.productName}
                  </p>
                </footer>
              </blockquote>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 13. NEWSLETTER SUBSCRIPTION */}
      <section className="border-t border-sand bg-sand-pale py-20 lg:py-24">
        <div className="container-editorial max-w-2xl text-center">
          <Reveal className="space-y-5">
            <p className="eyebrow">Dispatches from the Atelier</p>
            <h2 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
              Join the LYKHÉ Journal
            </h2>
            <p className="text-sm text-graphite">
              Receive early invitations to seasonal capsule releases, architectural essays, and private showroom appointments.
            </p>
            <form
              onSubmit={handleNewsletterSubmit}
              className="mx-auto mt-6 flex max-w-md flex-col gap-3 sm:flex-row"
            >
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Enter your email address"
                className="input-boxed flex-1"
              />
              <button type="submit" disabled={submittingNewsletter} className="btn-primary shrink-0">
                Subscribe
              </button>
            </form>
            <p className="text-[10px] uppercase tracking-[0.16em] text-stone">
              No spam · Unsubscribe effortlessly at any time
            </p>
          </Reveal>
        </div>
      </section>

      <QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} />
    </div>
  );
}
