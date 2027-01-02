import { useMemo, useState } from 'react';
import { Film, Plus } from 'lucide-react';
import { formatTaka } from '../utils/currency';
import type {
  ProductColorVariant,
  StoreCategory,
  StoreProduct,
} from '../types/store';

interface StoreProductsSectionProps {
  categories: StoreCategory[];
  products: StoreProduct[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  onSelectProduct: (
    product: StoreProduct,
    selectedVariant: ProductColorVariant | null
  ) => void;
  onQuickAdd: (
    product: StoreProduct,
    sourceEl: HTMLElement | null,
    selectedVariant: ProductColorVariant | null
  ) => void;
  onOpenAdmin: () => void;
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
  const [selectedVariantByProd, setSelectedVariantByProd] = useState<
    Record<string, string>
  >({});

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

  const getActiveVariant = (product: StoreProduct): ProductColorVariant | null => {
    const variants = Array.isArray(product.colorVariants)
      ? product.colorVariants
      : [];
    if (variants.length === 0) return null;
    const chosenId = selectedVariantByProd[product.id];
    if (!chosenId) return null;
    return variants.find((v) => v.id === chosenId) ?? null;
  };

  return (
    <section
      id="products"
      className="relative w-full overflow-hidden bg-gradient-to-b from-[#0b0c12] via-[#0e1018] to-[#08090e] px-3 py-16 text-white sm:px-6 sm:py-24 lg:px-10"
      aria-label="Keno Store Products Collection"
    >
      {/* Restrained dark atmospheric depth halos (scroll-parallax) */}
      <div
        data-parallax="0.55"
        className="pointer-events-none absolute -left-32 top-20 h-[400px] w-[400px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(59,130,246,0.13) 0%, rgba(59,130,246,0.05) 45%, rgba(11,12,18,0) 74%)',
        }}
        aria-hidden="true"
      />
      <div
        data-parallax="-0.45"
        className="pointer-events-none absolute -right-32 bottom-20 h-[400px] w-[400px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(236,72,153,0.11) 0%, rgba(236,72,153,0.04) 45%, rgba(11,12,18,0) 74%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1440px]">
        <div data-lusion-reveal className="mb-10 flex flex-col items-start text-left sm:mb-12">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#f472b6]">
            Collection
          </p>
          <h2 className="font-display mt-1.5 text-[clamp(1.9rem,3.6vw,3.1rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-white [text-wrap:balance]">
            Shop the{' '}
            <span className="bg-gradient-to-r from-[#f472b6] to-[#60a5fa] bg-clip-text text-transparent">
              Store
            </span>
          </h2>
          {normalizedQuery && (
            <p className="mt-2 text-xs text-slate-400 sm:text-sm">
              Showing results for &ldquo;<span className="font-semibold text-white">{searchQuery}</span>&rdquo;
            </p>
          )}
        </div>

        {loading && (
          <div className="flex justify-center py-20">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#60a5fa]" />
          </div>
        )}

        {error && !loading && (
          <div className="mx-auto max-w-md rounded-2xl border border-rose-500/30 bg-rose-950/50 px-5 py-4 text-center text-sm font-medium text-rose-200">
            {error}
          </div>
        )}

