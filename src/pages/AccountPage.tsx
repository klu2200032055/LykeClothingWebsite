import React, { useEffect, useState } from 'react';
import { Heart, LogOut, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/product/ProductCard';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useWishlist } from '../contexts/WishlistContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatCurrency, formatDate } from '../lib/utils';
import { fetchProducts } from '../services/catalogService';
import { fetchOrdersForUser } from '../services/orderService';
import type { Order, Product } from '../types';

type Tab = 'profile' | 'orders' | 'addresses' | 'wishlist';

export function AccountPage() {
  useDocumentTitle('Client Account');
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as Tab) || 'orders';
  const [tab, setTab] = useState<Tab>(initialTab);

  const { user, signOut, updateProfile, addresses, saveAddress, deleteAddress, isConfigured } = useAuth();
  const { productIds } = useWishlist();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    fullName: '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'United States',
    phone: '',
    isDefault: false,
  });

  useEffect(() => {
    const t = searchParams.get('tab') as Tab | null;
    if (t) setTab(t);
  }, [searchParams]);

  useEffect(() => {
    fetchOrdersForUser(user?.id, user?.email).then(setOrders);
    fetchProducts().then(setProducts);
  }, [user]);

  const savedProducts = products.filter((p) => productIds.includes(p.id));

  const switchTab = (next: Tab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateProfile({ fullName, phone });
    showToast(res.error || 'Profile updated.', res.error ? 'error' : 'success');
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAddress(newAddr);
    showToast('Address saved.');
    setShowAddrForm(false);
    setNewAddr({
      label: 'Home',
      fullName: '',
      line1: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'United States',
      phone: '',
      isDefault: false,
    });
  };

  return (
    <div className="min-h-screen bg-ivory">
      <section className="border-b border-sand bg-sand-pale/60 py-14">
        <div className="container-editorial flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">Client Services</p>
            <h1 className="font-serif text-5xl font-light text-obsidian">
              {user ? `Welcome, ${user.fullName || user.email}` : 'Your Account'}
            </h1>
            {!user && !isConfigured && (
              <p className="mt-2 text-xs text-stone">
                Viewing local client storage (Orders &amp; Wishlist). Connect Supabase Auth to sign in across devices.
              </p>
            )}
          </div>
          {user ? (
            <button onClick={signOut} className="btn-outline">
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          ) : (
            <Link to="/auth" className="btn-primary">
              Sign In / Register
            </Link>
          )}
        </div>
      </section>

      <div className="container-editorial py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Sidebar Navigation */}
          <aside className="lg:col-span-3">
            <nav className="flex flex-row gap-2 overflow-x-auto border-b border-sand pb-4 lg:flex-col lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
              {[
                { id: 'orders' as Tab, label: 'Order History', icon: Package },
                { id: 'wishlist' as Tab, label: `Wishlist (${productIds.length})`, icon: Heart },
                { id: 'addresses' as Tab, label: 'Saved Addresses', icon: MapPin },
                { id: 'profile' as Tab, label: 'Profile Settings', icon: User },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => switchTab(item.id)}
                    className={`flex items-center gap-3 whitespace-nowrap px-3.5 py-2.5 text-left text-xs uppercase tracking-[0.16em] transition-colors ${
                      active ? 'bg-obsidian text-ivory' : 'text-stone hover:bg-sand-light hover:text-obsidian'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Content */}
          <div className="lg:col-span-9">
            {tab === 'orders' && (
              <div className="space-y-5">
                <h2 className="font-serif text-3xl text-obsidian">Order History</h2>
                {orders.length === 0 ? (
                  <div className="border border-sand bg-porcelain p-12 text-center">
                    <p className="font-serif text-2xl text-obsidian">No orders recorded yet.</p>
                    <Link to="/shop" className="btn-primary mt-5">
                      Explore Collection
                    </Link>
                  </div>
                ) : (
                  orders.map((order) => (
                    <div key={order.id} className="border border-sand bg-porcelain p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-light pb-3">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-[0.18em] text-obsidian">
                            {order.orderNumber}
                          </p>
                          <p className="text-xs text-stone">{formatDate(order.createdAt)}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="bg-sand-light px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-espresso">
                            {order.status.replace('_', ' ')}
                          </span>
                          <span className="text-sm font-medium text-obsidian">
                            {formatCurrency(order.total)}
                          </span>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {order.items.map((item) => (
                          <div key={item.id} className="flex gap-3 text-xs">
                            <img src={item.imageUrl} alt={item.productName} className="h-16 w-12 object-cover bg-sand-pale" />
                            <div>
                              <p className="font-serif text-base text-obsidian">{item.productName}</p>
                              <p className="text-stone">
                                {item.colorName} · Size {item.size} · Qty {item.quantity}
                              </p>
                              <p className="text-obsidian">{formatCurrency(item.unitPrice)}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'wishlist' && (
              <div className="space-y-6">
                <h2 className="font-serif text-3xl text-obsidian">Saved Pieces</h2>
                {savedProducts.length === 0 ? (
                  <div className="border border-sand bg-porcelain p-12 text-center">
                    <p className="font-serif text-2xl text-obsidian">Your wishlist is empty.</p>
                    <p className="mt-2 text-xs text-stone">Tap the heart icon on any piece to curate your personal edit.</p>
                    <Link to="/shop" className="btn-primary mt-5">
                      Browse Archive
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">
                    {savedProducts.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'addresses' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-3xl text-obsidian">Saved Addresses</h2>
                  <button onClick={() => setShowAddrForm((v) => !v)} className="btn-outline">
                    <Plus className="h-3.5 w-3.5" /> Add Address
                  </button>
                </div>

                {showAddrForm && (
                  <form onSubmit={handleAddAddress} className="grid gap-4 border border-sand bg-porcelain p-6 sm:grid-cols-2">
                    <input
                      required
                      placeholder="Label (Home, Atelier, Office)"
                      value={newAddr.label}
                      onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                      className="input-boxed"
                    />
                    <input
                      required
                      placeholder="Recipient Full Name"
                      value={newAddr.fullName}
                      onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                      className="input-boxed"
                    />
                    <input
                      required
                      placeholder="Street Address"
                      value={newAddr.line1}
                      onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                      className="input-boxed sm:col-span-2"
                    />
                    <input
                      required
                      placeholder="City"
                      value={newAddr.city}
                      onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      className="input-boxed"
                    />
                    <input
                      required
                      placeholder="State / Region"
                      value={newAddr.state}
                      onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                      className="input-boxed"
                    />
                    <input
                      required
                      placeholder="Postal Code"
                      value={newAddr.postalCode}
                      onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })}
                      className="input-boxed"
                    />
                    <input
                      required
                      placeholder="Country"
                      value={newAddr.country}
                      onChange={(e) => setNewAddr({ ...newAddr, country: e.target.value })}
                      className="input-boxed"
                    />
                    <button type="submit" className="btn-primary sm:col-span-2">
                      Save Address
                    </button>
                  </form>
                )}

                {addresses.length === 0 ? (
                  <p className="border border-sand bg-porcelain p-8 text-sm text-stone">
                    No saved delivery addresses yet.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {addresses.map((addr) => (
                      <div key={addr.id} className="border border-sand bg-porcelain p-5 space-y-1.5 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-espresso">
                            {addr.label}
                          </span>
                          <button
                            onClick={() => deleteAddress(addr.id)}
                            className="text-stone hover:text-obsidian"
                            aria-label="Delete address"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="font-medium text-obsidian">{addr.fullName}</p>
                        <p className="text-stone">{addr.line1}</p>
                        <p className="text-stone">
                          {addr.city}, {addr.state} {addr.postalCode}
                        </p>
                        <p className="text-stone">{addr.country}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="max-w-lg space-y-5 border border-sand bg-porcelain p-7">
                <h2 className="font-serif text-3xl text-obsidian">Profile Settings</h2>
                <div>
                  <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-stone">
                    Email
                  </label>
                  <input disabled value={user?.email || 'Not signed in'} className="input-boxed bg-sand-pale text-stone" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-stone">
                    Full Name
                  </label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                    className="input-boxed"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-stone">
                    Phone
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 ..."
                    className="input-boxed"
                  />
                </div>
                <button type="submit" disabled={!user} className="btn-primary">
                  Save Changes
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
