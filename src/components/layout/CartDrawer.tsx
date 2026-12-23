import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../../contexts/CartContext';
import { formatCurrency } from '../../lib/utils';

export function CartDrawer() {
  const {
    items,
    isOpen,
    closeCart,
    removeItem,
    updateQuantity,
    subtotal,
    discount,
    shippingFee,
    coupon,
    couponError,
    applyCoupon,
    removeCoupon,
  } = useCart();
  const navigate = useNavigate();
  const [couponInput, setCouponInput] = useState('');
  const [applying, setApplying] = useState(false);

  const freeShippingRemaining = Math.max(0, 500 - (subtotal - discount));

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    const ok = await applyCoupon(couponInput);
    if (ok) setCouponInput('');
    setApplying(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeCart}
            className="absolute inset-0 bg-obsidian/50 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-ivory shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-sand px-6 py-5">
              <div>
                <h2 className="font-serif text-2xl text-obsidian">Shopping Bag</h2>
                <p className="text-[10px] uppercase tracking-[0.2em] text-stone">
                  {items.reduce((s, i) => s + i.quantity, 0)} piece(s)
                </p>
              </div>
              <button
                onClick={closeCart}
                className="p-1.5 text-obsidian hover:text-stone"
                aria-label="Close shopping bag"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Free shipping indicator */}
            {items.length > 0 && (
              <div className="border-b border-sand-light bg-sand-pale/70 px-6 py-3">
                <p className="text-[11px] text-graphite">
                  {freeShippingRemaining === 0
                    ? 'Complimentary express shipping unlocked.'
                    : `Add ${formatCurrency(freeShippingRemaining)} more for complimentary express shipping.`}
                </p>
                <div className="mt-2 h-0.5 w-full bg-sand">
                  <div
                    className="h-full bg-obsidian transition-all duration-500"
                    style={{ width: `${Math.min(100, ((subtotal - discount) / 500) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Items */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingBag className="mb-4 h-8 w-8 stroke-[1.2] text-stone-light" />
                  <p className="font-serif text-2xl text-obsidian">Your bag is currently empty.</p>
                  <p className="mt-2 max-w-xs text-xs leading-relaxed text-stone">
                    Explore tailored outerwear, heavyweight cashmere, and sculpted leather essentials.
                  </p>
                  <button
                    onClick={() => {
                      closeCart();
                      navigate('/shop');
                    }}
                    className="btn-primary mt-6"
                  >
                    Explore Collection
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-sand-light">
                  {items.map((item) => (
                    <li key={item.variantId} className="flex gap-4 py-5 first:pt-0">
                      <Link
                        to={`/product/${item.slug}`}
                        onClick={closeCart}
                        className="h-28 w-22 shrink-0 overflow-hidden bg-sand-pale"
                        style={{ width: 84, height: 112 }}
                      >
                        <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                      </Link>
                      <div className="flex flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/product/${item.slug}`}
                              onClick={closeCart}
                              className="font-serif text-lg leading-tight text-obsidian hover:text-stone"
                            >
                              {item.name}
                            </Link>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-stone">
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-obsidian/15"
                                style={{ backgroundColor: item.colorHex }}
                              />
                              <span>
                                {item.colorName} · Size {item.size}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => removeItem(item.variantId)}
                            className="p-1 text-stone-light transition-colors hover:text-obsidian"
                            aria-label={`Remove ${item.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center border border-sand">
                            <button
                              onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                              className="px-2.5 py-1.5 text-obsidian hover:bg-sand-light"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[28px] text-center text-xs">{item.quantity}</span>
                            <button
                              onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                              className="px-2.5 py-1.5 text-obsidian hover:bg-sand-light"
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <span className="text-sm text-obsidian">
                            {formatCurrency(item.unitPrice * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Footer Totals */}
            {items.length > 0 && (
              <div className="border-t border-sand bg-ivory px-6 py-5 space-y-4">
                {/* Coupon */}
                {coupon ? (
                  <div className="space-y-1 border border-sand bg-sand-pale px-3 py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="tracking-[0.12em] uppercase text-obsidian">
                        {coupon.code} {subtotal >= coupon.minOrderAmount ? 'applied' : 'saved'}
                      </span>
                      <button onClick={removeCoupon} className="text-stone underline hover:text-obsidian">
                        Remove
                      </button>
                    </div>
                    {subtotal < coupon.minOrderAmount && (
                      <p className="text-[10px] text-amber-900">
                        Add {formatCurrency(coupon.minOrderAmount - subtotal)} more to reactivate {coupon.code}.
                      </p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Privilege code (e.g. LYKHE10)"
                      className="flex-1 border border-sand bg-porcelain px-3 py-2 text-xs focus:border-obsidian focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={applying}
                      className="border border-obsidian px-4 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-obsidian transition-colors hover:bg-obsidian hover:text-ivory"
                    >
                      Apply
                    </button>
                  </form>
                )}
                {couponError && <p className="text-[11px] text-amber-800">{couponError}</p>}

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone">
                    <span>Subtotal</span>
                    <span className="text-obsidian">{formatCurrency(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-espresso">
                      <span>Discount</span>
                      <span>−{formatCurrency(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-stone">
                    <span>Shipping</span>
                    <span>{shippingFee === 0 ? 'Complimentary' : formatCurrency(shippingFee)}</span>
                  </div>
                  <div className="flex justify-between border-t border-sand-light pt-2.5 text-sm font-medium text-obsidian">
                    <span>Estimated Total</span>
                    <span>{formatCurrency(subtotal - discount + shippingFee)}</span>
                  </div>
                </div>

                <div className="grid gap-2.5">
                  <button
                    onClick={() => {
                      closeCart();
                      navigate('/checkout');
                    }}
                    className="btn-primary w-full"
                  >
                    Proceed to Checkout
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      closeCart();
                      navigate('/cart');
                    }}
                    className="btn-outline w-full"
                  >
                    View Full Bag
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
