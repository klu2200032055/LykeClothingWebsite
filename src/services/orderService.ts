import { paymentConfig } from '../lib/paymentConfig';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { generateOrderNumber } from '../lib/utils';
import type { CartItem, Order, OrderStatus } from '../types';

const LOCAL_ORDERS_KEY = 'lore_orders_v1';

export const SEEDED_DEMO_ORDERS: Order[] = [
  {
    id: 'ord-seed-1',
    orderNumber: 'LR-2026-A81K',
    customerEmail: 'camille.laurent@example.com',
    customerName: 'Camille Laurent',
    status: 'delivered',
    paymentStatus: 'paid',
    paymentProvider: 'stripe',
    subtotal: 1290,
    discount: 0,
    shippingFee: 0,
    tax: 103.2,
    total: 1393.2,
    shippingMethod: 'atelier_courier',
    shippingAddress: {
      fullName: 'Camille Laurent',
      line1: '24 Rue du Faubourg Saint-HonorÃ©',
      city: 'Paris',
      state: 'ÃŽle-de-France',
      postalCode: '75008',
      country: 'France',
      phone: '+33 1 42 68 55 00',
    },
    items: [
      {
        id: 'oi-1',
        productId: 'prod-1',
        productName: 'Sorbonne Overcoat',
        imageUrl: '/images/prod-overcoat-black.jpg',
        size: 'S',
        colorName: 'Obsidian',
        unitPrice: 1290,
        quantity: 1,
      },
    ],
    createdAt: '2026-11-04T11:20:00Z',
  },
  {
    id: 'ord-seed-2',
    orderNumber: 'LR-2026-C42P',
    customerEmail: 'henrik.lindqvist@example.com',
    customerName: 'Henrik Lindqvist',
    status: 'shipped',
    paymentStatus: 'paid',
    paymentProvider: 'stripe',
    subtotal: 1640,
    discount: 150,
    shippingFee: 0,
    tax: 119.2,
    total: 1609.2,
    couponCode: 'ATELIER150',
    shippingMethod: 'express',
    shippingAddress: {
      fullName: 'Henrik Lindqvist',
      line1: 'Biblioteksgatan 11',
      city: 'Stockholm',
      state: 'Stockholm',
      postalCode: '111 46',
      country: 'Sweden',
      phone: '+46 8 611 42 00',
    },
    items: [
      {
        id: 'oi-2',
        productId: 'prod-11',
        productName: 'Navigli Topcoat',
        imageUrl: '/images/collection-men.jpg',
        size: 'L',
        colorName: 'Slate',
        unitPrice: 1180,
        quantity: 1,
      },
      {
        id: 'oi-3',
        productId: 'prod-6',
        productName: 'Palais Wide Trouser',
        imageUrl: '/images/prod-trouser-stone.jpg',
        size: 'L',
        colorName: 'Stone',
        unitPrice: 460,
        quantity: 1,
      },
    ],
    createdAt: '2026-11-18T15:40:00Z',
  },
  {
    id: 'ord-seed-3',
    orderNumber: 'LR-2026-M09Z',
    customerEmail: 'naomi.takahashi@example.com',
    customerName: 'Naomi Takahashi',
    status: 'processing',
    paymentStatus: 'paid',
    paymentProvider: 'stripe',
    subtotal: 1460,
    discount: 146,
    shippingFee: 0,
    tax: 105.12,
    total: 1419.12,
    couponCode: 'LYKHE10',
    shippingMethod: 'standard',
    shippingAddress: {
      fullName: 'Naomi Takahashi',
      line1: '5-7-21 Minami-Aoyama',
      city: 'Tokyo',
      state: 'Minato-ku',
      postalCode: '107-0062',
      country: 'Japan',
      phone: '+81 3 5464 8100',
    },
    items: [
      {
        id: 'oi-4',
        productId: 'prod-4',
        productName: 'Kildare Ribbed Knit',
        imageUrl: '/images/prod-knit-ivory.jpg',
        size: 'S',
        colorName: 'Ivory',
        unitPrice: 540,
        quantity: 1,
      },
      {
        id: 'oi-5',
        productId: 'prod-10',
        productName: 'Monolith Tote',
        imageUrl: '/images/collection-atelier.jpg',
        size: 'OS',
        colorName: 'Obsidian',
        unitPrice: 920,
        quantity: 1,
      },
    ],
    createdAt: '2026-12-09T08:15:00Z',
  },
];

export function getLocalOrders(): Order[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    if (raw) {
      return JSON.parse(raw) as Order[];
    }
  } catch {
    // ignore
  }
  return SEEDED_DEMO_ORDERS;
}

function saveLocalOrders(orders: Order[]): void {
  try {
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(orders));
  } catch {
    // ignore
  }
}

