import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCart } from '../../contexts/CartContext';
import { formatCurrency } from '../../lib/utils';
import type { Product } from '../../types';
import { Modal } from '../ui/Modal';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

export function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const { addItem } = useCart();
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');

  if (!product) return null;

  const activeColor = selectedColor || product.colors[0]?.name || '';
  const activeSize = selectedSize || product.sizes[0] || '';
  const matchedVariant =
    product.variants.find((v) => v.colorName === activeColor && v.size === activeSize) ||
    product.variants.find((v) => v.size === activeSize) ||
    product.variants[0];
  const matchedImage =
    product.images.find((i) => i.colorName === activeColor)?.url || product.images[0]?.url;

  return (
    <Modal open={Boolean(product)} onClose={onClose} title="Quick Preview" maxWidthClass="max-w-4xl">
      <div className="grid gap-6 p-6 md:grid-cols-2">
        <div className="aspect-[3/4] overflow-hidden bg-sand-pale">
          <img src={matchedImage} alt={product.name} className="h-full w-full object-cover" />
        </div>
        <div className="flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="eyebrow">{product.categoryName}</p>
            <h2 className="font-serif text-3xl text-obsidian">{product.name}</h2>
            <p className="text-lg text-obsidian">{formatCurrency(product.price)}</p>
            <p className="text-sm leading-relaxed text-stone">{product.description}</p>

            {/* Colors */}
            <div className="pt-2">
              <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-stone">
                Color — <span className="text-obsidian">{activeColor}</span>
              </p>
              <div className="flex gap-2.5">
                {product.colors.map((c) => (
                  <button
                    key={c.name}
                    onClick={() => setSelectedColor(c.name)}
                    aria-label={c.name}
                    className={`h-6 w-6 rounded-full border border-obsidian/20 transition-transform ${
                      activeColor === c.name ? 'ring-1 ring-obsidian ring-offset-2 ring-offset-ivory scale-105' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Sizes */}
            <div className="pt-2">
              <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-stone">Size</p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => {
                  const v = product.variants.find((x) => x.colorName === activeColor && x.size === size);
                  const inStock = (v?.stock ?? 0) > 0;
                  return (
                    <button
                      key={size}
                      disabled={!inStock}
                      onClick={() => setSelectedSize(size)}
                      className={`min-w-[44px] border px-3 py-2 text-xs transition-colors ${
                        activeSize === size
                          ? 'border-obsidian bg-obsidian text-ivory'
                          : 'border-sand text-obsidian hover:border-obsidian disabled:opacity-30 disabled:line-through'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4">
            <button
              disabled={!matchedVariant || matchedVariant.stock <= 0}
              onClick={() => {
                if (matchedVariant) {
                  addItem(product, matchedVariant, 1);
                  onClose();
                }
              }}
              className="btn-primary w-full"
            >
              Add to Bag — {formatCurrency(product.price)}
            </button>
            <Link
              to={`/product/${product.slug}`}
              onClick={onClose}
              className="btn-outline w-full"
            >
              Full Details &amp; 3D Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}
