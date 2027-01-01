-- Keno Store — Supabase PostgreSQL Schema
-- Automatically created on server startup when SUPABASE_DB_URL is set.
-- No demo categories or products are inserted.

create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
  sizes text[] not null default '{}',
  color_variants jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.media_files (
  id text primary key,
  mime_type text not null,
  data bytea not null,
  size_bytes integer not null,
  created_at timestamptz not null default now()
);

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

create table if not exists public.user_sessions (
  token_hash text primary key,
  user_id text not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_carts (
  user_id text primary key references public.users(id) on delete cascade,
  items_json jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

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
  subtotal numeric(10, 2) not null default 0 check (subtotal >= 0),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  total numeric(10, 2) not null default 0 check (total >= 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  email_sent_customer boolean not null default false,
  email_sent_store boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_categories_sort_order on public.categories (sort_order asc);
create index if not exists idx_products_category_id on public.products (category_id);
create index if not exists idx_products_created_at on public.products (created_at desc);
create index if not exists idx_products_visibility on public.products (visibility);
create index if not exists idx_user_sessions_user_id on public.user_sessions (user_id);
create index if not exists idx_orders_user_id on public.orders (user_id);
create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_status on public.orders (status);