export interface CreateOrderInput {
  userId?: string;
  customerEmail: string;
  customerName: string;
  shippingAddress: Order['shippingAddress'];
  shippingMethod: Order['shippingMethod'];
  items: CartItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  tax: number;
  total: number;
  couponCode?: string;
  status?: OrderStatus;
  paymentStatus?: Order['paymentStatus'];
  paymentProvider?: string;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const orderNumber = generateOrderNumber();
  const paymentProvider = input.paymentProvider || paymentConfig.provider;
  const paymentStatus: Order['paymentStatus'] =
    input.paymentStatus ??
    (paymentConfig.publishableKeyPresent ? 'awaiting_payment' : 'pending_configuration');
  const orderStatus: OrderStatus = input.status ?? 'pending_payment';

  const newOrder: Order = {
    id: `ord-${Date.now()}`,
    orderNumber,
    userId: input.userId,
    customerEmail: input.customerEmail,
    customerName: input.customerName,
    status: orderStatus,
    paymentStatus,
    paymentProvider,
    subtotal: input.subtotal,
    discount: input.discount,
    shippingFee: input.shippingFee,
    tax: input.tax,
    total: input.total,
    couponCode: input.couponCode,
    shippingMethod: input.shippingMethod,
    shippingAddress: input.shippingAddress,
    items: input.items.map((item) => ({
      id: `oi-${item.variantId}-${Date.now()}`,
      productId: item.productId,
      productName: item.name,
      imageUrl: item.imageUrl,
      size: item.size,
      colorName: item.colorName,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    })),
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: input.userId ?? null,
        customer_email: input.customerEmail,
        customer_name: input.customerName,
        status: orderStatus,
        payment_status: paymentStatus,
        payment_provider: paymentProvider,
        subtotal: input.subtotal,
        discount: input.discount,
        shipping_fee: input.shippingFee,
        tax: input.tax,
        total: input.total,
        coupon_code: input.couponCode ?? null,
        shipping_method: input.shippingMethod,
        shipping_address: input.shippingAddress,
      })
      .select()
      .single();

    if (!error && data) {
      await supabase.from('order_items').insert(
        input.items.map((item) => ({
          order_id: data.id,
          product_id: item.productId,
          variant_id: item.variantId,
          product_name: item.name,
          image_url: item.imageUrl,
          size: item.size,
          color_name: item.colorName,
          unit_price: item.unitPrice,
          quantity: item.quantity,
        }))
      );
      return { ...newOrder, id: data.id };
    }
  }

  const orders = getLocalOrders();
  saveLocalOrders([newOrder, ...orders]);
  return newOrder;
}

export async function fetchOrdersForUser(userId?: string, email?: string): Promise<Order[]> {
  if (isSupabaseConfigured && supabase && userId) {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items (*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data.map((row) => ({
        id: row.id,
        orderNumber: row.order_number,
        userId: row.user_id ?? undefined,
        customerEmail: row.customer_email,
        customerName: row.customer_name,
        status: row.status as OrderStatus,
        paymentStatus: row.payment_status,
        paymentProvider: row.payment_provider,
        subtotal: Number(row.subtotal),
        discount: Number(row.discount),
        shippingFee: Number(row.shipping_fee),
        tax: Number(row.tax),
        total: Number(row.total),
        couponCode: row.coupon_code ?? undefined,
        shippingMethod: row.shipping_method,
        shippingAddress: row.shipping_address,
        items: ((row.order_items as Record<string, unknown>[]) ?? []).map((oi) => ({
          id: String(oi.id),
          productId: String(oi.product_id),
          productName: String(oi.product_name),
          imageUrl: String(oi.image_url ?? ''),
          size: String(oi.size),
          colorName: String(oi.color_name),
          unitPrice: Number(oi.unit_price),
          quantity: Number(oi.quantity),
        })),
        createdAt: row.created_at,
      }));
    }
  }

  const local = getLocalOrders();
  if (email) {
    return local.filter((o) => o.customerEmail.toLowerCase() === email.toLowerCase() || o.userId === userId);
  }
  return local;
}

export async function fetchAllOrders(): Promise<Order[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items (*)')
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data.map((row) => ({
        id: row.id,
        orderNumber: row.order_number,
        userId: row.user_id ?? undefined,
        customerEmail: row.customer_email,
        customerName: row.customer_name,
        status: row.status as OrderStatus,
        paymentStatus: row.payment_status,
        paymentProvider: row.payment_provider,
        subtotal: Number(row.subtotal),
        discount: Number(row.discount),
        shippingFee: Number(row.shipping_fee),
        tax: Number(row.tax),
        total: Number(row.total),
        couponCode: row.coupon_code ?? undefined,
        shippingMethod: row.shipping_method,
        shippingAddress: row.shipping_address,
        items: ((row.order_items as Record<string, unknown>[]) ?? []).map((oi) => ({
          id: String(oi.id),
          productId: String(oi.product_id),
          productName: String(oi.product_name),
          imageUrl: String(oi.image_url ?? ''),
          size: String(oi.size),
          colorName: String(oi.color_name),
          unitPrice: Number(oi.unit_price),
          quantity: Number(oi.quantity),
        })),
        createdAt: row.created_at,
      }));
    }
  }
  return getLocalOrders();
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.from('orders').update({ status }).eq('id', orderId);
    return;
  }
  const orders = getLocalOrders().map((o) => (o.id === orderId ? { ...o, status } : o));
  saveLocalOrders(orders);
}
