import React, { useState } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../contexts/CartContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatCurrency } from '../lib/utils';

export function CartPage() {
  useDocumentTitle('Shopping Bag');
  const navigate = useNavigate();
  const {
    items,
    removeItem,
    updateQuantity,
    subtotal,
    discount,
    shippingFee,
    tax,
    total,
    coupon,
    couponError,
    applyCoupon,
    removeCoupon,
  } = useCart();

  const [code, setCode] = useState('');
  const [applying, setApplying] = useState(false);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    const ok = await applyCoupon(code);
    if (ok) setCode('');
    setApplying(false);
  };

  if (items.length === 0) {
    return (
      <div className="container-editorial flex min-h-[65vh] flex-col items-center justify-center py-20 text-center">
        <ShoppingBag className="mb-5 h-10 w-10 stroke-[1.2] text-stone-light" />
        <p className="eyebrow mb-2">Shopping Bag</p>
        <h1 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
          Your bag is currently empty.
        </h1>
        <p className="mt-4 max-w-md text-sm text-stone">
          Explore the Autumn/Winter collection to discover timeless tailoring, heavyweight cashmere, and sculpted leather objects.
        </p>
        <Link to="/shop" className="btn-primary mt-8">
          Continue Shopping <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory">
      <section className="border-b border-sand bg-sand-pale/60 py-14">
        <div className="container-editorial">
          <p className="eyebrow mb-2">Review Your Selection</p>
          <h1 className="font-serif text-5xl font-light text-obsidian">Shopping Bag</h1>
        </div>
      </section>

      <div className="container-editorial py-12 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Items List */}
          <div className="lg:col-span-8">
            <div className="hidden grid-cols-12 border-b border-sand pb-3 text-[10px] font-medium uppercase tracking-[0.2em] text-stone sm:grid">
              <span className="col-span-6">Piece</span>
              <span className="col-span-3 text-center">Quantity</span>
              <span className="col-span-3 text-right">Subtotal</span>
            </div>

            <ul className="divide-y divide-sand">
              {items.map((item) => (
                <li key={item.variantId} className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-12 sm:items-center">
                  <div className="flex gap-5 sm:col-span-6">
                    <Link
                      to={`/product/${item.slug}`}
                      className="h-32 w-24 shrink-0 overflow-hidden bg-sand-pale"
                    >
                      <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                    </Link>
                    <div className="flex flex-col justify-between py-0.5">
                      <div>
                        <Link
                          to={`/product/${item.slug}`}
                          className="font-serif text-2xl text-obsidian hover:text-stone"
                        >
                          {item.name}
                        </Link>
                        <div className="mt-1.5 flex items-center gap-2 text-xs text-stone">
                          <span
                            className="h-3 w-3 rounded-full border border-obsidian/20"
                            style={{ backgroundColor: item.colorHex }}
                          />
                          <span>
                            {item.colorName} · Size {item.size}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-stone">{formatCurrency(item.unitPrice)} each</p>
                      </div>
                      <button
                        onClick={() => removeItem(item.variantId)}
                        className="mt-3 inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-stone hover:text-obsidian self-start"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:col-span-3 sm:justify-center">
                    <span className="text-xs uppercase tracking-[0.14em] text-stone sm:hidden">Qty</span>
                    <div className="flex items-center border border-sand bg-porcelain">
                      <button
                        onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                        className="px-3 py-2 text-obsidian hover:bg-sand-light"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[32px] text-center text-xs">{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                        className="px-3 py-2 text-obsidian hover:bg-sand-light"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:col-span-3 sm:justify-end">
                    <span className="text-xs uppercase tracking-[0.14em] text-stone sm:hidden">Subtotal</span>
                    <span className="text-base text-obsidian">
                      {formatCurrency(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <Link to="/shop" className="btn-ghost pl-0">
                ← Continue Shopping
              </Link>
            </div>
          </div>

          {/* Summary */}
          <div className="lg:col-span-4">
            <div className="sticky top-28 border border-sand bg-porcelain p-7 space-y-6">
              <h2 className="font-serif text-2xl text-obsidian">Order Summary</h2>

              {/* Coupon */}
              <div className="space-y-2 border-b border-sand-light pb-5">
                <label className="text-[10px] font-medium uppercase tracking-[0.2em] text-stone">
                  Privilege Code
                </label>
                {coupon ? (
                  <div className="space-y-1 border border-sand bg-sand-pale px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium uppercase tracking-[0.12em] text-obsidian">
                          {coupon.code} {subtotal >= coupon.minOrderAmount ? 'applied' : 'saved'}
                        </p>
                        <p className="text-[11px] text-stone">{coupon.description}</p>
                      </div>
                      <button onClick={removeCoupon} className="text-stone underline hover:text-obsidian">
                        Remove
                      </button>
                    </div>
                    {subtotal < coupon.minOrderAmount && (
                      <p className="text-[11px] text-amber-900">
                        Add {formatCurrency(coupon.minOrderAmount - subtotal)} more to reactivate {coupon.code}.
                      </p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleApply} className="flex gap-2">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="LYKHE10 or ATELIER150"
                      className="input-boxed flex-1 py-2.5 text-xs"
                    />
                    <button type="submit" disabled={applying} className="btn-outline px-4 py-2.5">
                      Apply
                    </button>
                  </form>
                )}
                {couponError && <p className="text-xs text-amber-800">{couponError}</p>}
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-stone">
                  <span>Subtotal</span>
                  <span className="text-obsidian">{formatCurrency(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-espresso">
                    <span>Privilege Discount</span>
                    <span>−{formatCurrency(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-stone">
                  <span>Shipping</span>
                  <span className="text-obsidian">
                    {shippingFee === 0 ? 'Complimentary' : formatCurrency(shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between text-stone">
                  <span>Estimated Tax (8%)</span>
                  <span className="text-obsidian">{formatCurrency(tax)}</span>
                </div>
                <div className="flex justify-between border-t border-sand pt-4 text-lg font-medium text-obsidian">
                  <span>Total</span>
                  <span>{formatCurrency(total)}</span>
                </div>
              </div>

              <button onClick={() => navigate('/checkout')} className="btn-primary w-full">
                Proceed to Checkout
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <p className="text-center text-[10px] uppercase tracking-[0.16em] text-stone">
                Duties &amp; final shipping confirmed at checkout
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
