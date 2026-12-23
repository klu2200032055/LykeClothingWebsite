import React from 'react';
import { Link } from 'react-router-dom';
import { Reveal } from '../components/ui/Reveal';
import { BRAND_MEDIA } from '../data/catalog';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function AboutPage() {
  useDocumentTitle('About the Maison');

  return (
    <div className="min-h-screen bg-ivory">
      <section className="relative h-[56vh] min-h-[380px] overflow-hidden bg-obsidian">
        <img
          src={BRAND_MEDIA.campaignAtelier}
          alt="LYKHÉ Atelier textiles"
          className="h-full w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-obsidian/35" />
        <div className="container-editorial absolute inset-0 flex flex-col justify-end pb-12 text-ivory">
          <p className="text-[10px] uppercase tracking-[0.24em] text-sand">Founded on Quiet Proportion</p>
          <h1 className="mt-2 font-serif text-5xl font-light sm:text-6xl">About LYKHÉ</h1>
        </div>
      </section>

      <section className="container-editorial py-20 lg:py-28">
        <div className="grid gap-14 lg:grid-cols-12">
          <Reveal className="lg:col-span-5">
            <h2 className="font-serif text-4xl font-light leading-tight text-obsidian">
              Garments conceived as enduring architectural objects.
            </h2>
          </Reveal>
          <Reveal className="space-y-5 text-sm leading-relaxed text-graphite lg:col-span-7">
            <p>
              LYKHÉ operates between Paris and Milan with a singular conviction: the finest wardrobe requires no ornament. Every coat, blazer, knit, and leather carryall begins with raw material integrityâ€”unblended virgin wool from Biella, 30-momme mulberry silk from Como, and 4-ply Grade-A cashmere knitted in Hawick, Scotland.
            </p>
            <p>
              By pairing traditional half-canvas tailoring with real-time 3D inspection, we invite clients to examine silhouette, drape, and textile sheen intimately before acquiring a garment built to last decades rather than seasons.
            </p>
          </Reveal>
        </div>
      </section>

      <section id="sustainability" className="border-y border-sand bg-sand-pale py-20">
        <div className="container-editorial grid gap-10 md:grid-cols-3">
          {[
            { metric: '100%', title: 'Traceable Mills', text: 'Every meter of wool, cashmere, and silk is sourced from family-owned certified European mills.' },
            { metric: 'Small Batch', title: 'Disciplined Production', text: 'Limited seasonal runs eliminate overproduction and ensure artisanal quality control.' },
            { metric: 'Lifetime', title: 'Repair & Care', text: 'Complimentary button replacement, minor mending, and garment care guidance across our flagships.' },
          ].map((stat) => (
            <div key={stat.title} className="border border-sand bg-ivory p-8 space-y-3">
              <p className="font-serif text-4xl text-obsidian">{stat.metric}</p>
              <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-espresso">{stat.title}</h3>
              <p className="text-sm text-stone">{stat.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-editorial py-20 text-center">
        <Link to="/shop" className="btn-primary">
          Explore the Collection
        </Link>
      </section>
    </div>
  );
}
