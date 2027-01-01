import crypto from 'node:crypto';
import pg from 'pg';
import type {
  CustomerAuthProvider,
  CustomerUser,
  DeliveryArea,
  OrderItem,
  OrderStatus,
  ProductColorVariant,
  ProductVisibility,
  StoreCategory,
  StoreOrder,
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
  sizes: string[];
  colorVariants: ProductColorVariant[];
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

function buildPoolConfig(connectionString: string): pg.PoolConfig {
  let cleanUrl = connectionString;
  let hostname = '';

  try {
    const parsed = new URL(connectionString);
    hostname = parsed.hostname.toLowerCase();
    // Strip sslmode/ssl params so pg doesn't override our explicit SSL config
    parsed.searchParams.delete('sslmode');
    parsed.searchParams.delete('sslcert');
    parsed.searchParams.delete('sslkey');
    parsed.searchParams.delete('sslrootcert');
    parsed.searchParams.delete('uselibpqcompat');
    cleanUrl = parsed.toString();
  } catch {
    // Keep raw string if URL parsing fails so pg reports the connection error
  }

  const isLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');

  // Supabase pooler hosts use a cert chain that fails Node's default trust store
  // unless the user provides a custom CA or explicitly opts into strict checks.
  const strictSsl = process.env.SUPABASE_SSL_REJECT_UNAUTHORIZED === 'true';

  return {
    connectionString: cleanUrl,
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 12_000,
    ssl: isLocal ? false : { rejectUnauthorized: strictSsl },
  };
}

export function describeDbError(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;
  const code = 'code' in err && typeof err.code === 'string' ? err.code : '';
  const message = err instanceof Error ? err.message : '';

  if (code === '28P01') {
    return 'Database authentication failed. Check the password in SUPABASE_DB_URL.';
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return 'Could not reach the database host. Verify your SUPABASE_DB_URL.';
  }
  if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || message.includes('timeout')) {
    return 'Database connection timed out. Use the Supabase Session Pooler URL.';
  }
  if (
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    message.toLowerCase().includes('certificate')
  ) {
    return 'Database SSL connection failed. Check your Supabase connection string.';
  }
  if (code === '42501') {
    return 'Database user lacks permission to modify tables.';
  }
  return fallback;
}

