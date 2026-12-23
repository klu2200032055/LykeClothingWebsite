import React, { useState } from 'react';
import { ArrowUpRight, Layers, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

const CAMPAIGN_PLATES = [
  {
    image: '/images/collection-women.jpg',
    label: 'Women · Architectural Outerwear',
    meta: 'Real GLB Studio + AI Try-On Ready',
  },
  {
    image: '/images/collection-men.jpg',
    label: 'Men · Monochrome Tailoring',
    meta: 'Real GLB Studio + AI Try-On Ready',
  },
];

/**
 * Editorial Photorealistic Hero Stage.
 * Cartoonish procedural 3D primitives have been removed completely.
 * Real rigged GLB fashion models live in /virtual-studio, and genuine
 * customer-photo virtual try-on lives in /ai-try-on.
 */
export function HeroScene3D() {
  const [plateIdx, setPlateIdx] = useState(0);
  const plate = CAMPAIGN_PLATES[plateIdx];

  return (
    <div className="relative h-full min-h-[480px] w-full overflow-hidden bg-sand-pale select-none">
      <img
        src={plate.image}
        alt={plate.label}
        className="h-full w-full object-cover object-top transition-all duration-700"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-obsidian/75 via-transparent to-obsidian/15" />

      {/* Model Switcher */}
      <div className="absolute left-5 top-5 z-10 flex items-center gap-1.5 border border-ivory/25 bg-obsidian/55 p-1 backdrop-blur-md">
        {['Female', 'Male'].map((label, idx) => (
          <button
            key={label}
            onClick={() => setPlateIdx(idx)}
            className={`px-3.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.2em] transition-colors ${
              idx === plateIdx ? 'bg-ivory text-obsidian' : 'text-ivory hover:bg-ivory/15'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Direct Studio Launchers */}
      <div className="absolute bottom-5 left-5 right-5 z-10 flex flex-col gap-3 sm:bottom-7 sm:left-7 sm:right-7">
        <div className="border border-ivory/20 bg-obsidian/65 p-4 text-ivory backdrop-blur-md">
          <p className="text-[9px] font-medium uppercase tracking-[0.24em] text-sand">
            {plate.meta}
          </p>
          <p className="mt-1 font-serif text-xl">{plate.label}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              to={`/virtual-studio?model=${plateIdx === 0 ? 'female' : 'male'}`}
              className="inline-flex items-center gap-1.5 bg-ivory px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-obsidian transition-colors hover:bg-sand"
            >
              <Layers className="h-3 w-3" />
              3D Studio
              <ArrowUpRight className="h-3 w-3" />
            </Link>
            <Link
              to="/ai-try-on"
              className="inline-flex items-center gap-1.5 border border-ivory/50 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-ivory hover:text-obsidian"
            >
              <Sparkles className="h-3 w-3" />
              Try On My Photo
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
