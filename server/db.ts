import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CustomerAuthProvider,
  CustomerUser,
  OrderItem,
  OrderStatus,
  ProductColorVariant,
  ProductVisibility,
  StoreCategory,
  StoreOrder,
  StoreProduct,
} from '../src/types/store.ts';
import {
  isPostgresEnabled,
  pgCreateCategory,
  pgCreateOrder,
  pgCreateProduct,
  pgCreateUser,
  pgCreateUserSession,
  pgDeleteCategory,
  pgDeleteProduct,
  pgDeleteUserSession,
  pgFindUserByEmail,
  pgFindUserById,
  pgGetAdminPasswordHash,
  pgGetUserBySessionTokenHash,
  pgGetUserCart,
  pgListAllOrders,
  pgListCategories,
  pgListOrdersByUser,
  pgListProducts,
  pgReorderCategories,
  pgSaveUserCart,
  pgSetAdminPasswordHash,
  pgUpdateCategory,
  pgUpdateOrderEmailFlags,
  pgUpdateOrderStatus,
  pgUpdateProduct,
  pgUpsertOAuthUser,
} from './postgres.ts';

interface StoredUserRecord extends CustomerUser {
  passwordHash: string | null;
  providerId: string | null;
}

interface StoredUserSession {
  tokenHash: string;
  userId: string;
  expiresAt: string;
}

interface StoreDatabase {
  adminPasswordHash: string | null;
  categories: StoreCategory[];
  products: StoreProduct[];
  users: StoredUserRecord[];
  sessions: StoredUserSession[];
  carts: Record<string, OrderItem[]>;
  orders: StoreOrder[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'keno-store.json');

// Serialize writes so concurrent mutations never corrupt the JSON store
let writeQueue: Promise<void> = Promise.resolve();

function createSeedData(): StoreDatabase {
  return {
    adminPasswordHash: null,
    categories: [],
    products: [],
    users: [],
    sessions: [],
    carts: {},
    orders: [],
  };
}

async function ensureDbFile(): Promise<StoreDatabase> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
    return {
      adminPasswordHash:
        typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : null,
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      carts:
        parsed.carts && typeof parsed.carts === 'object' && !Array.isArray(parsed.carts)
          ? parsed.carts
          : {},
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') {
      throw err;
    }
    const seeded = createSeedData();
    await persistDb(seeded);
    return seeded;
  }
}

async function persistDb(db: StoreDatabase): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmpFile, DB_FILE);
}

