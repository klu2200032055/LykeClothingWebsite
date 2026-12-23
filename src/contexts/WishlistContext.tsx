import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface WishlistContextValue {
  productIds: string[];
  toggleWishlist: (productId: string, productName?: string) => void;
  isWishlisted: (productId: string) => boolean;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);
const WISHLIST_STORAGE_KEY = 'lore_wishlist_v1';

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [productIds, setProductIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(productIds));
    } catch {
      // ignore
    }
  }, [productIds]);

  useEffect(() => {
    if (isSupabaseConfigured && supabase && user) {
      supabase
        .from('wishlists')
        .select('product_id')
        .eq('user_id', user.id)
        .then(({ data }) => {
          if (data) {
            setProductIds(data.map((row) => String(row.product_id)));
          }
        });
    }
  }, [user]);

  const toggleWishlist = useCallback(
    async (productId: string, productName?: string) => {
      const exists = productIds.includes(productId);
      const next = exists ? productIds.filter((id) => id !== productId) : [...productIds, productId];
      setProductIds(next);
      showToast(
        exists
          ? `${productName || 'Piece'} removed from saved edits.`
          : `${productName || 'Piece'} saved to your wishlist.`,
        exists ? 'info' : 'success'
      );

      if (isSupabaseConfigured && supabase && user) {
        if (exists) {
          await supabase.from('wishlists').delete().eq('user_id', user.id).eq('product_id', productId);
        } else {
          await supabase.from('wishlists').insert({ user_id: user.id, product_id: productId });
        }
      }
    },
    [productIds, user, showToast]
  );

  const isWishlisted = useCallback(
    (productId: string) => productIds.includes(productId),
    [productIds]
  );

  return (
    <WishlistContext.Provider value={{ productIds, toggleWishlist, isWishlisted }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
