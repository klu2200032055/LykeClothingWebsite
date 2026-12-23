import React from 'react';
import { useToast } from '../../contexts/ToastContext';
import { formatCurrency, formatDate } from '../../lib/utils';
import { updateOrderStatus } from '../../services/orderService';
import type { Order, OrderStatus } from '../../types';

const STATUSES: OrderStatus[] = ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

export function AdminOrders({ orders, onRefresh }: { orders: Order[]; onRefresh: () => void }) {
  const { showToast } = useToast();

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      await updateOrderStatus(orderId, status);
      showToast(`Order status updated to ${status.replace('_', ' ')}.`);
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update order status.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-serif text-2xl text-obsidian">Order Management ({orders.length})</h3>
        <p className="text-xs text-stone">Update fulfillment progress and review payment status.</p>
      </div>

      <div className="border border-sand bg-porcelain overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-sand bg-sand-pale/50 text-[10px] uppercase tracking-[0.18em] text-stone">
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Fulfillment</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-light">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="px-4 py-3.5">
                  <p className="font-medium text-obsidian">{o.orderNumber}</p>
                  <p className="text-[11px] text-stone">{formatDate(o.createdAt)}</p>
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-obsidian">{o.customerName}</p>
                  <p className="text-[11px] text-stone">{o.customerEmail}</p>
                </td>
                <td className="px-4 py-3.5 text-graphite">{o.items.length} piece(s)</td>
                <td className="px-4 py-3.5">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-stone">
                    {o.paymentStatus.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="px-4 py-3.5 font-medium text-obsidian">{formatCurrency(o.total)}</td>
                <td className="px-4 py-3.5">
                  <select
                    value={o.status}
                    onChange={(e) => handleStatusChange(o.id, e.target.value as OrderStatus)}
                    className="border border-sand bg-ivory px-2.5 py-1.5 text-[11px] text-obsidian focus:border-obsidian focus:outline-none"
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.replace('_', ' ').toUpperCase()}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
