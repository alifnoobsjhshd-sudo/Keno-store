-- Keno Store — Supabase PostgreSQL Schema
-- Matches the exact shape used by server/db.ts so you can swap storage directly.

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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_categories_sort_order on public.categories (sort_order asc);
create index if not exists idx_products_category_id on public.products (category_id);
create index if not exists idx_products_created_at on public.products (created_at desc);
create index if not exists idx_products_visibility on public.products (visibility);