        {!loading && !error && groupedSections.length === 0 && (
          <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-12 text-center backdrop-blur-xl">
            <p className="font-display text-lg font-bold text-white">
              {normalizedQuery ? 'No matching pieces found' : 'Products coming soon'}
            </p>
            <p className="mt-1.5 text-sm text-slate-400">
              {normalizedQuery
                ? 'Try clearing your search to browse every category.'
                : 'Add categories and publish products from the admin panel.'}
            </p>
            {!normalizedQuery && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="glass-btn glass-btn-blue-liquid-active mt-5 inline-flex h-10 items-center rounded-xl px-5 text-xs font-bold tracking-[0.06em]"
              >
                Open Admin
              </button>
            )}
          </div>
        )}

        {!loading && !error && groupedSections.length > 0 && (
          <div className="space-y-12 sm:space-y-14">
            {groupedSections.map((group) => (
              <div key={group.id} data-lusion-reveal className="lusion-scroll-skew">
                {/* Category Heading */}
                <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-white/10 pb-2.5 sm:mb-5">
                  <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-white sm:text-2xl">
                    {group.name}
                  </h3>
                  <span className="shrink-0 whitespace-nowrap text-[11px] font-medium tracking-[0.06em] text-slate-400 tabular-nums">
                    {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {group.items.length === 0 ? (
                  <p className="py-5 text-xs text-slate-400 sm:text-sm">
                    New pieces arriving soon.
                  </p>
                ) : (
                  /* Non-scrolling full grid: 2 per line on phones for readable names/prices, 8 per line on desktop */
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-2.5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 xl:gap-3">
                    {group.items.map((product) => {
                      const variants = Array.isArray(product.colorVariants)
                        ? product.colorVariants
                        : [];
                      const activeVariant = getActiveVariant(product);
                      const displayedImage =
                        activeVariant?.imageUrl || product.coverImage;

                      return (
                        <article
                          key={product.id}
                          className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#141722] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#60a5fa]/45 hover:bg-[#191d2b]"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product, activeVariant)}
                            className="relative aspect-[4/5] w-full overflow-hidden bg-[#1e2230] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]"
                            aria-label={`View ${product.name}`}
                          >
                            <img
                              src={displayedImage}
                              alt={
                                activeVariant
                                  ? `${product.name} - ${activeVariant.name}`
                                  : product.name
                              }
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                            />
                            {product.videoUrl && (
                              <span
                                className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-md bg-black/70 text-white backdrop-blur-sm"
                                title="Includes video"
                              >
                                <Film className="h-3 w-3" />
                              </span>
                            )}
                          </button>

                          <div className="flex flex-1 flex-col justify-between gap-2 p-2 sm:p-2.5">
                            <div className="space-y-1">
                              <button
                                type="button"
                                onClick={() => onSelectProduct(product, activeVariant)}
                                className="block w-full text-left focus:outline-none"
                              >
                                <h4 className="line-clamp-2 break-words font-display text-xs font-semibold leading-snug text-white transition-colors group-hover:text-[#93c5fd]">
                                  {product.name}
                                </h4>
                              </button>

                              {variants.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  {variants.slice(0, 5).map((variant) => {
                                    const isSelected = activeVariant?.id === variant.id;
                                    return (
                                      <button
                                        key={variant.id}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedVariantByProd((prev) => ({
                                            ...prev,
                                            [product.id]: variant.id,
                                          }));
                                        }}
                                        title={variant.name}
                                        aria-label={`Select ${variant.name} colour for ${product.name}`}
                                        className={`h-3 w-3 rounded-full border transition-transform sm:h-3.5 sm:w-3.5 ${
                                          isSelected
                                            ? 'scale-115 border-white ring-1 ring-[#60a5fa]'
                                            : 'border-white/30 hover:scale-110'
                                        }`}
                                        style={{
                                          backgroundColor: variant.hex || '#2563eb',
                                        }}
                                      />
                                    );
                                  })}
                                  {variants.length > 5 && (
                                    <span className="text-[9px] text-slate-400">
                                      +{variants.length - 5}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-display text-xs font-bold leading-none text-slate-100 whitespace-nowrap tabular-nums">
                                {formatTaka(product.price)}
                              </span>

                              <button
                                type="button"
                                onClick={(e) => {
                                  const card = e.currentTarget.closest('article');
                                  const imgEl =
                                    card?.querySelector('img') ?? e.currentTarget;
                                  onQuickAdd(
                                    product,
                                    imgEl,
                                    activeVariant ?? variants[0] ?? null
                                  );
                                }}
                                aria-label={`Add ${product.name} to bag`}
                                className="glass-btn glass-btn-blue-liquid flex h-6 w-6 shrink-0 items-center justify-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] sm:h-7 sm:w-7 sm:rounded-lg"
                              >
                                <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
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
