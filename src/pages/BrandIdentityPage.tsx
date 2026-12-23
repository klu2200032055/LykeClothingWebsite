import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  LykheMonogram,
  LykheSymbolB,
  LykheWordmark,
} from '../components/brand/LykheLogos';
import { Reveal } from '../components/ui/Reveal';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const CONCEPTS = [
  {
    id: 'concept-a',
    tag: 'Concept A · Recommended Signature',
    title: 'Hidden LK Monogram',
    recommended: true,
    rationale:
      'A razor-sharp architectural L cradles a detached, mitered K chevron in negative space. At first glance it reads as a sculptural luxury emblem—never obvious initials. Only upon closer inspection does the hidden L+K harmony emerge. Balanced flat geometry ensures flawless execution from 16px favicons and matte brass zipper pulls to heavyweight chest embroidery and debossed rigid boxes.',
    renderSymbol: (cls = 'h-16 w-16') => <LykheMonogram className={cls} />,
    renderLockup: () => (
      <div className="inline-flex flex-col items-center gap-3">
        <LykheMonogram className="h-12 w-12" />
        <LykheWordmark className="text-3xl tracking-[0.32em]" />
      </div>
    ),
    renderHorizontal: () => (
      <div className="inline-flex items-center gap-3">
        <LykheMonogram className="h-8 w-8" />
        <LykheWordmark className="text-2xl tracking-[0.3em]" />
      </div>
    ),
  },
  {
    id: 'concept-b',
    tag: 'Concept B · Alternative Emblem',
    title: 'Abstract Atelier Fold',
    recommended: false,
    rationale:
      'Inspired by folded Italian twill tape and architectural miter joints. Two opposing right-angle bands frame a tensioned diagonal seam. Highly distinctive on woven sleeve tabs and oversized tonal prints, though slightly less ownable as a personal monogram than Concept A.',
    renderSymbol: (cls = 'h-16 w-16') => <LykheSymbolB className={cls} />,
    renderLockup: () => (
      <div className="inline-flex flex-col items-center gap-3">
        <LykheSymbolB className="h-12 w-12" />
        <LykheWordmark className="text-3xl tracking-[0.32em]" />
      </div>
    ),
    renderHorizontal: () => (
      <div className="inline-flex items-center gap-3">
        <LykheSymbolB className="h-8 w-8" />
        <LykheWordmark className="text-2xl tracking-[0.3em]" />
      </div>
    ),
  },
  {
    id: 'concept-c',
    tag: 'Concept C · Typographic Focus',
    title: 'LYKHÉ Bespoke Wordmark',
    recommended: false,
    rationale:
      'Pure quiet-luxury restraint built around wide-tracked Cormorant Garamond proportions, balancing the acute É accent with a whisper-thin tailoring hairline. Ideal as a secondary lockup for lookbooks, garment care tags, and editorial mastheads where a standalone symbol is omitted.',
    renderSymbol: () => (
      <div className="flex items-center gap-2">
        <span className="font-serif text-5xl tracking-[0.22em]">É</span>
        <span className="h-px w-8 bg-current opacity-60" />
      </div>
    ),
    renderLockup: () => (
      <div className="flex flex-col items-center gap-2.5">
        <LykheWordmark className="text-4xl tracking-[0.32em]" showBespokeRule />
        <span className="text-[9px] uppercase tracking-[0.38em] opacity-65">Paris · Milan</span>
      </div>
    ),
    renderHorizontal: () => <LykheWordmark className="text-2xl tracking-[0.32em]" showBespokeRule />,
  },
];

