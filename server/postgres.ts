import crypto from 'node:crypto';
import pg from 'pg';
import type {
  ProductVisibility,
  StoreCategory,
  StoreProduct,
} from '../src/types/store.ts';

const { Pool } = pg;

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

export interface StoredMedia {
  mimeType: string;
  data: Buffer;
}

let pool: pg.Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

export function getSupabaseDbUrl(): string {
  const raw = process.env.SUPABASE_DB_URL?.trim() ?? '';
  if (raw) return raw;
  return process.env.DATABASE_URL?.trim() ?? '';
}

export function isPostgresEnabled(): boolean {
  return Boolean(getSupabaseDbUrl());
}

function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = getSupabaseDbUrl();
    if (!connectionString) {
      throw new Error('SUPABASE_DB_URL is not configured.');
    }
    const rejectUnauthorized =
      process.env.SUPABASE_SSL_REJECT_UNAUTHORIZED !== 'false';
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');

    pool = new Pool({
      connectionString,
      max: 8,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? false : { rejectUnauthorized },
    });
  }
  return pool;
}

function mapCategoryRow(row: Record<string, unknown>): StoreCategory {
  return {
    id: String(row.id),
    name: String(row.name),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

function mapProductRow(row: Record<string, unknown>): StoreProduct {
  const galleryRaw = row.gallery_images;
  const galleryImages = Array.isArray(galleryRaw)
    ? galleryRaw.filter((item): item is string => typeof item === 'string')
    : [];
  const vis: ProductVisibility = row.visibility === 'private' ? 'private' : 'public';

  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ''),
    price: Number(row.price ?? 0),
    coverImage: String(row.cover_image ?? ''),
    galleryImages,
    videoUrl: typeof row.video_url === 'string' && row.video_url ? row.video_url : null,
    categoryId:
      typeof row.category_id === 'string' && row.category_id ? row.category_id : null,
    visibility: vis,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

async function runAutoSetup(): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query(`
      create table if not exists public.app_settings (
        key text primary key,
        value text not null,
        updated_at timestamptz not null default now()
      );
    `);

    await client.query(`
      create table if not exists public.categories (
        id text primary key,
        name text not null,
        sort_order integer not null default 0,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
    `);

    await client.query(`
      create table if not exists public.products (
        id text primary key,
        name text not null,
        description text not null default '',
        price numeric(10, 2) not null default 0 check (price >= 0),
        cover_image text not null default '',
        gallery_images text[] not null default '{}',
        video_url text,
        category_id text references public.categories(id) on delete set null,
        visibility text not null default 'public' check (visibility in ('public', 'private')),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
    `);

    await client.query(`
      create table if not exists public.media_files (
        id text primary key,
        mime_type text not null,
        data bytea not null,
        size_bytes integer not null,
        created_at timestamptz not null default now()
      );
    `);

    await client.query(`
      create index if not exists idx_categories_sort_order on public.categories (sort_order asc);
      create index if not exists idx_products_category_id on public.products (category_id);
      create index if not exists idx_products_created_at on public.products (created_at desc);
      create index if not exists idx_products_visibility on public.products (visibility);
    `);

    // One-time initial seed guarded by sentinel key so user deletions stick forever
    const sentinel = await client.query(
      `select value from public.app_settings where key = $1`,
      ['initial_seed_done']
    );
    if (sentinel.rowCount === 0) {
      const catCountRes = await client.query(`select count(*)::int as cnt from public.categories`);
      const prodCountRes = await client.query(`select count(*)::int as cnt from public.products`);
      const catCount = Number(catCountRes.rows[0]?.cnt ?? 0);
      const prodCount = Number(prodCountRes.rows[0]?.cnt ?? 0);

      if (catCount === 0 && prodCount === 0) {
        await client.query('begin');
        try {
          const now = Date.now();
          const seedCategories = [
            { id: 'cat_tees', name: 'Signature Tees', sortOrder: 0, offset: 600000 },
            { id: 'cat_hoodies', name: 'Hoodies & Fleece', sortOrder: 1, offset: 500000 },
            { id: 'cat_essentials', name: 'Coastal Essentials', sortOrder: 2, offset: 400000 },
          ];
          for (const c of seedCategories) {
            const ts = new Date(now - c.offset).toISOString();
            await client.query(
              `insert into public.categories (id, name, sort_order, created_at, updated_at)
               values ($1, $2, $3, $4, $4)
               on conflict (id) do nothing`,
              [c.id, c.name, c.sortOrder, ts]
            );
          }

          const seedProducts = [
            {
              id: 'prod_seed_rose_tee',
              name: 'Sculpt Heavyweight Tee',
              description:
                'Flagship boxy silhouette crafted in 280gsm combed organic cotton with a soft blush pigment dye and structured ribbed neckline.',
              price: 64,
              coverImage: '/src/assets/images/keno_tee_rose_editorial_1798602950048.jpg',
              galleryImages: ['/src/assets/images/keno_tee_pearl_white_1798602948218.jpg'],
              categoryId: 'cat_tees',
              offset: 100000,
            },
            {
              id: 'prod_seed_pearl_tee',
              name: 'Pearl Seam Core Tee',
              description:
                'Pure alabaster 260gsm jersey accented with subtle rose interior neck tape and twin-needle shoulder topstitching.',
              price: 58,
              coverImage: '/src/assets/images/keno_tee_pearl_white_1798602948218.jpg',
              galleryImages: ['/src/assets/images/keno_tee_rose_editorial_1798602950048.jpg'],
              categoryId: 'cat_tees',
              offset: 180000,
            },
            {
              id: 'prod_seed_blush_hoodie',
              name: 'Atelier Fleece Hoodie',
              description:
                '420gsm brushed cotton fleece hoodie with a clean double-lined hood, matte hardware, and relaxed architectural proportions.',
              price: 118,
              coverImage: '/src/assets/images/keno_hoodie_blush_1798602949957.jpg',
              galleryImages: ['/src/assets/images/keno_crewneck_berry_1798602951710.jpg'],
              categoryId: 'cat_hoodies',
              offset: 220000,
            },
            {
              id: 'prod_seed_berry_crew',
              name: 'Berry Garment-Dyed Crew',
              description:
                '400gsm French terry sweatshirt washed for nuanced depth along every ribbed seam, built for effortless transitional layering.',
              price: 94,
              coverImage: '/src/assets/images/keno_crewneck_berry_1798602951710.jpg',
              galleryImages: ['/src/assets/images/keno_hoodie_blush_1798602949957.jpg'],
              categoryId: 'cat_hoodies',
              offset: 280000,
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
              categoryId: 'cat_essentials',
              offset: 340000,
            },
          ];

          for (const p of seedProducts) {
            const ts = new Date(now - p.offset).toISOString();
            await client.query(
              `insert into public.products
               (id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, created_at, updated_at)
               values ($1, $2, $3, $4, $5, $6, null, $7, 'public', $8, $8)
               on conflict (id) do nothing`,
              [
                p.id,
                p.name,
                p.description,
                p.price,
                p.coverImage,
                p.galleryImages,
                p.categoryId,
                ts,
              ]
            );
          }

          await client.query(
            `insert into public.app_settings (key, value) values ($1, $2) on conflict (key) do nothing`,
            ['initial_seed_done', 'true']
          );
          await client.query('commit');
        } catch (err) {
          await client.query('rollback');
          throw err;
        }
      } else {
        await client.query(
          `insert into public.app_settings (key, value) values ($1, $2) on conflict (key) do nothing`,
          ['initial_seed_done', 'true']
        );
      }
    }
  } finally {
    client.release();
  }
}

