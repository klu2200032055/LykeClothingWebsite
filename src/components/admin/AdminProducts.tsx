import React, { useState } from 'react';
import { Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { CATEGORIES } from '../../data/catalog';
import { formatCurrency, slugify } from '../../lib/utils';
import { deleteProductById, uploadProductImage, upsertProduct } from '../../services/adminService';
import type { FabricType, GarmentSilhouette, Gender, Product } from '../../types';
import { Modal } from '../ui/Modal';

interface AdminProductsProps {
  products: Product[];
  onChange: (next: Product[]) => void;
}

const SILHOUETTES: GarmentSilhouette[] = ['coat', 'blazer', 'knit', 'dress', 'trouser', 'shirt', 'trench', 'bag', 'loafer'];
const FABRICS: FabricType[] = ['wool', 'cashmere', 'silk', 'cotton', 'leather', 'linen'];

function createEmptyProduct(): Product {
  const id = `prod-${Date.now()}`;
  return {
    id,
    slug: '',
    name: '',
    subtitle: '',
    description: '',
    details: ['Hand-finished interior seams'],
    careInstructions: ['Dry clean only'],
    composition: '100% Virgin Wool',
    origin: 'Made in Italy',
    fitNote: 'Relaxed architectural fit.',
    categoryId: 'cat-outerwear',
    categorySlug: 'outerwear',
    categoryName: 'Outerwear',
    gender: 'unisex',
    price: 680,
    currency: 'USD',
    featured: false,
    isNewArrival: true,
    isBestSeller: false,
    isTrending: false,
    silhouette: 'coat',
    fabric: 'wool',
    model3dUrl: null,
    tags: ['new'],
    rating: 5.0,
    reviewCount: 0,
    images: [{ id: `img-${Date.now()}`, url: '/images/prod-overcoat-black.jpg', alt: 'New garment', sortOrder: 1 }],
    colors: [{ name: 'Obsidian', hex: '#141413', fabric: 'wool' }],
    sizes: ['S', 'M', 'L'],
    variants: ['S', 'M', 'L'].map((size) => ({
      id: `${id}-obsidian-${size.toLowerCase()}`,
      productId: id,
      sku: `LR-${Date.now().toString().slice(-4)}-${size}`,
      size,
      colorName: 'Obsidian',
      colorHex: '#141413',
      stock: 10,
      priceAdjustment: 0,
    })),
    createdAt: new Date().toISOString(),
  };
}

export function AdminProducts({ products, onChange }: AdminProductsProps) {
  const { showToast } = useToast();
  const [editing, setEditing] = useState<Product | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const url = await uploadProductImage(file);
      setEditing({
        ...editing,
        images: [
          { id: `img-${Date.now()}`, url, alt: editing.name || 'Product image', sortOrder: 0 },
          ...editing.images,
        ],
      });
      showToast('Image uploaded successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const cat = CATEGORIES.find((c) => c.slug === editing.categorySlug) || CATEGORIES[0];
      const next = await upsertProduct({
        ...editing,
        slug: editing.slug || slugify(editing.name),
        categoryId: cat.id,
        categoryName: cat.name,
      });
      onChange(next);
      setEditing(null);
      showToast('Product saved to catalog.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}" from the catalog?`)) return;
    const next = await deleteProductById(id);
    onChange(next);
    showToast(`Deleted ${name}.`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl text-obsidian">Product Catalog ({products.length})</h3>
          <p className="text-xs text-stone">Add, edit, remove products, upload imagery, and assign 3D silhouettes.</p>
        </div>
        <button onClick={() => setEditing(createEmptyProduct())} className="btn-primary">
          <Plus className="h-3.5 w-3.5" /> Add Product
        </button>
      </div>

      <div className="border border-sand bg-porcelain overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-sand bg-sand-pale/50 text-[10px] uppercase tracking-[0.18em] text-stone">
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">3D Silhouette</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Total Stock</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-light">
            {products.map((p) => {
              const totalStock = p.variants.reduce((sum, v) => sum + v.stock, 0);
              return (
                <tr key={p.id} className="hover:bg-ivory/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img src={p.images[0]?.url} alt={p.name} className="h-12 w-9 object-cover bg-sand-pale" />
                      <div>
                        <p className="font-medium text-obsidian">{p.name}</p>
                        <p className="text-[11px] text-stone capitalize">{p.gender} · {p.fabric}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-graphite">{p.categoryName}</td>
                  <td className="px-4 py-3 uppercase tracking-[0.12em] text-stone">{p.silhouette}</td>
                  <td className="px-4 py-3 text-obsidian">{formatCurrency(p.price)}</td>
                  <td className="px-4 py-3">
                    <span className={totalStock <= 10 ? 'text-amber-800 font-medium' : 'text-graphite'}>
                      {totalStock} units
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        onClick={() => setEditing(p)}
                        className="border border-sand p-1.5 text-obsidian hover:border-obsidian"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(p.id, p.name)}
                        className="border border-sand p-1.5 text-stone hover:border-red-700 hover:text-red-700"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.name ? `Edit: ${editing.name}` : 'New Product'}
        maxWidthClass="max-w-2xl"
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-5 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Title *</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="input-boxed"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Subtitle</label>
                <input
                  value={editing.subtitle}
                  onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                  className="input-boxed"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Price (USD) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editing.price}
                  onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                  className="input-boxed"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Compare-At Price</label>
                <input
                  type="number"
                  min={0}
                  value={editing.compareAtPrice || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, compareAtPrice: e.target.value ? Number(e.target.value) : undefined })
                  }
                  className="input-boxed"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Category</label>
                <select
                  value={editing.categorySlug}
                  onChange={(e) => setEditing({ ...editing, categorySlug: e.target.value })}
                  className="input-boxed"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Department</label>
                <select
                  value={editing.gender}
                  onChange={(e) => setEditing({ ...editing, gender: e.target.value as Gender })}
                  className="input-boxed"
                >
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                  <option value="unisex">Unisex</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">3D Silhouette</label>
                <select
                  value={editing.silhouette}
                  onChange={(e) => setEditing({ ...editing, silhouette: e.target.value as GarmentSilhouette })}
                  className="input-boxed"
                >
                  {SILHOUETTES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Fabric PBR</label>
                <select
                  value={editing.fabric}
                  onChange={(e) => setEditing({ ...editing, fabric: e.target.value as FabricType })}
                  className="input-boxed"
                >
                  {FABRICS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">Description</label>
                <textarea
                  rows={3}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="input-boxed"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-stone">
                  Licensed 3D Garment .GLB URL (leave blank if 3D asset unavailable)
                </label>
                <input
                  value={editing.model3dUrl || ''}
                  onChange={(e) => setEditing({ ...editing, model3dUrl: e.target.value || null })}
                  placeholder="https://.../garment.glb (or upload via Admin → 3D Assets)"
                  className="input-boxed"
                />
              </div>
            </div>

            {/* Image Upload */}
            <div className="space-y-2 border-t border-sand-light pt-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.18em] text-stone">Primary Imagery</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 border border-obsidian px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-obsidian hover:bg-obsidian hover:text-ivory">
                  <Upload className="h-3 w-3" />
                  {uploading ? 'Uploading...' : 'Upload Image'}
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
              </div>
              <div className="flex gap-2 overflow-x-auto pt-1">
                {editing.images.map((img, i) => (
                  <img key={img.id || i} src={img.url} alt="" className="h-20 w-16 shrink-0 border border-sand object-cover" />
                ))}
              </div>
            </div>

            {/* Flags */}
            <div className="flex flex-wrap gap-5 text-xs text-obsidian">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.featured}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                  className="accent-obsidian"
                />
                Featured
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.isNewArrival}
                  onChange={(e) => setEditing({ ...editing, isNewArrival: e.target.checked })}
                  className="accent-obsidian"
                />
                New Arrival
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.isBestSeller}
                  onChange={(e) => setEditing({ ...editing, isBestSeller: e.target.checked })}
                  className="accent-obsidian"
                />
                Best Seller
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.isTrending}
                  onChange={(e) => setEditing({ ...editing, isTrending: e.target.checked })}
                  className="accent-obsidian"
                />
                Trending
              </label>
            </div>

            <div className="flex justify-end gap-3 border-t border-sand pt-4">
              <button type="button" onClick={() => setEditing(null)} className="btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