function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = getSupabaseDbUrl();
    if (!connectionString) {
      throw new Error('SUPABASE_DB_URL is not configured.');
    }
    pool = new Pool(buildPoolConfig(connectionString));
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
  const sizesRaw = row.sizes;
  const sizes = Array.isArray(sizesRaw)
    ? sizesRaw.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
    : [];
  const variantsRaw = row.color_variants;
  const colorVariants: ProductColorVariant[] = Array.isArray(variantsRaw)
    ? variantsRaw
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .map((v, idx) => ({
          id: typeof v.id === 'string' && v.id ? v.id : `var_${idx}`,
          name: typeof v.name === 'string' ? v.name : '',
          hex: typeof v.hex === 'string' ? v.hex : '#1e293b',
          imageUrl: typeof v.imageUrl === 'string' ? v.imageUrl : '',
        }))
        .filter((v) => v.name.trim().length > 0)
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
    sizes,
    colorVariants,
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
      create table if not exists public.users (
        id text primary key,
        email text not null unique,
        name text not null,
        password_hash text,
        provider text not null default 'email' check (provider in ('email', 'google', 'facebook')),
        provider_id text,
        avatar_url text,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
    `);

    await client.query(`
      create table if not exists public.user_sessions (
        token_hash text primary key,
        user_id text not null references public.users(id) on delete cascade,
        expires_at timestamptz not null,
        created_at timestamptz not null default now()
      );
    `);

    await client.query(`
      create table if not exists public.user_carts (
        user_id text primary key references public.users(id) on delete cascade,
        items_json jsonb not null default '[]'::jsonb,
        updated_at timestamptz not null default now()
      );
    `);

    await client.query(`
      create table if not exists public.orders (
        id text primary key,
        order_number text not null unique,
        user_id text not null references public.users(id) on delete cascade,
        customer_email text not null,
        customer_name text not null,
        phone text not null,
        division text not null default '',
        district text not null default '',
        upazila text not null default '',
        postcode text not null default '',
        delivery_area text not null default 'confirm_on_call',
        delivery_address text not null,
        notes text not null default '',
        items_json jsonb not null default '[]'::jsonb,
        subtotal numeric(10, 2) not null default 0,
        delivery_fee numeric(10, 2) not null default 0,
        total numeric(10, 2) not null default 0,
        status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
        email_sent_customer boolean not null default false,
        email_sent_store boolean not null default false,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
    `);

    // Safe idempotent column migrations for existing Supabase deployments
    await client.query(`alter table public.products add column if not exists sizes text[] not null default '{}'`);
    await client.query(`alter table public.products add column if not exists color_variants jsonb not null default '[]'::jsonb`);
    await client.query(`alter table public.orders add column if not exists division text not null default ''`);
    await client.query(`alter table public.orders add column if not exists district text not null default ''`);
    await client.query(`alter table public.orders add column if not exists upazila text not null default ''`);
    await client.query(`alter table public.orders add column if not exists postcode text not null default ''`);
    await client.query(`alter table public.orders drop constraint if exists orders_delivery_area_check`);

    // Execute index statements individually for transaction pooler compatibility
    await client.query(
      `create index if not exists idx_categories_sort_order on public.categories (sort_order asc)`
    );
    await client.query(
      `create index if not exists idx_products_category_id on public.products (category_id)`
    );
    await client.query(
      `create index if not exists idx_products_created_at on public.products (created_at desc)`
    );
    await client.query(
      `create index if not exists idx_products_visibility on public.products (visibility)`
    );
    await client.query(
      `create index if not exists idx_users_email on public.users (email)`
    );
    await client.query(
      `create index if not exists idx_user_sessions_user_id on public.user_sessions (user_id)`
    );
    await client.query(
      `create index if not exists idx_orders_user_id on public.orders (user_id)`
    );
    await client.query(
      `create index if not exists idx_orders_created_at on public.orders (created_at desc)`
    );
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
        `select id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, sizes, color_variants, created_at, updated_at
         from public.products
         order by created_at desc`
      )
    : await getPool().query(
        `select id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, sizes, color_variants, created_at, updated_at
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
     (id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, sizes, color_variants)
     values ($1, $2, $3, $4, $5, $6::text[], $7, $8, $9, $10::text[], $11::jsonb)
     returning id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, sizes, color_variants, created_at, updated_at`,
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
      input.sizes,
      JSON.stringify(input.colorVariants),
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
    `select id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, sizes, color_variants, created_at, updated_at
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
         gallery_images = $5::text[],
         video_url = $6,
         category_id = $7,
         visibility = $8,
         sizes = $9::text[],
         color_variants = $10::jsonb,
         updated_at = now()
     where id = $11
     returning id, name, description, price, cover_image, gallery_images, video_url, category_id, visibility, sizes, color_variants, created_at, updated_at`,
    [
      input.name ?? current.name,
      input.description ?? current.description,
      input.price ?? current.price,
      input.coverImage ?? current.coverImage,
      input.galleryImages ?? current.galleryImages,
      input.videoUrl !== undefined ? input.videoUrl : current.videoUrl,
      nextCategoryId,
      input.visibility ?? current.visibility,
      input.sizes ?? current.sizes,
      JSON.stringify(input.colorVariants ?? current.colorVariants),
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

// --- USERS, SESSIONS, CARTS & ORDERS ---

function mapUserRow(row: Record<string, unknown>): CustomerUser {
  const providerRaw = String(row.provider ?? 'email');
  const provider: CustomerAuthProvider =
    providerRaw === 'google' || providerRaw === 'facebook' ? providerRaw : 'email';
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    provider,
    avatarUrl:
      typeof row.avatar_url === 'string' && row.avatar_url ? row.avatar_url : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

function mapOrderRow(row: Record<string, unknown>): StoreOrder {
  const areaRaw = String(row.delivery_area ?? 'confirm_on_call');
  const deliveryArea: DeliveryArea =
    areaRaw === 'outside_dhaka'
      ? 'outside_dhaka'
      : areaRaw === 'inside_dhaka'
      ? 'inside_dhaka'
      : 'confirm_on_call';
  const statusRaw = String(row.status ?? 'pending');
  const status: OrderStatus =
    statusRaw === 'confirmed' ||
    statusRaw === 'completed' ||
    statusRaw === 'cancelled'
      ? statusRaw
      : 'pending';
  const rawItems = row.items_json;
  const items: OrderItem[] = Array.isArray(rawItems) ? (rawItems as OrderItem[]) : [];

  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    customerEmail: String(row.customer_email),
    customerName: String(row.customer_name),
    phone: String(row.phone),
    division: String(row.division ?? ''),
    district: String(row.district ?? ''),
    upazila: String(row.upazila ?? ''),
    postcode: String(row.postcode ?? ''),
    deliveryArea,
    deliveryAddress: String(row.delivery_address),
    notes: String(row.notes ?? ''),
    items,
    subtotal: Number(row.subtotal ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    total: Number(row.total ?? 0),
    status,
    emailSentCustomer: Boolean(row.email_sent_customer),
    emailSentStore: Boolean(row.email_sent_store),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

export interface CreateUserInput {
  email: string;
  name: string;
  passwordHash: string | null;
  provider: CustomerAuthProvider;
  providerId?: string | null;
  avatarUrl?: string | null;
}

export async function pgCreateUser(input: CreateUserInput): Promise<CustomerUser> {
  await ensurePostgresReady();
  const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const res = await getPool().query(
    `insert into public.users (id, email, name, password_hash, provider, provider_id, avatar_url)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id, email, name, provider, avatar_url, created_at`,
    [
      id,
      input.email.toLowerCase(),
      input.name,
      input.passwordHash,
      input.provider,
      input.providerId ?? null,
      input.avatarUrl ?? null,
    ]
  );
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function pgFindUserByEmail(
  email: string
): Promise<{ user: CustomerUser; passwordHash: string | null } | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select id, email, name, password_hash, provider, avatar_url, created_at
     from public.users
     where email = $1`,
    [email.toLowerCase()]
  );
  if ((res.rowCount ?? 0) === 0) return null;
  const row = res.rows[0] as Record<string, unknown>;
  return {
    user: mapUserRow(row),
    passwordHash: typeof row.password_hash === 'string' ? row.password_hash : null,
  };
}