export async function ensurePostgresReady(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = runAutoSetup().catch((err) => {
      // Clear cached promise on failure so the next request can retry cleanly
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
}

export async function pgGetAdminPasswordHash(): Promise<string | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select value from public.app_settings where key = $1`,
    ['admin_password_hash']
  );
  return typeof res.rows[0]?.value === 'string' ? res.rows[0].value : null;
}

export async function pgSetAdminPasswordHash(hash: string): Promise<boolean> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `insert into public.app_settings (key, value)
     values ($1, $2)
     on conflict (key) do nothing
     returning key`,
    ['admin_password_hash', hash]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function pgListCategories(): Promise<StoreCategory[]> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select id, name, sort_order, created_at, updated_at
     from public.categories
     order by sort_order asc, created_at asc`
  );
  return res.rows.map((r) => mapCategoryRow(r as Record<string, unknown>));
}

export async function pgCreateCategory(name: string): Promise<StoreCategory> {
  await ensurePostgresReady();
  const id = `cat_${crypto.randomBytes(8).toString('hex')}`;
  const res = await getPool().query(
    `insert into public.categories (id, name, sort_order)
     values ($1, $2, coalesce((select max(sort_order) + 1 from public.categories), 0))
     returning id, name, sort_order, created_at, updated_at`,
    [id, name]
  );
  return mapCategoryRow(res.rows[0] as Record<string, unknown>);
}

export async function pgUpdateCategory(
  id: string,
  name: string
): Promise<StoreCategory | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `update public.categories
     set name = $1, updated_at = now()
     where id = $2
     returning id, name, sort_order, created_at, updated_at`,
    [name, id]
  );
  if (res.rowCount === 0) return null;
  return mapCategoryRow(res.rows[0] as Record<string, unknown>);
}

