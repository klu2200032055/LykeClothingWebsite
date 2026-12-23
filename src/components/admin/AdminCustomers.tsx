import React, { useMemo } from 'react';
import { formatCurrency, formatDate } from '../../lib/utils';
import type { Order } from '../../types';

export function AdminCustomers({ orders }: { orders: Order[] }) {
  const customers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; email: string; orderCount: number; totalSpent: number; lastOrder: string }
    >();
    for (const o of orders) {
      const key = o.customerEmail.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.orderCount += 1;
        existing.totalSpent += o.total;
        if (o.createdAt > existing.lastOrder) existing.lastOrder = o.createdAt;
      } else {
        map.set(key, {
          name: o.customerName,
          email: o.customerEmail,
          orderCount: 1,
          totalSpent: o.total,
          lastOrder: o.createdAt,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders]);

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-serif text-2xl text-obsidian">Client Directory ({customers.length})</h3>
        <p className="text-xs text-stone">Lifetime value and order cadence summary derived from recorded orders.</p>
      </div>

      <div className="border border-sand bg-porcelain overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-sand bg-sand-pale/50 text-[10px] uppercase tracking-[0.18em] text-stone">
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">Last Activity</th>
              <th className="px-4 py-3 text-right">Lifetime Spend</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-light">
            {customers.map((c) => (
              <tr key={c.email}>
                <td className="px-4 py-3.5 font-medium text-obsidian">{c.name}</td>
                <td className="px-4 py-3.5 text-stone">{c.email}</td>
                <td className="px-4 py-3.5 text-graphite">{c.orderCount}</td>
                <td className="px-4 py-3.5 text-stone">{formatDate(c.lastOrder)}</td>
                <td className="px-4 py-3.5 text-right font-medium text-obsidian">{formatCurrency(c.totalSpent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
