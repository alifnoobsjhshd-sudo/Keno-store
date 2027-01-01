import type {
  AdminAuthStatus,
  CustomerAuthStatus,
  CustomerUser,
  OrderItem,
  OrderStatus,
  ProductColorVariant,
  ProductVisibility,
  StoreCategory,
  StoreOrder,
  StoreProduct,
  StorefrontPayload,
} from '../types/store';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // non-JSON fallback
  }
  if (!res.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload && typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return payload as T;
}

function authHeaders(token: string | null): HeadersInit {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchStorefront(): Promise<StorefrontPayload> {
  const res = await fetch('/api/storefront', { cache: 'no-store' });
  return parseJsonOrThrow<StorefrontPayload>(res);
}

export async function fetchAdminStatus(token: string | null): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/status', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJsonOrThrow<AdminAuthStatus>(res);
}

export async function setupAdminPassword(password: string): Promise<{ token: string }> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return parseJsonOrThrow<{ token: string }>(res);
}

export async function loginAdmin(password: string): Promise<{ token: string }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return parseJsonOrThrow<{ token: string }>(res);
}

export async function logoutAdmin(token: string | null): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers: authHeaders(token),
  });
}

export async function fetchAdminCategories(token: string): Promise<StoreCategory[]> {
  const res = await fetch('/api/admin/categories', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  const data = await parseJsonOrThrow<{ categories: StoreCategory[] }>(res);
  return data.categories;
}

export async function createAdminCategory(
  token: string,
  name: string
): Promise<StoreCategory> {
  const res = await fetch('/api/admin/categories', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify({ name }),
  });
  const data = await parseJsonOrThrow<{ category: StoreCategory }>(res);
  return data.category;
}

export async function renameAdminCategory(
  token: string,
  id: string,
  name: string
): Promise<StoreCategory> {
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify({ name }),
  });
  const data = await parseJsonOrThrow<{ category: StoreCategory }>(res);
  return data.category;
}

export async function reorderAdminCategories(
  token: string,
  orderedIds: string[]
): Promise<StoreCategory[]> {
  const res = await fetch('/api/admin/categories/reorder', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify({ orderedIds }),
  });
  const data = await parseJsonOrThrow<{ categories: StoreCategory[] }>(res);
  return data.categories;
}

export async function deleteAdminCategory(token: string, id: string): Promise<void> {
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function fetchAdminProducts(token: string): Promise<StoreProduct[]> {
  const res = await fetch('/api/admin/products', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  const data = await parseJsonOrThrow<{ products: StoreProduct[] }>(res);
  return data.products;
}

export interface SaveProductPayload {
  name: string;
  description: string;
  price: number;
  coverImage: string;
  galleryImages: string[];
  videoUrl: string | null;
  categoryId: string | null;
  visibility: ProductVisibility;
  sizes: string[];
  colorVariants: ProductColorVariant[];
}

export async function createAdminProduct(
  token: string,
  payload: SaveProductPayload
): Promise<StoreProduct> {
  const res = await fetch('/api/admin/products', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ product: StoreProduct }>(res);
  return data.product;
}

export async function updateAdminProduct(
  token: string,
  id: string,
  payload: Partial<SaveProductPayload>
): Promise<StoreProduct> {
  const res = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ product: StoreProduct }>(res);
  return data.product;
}

export async function deleteAdminProduct(token: string, id: string): Promise<void> {
  const res = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function uploadAdminMedia(
  token: string,
  file: File
): Promise<{ url: string; kind: 'image' | 'video' }> {
  const res = await fetch('/api/admin/upload', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      ...authHeaders(token),
    },
    body: file,
  });
  return parseJsonOrThrow<{ url: string; kind: 'image' | 'video' }>(res);
}

// --- CUSTOMER AUTH, CART & ORDERS ---

export async function fetchCustomerAuthStatus(): Promise<CustomerAuthStatus> {
  const res = await fetch('/api/user/auth/status', {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonOrThrow<CustomerAuthStatus>(res);
}

export async function registerCustomer(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: CustomerUser }> {
  const res = await fetch('/api/user/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ user: CustomerUser }>(res);
}

export async function loginCustomer(payload: {
  email: string;
  password: string;
}): Promise<{ user: CustomerUser }> {
  const res = await fetch('/api/user/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ user: CustomerUser }>(res);
}

export async function logoutCustomer(): Promise<void> {
  await fetch('/api/user/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function fetchOAuthUrl(
  provider: 'google' | 'facebook'
): Promise<string> {
  const res = await fetch(`/api/user/auth/${provider}/url`, {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseJsonOrThrow<{ url: string }>(res);
  return data.url;
}

export async function fetchUserCart(): Promise<OrderItem[]> {
  const res = await fetch('/api/cart', {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseJsonOrThrow<{ items: OrderItem[] }>(res);
  return data.items;
}

export async function saveUserCart(items: OrderItem[]): Promise<OrderItem[]> {
  const res = await fetch('/api/cart', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  const data = await parseJsonOrThrow<{ items: OrderItem[] }>(res);
  return data.items;
}

export interface PlaceOrderPayload {
  customerName: string;
  customerEmail: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  postcode?: string;
  deliveryAddress: string;
  notes?: string;
  items: OrderItem[];
}

export async function placeOrder(payload: PlaceOrderPayload): Promise<StoreOrder> {
  const res = await fetch('/api/orders', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ order: StoreOrder }>(res);
  return data.order;
}

export async function fetchMyOrders(): Promise<StoreOrder[]> {
  const res = await fetch('/api/orders/mine', {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseJsonOrThrow<{ orders: StoreOrder[] }>(res);
  return data.orders;
}

export async function fetchAdminOrders(token: string): Promise<StoreOrder[]> {
  const res = await fetch('/api/admin/orders', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  const data = await parseJsonOrThrow<{ orders: StoreOrder[] }>(res);
  return data.orders;
}

export async function updateAdminOrderStatus(
  token: string,
  id: string,
  status: OrderStatus
): Promise<StoreOrder> {
  const res = await fetch(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify({ status }),
  });
  const data = await parseJsonOrThrow<{ order: StoreOrder }>(res);
  return data.order;
}

