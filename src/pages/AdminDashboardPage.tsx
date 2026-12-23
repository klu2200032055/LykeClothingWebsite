import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BarChart3, Boxes, Layers, Package, ShieldCheck, ShoppingBag, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Admin3DAssets } from '../components/admin/Admin3DAssets';
import { AdminCustomers } from '../components/admin/AdminCustomers';
import { AdminInventory } from '../components/admin/AdminInventory';
import { AdminOrders } from '../components/admin/AdminOrders';
import { AdminOverview } from '../components/admin/AdminOverview';
import { AdminProducts } from '../components/admin/AdminProducts';
import { LykheLogo } from '../components/brand/LykheLogos';
import { useAuth } from '../contexts/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { computeAdminMetrics, fetchAllOrders } from '../services/adminService';
import { fetchProducts } from '../services/catalogService';
import type { AdminMetrics, Order, Product } from '../types';

type AdminTab = 'overview' | 'products' | 'assets3d' | 'inventory' | 'orders' | 'customers';

export function AdminDashboardPage() {
  useDocumentTitle('Admin Console');
  const { user, isConfigured, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);

  const loadData = useCallback(async () => {
    const [p, o] = await Promise.all([fetchProducts(), fetchAllOrders()]);
    setProducts(p);
    setOrders(o);
    setMetrics(await computeAdminMetrics(p, o));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Enforce strict admin authorization whenever live Supabase is connected
  if (isConfigured && !authLoading && (!user || user.role !== 'admin')) {
    return (
      <div className="container-editorial flex min-h-[70vh] flex-col items-center justify-center py-20 text-center">
        <ShieldCheck className="mb-4 h-10 w-10 stroke-[1.3] text-obsidian" />
        <p className="eyebrow mb-2">Restricted Area</p>
        <h1 className="font-serif text-4xl font-light text-obsidian">Admin Authorization Required</h1>
        <p className="mt-3 max-w-md text-sm text-stone">
          Please sign in with an account granted <code className="bg-sand-light px-1">role = 'admin'</code> in your Supabase <code className="bg-sand-light px-1">profiles</code> table.
        </p>
        <Link to="/auth" className="btn-primary mt-7">
          Sign In
        </Link>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'assets3d', label: '3D Assets', icon: Layers },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'customers', label: 'Customers', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-ivory">
      <div className="border-b border-sand bg-obsidian text-ivory">
        <div className="container-editorial flex flex-wrap items-center justify-between gap-4 py-8">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <LykheLogo variant="mark" size="sm" className="text-sand" />
              <p className="text-[10px] uppercase tracking-[0.26em] text-sand">LYKHÉ Operations</p>
            </div>
            <h1 className="font-serif text-4xl font-light">Admin Dashboard</h1>
          </div>
          <Link to="/" className="border border-ivory/40 px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-ivory hover:bg-ivory hover:text-obsidian transition-colors">
            View Storefront
          </Link>
        </div>
      </div>

      {!isConfigured && (
        <div className="border-b border-sand bg-sand-pale px-5 py-3 text-xs text-espresso">
          <div className="container-editorial flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Preview Console Mode:</strong> Supabase credentials are not configured yet, so changes persist locally in your browser. Once <code className="bg-ivory px-1">VITE_SUPABASE_URL</code> and <code className="bg-ivory px-1">VITE_SUPABASE_ANON_KEY</code> are set, this route is strictly protected by Supabase Auth + Row Level Security (<code className="bg-ivory px-1">role = 'admin'</code>).
            </span>
          </div>
        </div>
      )}

      <div className="container-editorial py-10">
        {/* Horizontal Tabs */}
        <div className="mb-8 flex gap-2 overflow-x-auto border-b border-sand pb-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
                  active ? 'bg-obsidian text-ivory' : 'text-stone hover:bg-sand-light hover:text-obsidian'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'overview' && metrics && <AdminOverview metrics={metrics} orders={orders} />}
        {tab === 'products' && (
          <AdminProducts
            products={products}
            onChange={async (next) => {
              setProducts(next);
              setMetrics(await computeAdminMetrics(next, orders));
            }}
          />
        )}
        {tab === 'assets3d' && <Admin3DAssets products={products} onProductsChanged={loadData} />}
        {tab === 'inventory' && (
          <AdminInventory
            products={products}
            onChange={async (next) => {
              setProducts(next);
              setMetrics(await computeAdminMetrics(next, orders));
            }}
          />
        )}
        {tab === 'orders' && <AdminOrders orders={orders} onRefresh={loadData} />}
        {tab === 'customers' && <AdminCustomers orders={orders} />}
      </div>
    </div>
  );
}
