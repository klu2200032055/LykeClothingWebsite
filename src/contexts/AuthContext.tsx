import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Address, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isConfigured: boolean;
  addresses: Address[];
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error?: string; message?: string }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error?: string; message?: string }>;
  updatePassword: (newPassword: string) => Promise<{ error?: string; message?: string }>;
  updateProfile: (updates: { fullName: string; phone?: string }) => Promise<{ error?: string }>;
  saveAddress: (address: Omit<Address, 'id'> & { id?: string }) => Promise<void>;
  deleteAddress: (addressId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const LOCAL_ADDRESSES_KEY = 'lore_addresses_v1';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [addresses, setAddresses] = useState<Address[]>([]);

  const loadAddresses = useCallback(async (userId: string) => {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', userId)
        .order('is_default', { ascending: false });
      if (data) {
        setAddresses(
          data.map((a) => ({
            id: a.id,
            userId: a.user_id,
            label: a.label,
            fullName: a.full_name,
            line1: a.line1,
            line2: a.line2 ?? undefined,
            city: a.city,
            state: a.state,
            postalCode: a.postal_code,
            country: a.country,
            phone: a.phone,
            isDefault: a.is_default,
          }))
        );
        return;
      }
    }
    try {
      const raw = localStorage.getItem(LOCAL_ADDRESSES_KEY);
      if (raw) setAddresses(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  const hydrateUser = useCallback(
    async (userId: string, email: string, fallbackName = '') => {
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        const profile: UserProfile = {
          id: userId,
          email: data?.email ?? email,
          fullName: data?.full_name ?? fallbackName,
          phone: data?.phone ?? undefined,
          role: data?.role === 'admin' ? 'admin' : 'customer',
          avatarUrl: data?.avatar_url ?? undefined,
          createdAt: data?.created_at ?? new Date().toISOString(),
        };
        setUser(profile);
        await loadAddresses(userId);
      }
    },
    [loadAddresses]
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      try {
        const raw = localStorage.getItem(LOCAL_ADDRESSES_KEY);
        if (raw) setAddresses(JSON.parse(raw));
      } catch {
        // ignore
      }
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        hydrateUser(
          data.session.user.id,
          data.session.user.email ?? '',
          String(data.session.user.user_metadata?.full_name ?? '')
        ).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        hydrateUser(
          session.user.id,
          session.user.email ?? '',
          String(session.user.user_metadata?.full_name ?? '')
        );
      } else {
        setUser(null);
        setAddresses([]);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [hydrateUser]);

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        error:
          'Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file to enable live sign-in.',
      };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return {};
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        error:
          'Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file to register accounts.',
      };
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) return { error: error.message };
    return { message: 'Account created. Please check your email inbox to confirm your address.' };
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  const requestPasswordReset = async (email: string) => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Supabase authentication is required for password reset emails.' };
    }
    const redirectTo = `${window.location.origin}/auth?mode=reset`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) return { error: error.message };
    return { message: 'Password reset link sent. Please check your email.' };
  };

  const updatePassword = async (newPassword: string) => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Supabase authentication is not configured.' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    return { message: 'Your password has been updated.' };
  };

  const updateProfile = async (updates: { fullName: string; phone?: string }) => {
    if (!user) return { error: 'Not authenticated.' };
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: updates.fullName, phone: updates.phone ?? null })
        .eq('id', user.id);
      if (error) return { error: error.message };
    }
    setUser({ ...user, ...updates });
    return {};
  };

  const saveAddress = async (address: Omit<Address, 'id'> & { id?: string }) => {
    if (isSupabaseConfigured && supabase && user) {
      const payload = {
        user_id: user.id,
        label: address.label,
        full_name: address.fullName,
        line1: address.line1,
        line2: address.line2 ?? null,
        city: address.city,
        state: address.state,
        postal_code: address.postalCode,
        country: address.country,
        phone: address.phone,
        is_default: address.isDefault,
      };
      if (address.id) {
        await supabase.from('addresses').update(payload).eq('id', address.id);
      } else {
        await supabase.from('addresses').insert(payload);
      }
      await loadAddresses(user.id);
      return;
    }

    const next: Address[] = address.id
      ? addresses.map((a) => (a.id === address.id ? { ...address, id: a.id } : a))
      : [...addresses, { ...address, id: `addr-${Date.now()}` }];
    setAddresses(next);
    try {
      localStorage.setItem(LOCAL_ADDRESSES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const deleteAddress = async (addressId: string) => {
    if (isSupabaseConfigured && supabase && user) {
      await supabase.from('addresses').delete().eq('id', addressId);
      await loadAddresses(user.id);
      return;
    }
    const next = addresses.filter((a) => a.id !== addressId);
    setAddresses(next);
    try {
      localStorage.setItem(LOCAL_ADDRESSES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isConfigured: isSupabaseConfigured,
        addresses,
        signIn,
        signUp,
        signOut,
        requestPasswordReset,
        updatePassword,
        updateProfile,
        saveAddress,
        deleteAddress,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