export async function pgFindUserById(id: string): Promise<CustomerUser | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select id, email, name, provider, avatar_url, created_at
     from public.users
     where id = $1`,
    [id]
  );
  if ((res.rowCount ?? 0) === 0) return null;
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function pgUpsertOAuthUser(input: {
  provider: 'google' | 'facebook';
  providerId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}): Promise<CustomerUser> {
  await ensurePostgresReady();
  const email = input.email.toLowerCase();
  const existing = await getPool().query(
    `select id, email, name, provider, avatar_url, created_at
     from public.users
     where email = $1`,
    [email]
  );
  if ((existing.rowCount ?? 0) > 0) {
    const id = String(existing.rows[0].id);
    const updated = await getPool().query(
      `update public.users
       set name = case when coalesce(name, '') = '' then $1 else name end,
           avatar_url = coalesce($2, avatar_url),
           updated_at = now()
       where id = $3
       returning id, email, name, provider, avatar_url, created_at`,
      [input.name, input.avatarUrl, id]
    );
    return mapUserRow(updated.rows[0] as Record<string, unknown>);
  }
  return pgCreateUser({
    email,
    name: input.name,
    passwordHash: null,
    provider: input.provider,
    providerId: input.providerId,
    avatarUrl: input.avatarUrl,
  });
}

export async function pgCreateUserSession(
  tokenHash: string,
  userId: string,
  expiresAtIso: string
): Promise<void> {
  await ensurePostgresReady();
  await getPool().query(
    `insert into public.user_sessions (token_hash, user_id, expires_at)
     values ($1, $2, $3::timestamptz)`,
    [tokenHash, userId, expiresAtIso]
  );
}

export async function pgGetUserBySessionTokenHash(
  tokenHash: string
): Promise<CustomerUser | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select u.id, u.email, u.name, u.provider, u.avatar_url, u.created_at, s.expires_at
     from public.user_sessions s
     join public.users u on u.id = s.user_id
     where s.token_hash = $1`,
    [tokenHash]
  );
  if ((res.rowCount ?? 0) === 0) return null;
  const row = res.rows[0] as Record<string, unknown>;
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    await getPool().query(`delete from public.user_sessions where token_hash = $1`, [
      tokenHash,
    ]);
    return null;
  }
  return mapUserRow(row);
}

