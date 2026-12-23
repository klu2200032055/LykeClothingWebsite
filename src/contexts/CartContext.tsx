import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { validateCoupon } from '../services/catalogService';
import type { CartItem, Coupon, Product, ProductVariant } from '../types';
import { useToast } from './ToastContext';

interface CartContextValue {
  items: CartItem[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (product: Product, variant: ProductVariant, quantity?: number) => void;
  removeItem: (variantId: string) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  clearCart: () => void;
  coupon: Coupon | null;
  couponError: string | null;
  applyCoupon: (code: string) => Promise<boolean>;
  removeCoupon: () => void;
  itemCount: number;
  subtotal: number;
  discount: number;
  shippingFee: number;
  tax: number;
  total: number;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);
const CART_STORAGE_KEY = 'lore_cart_v1';
const COUPON_STORAGE_KEY = 'lore_coupon_v1';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [coupon, setCoupon] = useState<Coupon | null>(() => {
    try {
      const raw = localStorage.getItem(COUPON_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Coupon) : null;
    } catch {
      return null;
    }
  });
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  useEffect(() => {
    try {
      if (coupon) {
        localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(coupon));
      } else {
        localStorage.removeItem(COUPON_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [coupon]);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [items]
  );

  const discount = useMemo(() => {
    if (!coupon || subtotal < coupon.minOrderAmount) return 0;
    if (coupon.discountType === 'percentage') {
      return Math.round((subtotal * coupon.discountValue) / 100 * 100) / 100;
    }
    return Math.min(coupon.discountValue, subtotal);
  }, [coupon, subtotal]);

  const shippingFee = useMemo(() => {
    if (items.length === 0) return 0;
    return subtotal - discount >= 500 ? 0 : 25;
  }, [items.length, subtotal, discount]);

  const tax = useMemo(() => {
    const taxable = Math.max(0, subtotal - discount);
    return Math.round(taxable * 0.08 * 100) / 100;
  }, [subtotal, discount]);

  const total = useMemo(
    () => Math.max(0, subtotal - discount + shippingFee + tax),
    [subtotal, discount, shippingFee, tax]
  );

  const itemCount = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);

  const addItem = useCallback(
    (product: Product, variant: ProductVariant, quantity = 1) => {
      if (variant.stock <= 0) {
        showToast('This size is currently out of stock.', 'error');
        return;
      }
      setItems((prev) => {
        const existing = prev.find((i) => i.variantId === variant.id);
        if (existing) {
          const nextQty = Math.min(existing.quantity + quantity, variant.stock);
          return prev.map((i) => (i.variantId === variant.id ? { ...i, quantity: nextQty } : i));
        }
        const matchedImg =
          product.images.find((img) => img.colorName === variant.colorName) ?? product.images[0];
        return [
          ...prev,
          {
            id: variant.id,
            productId: product.id,
            variantId: variant.id,
            slug: product.slug,
            name: product.name,
            imageUrl: matchedImg?.url || '/images/campaign-atelier.jpg',
            size: variant.size,
            colorName: variant.colorName,
            colorHex: variant.colorHex,
            unitPrice: product.price + variant.priceAdjustment,
            quantity: Math.min(quantity, variant.stock),
            maxStock: variant.stock,
          },
        ];
      });
      showToast(`${product.name} (${variant.size}) added to your bag.`);
      setIsOpen(true);
    },
    [showToast]
  );

  const removeItem = useCallback(
    (variantId: string) => {
      setItems((prev) => prev.filter((i) => i.variantId !== variantId));
      showToast('Item removed from your bag.', 'info');
    },
    [showToast]
  );

  const updateQuantity = useCallback((variantId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.variantId !== variantId));
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.variantId === variantId ? { ...i, quantity: Math.min(quantity, i.maxStock || 10) } : i
      )
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setCoupon(null);
    setCouponError(null);
  }, []);

  const applyCoupon = useCallback(
    async (code: string) => {
      setCouponError(null);
      const result = await validateCoupon(code, subtotal);
      if (!result.coupon) {
        setCouponError(result.error || 'Invalid coupon code.');
        return false;
      }
      setCoupon(result.coupon);
      showToast(`Privilege code ${result.coupon.code} applied.`);
      return true;
    },
    [subtotal, showToast]
  );

  const removeCoupon = useCallback(() => {
    setCoupon(null);
    setCouponError(null);
  }, []);

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        openCart: () => setIsOpen(true),
        closeCart: () => setIsOpen(false),
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        coupon,
        couponError,
        applyCoupon,
        removeCoupon,
        itemCount,
        subtotal,
        discount,
        shippingFee,
        tax,
        total,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