export async function pgReorderCategories(
  orderedIds: string[]
): Promise<StoreCategory[]> {
  await ensurePostgresReady();
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const existingRes = await client.query(
      `select id from public.categories order by sort_order asc, created_at asc`
    );
    const existingIds = existingRes.rows.map((r) => String(r.id));
    const idSet = new Set(existingIds);
    const seen = new Set<string>();
    const cleanOrder: string[] = [];

    for (const id of orderedIds) {
      if (idSet.has(id) && !seen.has(id)) {
        cleanOrder.push(id);
        seen.add(id);
      }
    }
    for (const id of existingIds) {
      if (!seen.has(id)) cleanOrder.push(id);
    }

    for (let i = 0; i < cleanOrder.length; i++) {
      await client.query(
        `update public.categories set sort_order = $1, updated_at = now() where id = $2`,
        [i, cleanOrder[i]]
      );
    }
    await client.query('commit');
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
  return pgListCategories();
}

export async function pgDeleteCategory(id: string): Promise<boolean> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `delete from public.categories where id = $1`,
    [id]
  );
  if ((res.rowCount ?? 0) === 0) return false;

  // Compact sort_order values cleanly
  const remaining = await pgListCategories();
  if (remaining.length > 0) {
    await pgReorderCategories(remaining.map((c) => c.id));
  }
  return true;
}

export async function pgListProducts(options: {
  includePrivate: boolean;
}): Promise<StoreProduct[]> {
  await ensurePostgresReady();
  const res = options.includePrivate
    ? await getPool().query(
        `select id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, created_at, updated_at
         from public.products
         order by created_at desc`
      )
    : await getPool().query(
        `select id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, created_at, updated_at
         from public.products
         where visibility = 'public'
         order by created_at desc`
      );
  return res.rows.map((r) => mapProductRow(r as Record<string, unknown>));
}

export async function pgCreateProduct(input: ProductInput): Promise<StoreProduct> {
  await ensurePostgresReady();
  const id = `prod_${crypto.randomBytes(8).toString('hex')}`;

  let validCatId: string | null = null;
  if (input.categoryId) {
    const check = await getPool().query(
      `select id from public.categories where id = $1`,
      [input.categoryId]
    );
    validCatId = (check.rowCount ?? 0) > 0 ? input.categoryId : null;
  }

  const res = await getPool().query(
    `insert into public.products
     (id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     returning id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, created_at, updated_at`,
    [
      id,
      input.name,
      input.description,
      input.price,
      input.coverImage,
      input.galleryImages,
      input.videoUrl,
      validCatId,
      input.visibility,
    ]
  );
  return mapProductRow(res.rows[0] as Record<string, unknown>);
}

export async function pgUpdateProduct(
  id: string,
  input: Partial<ProductInput>
): Promise<StoreProduct | null> {
  await ensurePostgresReady();
  const existingRes = await getPool().query(
    `select id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, created_at, updated_at
     from public.products
     where id = $1`,
    [id]
  );
  if ((existingRes.rowCount ?? 0) === 0) return null;
  const current = mapProductRow(existingRes.rows[0] as Record<string, unknown>);

  let nextCategoryId = current.categoryId;
  if (input.categoryId !== undefined) {
    if (input.categoryId) {
      const check = await getPool().query(
        `select id from public.categories where id = $1`,
        [input.categoryId]
      );
      nextCategoryId = (check.rowCount ?? 0) > 0 ? input.categoryId : null;
    } else {
      nextCategoryId = null;
    }
  }

  const res = await getPool().query(
    `update public.products
     set name = $1,
         description = $2,
         price = $3,
         cover_image = $4,
         gallery_images = $5,
         video_url = $6,
         category_id = $7,
         visibility = $8,
         updated_at = now()
     where id = $9
     returning id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, created_at, updated_at`,
    [
      input.name ?? current.name,
      input.description ?? current.description,
      input.price ?? current.price,
      input.coverImage ?? current.coverImage,
      input.galleryImages ?? current.galleryImages,
      input.videoUrl !== undefined ? input.videoUrl : current.videoUrl,
      nextCategoryId,
      input.visibility ?? current.visibility,
      id,
    ]
  );
  return mapProductRow(res.rows[0] as Record<string, unknown>);
}

export async function pgDeleteProduct(id: string): Promise<boolean> {
  await ensurePostgresReady();
  const res = await getPool().query(`delete from public.products where id = $1`, [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function pgSaveMediaFile(
  id: string,
  mimeType: string,
  data: Buffer
): Promise<void> {
  await ensurePostgresReady();
  await getPool().query(
    `insert into public.media_files (id, mime_type, data, size_bytes)
     values ($1, $2, $3, $4)`,
    [id, mimeType, data, data.length]
  );
}

export async function pgGetMediaFile(id: string): Promise<StoredMedia | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select mime_type, data from public.media_files where id = $1`,
    [id]
  );
  if ((res.rowCount ?? 0) === 0) return null;
  return {
    mimeType: String(res.rows[0].mime_type),
    data: res.rows[0].data as Buffer,
  };
}
