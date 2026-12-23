import React, { useState } from 'react';
import { Eye, Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCart } from '../../contexts/CartContext';
import { useWishlist } from '../../contexts/WishlistContext';
import { cn, formatCurrency, getDiscountPercent } from '../../lib/utils';
import type { Product } from '../../types';
import { Badge } from '../ui/Badge';

interface ProductCardProps {
  product: Product;
  onQuickView?: (product: Product) => void;
}

export function ProductCard({ product, onQuickView }: ProductCardProps) {
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const [hovered, setHovered] = useState(false);

  const primaryImage = product.images[0]?.url || '/images/campaign-atelier.jpg';
  const secondaryImage = product.images[1]?.url || primaryImage;
  const wishlisted = isWishlisted(product.id);
  const discountPct = getDiscountPercent(product.price, product.compareAtPrice);

  const handleQuickAdd = (size: string) => {
    const variant =
      product.variants.find((v) => v.size === size && v.stock > 0) ||
      product.variants.find((v) => v.stock > 0);
    if (variant) addItem(product, variant, 1);
  };

  return (
    <article
      className="group relative flex flex-col"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-sand-pale">
        <Link to={`/product/${product.slug}`} className="block h-full w-full">
          <img
            src={primaryImage}
            alt={product.name}
            loading="lazy"
            className={cn(
              'h-full w-full object-cover object-center transition-all duration-700 ease-luxury',
              hovered && secondaryImage !== primaryImage ? 'opacity-0 scale-[1.03]' : 'opacity-100 scale-100 group-hover:scale-[1.03]'
            )}
          />
          {secondaryImage !== primaryImage && (
            <img
              src={secondaryImage}
              alt={`${product.name} alternate view`}
              loading="lazy"
              className={cn(
                'absolute inset-0 h-full w-full object-cover object-center transition-all duration-700 ease-luxury',
                hovered ? 'opacity-100 scale-[1.03]' : 'opacity-0 scale-100'
              )}
            />
          )}
        </Link>

        {/* Badges */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
          {product.isNewArrival && <Badge>New</Badge>}
          {discountPct > 0 && <Badge variant="dark">−{discountPct}%</Badge>}
        </div>

        {/* Wishlist & Quick View */}
        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <button
            onClick={() => toggleWishlist(product.id, product.name)}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition-all duration-300',
              wishlisted
                ? 'bg-obsidian text-ivory'
                : 'bg-ivory/85 text-obsidian hover:bg-obsidian hover:text-ivory'
            )}
          >
            <Heart className={cn('h-3.5 w-3.5 stroke-[1.6]', wishlisted && 'fill-current')} />
          </button>
          {onQuickView && (
            <button
              onClick={() => onQuickView(product)}
              aria-label={`Quick view ${product.name}`}
              className="hidden h-8 w-8 items-center justify-center rounded-full bg-ivory/85 text-obsidian opacity-0 backdrop-blur-sm transition-all duration-300 hover:bg-obsidian hover:text-ivory group-hover:opacity-100 sm:flex"
            >
              <Eye className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>
          )}
        </div>

        {/* Quick Add Size Strip on Hover */}
        <div className="absolute inset-x-0 bottom-0 translate-y-full bg-ivory/95 px-3 py-2.5 backdrop-blur-sm transition-transform duration-300 ease-luxury group-hover:translate-y-0 hidden sm:block">
          <div className="mb-1.5 flex items-center justify-between text-[9px] font-medium uppercase tracking-[0.18em]">
            <span className="text-stone">Quick Add</span>
            <Link
              to={`/ai-try-on?product=${product.slug}`}
              className="text-obsidian underline underline-offset-2 hover:text-stone"
            >
              Try On Photo
            </Link>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {product.sizes.slice(0, 5).map((size) => {
              const hasStock = product.variants.some((v) => v.size === size && v.stock > 0);
              return (
                <button
                  key={size}
                  disabled={!hasStock}
                  onClick={() => handleQuickAdd(size)}
                  className="min-w-[30px] border border-sand px-2 py-1 text-[10px] tracking-[0.08em] text-obsidian transition-colors hover:border-obsidian hover:bg-obsidian hover:text-ivory disabled:opacity-30 disabled:line-through"
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Metadata */}
      <div className="mt-3.5 flex flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <Link
            to={`/product/${product.slug}`}
            className="font-serif text-lg leading-snug text-obsidian transition-colors hover:text-stone sm:text-[19px]"
          >
            {product.name}
          </Link>
          <div className="shrink-0 text-right">
            <span className="text-sm text-obsidian">{formatCurrency(product.price)}</span>
            {product.compareAtPrice && (
              <span className="ml-1.5 text-xs text-stone-light line-through">
                {formatCurrency(product.compareAtPrice)}
              </span>
            )}
          </div>
        </div>
        <p className="text-xs text-stone line-clamp-1">{product.subtitle}</p>
        {product.colors.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5">
            {product.colors.map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="h-2.5 w-2.5 rounded-full border border-obsidian/15"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
