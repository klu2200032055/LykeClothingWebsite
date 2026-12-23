import React, { useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  Package,
  Printer,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LykheLogo } from '../components/brand/LykheLogos';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { isStripeConfigured, paymentConfig } from '../lib/paymentConfig';
import { formatCurrency, formatDate } from '../lib/utils';
import { createOrder } from '../services/orderService';
import type { Order } from '../types';

type PaymentChoice = 'cod' | 'reserve' | 'stripe_card';

const SHIPPING_OPTIONS = [
  { id: 'standard' as const, label: 'Standard Courier (4–6 business days)', fee: 0, note: 'Complimentary over $500' },
  { id: 'express' as const, label: 'Express Air (2–3 business days)', fee: 25, note: 'Insured worldwide' },
  { id: 'atelier_courier' as const, label: 'Atelier White-Glove Courier', fee: 65, note: 'Signature garment bag delivery' },
];

export function CheckoutPage() {
  useDocumentTitle('Checkout');
  const { user, addresses } = useAuth();
  const {
    items,
    subtotal,
    discount,
    tax,
    coupon,
    couponError,
    applyCoupon,
    removeCoupon,
    clearCart,
  } = useCart();
  const { showToast } = useToast();

  const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];

  const [email, setEmail] = useState(user?.email || '');
  const [fullName, setFullName] = useState(defaultAddr?.fullName || user?.fullName || '');
  const [line1, setLine1] = useState(defaultAddr?.line1 || '');
  const [line2, setLine2] = useState(defaultAddr?.line2 || '');
  const [city, setCity] = useState(defaultAddr?.city || '');
  const [state, setState] = useState(defaultAddr?.state || '');
  const [postalCode, setPostalCode] = useState(defaultAddr?.postalCode || '');
  const [country, setCountry] = useState(defaultAddr?.country || 'United States');
  const [phone, setPhone] = useState(defaultAddr?.phone || user?.phone || '');
  const [shippingMethod, setShippingMethod] = useState<Order['shippingMethod']>('standard');
  const [paymentChoice, setPaymentChoice] = useState<PaymentChoice>('cod');
  const [couponInput, setCouponInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);

  const selectedShippingFee =
    shippingMethod === 'standard'
      ? subtotal - discount >= 500
        ? 0
        : 25
      : shippingMethod === 'express'
        ? 25
        : 65;

  const finalTotal = Math.max(0, subtotal - discount + selectedShippingFee + tax);

  const handleApplyCoupon = async () => {
    const ok = await applyCoupon(couponInput);
    if (ok) setCouponInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setSubmitting(true);
    try {
      const isImmediateOrder = paymentChoice === 'cod' || paymentChoice === 'reserve';
      const order = await createOrder({
        userId: user?.id,
        customerEmail: email.trim(),
        customerName: fullName.trim(),
        shippingAddress: {
          fullName: fullName.trim(),
          line1: line1.trim(),
          line2: line2.trim() || undefined,
          city: city.trim(),
          state: state.trim(),
          postalCode: postalCode.trim(),
          country: country.trim(),
          phone: phone.trim(),
        },
        shippingMethod,
        items,
        subtotal,
        discount,
        shippingFee: selectedShippingFee,
        tax,
        total: finalTotal,
        couponCode: coupon?.code,
        status: isImmediateOrder ? 'confirmed' : 'pending_payment',
        paymentStatus: isImmediateOrder ? 'awaiting_payment' : 'pending_configuration',
        paymentProvider:
          paymentChoice === 'cod'
            ? 'cash_on_delivery'
            : paymentChoice === 'reserve'
              ? 'atelier_reserve'
              : 'stripe',
      });

      setCompletedOrder(order);
      clearCart();
      showToast(
        paymentChoice === 'cod'
          ? `Order ${order.orderNumber} confirmed (Cash on Delivery).`
          : paymentChoice === 'reserve'
            ? `Order ${order.orderNumber} reserved for boutique invoice.`
            : `Order ${order.orderNumber} recorded (Stripe pending setup).`
      );
    } catch {
      showToast('Unable to record order. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (completedOrder) {
    return (
      <div className="container-editorial max-w-2xl py-16 lg:py-24">
        <div className="border border-sand bg-porcelain p-8 sm:p-12 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3 border-b border-sand pb-6">
            <LykheLogo variant="stacked" size="sm" />
            <CheckCircle2 className="mt-2 h-8 w-8 stroke-[1.4] text-obsidian" />
            <p className="eyebrow">Order Reference · {completedOrder.orderNumber}</p>
            <h1 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">
              {completedOrder.status === 'confirmed' ? 'Order Confirmed' : 'Order Recorded'}
            </h1>
            <p className="text-xs text-stone">{formatDate(completedOrder.createdAt)}</p>
          </div>

          <div className="grid gap-4 text-xs sm:grid-cols-2">
            <div>
              <p className="uppercase tracking-[0.18em] text-stone mb-1">Client</p>
              <p className="font-medium text-obsidian">{completedOrder.customerName}</p>
              <p className="text-stone">{completedOrder.customerEmail}</p>
              <p className="text-stone">{completedOrder.shippingAddress.phone}</p>
            </div>
            <div>
              <p className="uppercase tracking-[0.18em] text-stone mb-1">Delivery Address</p>
              <p className="text-obsidian">{completedOrder.shippingAddress.line1}</p>
              <p className="text-stone">
                {completedOrder.shippingAddress.city}, {completedOrder.shippingAddress.state}{' '}
                {completedOrder.shippingAddress.postalCode}
              </p>
              <p className="text-stone">{completedOrder.shippingAddress.country}</p>
            </div>
          </div>

          <div className="border border-sand-light bg-ivory p-4 text-xs leading-relaxed text-graphite">
            <p className="font-medium uppercase tracking-[0.16em] text-obsidian mb-1">
              Payment Method:{' '}
              {completedOrder.paymentProvider === 'cash_on_delivery'
                ? 'Cash on Delivery (Pay upon arrival)'
                : completedOrder.paymentProvider === 'atelier_reserve'
                  ? 'Atelier Reserve / Pay on Invoice'
                  : 'Stripe Card — Pending Configuration'}
            </p>
            <p>
              {completedOrder.paymentProvider === 'cash_on_delivery'
                ? 'No card was charged. Please settle the balance upon courier delivery.'
                : completedOrder.paymentProvider === 'atelier_reserve'
                  ? 'Your pieces are reserved. Our client advisor will share your invoice prior to dispatch.'
                  : 'No card has been charged and no fake payment was simulated. Set VITE_STRIPE_PUBLISHABLE_KEY to enable live Stripe test transactions.'}
            </p>
          </div>

          <ul className="divide-y divide-sand-light border-y border-sand text-xs">
            {completedOrder.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-serif text-base text-obsidian">{item.productName}</p>
                  <p className="text-stone">{item.colorName} · Size {item.size} · Qty {item.quantity}</p>
                </div>
                <span className="font-medium text-obsidian">{formatCurrency(item.unitPrice * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-stone">
              <span>Subtotal</span>
              <span className="text-obsidian">{formatCurrency(completedOrder.subtotal)}</span>
            </div>
            {completedOrder.discount > 0 && (
              <div className="flex justify-between text-espresso">
                <span>Privilege Discount</span>
                <span>−{formatCurrency(completedOrder.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-stone">
              <span>Shipping</span>
              <span className="text-obsidian">
                {completedOrder.shippingFee === 0 ? 'Complimentary' : formatCurrency(completedOrder.shippingFee)}
              </span>
            </div>
            <div className="flex justify-between text-stone">
              <span>Tax (8%)</span>
              <span className="text-obsidian">{formatCurrency(completedOrder.tax)}</span>
            </div>
            <div className="flex justify-between border-t border-sand pt-2.5 text-base font-medium text-obsidian">
              <span>Total Due</span>
              <span>{formatCurrency(completedOrder.total)}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-4 print:hidden">
            <button onClick={() => window.print()} className="btn-outline">
              <Printer className="h-3.5 w-3.5" /> Print Invoice
            </button>
            <Link to="/account?tab=orders" className="btn-primary">
              View Order History
            </Link>
            <Link to="/shop" className="btn-outline">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container-editorial py-28 text-center">
        <Package className="mx-auto mb-4 h-9 w-9 stroke-[1.3] text-stone-light" />
        <h1 className="font-serif text-4xl font-light text-obsidian">Your bag is empty.</h1>
        <Link to="/shop" className="btn-primary mt-7">
          Return to Collection
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory">
      <section className="border-b border-sand bg-sand-pale/60 py-12">
        <div className="container-editorial flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow mb-2">Secure Client Checkout</p>
            <h1 className="font-serif text-4xl font-light text-obsidian sm:text-5xl">Checkout</h1>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-stone">
            <Lock className="h-3.5 w-3.5" /> Encrypted Order Processing
          </span>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="container-editorial py-12 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* LEFT: Form Sections */}
          <div className="space-y-10 lg:col-span-7">
            <fieldset className="space-y-4">
              <legend className="mb-4 font-serif text-2xl text-obsidian">1. Client Information</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name *" className="input-boxed" />
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address *" className="input-boxed" />
                <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone Number *" className="input-boxed sm:col-span-2" />
              </div>
            </fieldset>

            <fieldset className="space-y-4 border-t border-sand pt-8">
              <legend className="mb-4 font-serif text-2xl text-obsidian">2. Delivery Address</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <input required value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="Street Address *" className="input-boxed sm:col-span-2" />
                <input value={line2} onChange={(e) => setLine2(e.target.value)} placeholder="Apartment, Suite, Unit (Optional)" className="input-boxed sm:col-span-2" />
                <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="City *" className="input-boxed" />
                <input required value={state} onChange={(e) => setState(e.target.value)} placeholder="State / Province *" className="input-boxed" />
                <input required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="Postal Code *" className="input-boxed" />
                <input required value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country *" className="input-boxed" />
              </div>
            </fieldset>

            <fieldset className="space-y-3 border-t border-sand pt-8">
              <legend className="mb-4 font-serif text-2xl text-obsidian">3. Shipping Method</legend>
              {SHIPPING_OPTIONS.map((opt) => {
                const fee = opt.id === 'standard' ? (subtotal - discount >= 500 ? 0 : 25) : opt.fee;
                const active = shippingMethod === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-center justify-between border p-4 transition-colors ${
                      active ? 'border-obsidian bg-porcelain' : 'border-sand hover:border-stone'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input type="radio" name="shippingMethod" checked={active} onChange={() => setShippingMethod(opt.id)} className="mt-1 accent-obsidian" />
                      <div>
                        <p className="text-sm font-medium text-obsidian">{opt.label}</p>
                        <p className="text-xs text-stone">{opt.note}</p>
                      </div>
                    </div>
                    <span className="text-sm text-obsidian">{fee === 0 ? 'Complimentary' : formatCurrency(fee)}</span>
                  </label>
                );
              })}
            </fieldset>

            {/* 4. Honest Multi-Option Payment Selector */}
            <fieldset className="space-y-3 border-t border-sand pt-8">
              <legend className="mb-4 font-serif text-2xl text-obsidian">4. Payment Method</legend>

              <label
                className={`flex cursor-pointer items-start gap-3 border p-4 transition-colors ${
                  paymentChoice === 'cod' ? 'border-obsidian bg-porcelain' : 'border-sand hover:border-stone'
                }`}
              >
                <input type="radio" name="payment" checked={paymentChoice === 'cod'} onChange={() => setPaymentChoice('cod')} className="mt-1 accent-obsidian" />
                <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-obsidian" />
                <div>
                  <p className="text-sm font-medium text-obsidian">Cash on Delivery (Available Now)</p>
                  <p className="text-xs text-stone">Pay directly upon insured courier arrival. Confirms your real order immediately.</p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 border p-4 transition-colors ${
                  paymentChoice === 'reserve' ? 'border-obsidian bg-porcelain' : 'border-sand hover:border-stone'
                }`}
              >
                <input type="radio" name="payment" checked={paymentChoice === 'reserve'} onChange={() => setPaymentChoice('reserve')} className="mt-1 accent-obsidian" />
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-obsidian" />
                <div>
                  <p className="text-sm font-medium text-obsidian">Reserve In-Store / Pay on Invoice (Available Now)</p>
                  <p className="text-xs text-stone">Hold selected garments and settle via official LYKHÉ boutique invoice.</p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 border p-4 transition-colors ${
                  paymentChoice === 'stripe_card' ? 'border-obsidian bg-porcelain' : 'border-sand hover:border-stone'
                }`}
              >
                <input type="radio" name="payment" checked={paymentChoice === 'stripe_card'} onChange={() => setPaymentChoice('stripe_card')} className="mt-1 accent-obsidian" />
                <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-obsidian" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-obsidian">
                    Credit / Debit Card — Stripe Test Mode
                  </p>
                  <p className="text-xs text-stone">
                    {isStripeConfigured ? 'Stripe publishable key detected.' : 'Requires VITE_STRIPE_PUBLISHABLE_KEY & backend PaymentIntent endpoint.'}
                  </p>
                </div>
              </label>

              {paymentChoice === 'stripe_card' && (
                <div className="border border-sand bg-sand-pale/70 p-4 text-xs leading-relaxed text-espresso flex gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{paymentConfig.description}</span>
                </div>
              )}
            </fieldset>
          </div>

          {/* RIGHT: Summary & Coupon */}
          <div className="lg:col-span-5">
            <div className="sticky top-28 border border-sand bg-porcelain p-7 space-y-5">
              <h2 className="font-serif text-2xl text-obsidian">Order Summary</h2>

              <ul className="max-h-72 divide-y divide-sand-light overflow-y-auto pr-1">
                {items.map((item) => (
                  <li key={item.variantId} className="flex gap-3.5 py-3.5">
                    <img src={item.imageUrl} alt={item.name} className="h-20 w-16 shrink-0 bg-sand-pale object-cover" />
                    <div className="flex flex-1 flex-col justify-between text-xs">
                      <div>
                        <p className="font-serif text-base text-obsidian">{item.name}</p>
                        <p className="text-stone">{item.colorName} · Size {item.size} · Qty {item.quantity}</p>
                      </div>
                      <p className="font-medium text-obsidian">{formatCurrency(item.unitPrice * item.quantity)}</p>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Inline Coupon */}
              <div className="border-t border-sand-light pt-4 space-y-2">
                {coupon ? (
                  <div className="flex items-center justify-between border border-sand bg-sand-pale px-3 py-2 text-xs">
                    <span className="uppercase tracking-[0.14em] text-obsidian">{coupon.code} applied</span>
                    <button type="button" onClick={removeCoupon} className="text-stone underline hover:text-obsidian">Remove</button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Privilege code (LYKHE10)"
                      className="input-boxed flex-1 py-2 text-xs"
                    />
                    <button type="button" onClick={handleApplyCoupon} className="btn-outline px-4 py-2">Apply</button>
                  </div>
                )}
                {couponError && <p className="text-[11px] text-amber-800">{couponError}</p>}
              </div>

              <div className="space-y-2.5 border-t border-sand pt-4 text-sm">
                <div className="flex justify-between text-stone">
                  <span>Subtotal</span>
                  <span className="text-obsidian">{formatCurrency(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-espresso">
                    <span>Discount ({coupon?.code})</span>
                    <span>−{formatCurrency(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-stone">
                  <span>Shipping</span>
                  <span className="text-obsidian">{selectedShippingFee === 0 ? 'Complimentary' : formatCurrency(selectedShippingFee)}</span>
                </div>
                <div className="flex justify-between text-stone">
                  <span>Estimated Tax</span>
                  <span className="text-obsidian">{formatCurrency(tax)}</span>
                </div>
                <div className="flex justify-between border-t border-sand pt-3.5 text-lg font-medium text-obsidian">
                  <span>Total Due</span>
                  <span>{formatCurrency(finalTotal)}</span>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full">
                {submitting
                  ? 'Processing...'
                  : paymentChoice === 'cod'
                    ? 'Place Order — Cash on Delivery'
                    : paymentChoice === 'reserve'
                      ? 'Confirm Reservation'
                      : 'Record Order (Stripe Pending Setup)'}
              </button>

              <div className="flex items-center justify-center gap-2 text-[10px] uppercase tracking-[0.16em] text-stone">
                <Truck className="h-3.5 w-3.5" />
                14-day complimentary returns on all orders
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
