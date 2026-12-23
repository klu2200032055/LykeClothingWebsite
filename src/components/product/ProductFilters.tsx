import React from 'react';
import { X } from 'lucide-react';
import type { Category, Gender, ShopFilters } from '../../types';

interface ProductFiltersProps {
  filters: ShopFilters;
  categories: Category[];
  availableSizes: string[];
  availableColors: { name: string; hex: string }[];
  onChange: (next: Partial<ShopFilters>) => void;
  onReset: () => void;
  onCloseMobile?: () => void;
}

export function ProductFilters({
  filters,
  categories,
  availableSizes,
  availableColors,
  onChange,
  onReset,
  onCloseMobile,
}: ProductFiltersProps) {
  const toggleSize = (size: string) => {
    const next = filters.sizes.includes(size)
      ? filters.sizes.filter((s) => s !== size)
      : [...filters.sizes, size];
    onChange({ sizes: next });
  };

  const toggleColor = (color: string) => {
    const next = filters.colors.includes(color)
      ? filters.colors.filter((c) => c !== color)
      : [...filters.colors, color];
    onChange({ colors: next });
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between border-b border-sand pb-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-obsidian">Filters</span>
        <div className="flex items-center gap-3">
          <button
            onClick={onReset}
            className="text-[10px] uppercase tracking-[0.18em] text-stone underline hover:text-obsidian"
          >
            Reset
          </button>
          {onCloseMobile && (
            <button onClick={onCloseMobile} className="p-1 text-obsidian lg:hidden" aria-label="Close filters">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Department */}
      <div className="space-y-3">
        <h4 className="eyebrow">Department</h4>
        <div className="flex flex-col gap-2">
          {(['all', 'women', 'men', 'unisex'] as (Gender | 'all')[]).map((g) => (
            <button
              key={g}
              onClick={() => onChange({ gender: g })}
              className={`text-left text-sm capitalize transition-colors ${
                filters.gender === g ? 'font-medium text-obsidian underline underline-offset-4' : 'text-stone hover:text-obsidian'
              }`}
            >
              {g === 'all' ? 'All Departments' : g}
            </button>
          ))}
        </div>
      </div>

      {/* Categories */}
      <div className="space-y-3">
        <h4 className="eyebrow">Category</h4>
        <div className="flex flex-col gap-2">
          <button
            onClick={() => onChange({ category: 'all' })}
            className={`text-left text-sm transition-colors ${
              filters.category === 'all' ? 'font-medium text-obsidian underline underline-offset-4' : 'text-stone hover:text-obsidian'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => onChange({ category: cat.slug })}
              className={`text-left text-sm transition-colors ${
                filters.category === cat.slug
                  ? 'font-medium text-obsidian underline underline-offset-4'
                  : 'text-stone hover:text-obsidian'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Max Price */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="eyebrow">Max Price</h4>
          <span className="text-xs text-obsidian">${filters.maxPrice}</span>
        </div>
        <input
          type="range"
          min={200}
          max={2000}
          step={50}
          value={filters.maxPrice}
          onChange={(e) => onChange({ maxPrice: Number(e.target.value) })}
          className="w-full accent-obsidian cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-stone">
          <span>$200</span>
          <span>$2,000</span>
        </div>
      </div>

      {/* Sizes */}
      <div className="space-y-3">
        <h4 className="eyebrow">Size</h4>
        <div className="flex flex-wrap gap-1.5">
          {availableSizes.map((size) => {
            const active = filters.sizes.includes(size);
            return (
              <button
                key={size}
                onClick={() => toggleSize(size)}
                className={`min-w-[40px] border px-2.5 py-1.5 text-[11px] transition-colors ${
                  active ? 'border-obsidian bg-obsidian text-ivory' : 'border-sand text-obsidian hover:border-obsidian'
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      {/* Colors */}
      <div className="space-y-3">
        <h4 className="eyebrow">Color</h4>
        <div className="flex flex-wrap gap-2.5">
          {availableColors.map((c) => {
            const active = filters.colors.includes(c.name);
            return (
              <button
                key={c.name}
                onClick={() => toggleColor(c.name)}
                title={c.name}
                className={`flex items-center gap-2 border px-2.5 py-1 text-[11px] transition-colors ${
                  active ? 'border-obsidian bg-obsidian text-ivory' : 'border-sand text-obsidian hover:border-obsidian'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-obsidian/20"
                  style={{ backgroundColor: c.hex }}
                />
                {c.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Availability */}
      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-obsidian">
        <input
          type="checkbox"
          checked={filters.onlyInStock}
          onChange={(e) => onChange({ onlyInStock: e.target.checked })}
          className="h-4 w-4 accent-obsidian"
        />
        <span>In stock only</span>
      </label>
    </div>
  );
}