export async function pgDeleteUserSession(tokenHash: string): Promise<void> {
  await ensurePostgresReady();
  await getPool().query(`delete from public.user_sessions where token_hash = $1`, [
    tokenHash,
  ]);
}

export async function pgGetUserCart(userId: string): Promise<OrderItem[]> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select items_json from public.user_carts where user_id = $1`,
    [userId]
  );
  if ((res.rowCount ?? 0) === 0) return [];
  const raw = res.rows[0].items_json;
  return Array.isArray(raw) ? (raw as OrderItem[]) : [];
}

export async function pgSaveUserCart(
  userId: string,
  items: OrderItem[]
): Promise<OrderItem[]> {
  await ensurePostgresReady();
  await getPool().query(
    `insert into public.user_carts (user_id, items_json, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (user_id)
     do update set items_json = excluded.items_json, updated_at = now()`,
    [userId, JSON.stringify(items)]
  );
  return items;
}

export async function pgCreateOrder(
  order: Omit<StoreOrder, 'createdAt' | 'updatedAt'>
): Promise<StoreOrder> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `insert into public.orders (
       id, order_number, user_id, customer_email, customer_name, phone,
       division, district, upazila, postcode,
       delivery_area, delivery_address, notes, items_json,
       subtotal, delivery_fee, total, status, email_sent_customer, email_sent_store
     ) values (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10,
       $11, $12, $13, $14::jsonb,
       $15, $16, $17, $18, $19, $20
     )
     returning *`,
    [
      order.id,
      order.orderNumber,
      order.userId,
      order.customerEmail,
      order.customerName,
      order.phone,
      order.division,
      order.district,
      order.upazila,
      order.postcode,
      order.deliveryArea,
      order.deliveryAddress,
      order.notes,
      JSON.stringify(order.items),
      order.subtotal,
      order.deliveryFee,
      order.total,
      order.status,
      order.emailSentCustomer,
      order.emailSentStore,
    ]
  );
  return mapOrderRow(res.rows[0] as Record<string, unknown>);
}

export async function pgListOrdersByUser(userId: string): Promise<StoreOrder[]> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select * from public.orders where user_id = $1 order by created_at desc`,
    [userId]
  );
  return res.rows.map((r) => mapOrderRow(r as Record<string, unknown>));
}

export async function pgListAllOrders(): Promise<StoreOrder[]> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `select * from public.orders order by created_at desc`
  );
  return res.rows.map((r) => mapOrderRow(r as Record<string, unknown>));
}

export async function pgUpdateOrderStatus(
  id: string,
  status: OrderStatus
): Promise<StoreOrder | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `update public.orders
     set status = $1, updated_at = now()
     where id = $2
     returning *`,
    [status, id]
  );
  if ((res.rowCount ?? 0) === 0) return null;
  return mapOrderRow(res.rows[0] as Record<string, unknown>);
}

export async function pgUpdateOrderEmailFlags(
  id: string,
  emailSentCustomer: boolean,
  emailSentStore: boolean
): Promise<StoreOrder | null> {
  await ensurePostgresReady();
  const res = await getPool().query(
    `update public.orders
     set email_sent_customer = $1, email_sent_store = $2, updated_at = now()
     where id = $3
     returning *`,
    [emailSentCustomer, emailSentStore, id]
  );
  if ((res.rowCount ?? 0) === 0) return null;
  return mapOrderRow(res.rows[0] as Record<string, unknown>);
}

