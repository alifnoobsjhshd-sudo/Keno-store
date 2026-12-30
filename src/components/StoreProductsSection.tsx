import { useMemo } from 'react';
import { Film, Plus } from 'lucide-react';
import type { StoreCategory, StoreProduct } from '../types/store';

interface StoreProductsSectionProps {
  categories: StoreCategory[];
  products: StoreProduct[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  onSelectProduct: (product: StoreProduct) => void;
  onQuickAdd: (product: StoreProduct) => void;
  onOpenAdmin: () => void;
}

function formatPrice(value: number): string {
  return `$${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

export function StoreProductsSection({
  categories,
  products,
  loading,
  error,
  searchQuery,
  onSelectProduct,
  onQuickAdd,
  onOpenAdmin,
}: StoreProductsSectionProps) {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredProducts = useMemo(() => {
    if (!normalizedQuery) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(normalizedQuery) ||
        p.description.toLowerCase().includes(normalizedQuery)
    );
  }, [products, normalizedQuery]);

  const groupedSections = useMemo(() => {
    const groups = categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      items: filteredProducts.filter((p) => p.categoryId === cat.id),
    }));

    const knownCatIds = new Set(categories.map((c) => c.id));
    const unassigned = filteredProducts.filter(
      (p) => !p.categoryId || !knownCatIds.has(p.categoryId)
    );

    if (unassigned.length > 0) {
      groups.push({
        id: '__unassigned__',
        name: 'More Arrivals',
        items: unassigned,
      });
    }

    if (normalizedQuery) {
      return groups.filter((g) => g.items.length > 0);
    }

    return groups;
  }, [categories, filteredProducts, normalizedQuery]);

  return (
    <section
      id="products"
      className="relative w-full overflow-hidden bg-gradient-to-b from-[#fce7f3] via-[#fff7fb] to-[#ffffff] px-5 py-20 text-[#18181b] sm:px-8 sm:py-24 lg:px-12"
      aria-label="Keno Store Products Collection"
    >
      {/* Subtle balanced pink & blue ambient backdrops */}
      <div
        className="pointer-events-none absolute -left-24 top-24 h-[340px] w-[340px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(244,114,182,0.18) 0%, rgba(255,255,255,0) 74%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-24 bottom-24 h-[380px] w-[380px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(59,130,246,0.14) 0%, rgba(255,255,255,0) 74%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1440px]">
        <div className="mb-14 flex flex-col items-center text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#db2777]">
            Collection
          </p>
          <h2 className="font-display mt-2 text-[clamp(2.1rem,4vw,3.5rem)] font-black italic leading-[0.98] tracking-[-0.03em] text-[#18181b]">
            Shop the{' '}
            <span className="bg-gradient-to-r from-[#ec4899] to-[#2563eb] bg-clip-text text-transparent">
              Store
            </span>
          </h2>
          {normalizedQuery && (
            <p className="mt-3 text-sm text-[#52525b]">
              Showing results for &ldquo;<span className="font-semibold">{searchQuery}</span>&rdquo;
            </p>
          )}
        </div>

        {loading && (
          <div className="flex justify-center py-20">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#3b82f6]/30 border-t-[#2563eb]" />
          </div>
        )}

        {error && !loading && (
          <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-center text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {!loading && !error && groupedSections.length === 0 && (
          <div className="mx-auto max-w-md rounded-3xl border border-white/90 bg-white/75 px-6 py-12 text-center shadow-[0_20px_48px_-24px_rgba(37,99,235,0.16)] backdrop-blur-xl">
            <p className="font-display text-lg font-bold text-[#18181b]">
              {normalizedQuery ? 'No matching pieces found' : 'Products coming soon'}
            </p>
            <p className="mt-1.5 text-sm text-[#64748b]">
              {normalizedQuery
                ? 'Try clearing your search to browse every category.'
                : 'Add categories and publish products from the admin panel.'}
            </p>
            {!normalizedQuery && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="glass-btn glass-btn-blue-liquid-active mt-5 inline-flex h-11 items-center rounded-2xl px-6 text-xs font-bold uppercase tracking-[0.14em]"
              >
                Open Admin
              </button>
            )}
          </div>
        )}

        {!loading && !error && groupedSections.length > 0 && (
          <div className="space-y-16 sm:space-y-20">
            {groupedSections.map((group) => (
              <div key={group.id}>
                {/* Category Heading */}
                <div className="mb-7 flex items-baseline justify-between gap-4 border-b border-[#f9a8d4]/45 pb-3.5">
                  <div className="flex items-center gap-3">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-gradient-to-br from-[#3b82f6] to-[#ec4899]"
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-[clamp(1.5rem,2.6vw,2.2rem)] font-black italic tracking-[-0.02em] text-[#18181b]">
                      {group.name}
                    </h3>
                  </div>
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#64748b] tabular-nums">
                    {group.items.length} {group.items.length === 1 ? 'Item' : 'Items'}
                  </span>
                </div>

                {group.items.length === 0 ? (
                  <p className="py-6 text-sm text-[#64748b]">New pieces arriving soon.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {group.items.map((product) => (
                      <article
                        key={product.id}
                        className="group flex flex-col overflow-hidden rounded-3xl border border-white/90 bg-white/80 shadow-[0_18px_40px_-24px_rgba(37,99,235,0.18),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_26px_54px_-22px_rgba(37,99,235,0.28)]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="relative aspect-[4/5] w-full overflow-hidden bg-[#fce7f3]/60 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]"
                          aria-label={`View ${product.name}`}
                        >
                          <img
                            src={product.coverImage}
                            alt={product.name}
                            className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                          />
                          {product.videoUrl && (
                            <span className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-xl bg-[#1d4ed8]/85 text-white backdrop-blur-md">
                              <Film className="h-4 w-4" />
                            </span>
                          )}
                        </button>

                        <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                          <div>
                            <button
                              type="button"
                              onClick={() => onSelectProduct(product)}
                              className="text-left focus:outline-none"
                            >
                              <h4 className="font-display text-lg font-extrabold leading-snug tracking-tight text-[#18181b] transition-colors group-hover:text-[#1d4ed8]">
                                {product.name}
                              </h4>
                            </button>
                            {product.description && (
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#64748b]">
                                {product.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span className="font-display text-xl font-extrabold text-[#18181b] tabular-nums">
                              {formatPrice(product.price)}
                            </span>

                            <button
                              type="button"
                              onClick={() => onQuickAdd(product)}
                              className="glass-btn glass-btn-blue-liquid inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-[11px] font-bold uppercase tracking-[0.12em] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