function runMutation<T>(fn: (db: StoreDatabase) => T | Promise<T>): Promise<T> {
  const next = writeQueue.then(async () => {
    const db = await ensureDbFile();
    const result = await fn(db);
    await persistDb(db);
    return result;
  });
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function sortCategories(categories: StoreCategory[]): StoreCategory[] {
  return [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function sortProductsRecentFirst(products: StoreProduct[]): StoreProduct[] {
  return [...products].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getAdminPasswordHash(): Promise<string | null> {
  if (isPostgresEnabled()) return pgGetAdminPasswordHash();
  const db = await ensureDbFile();
  return db.adminPasswordHash;
}

export async function setAdminPasswordHash(hash: string): Promise<boolean> {
  if (isPostgresEnabled()) return pgSetAdminPasswordHash(hash);
  return runMutation((db) => {
    if (db.adminPasswordHash) {
      return false;
    }
    db.adminPasswordHash = hash;
    return true;
  });
}

export async function listCategories(): Promise<StoreCategory[]> {
  if (isPostgresEnabled()) return pgListCategories();
  const db = await ensureDbFile();
  return sortCategories(db.categories);
}

export async function createCategory(name: string): Promise<StoreCategory> {
  if (isPostgresEnabled()) return pgCreateCategory(name);
  return runMutation((db) => {
    const now = new Date().toISOString();
    const maxOrder = db.categories.reduce(
      (max, c) => (c.sortOrder > max ? c.sortOrder : max),
      -1
    );
    const category: StoreCategory = {
      id: `cat_${crypto.randomBytes(8).toString('hex')}`,
      name,
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    db.categories.push(category);
    return category;
  });
}

export async function updateCategory(
  id: string,
  name: string
): Promise<StoreCategory | null> {
  if (isPostgresEnabled()) return pgUpdateCategory(id, name);
  return runMutation((db) => {
    const target = db.categories.find((c) => c.id === id);
    if (!target) return null;
    target.name = name;
    target.updatedAt = new Date().toISOString();
    return target;
  });
}

export async function reorderCategories(orderedIds: string[]): Promise<StoreCategory[]> {
  if (isPostgresEnabled()) return pgReorderCategories(orderedIds);
  return runMutation((db) => {
    const idSet = new Set(db.categories.map((c) => c.id));
    const seen = new Set<string>();
    const cleanOrder: string[] = [];

    for (const id of orderedIds) {
      if (idSet.has(id) && !seen.has(id)) {
        cleanOrder.push(id);
        seen.add(id);
      }
    }
    // Preserve any category omitted from client payload at the end
    for (const c of sortCategories(db.categories)) {
      if (!seen.has(c.id)) {
        cleanOrder.push(c.id);
      }
    }

    const now = new Date().toISOString();
    cleanOrder.forEach((id, idx) => {
      const cat = db.categories.find((c) => c.id === id);
      if (cat) {
        cat.sortOrder = idx;
        cat.updatedAt = now;
      }
    });

    return sortCategories(db.categories);
  });
}

export async function deleteCategory(id: string): Promise<boolean> {
  if (isPostgresEnabled()) return pgDeleteCategory(id);
  return runMutation((db) => {
    const idx = db.categories.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    db.categories.splice(idx, 1);

    const now = new Date().toISOString();
    // Unassign deleted category from products cleanly
    for (const product of db.products) {
      if (product.categoryId === id) {
        product.categoryId = null;
        product.updatedAt = now;
      }
    }

    sortCategories(db.categories).forEach((cat, orderIdx) => {
      cat.sortOrder = orderIdx;
    });
    return true;
  });
}

export async function listProducts(options: {
  includePrivate: boolean;
}): Promise<StoreProduct[]> {
  if (isPostgresEnabled()) return pgListProducts(options);
  const db = await ensureDbFile();
  const normalized = db.products.map((p) => ({
    ...p,
    sizes: Array.isArray(p.sizes) ? p.sizes : [],
    colorVariants: Array.isArray(p.colorVariants) ? p.colorVariants : [],
  }));
  const filtered = options.includePrivate
    ? normalized
    : normalized.filter((p) => p.visibility === 'public');
  return sortProductsRecentFirst(filtered);
}

export interface ProductInput {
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

export async function createProduct(input: ProductInput): Promise<StoreProduct> {
  if (isPostgresEnabled()) return pgCreateProduct(input);
  return runMutation((db) => {
    const now = new Date().toISOString();
    const validCategoryId =
      input.categoryId && db.categories.some((c) => c.id === input.categoryId)
        ? input.categoryId
        : null;

    const product: StoreProduct = {
      id: `prod_${crypto.randomBytes(8).toString('hex')}`,
      name: input.name,
      description: input.description,
      price: input.price,
      coverImage: input.coverImage,
      galleryImages: input.galleryImages,
      videoUrl: input.videoUrl,
      categoryId: validCategoryId,
      visibility: input.visibility,
      sizes: input.sizes,
      colorVariants: input.colorVariants,
      createdAt: now,
      updatedAt: now,
    };
    db.products.push(product);
    return product;
  });
}

export async function updateProduct(
  id: string,
  input: Partial<ProductInput>
): Promise<StoreProduct | null> {
  if (isPostgresEnabled()) return pgUpdateProduct(id, input);
  return runMutation((db) => {
    const target = db.products.find((p) => p.id === id);
    if (!target) return null;

    if (input.name !== undefined) target.name = input.name;
    if (input.description !== undefined) target.description = input.description;
    if (input.price !== undefined) target.price = input.price;
    if (input.coverImage !== undefined) target.coverImage = input.coverImage;
    if (input.galleryImages !== undefined) target.galleryImages = input.galleryImages;
    if (input.videoUrl !== undefined) target.videoUrl = input.videoUrl;
    if (input.visibility !== undefined) target.visibility = input.visibility;
    if (input.sizes !== undefined) target.sizes = input.sizes;
    if (input.colorVariants !== undefined) target.colorVariants = input.colorVariants;
    if (input.categoryId !== undefined) {
      target.categoryId =
        input.categoryId && db.categories.some((c) => c.id === input.categoryId)
          ? input.categoryId
          : null;
    }

    target.updatedAt = new Date().toISOString();
    return {
      ...target,
      sizes: Array.isArray(target.sizes) ? target.sizes : [],
      colorVariants: Array.isArray(target.colorVariants) ? target.colorVariants : [],
    };
  });
}

export async function deleteProduct(id: string): Promise<boolean> {
  if (isPostgresEnabled()) return pgDeleteProduct(id);
  return runMutation((db) => {
    const idx = db.products.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    db.products.splice(idx, 1);
    return true;
  });
}

// --- CUSTOMERS, SESSIONS, CARTS & ORDERS ---

function toPublicUser(record: StoredUserRecord): CustomerUser {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    provider: record.provider,
    avatarUrl: record.avatarUrl,
    createdAt: record.createdAt,
  };
}

export async function createUser(input: {
  email: string;
  name: string;
  passwordHash: string | null;
  provider: CustomerAuthProvider;
  providerId?: string | null;
  avatarUrl?: string | null;
}): Promise<CustomerUser> {
  if (isPostgresEnabled()) return pgCreateUser(input);
  return runMutation((db) => {
    const email = input.email.toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      const err = new Error('An account with this email already exists.') as Error & {
        code?: string;
      };
      err.code = '23505';
      throw err;
    }
    const record: StoredUserRecord = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email,
      name: input.name,
      passwordHash: input.passwordHash,
      provider: input.provider,
      providerId: input.providerId ?? null,
      avatarUrl: input.avatarUrl ?? null,
      createdAt: new Date().toISOString(),
    };
    db.users.push(record);
    return toPublicUser(record);
  });
}

export async function findUserByEmail(
  email: string
): Promise<{ user: CustomerUser; passwordHash: string | null } | null> {
  if (isPostgresEnabled()) return pgFindUserByEmail(email);
  const db = await ensureDbFile();
  const normalized = email.toLowerCase();
  const found = db.users.find((u) => u.email === normalized);
  if (!found) return null;
  return { user: toPublicUser(found), passwordHash: found.passwordHash };
}

export async function findUserById(id: string): Promise<CustomerUser | null> {
  if (isPostgresEnabled()) return pgFindUserById(id);
  const db = await ensureDbFile();
  const found = db.users.find((u) => u.id === id);
  return found ? toPublicUser(found) : null;
}

export async function upsertOAuthUser(input: {
  provider: 'google' | 'facebook';
  providerId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}): Promise<CustomerUser> {
  if (isPostgresEnabled()) return pgUpsertOAuthUser(input);
  return runMutation((db) => {
    const normalized = input.email.toLowerCase();
    const existing = db.users.find((u) => u.email === normalized);
    if (existing) {
      if (!existing.name) existing.name = input.name;
      if (input.avatarUrl) existing.avatarUrl = input.avatarUrl;
      return toPublicUser(existing);
    }
    const record: StoredUserRecord = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email: normalized,
      name: input.name,
      passwordHash: null,
      provider: input.provider,
      providerId: input.providerId,
      avatarUrl: input.avatarUrl,
      createdAt: new Date().toISOString(),
    };
    db.users.push(record);
    return toPublicUser(record);
  });
}

export async function createUserSession(
  tokenHash: string,
  userId: string,
  expiresAtIso: string
): Promise<void> {
  if (isPostgresEnabled()) return pgCreateUserSession(tokenHash, userId, expiresAtIso);
  await runMutation((db) => {
    const now = Date.now();
    // Prune expired sessions opportunistically
    db.sessions = db.sessions.filter(
      (s) => new Date(s.expiresAt).getTime() > now
    );
    db.sessions.push({ tokenHash, userId, expiresAt: expiresAtIso });
  });
}

export async function getUserBySessionTokenHash(
  tokenHash: string
): Promise<CustomerUser | null> {
  if (isPostgresEnabled()) return pgGetUserBySessionTokenHash(tokenHash);
  const db = await ensureDbFile();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await deleteUserSession(tokenHash);
    return null;
  }
  const user = db.users.find((u) => u.id === session.userId);
  return user ? toPublicUser(user) : null;
}

export async function deleteUserSession(tokenHash: string): Promise<void> {
  if (isPostgresEnabled()) return pgDeleteUserSession(tokenHash);
  await runMutation((db) => {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
  });
}

export async function getUserCart(userId: string): Promise<OrderItem[]> {
  if (isPostgresEnabled()) return pgGetUserCart(userId);
  const db = await ensureDbFile();
  const items = db.carts[userId];
  return Array.isArray(items) ? items : [];
}

export async function saveUserCart(
  userId: string,
  items: OrderItem[]
): Promise<OrderItem[]> {
  if (isPostgresEnabled()) return pgSaveUserCart(userId, items);
  return runMutation((db) => {
    db.carts[userId] = items;
    return items;
  });
}

export async function createOrder(
  order: Omit<StoreOrder, 'createdAt' | 'updatedAt'>
): Promise<StoreOrder> {
  if (isPostgresEnabled()) return pgCreateOrder(order);
  return runMutation((db) => {
    const now = new Date().toISOString();
    const record: StoreOrder = {
      ...order,
      createdAt: now,
      updatedAt: now,
    };
    db.orders.push(record);
    return record;
  });
}

function sortOrdersRecentFirst(orders: StoreOrder[]): StoreOrder[] {
  return [...orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function listOrdersByUser(userId: string): Promise<StoreOrder[]> {
  if (isPostgresEnabled()) return pgListOrdersByUser(userId);
  const db = await ensureDbFile();
  return sortOrdersRecentFirst(db.orders.filter((o) => o.userId === userId));
}

export async function listAllOrders(): Promise<StoreOrder[]> {
  if (isPostgresEnabled()) return pgListAllOrders();
  const db = await ensureDbFile();
  return sortOrdersRecentFirst(db.orders);
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus
): Promise<StoreOrder | null> {
  if (isPostgresEnabled()) return pgUpdateOrderStatus(id, status);
  return runMutation((db) => {
    const order = db.orders.find((o) => o.id === id);
    if (!order) return null;
    order.status = status;
    order.updatedAt = new Date().toISOString();
    return order;
  });
}

export async function updateOrderEmailFlags(
  id: string,
  emailSentCustomer: boolean,
  emailSentStore: boolean
): Promise<StoreOrder | null> {
  if (isPostgresEnabled()) {
    return pgUpdateOrderEmailFlags(id, emailSentCustomer, emailSentStore);
  }
  return runMutation((db) => {
    const order = db.orders.find((o) => o.id === id);
    if (!order) return null;
    order.emailSentCustomer = emailSentCustomer;
    order.emailSentStore = emailSentStore;
    order.updatedAt = new Date().toISOString();
    return order;
  });
}

