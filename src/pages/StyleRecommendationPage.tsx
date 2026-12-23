import React, { useEffect, useState } from 'react';
import { ArrowRight, Layers, ShoppingBag, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatCurrency } from '../lib/utils';
import { fetchProducts } from '../services/catalogService';
import { generateRecommendations } from '../services/recommendationService';
import type { OutfitRecommendation, Product, StylePreferenceInput } from '../types';

const COLOR_OPTIONS = ['Obsidian', 'Ivory', 'Sand', 'Camel', 'Charcoal', 'Stone', 'Espresso', 'Slate'];
const STYLE_OPTIONS = ['Minimalist', 'Tailored', 'Cashmere', 'Architectural', 'Monochrome', 'Capsule'];

export function StyleRecommendationPage() {
  useDocumentTitle('AI Style Recommendations', 'Curated outfits and size-chart suggestions matched to your preferences from the live LYKHÉ catalog.');
  const { user } = useAuth();
  const { addItem } = useCart();
  const { showToast } = useToast();

  const [catalog, setCatalog] = useState<Product[]>([]);
  const [recommendations, setRecommendations] = useState<OutfitRecommendation[]>([]);
  const [loading, setLoading] = useState(false);

  const [prefs, setPrefs] = useState<StylePreferenceInput>({
    gender: 'women',
    size: 'M',
    heightCm: undefined,
    chestCm: undefined,
    waistCm: undefined,
    hipCm: undefined,
    preferredColors: ['Obsidian', 'Sand'],
    preferredStyles: ['Minimalist', 'Tailored'],
    occasion: 'office',
    season: 'autumn-winter',
    budgetMax: 1800,
  });

  useEffect(() => {
    fetchProducts().then(async (list) => {
      setCatalog(list);
      const initial = await generateRecommendations(list, prefs, user?.id);
      setRecommendations(initial);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleValue = (key: 'preferredColors' | 'preferredStyles', value: string) => {
    setPrefs((prev) => ({
      ...prev,
      [key]: prev[key].includes(value) ? prev[key].filter((v) => v !== value) : [...prev[key], value],
    }));
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const next = await generateRecommendations(catalog, prefs, user?.id);
      setRecommendations(next);
      showToast('Updated personalized outfit recommendations.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddOutfit = (rec: OutfitRecommendation) => {
    let added = 0;
    for (const p of rec.products) {
      const v = p.variants.find((x) => x.size === prefs.size && x.stock > 0) || p.variants.find((x) => x.stock > 0);
      if (v) {
        addItem(p, v, 1);
        added++;
      }
    }
    if (added > 0) showToast(`Added ${added} piece(s) from "${rec.title}" to your bag.`);
  };

  return (
    <div className="min-h-screen bg-ivory">
      <section className="border-b border-sand bg-sand-pale/70 py-12">
        <div className="container-editorial">
          <p className="eyebrow mb-2">Catalog Intelligence</p>
          <h1 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
            AI Style Recommendations
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-graphite">
            Compose complete outfits from live store inventory tailored to your department, palette, occasion, season, and budget. Every recommendation links directly into both the 3D Fashion Studio and AI Virtual Try-On.
          </p>
        </div>
      </section>

      <div className="container-editorial py-10 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Preferences Form */}
          <form
            onSubmit={handleGenerate}
            className="space-y-6 border border-sand bg-porcelain p-6 lg:col-span-4 h-fit lg:sticky lg:top-24"
          >
            <h2 className="font-serif text-2xl text-obsidian">Your Preferences</h2>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Department</label>
                <select
                  value={prefs.gender}
                  onChange={(e) => setPrefs({ ...prefs, gender: e.target.value as StylePreferenceInput['gender'] })}
                  className="input-boxed py-2 text-xs"
                >
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                  <option value="unisex">Unisex</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Usual Size</label>
                <select
                  value={prefs.size || ''}
                  onChange={(e) => setPrefs({ ...prefs, size: e.target.value || undefined })}
                  className="input-boxed py-2 text-xs"
                >
                  <option value="">Auto-suggest</option>
                  {['XS', 'S', 'M', 'L', 'XL'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Occasion</label>
                <select
                  value={prefs.occasion}
                  onChange={(e) => setPrefs({ ...prefs, occasion: e.target.value as StylePreferenceInput['occasion'] })}
                  className="input-boxed py-2 text-xs"
                >
                  <option value="everyday">Everyday Casual</option>
                  <option value="office">Office &amp; Studio</option>
                  <option value="evening">Evening</option>
                  <option value="formal">Formal</option>
                  <option value="wedding">Wedding</option>
                  <option value="streetwear">Architectural Street</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-stone">Season</label>
                <select
                  value={prefs.season}
                  onChange={(e) => setPrefs({ ...prefs, season: e.target.value as StylePreferenceInput['season'] })}
                  className="input-boxed py-2 text-xs"
                >
                  <option value="autumn-winter">Autumn / Winter</option>
                  <option value="spring-summer">Spring / Summer</option>
                  <option value="all-season">All Season</option>
                </select>
              </div>
            </div>

            {/* Optional Measurements */}
            <div className="space-y-2 border-t border-sand-light pt-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-stone">Optional Measurements (cm)</p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  placeholder="Height"
                  value={prefs.heightCm ?? ''}
                  onChange={(e) => setPrefs({ ...prefs, heightCm: e.target.value ? Number(e.target.value) : undefined })}
                  className="input-boxed py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="Chest"
                  value={prefs.chestCm ?? ''}
                  onChange={(e) => setPrefs({ ...prefs, chestCm: e.target.value ? Number(e.target.value) : undefined })}
                  className="input-boxed py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="Waist"
                  value={prefs.waistCm ?? ''}
                  onChange={(e) => setPrefs({ ...prefs, waistCm: e.target.value ? Number(e.target.value) : undefined })}
                  className="input-boxed py-2 text-xs"
                />
              </div>
              <p className="text-[10px] text-stone">
                Used strictly against our store size chart. Exact sizing is never guaranteed from photographs alone.
              </p>
            </div>

            {/* Colors */}
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-stone">Preferred Colors</p>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_OPTIONS.map((col) => {
                  const active = prefs.preferredColors.includes(col);
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => toggleValue('preferredColors', col)}
                      className={`border px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] transition-colors ${
                        active ? 'border-obsidian bg-obsidian text-ivory' : 'border-sand text-stone hover:border-obsidian'
                      }`}
                    >
                      {col}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Style */}
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-stone">Style Aesthetic</p>
              <div className="flex flex-wrap gap-1.5">
                {STYLE_OPTIONS.map((st) => {
                  const active = prefs.preferredStyles.includes(st);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => toggleValue('preferredStyles', st)}
                      className={`border px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] transition-colors ${
                        active ? 'border-obsidian bg-obsidian text-ivory' : 'border-sand text-stone hover:border-obsidian'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Budget */}
            <div className="space-y-2">
              <div className="flex justify-between text-[10px] uppercase tracking-[0.16em]">
                <span className="text-stone">Max Piece Budget</span>
                <span className="text-obsidian">${prefs.budgetMax}</span>
              </div>
              <input
                type="range"
                min={300}
                max={2000}
                step={50}
                value={prefs.budgetMax}
                onChange={(e) => setPrefs({ ...prefs, budgetMax: Number(e.target.value) })}
                className="w-full accent-obsidian"
              />
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              <Sparkles className="h-3.5 w-3.5" />
              {loading ? 'Curating Outfits...' : 'Generate Recommendations'}
            </button>
          </form>

          {/* Outfit Results */}
          <div className="space-y-8 lg:col-span-8">
            {recommendations.map((rec) => (
              <div key={rec.id} className="border border-sand bg-porcelain p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sand-light pb-4">
                  <div className="space-y-1">
                    <p className="eyebrow">{rec.occasion} Â· Palette: {rec.colorHarmony}</p>
                    <h3 className="font-serif text-3xl font-light text-obsidian">{rec.title}</h3>
                    <p className="text-xs leading-relaxed text-graphite">{rec.reasoning}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-stone">Outfit Total</p>
                    <p className="font-serif text-3xl text-obsidian">{formatCurrency(rec.totalPrice)}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                  {rec.products.map((p) => (
                    <div key={p.id} className="group flex flex-col space-y-2.5">
                      <Link to={`/product/${p.slug}`} className="aspect-[3/4] overflow-hidden bg-sand-pale">
                        <img
                          src={p.images[0]?.url}
                          alt={p.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </Link>
                      <div>
                        <Link to={`/product/${p.slug}`} className="font-serif text-lg text-obsidian hover:text-stone">
                          {p.name}
                        </Link>
                        <p className="text-xs text-stone">{formatCurrency(p.price)}</p>
                      </div>
                      <div className="flex gap-1.5 pt-1">
                        <Link
                          to={`/virtual-studio?product=${p.slug}`}
                          className="flex-1 border border-sand py-1.5 text-center text-[9px] uppercase tracking-[0.14em] text-obsidian hover:border-obsidian"
                        >
                          3D Model
                        </Link>
                        <Link
                          to={`/ai-try-on?product=${p.slug}`}
                          className="flex-1 border border-obsidian bg-obsidian py-1.5 text-center text-[9px] uppercase tracking-[0.14em] text-ivory hover:bg-charcoal"
                        >
                          AI Try-On
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-sand-light pt-4">
                  <p className="max-w-md text-[11px] italic text-stone">{rec.suggestedSizeNote}</p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => handleAddOutfit(rec)} className="btn-primary">
                      <ShoppingBag className="h-3.5 w-3.5" /> Add Outfit
                    </button>
                    {rec.products[0] && (
                      <Link
                        to={`/virtual-studio?product=${rec.products[0].slug}`}
                        className="btn-outline"
                      >
                        <Layers className="h-3.5 w-3.5" /> Open Studio <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
