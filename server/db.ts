import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ProductVisibility,
  StoreCategory,
  StoreProduct,
} from '../src/types/store.ts';
import {
  isPostgresEnabled,
  pgCreateCategory,
  pgCreateProduct,
  pgDeleteCategory,
  pgDeleteProduct,
  pgGetAdminPasswordHash,
  pgListCategories,
  pgListProducts,
  pgReorderCategories,
  pgSetAdminPasswordHash,
  pgUpdateCategory,
  pgUpdateProduct,
} from './postgres.ts';

interface StoreDatabase {
  adminPasswordHash: string | null;
  categories: StoreCategory[];
  products: StoreProduct[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'keno-store.json');

// Serialize writes so concurrent mutations never corrupt the JSON store
let writeQueue: Promise<void> = Promise.resolve();

function createSeedData(): StoreDatabase {
  const now = Date.now();
  const catTeesId = 'cat_tees';
  const catHoodiesId = 'cat_hoodies';
  const catEssentialsId = 'cat_essentials';

  const categories: StoreCategory[] = [
    {
      id: catTeesId,
      name: 'Signature Tees',
      sortOrder: 0,
      createdAt: new Date(now - 600000).toISOString(),
      updatedAt: new Date(now - 600000).toISOString(),
    },
    {
      id: catHoodiesId,
      name: 'Hoodies & Fleece',
      sortOrder: 1,
      createdAt: new Date(now - 500000).toISOString(),
      updatedAt: new Date(now - 500000).toISOString(),
    },
    {
      id: catEssentialsId,
      name: 'Coastal Essentials',
      sortOrder: 2,
      createdAt: new Date(now - 400000).toISOString(),
      updatedAt: new Date(now - 400000).toISOString(),
    },
  ];

  const products: StoreProduct[] = [
    {
      id: 'prod_seed_rose_tee',
      name: 'Sculpt Heavyweight Tee',
      description:
        'Flagship boxy silhouette crafted in 280gsm combed organic cotton with a soft blush pigment dye and structured ribbed neckline.',
      price: 64,
      coverImage: '/src/assets/images/keno_tee_rose_editorial_1798602950048.jpg',
      galleryImages: ['/src/assets/images/keno_tee_pearl_white_1798602948218.jpg'],
      videoUrl: null,
      categoryId: catTeesId,
      visibility: 'public',
      createdAt: new Date(now - 100000).toISOString(),
      updatedAt: new Date(now - 100000).toISOString(),
    },
    {
      id: 'prod_seed_pearl_tee',
      name: 'Pearl Seam Core Tee',
      description:
        'Pure alabaster 260gsm jersey accented with subtle rose interior neck tape and twin-needle shoulder topstitching.',
      price: 58,
      coverImage: '/src/assets/images/keno_tee_pearl_white_1798602948218.jpg',
      galleryImages: ['/src/assets/images/keno_tee_rose_editorial_1798602950048.jpg'],
      videoUrl: null,
      categoryId: catTeesId,
      visibility: 'public',
      createdAt: new Date(now - 180000).toISOString(),
      updatedAt: new Date(now - 180000).toISOString(),
    },
    {
      id: 'prod_seed_blush_hoodie',
      name: 'Atelier Fleece Hoodie',
      description:
        '420gsm brushed cotton fleece hoodie with a clean double-lined hood, matte hardware, and relaxed architectural proportions.',
      price: 118,
      coverImage: '/src/assets/images/keno_hoodie_blush_1798602949957.jpg',
      galleryImages: ['/src/assets/images/keno_crewneck_berry_1798602951710.jpg'],
      videoUrl: null,
      categoryId: catHoodiesId,
      visibility: 'public',
      createdAt: new Date(now - 220000).toISOString(),
      updatedAt: new Date(now - 220000).toISOString(),
    },
    {
      id: 'prod_seed_berry_crew',
      name: 'Berry Garment-Dyed Crew',
      description:
        '400gsm French terry sweatshirt washed for nuanced depth along every ribbed seam, built for effortless transitional layering.',
      price: 94,
      coverImage: '/src/assets/images/keno_crewneck_berry_1798602951710.jpg',
      galleryImages: ['/src/assets/images/keno_hoodie_blush_1798602949957.jpg'],
      videoUrl: null,
      categoryId: catHoodiesId,
      visibility: 'public',
      createdAt: new Date(now - 280000).toISOString(),
      updatedAt: new Date(now - 280000).toISOString(),
    },
    {
      id: 'prod_seed_varsity_k',
      name: 'Keno Varsity K Shirt',
      description:
        'Relaxed cotton-linen coastal button-up finished with our oversized collegiate K back emblem for day-to-night wear.',
      price: 84,
      coverImage: '/assets/aistudio/Gemini_Generated_Image_899ab9bff79e48cf_dd7d915a.jpeg',
      galleryImages: [
        '/assets/aistudio/Gemini_Generated_Image_0287161e89e1ec56_8ea81c02.jpeg',
      ],
      videoUrl: null,
      categoryId: catEssentialsId,
      visibility: 'public',
      createdAt: new Date(now - 340000).toISOString(),
      updatedAt: new Date(now - 340000).toISOString(),
    },
  ];

  return {
    adminPasswordHash: null,
    categories,
    products,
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
  const filtered = options.includePrivate
    ? db.products
    : db.products.filter((p) => p.visibility === 'public');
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
    if (input.categoryId !== undefined) {
      target.categoryId =
        input.categoryId && db.categories.some((c) => c.id === input.categoryId)
          ? input.categoryId
          : null;
    }

    target.updatedAt = new Date().toISOString();
    return target;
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
