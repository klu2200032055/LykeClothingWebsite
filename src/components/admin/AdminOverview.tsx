import React from 'react';
import { AlertTriangle, DollarSign, Package, ShoppingBag, Users } from 'lucide-react';
import { formatCurrency, formatDate } from '../../lib/utils';
import type { AdminMetrics, Order } from '../../types';

interface AdminOverviewProps {
  metrics: AdminMetrics;
  orders: Order[];
}

export function AdminOverview({ metrics, orders }: AdminOverviewProps) {
  const maxRevenue = Math.max(...metrics.monthlyRevenue.map((m) => m.revenue), 1);

  const kpis = [
    { label: 'Total Revenue', value: formatCurrency(metrics.totalRevenue), icon: DollarSign, sub: 'Excluding cancelled' },
    { label: 'Total Orders', value: String(metrics.totalOrders), icon: ShoppingBag, sub: `Avg ${formatCurrency(metrics.averageOrderValue)}` },
    { label: 'Active Products', value: String(metrics.totalProducts), icon: Package, sub: 'Across 6 categories' },
    { label: 'Low Stock Alerts', value: String(metrics.lowStockCount), icon: AlertTriangle, sub: 'Variants ≤ 5 units' },
    { label: 'Clients', value: String(metrics.totalCustomers), icon: Users, sub: 'Unique buyers' },
  ];

  return (
    <div className="space-y-8">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="border border-sand bg-porcelain p-5 space-y-2">
              <div className="flex items-center justify-between text-stone">
                <span className="text-[10px] font-medium uppercase tracking-[0.18em]">{kpi.label}</span>
                <Icon className="h-3.5 w-3.5" />
              </div>
              <p className="font-serif text-3xl text-obsidian">{kpi.value}</p>
              <p className="text-[11px] text-stone">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Revenue Overview Chart */}
      <div className="border border-sand bg-porcelain p-6 sm:p-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Performance</p>
            <h3 className="font-serif text-2xl text-obsidian">Monthly Revenue Overview</h3>
          </div>
          <span className="text-xs text-stone">Last 6 months (USD)</span>
        </div>

        <div className="flex h-60 items-end justify-between gap-3 sm:gap-6 border-b border-sand pb-3">
          {metrics.monthlyRevenue.map((item) => {
            const pct = Math.max(8, Math.round((item.revenue / maxRevenue) * 100));
            return (
              <div key={item.month} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                <span className="text-[10px] text-stone hidden sm:block">
                  ${Math.round(item.revenue / 1000)}k
                </span>
                <div
                  className="w-full max-w-[56px] bg-obsidian transition-all duration-700 hover:bg-espresso"
                  style={{ height: `${pct}%` }}
                  title={`${item.month}: ${formatCurrency(item.revenue)} (${item.orders} orders)`}
                />
                <span className="text-[10px] uppercase tracking-[0.16em] text-stone">{item.month}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Orders */}
      <div className="border border-sand bg-porcelain p-6">
        <h3 className="mb-4 font-serif text-2xl text-obsidian">Recent Orders</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sand text-[10px] uppercase tracking-[0.18em] text-stone">
                <th className="pb-3 pr-4">Order</th>
                <th className="pb-3 pr-4">Client</th>
                <th className="pb-3 pr-4">Date</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-light">
              {orders.slice(0, 6).map((o) => (
                <tr key={o.id}>
                  <td className="py-3.5 pr-4 font-medium text-obsidian">{o.orderNumber}</td>
                  <td className="py-3.5 pr-4 text-graphite">{o.customerName}</td>
                  <td className="py-3.5 pr-4 text-stone">{formatDate(o.createdAt)}</td>
                  <td className="py-3.5 pr-4">
                    <span className="bg-sand-light px-2 py-1 text-[10px] uppercase tracking-[0.14em] text-espresso">
                      {o.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3.5 text-right font-medium text-obsidian">{formatCurrency(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
