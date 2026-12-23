import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';

const ANNOUNCEMENTS = [
  'Complimentary express shipping on orders over $500',
  'LYKHÉ Autumn / Winter 2026 — Architectural Ready-to-Wear',
  'New clients receive 10% off with privilege code LYKHE10',
  'Explore the Real-Asset 3D Studio & AI Virtual Try-On',
];

export function AnnouncementBar() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="relative z-40 overflow-hidden bg-obsidian text-ivory">
      <div className="flex h-8 items-center pr-10">
        <div className="animate-marquee items-center gap-12 whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.22em]">
          {[...ANNOUNCEMENTS, ...ANNOUNCEMENTS].map((msg, i) => (
            <Link
              key={i}
              to="/shop"
              className="flex items-center gap-12 transition-opacity hover:opacity-75"
            >
              <span>{msg}</span>
              <span className="h-1 w-1 rounded-full bg-sand/60" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Close announcement bar"
        className="absolute right-0 top-0 flex h-8 w-9 items-center justify-center bg-obsidian text-stone-light transition-colors hover:text-ivory"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
