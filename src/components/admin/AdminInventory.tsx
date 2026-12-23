import React from 'react';
import { useToast } from '../../contexts/ToastContext';
import { updateVariantStock } from '../../services/adminService';
import type { Product } from '../../types';

export function AdminInventory({
  products,
  onChange,
}: {
  products: Product[];
  onChange: (next: Product[]) => void;
}) {
  const { showToast } = useToast();

  const handleUpdate = async (productId: string, variantId: string, stock: number) => {
    const next = await updateVariantStock(productId, variantId, stock);
    onChange(next);
    showToast('Inventory updated.');
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-serif text-2xl text-obsidian">Inventory Control</h3>
        <p className="text-xs text-stone">Adjust real-time stock quantities by SKU and size variant.</p>
      </div>

      <div className="space-y-4">
        {products.map((product) => (
          <div key={product.id} className="border border-sand bg-porcelain p-5">
            <div className="mb-3 flex items-center gap-3 border-b border-sand-light pb-3">
              <img src={product.images[0]?.url} alt="" className="h-12 w-9 object-cover bg-sand-pale" />
              <div>
                <h4 className="font-serif text-xl text-obsidian">{product.name}</h4>
                <p className="text-[11px] text-stone">{product.categoryName} · {product.variants.length} SKUs</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
              {product.variants.map((v) => (
                <div
                  key={v.id}
                  className={`border p-2.5 text-xs ${
                    v.stock <= 5 ? 'border-amber-300 bg-amber-50/40' : 'border-sand-light bg-ivory'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-1">
                    <span className="font-medium text-obsidian">{v.size}</span>
                    <span className="flex items-center gap-1 text-[10px] text-stone truncate">
                      <span className="h-2 w-2 rounded-full border border-obsidian/20" style={{ backgroundColor: v.colorHex }} />
                      {v.colorName}
                    </span>
                  </div>
                  <input
                    key={`${v.id}-${v.stock}`}
                    type="number"
                    min={0}
                    defaultValue={v.stock}
                    onBlur={(e) => {
                      const raw = e.target.value.trim();
                      if (raw === '') {
                        e.target.value = String(v.stock);
                        return;
                      }
                      const val = Number(raw);
                      if (!Number.isFinite(val) || val < 0) {
                        e.target.value = String(v.stock);
                        return;
                      }
                      const intVal = Math.floor(val);
                      if (intVal !== v.stock) handleUpdate(product.id, v.id, intVal);
                    }}
                    className="w-full border border-sand bg-porcelain px-2 py-1 text-xs focus:border-obsidian focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