export function BrandIdentityPage() {
  useDocumentTitle('LYKHÉ Brand Identity & Logo Concepts');

  return (
    <div className="min-h-screen bg-ivory">
      {/* Hero Masthead */}
      <section className="border-b border-sand bg-obsidian py-20 text-ivory lg:py-28">
        <div className="container-editorial flex flex-col items-center text-center space-y-6">
          <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-sand">
            Brand Identity System · 2026
          </p>
          <LykheMonogram className="h-16 w-16 text-ivory" />
          <h1 className="font-serif text-5xl font-light tracking-[0.32em] sm:text-7xl">
            LYKHÉ
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-sand-light">
            Three original identity concepts crafted for modern luxury streetwear—balancing deep black, warm ivory, charcoal grey, and architectural typography across digital storefronts, embroidery, woven labels, and rigid packaging.
          </p>
        </div>
      </section>

      {/* Brand Aesthetic Specs */}
      <section className="border-b border-sand bg-sand-pale/70 py-14">
        <div className="container-editorial grid gap-8 md:grid-cols-2">
          <div className="space-y-4">
            <p className="eyebrow">Signature Color Palette</p>
            <div className="grid grid-cols-4 gap-3">
              {[
                { name: 'Deep Black', hex: '#0E0E0D', cls: 'bg-obsidian text-ivory' },
                { name: 'Charcoal', hex: '#1C1B19', cls: 'bg-charcoal text-ivory' },
                { name: 'Warm Sand', hex: '#D8CFC2', cls: 'bg-sand text-obsidian' },
                { name: 'Warm Ivory', hex: '#FAF8F5', cls: 'bg-ivory text-obsidian border border-sand' },
              ].map((sw) => (
                <div key={sw.name} className="space-y-1.5">
                  <div className={`flex h-20 items-end p-2.5 text-[9px] uppercase tracking-[0.14em] ${sw.cls}`}>
                    {sw.hex}
                  </div>
                  <p className="text-[11px] text-obsidian">{sw.name}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <p className="eyebrow">Typography System</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="border border-sand bg-porcelain p-5">
                <p className="text-[10px] uppercase tracking-[0.2em] text-stone">Editorial Display</p>
                <p className="mt-2 font-serif text-3xl tracking-[0.06em] text-obsidian">Cormorant Garamond</p>
                <p className="mt-1 text-xs text-stone">Wordmark, campaign headlines, luxury monograph rhythm.</p>
              </div>
              <div className="border border-sand bg-porcelain p-5">
                <p className="text-[10px] uppercase tracking-[0.2em] text-stone">Contemporary UI</p>
                <p className="mt-2 font-sans text-2xl font-light tracking-[0.04em] text-obsidian">Inter</p>
                <p className="mt-1 text-xs text-stone">Navigation, specs, product labels, checkout clarity.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Logo Concepts + Real-World Applications */}
      <section className="container-editorial py-20 space-y-20">
        {CONCEPTS.map((c) => (
          <Reveal key={c.id} className="border border-sand bg-porcelain">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sand bg-ivory px-6 py-5 sm:px-8">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-stone">{c.tag}</p>
                <h2 className="mt-1 font-serif text-3xl font-light text-obsidian">{c.title}</h2>
              </div>
              {c.recommended && (
                <span className="inline-flex items-center gap-1.5 bg-obsidian px-3.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-ivory">
                  <Check className="h-3.5 w-3.5" /> Adopted Brand Mark
                </span>
              )}
            </div>

            <div className="p-6 sm:p-8 space-y-8">
              <p className="max-w-3xl text-sm leading-relaxed text-graphite">{c.rationale}</p>

              {/* 4-Panel Application Grid */}
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
                {/* 1. Standalone Symbol */}
                <div className="flex flex-col justify-between border border-sand bg-ivory p-6 min-h-[250px]">
                  <span className="text-[9px] uppercase tracking-[0.22em] text-stone">01 · Standalone Symbol</span>
                  <div className="flex items-center justify-center py-6 text-obsidian">
                    {c.renderSymbol('h-20 w-20')}
                  </div>
                  <div className="flex items-center justify-between border-t border-sand-light pt-3 text-[10px] text-stone">
                    <span>Embroidery / Favicon</span>
                    <span className="inline-flex h-7 w-7 items-center justify-center bg-obsidian text-ivory">
                      {c.renderSymbol('h-4 w-4')}
                    </span>
                  </div>
                </div>

                {/* 2. Lockup with LYKHÉ Wordmark */}
                <div className="flex flex-col justify-between border border-charcoal bg-obsidian p-6 text-ivory min-h-[250px]">
                  <span className="text-[9px] uppercase tracking-[0.22em] text-sand">02 · Primary Lockup</span>
                  <div className="flex items-center justify-center py-6">
                    {c.renderLockup()}
                  </div>
                  <div className="border-t border-graphite/60 pt-3 text-center text-[10px] text-stone-light">
                    {c.renderHorizontal()}
                  </div>
                </div>

                {/* 3. Woven Satin Clothing Label Mockup */}
                <div className="flex flex-col justify-between border border-sand bg-[#DDD6CA] p-6 min-h-[250px]">
                  <span className="text-[9px] uppercase tracking-[0.22em] text-espresso">03 · Woven Neck Label</span>
                  <div className="my-4 flex flex-col items-center justify-center">
                    <div className="relative w-full max-w-[190px] border-y border-stone/40 bg-[#F4F0E8] px-5 py-6 text-center shadow-md">
                      {/* Stitching dots left/right */}
                      <span className="absolute left-1.5 top-2 bottom-2 border-l border-dashed border-stone/45" />
                      <span className="absolute right-1.5 top-2 bottom-2 border-r border-dashed border-stone/45" />
                      <div className="flex flex-col items-center gap-2 text-obsidian">
                        {c.id !== 'concept-c' && c.renderSymbol('h-7 w-7')}
                        <LykheWordmark className="text-sm tracking-[0.34em]" showBespokeRule={c.id === 'concept-c'} />
                        <span className="mt-1 border-t border-sand pt-1 text-[7px] uppercase tracking-[0.28em] text-stone">
                          Made in Italy · Size M
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-espresso">Damask twill · Tone-on-tone</span>
                </div>

                {/* 4. Matte Black Rigid Packaging & Shopping Bag */}
                <div className="flex flex-col justify-between border border-sand bg-[#E8E2D8] p-6 min-h-[250px]">
                  <span className="text-[9px] uppercase tracking-[0.22em] text-espresso">04 · Luxury Packaging</span>
                  <div className="my-3 flex flex-col items-center justify-center">
                    {/* Minimal cotton cord handles */}
                    <div className="h-5 w-16 rounded-t-full border-x-2 border-t-2 border-obsidian/80" />
                    <div className="flex h-36 w-32 flex-col items-center justify-center bg-[#111110] text-[#E6DFD3] shadow-xl">
                      <div className="flex flex-col items-center gap-2">
                        {c.id !== 'concept-c' && c.renderSymbol('h-8 w-8')}
                        <LykheWordmark className="text-[10px] tracking-[0.32em]" showBespokeRule={c.id === 'concept-c'} />
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-espresso">Matte black · Blind deboss / Foil</span>
                </div>
              </div>
            </div>
          </Reveal>
        ))}

        {/* Final Recommendation Banner */}
        <div className="border border-obsidian bg-obsidian p-8 text-ivory sm:p-12">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-8">
              <p className="text-[10px] uppercase tracking-[0.26em] text-sand">Creative Director Recommendation</p>
              <h2 className="font-serif text-4xl font-light">
                Concept A — The Hidden LK Monogram
              </h2>
              <p className="text-sm leading-relaxed text-sand-light">
                Concept A has been implemented as the official live signature of <strong>LYKHÉ</strong> across the website header, favicon, animated loading screen, footer, checkout, client account, admin console, virtual 3D studio, and AI virtual try-on experience. Its subtle L+K architecture honors your personal inspiration discreetly while establishing an unmistakable, globally scalable luxury fashion mark.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
              <Link to="/" className="inline-flex items-center gap-2 bg-ivory px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.2em] text-obsidian hover:bg-sand transition-colors">
                Explore Live Storefront <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link to="/virtual-studio" className="inline-flex items-center gap-2 border border-ivory/40 px-6 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-ivory hover:bg-ivory hover:text-obsidian transition-colors">
                Open 3D Fashion Studio
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
