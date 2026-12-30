import { useState } from 'react';
import { Heart, Plus, ShoppingBag } from 'lucide-react';
import type { NavCategory, ProductItem, SizeOption } from '../data/catalog';

interface ProductGridProps {
  products: ProductItem[];
  activeCategory: NavCategory;
  onSelectCategory: (cat: NavCategory) => void;
  searchQuery: string;
  onClearSearch: () => void;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  onQuickView: (product: ProductItem) => void;
  onQuickAdd: (product: ProductItem, colorIndex: number, size: SizeOption) => void;
}

const FILTER_TABS: NavCategory[] = ['Home', 'Men', 'Women', 'Kids', 'Sale'];

export function ProductGrid({
  products,
  activeCategory,
  onSelectCategory,
  searchQuery,
  onClearSearch,
  savedIds,
  onToggleSave,
  onQuickView,
  onQuickAdd,
}: ProductGridProps) {
  const [selectedColorMap, setSelectedColorMap] = useState<Record<string, number>>({});

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = products.filter((item) => {
    const matchesCategory =
      activeCategory === 'Home'
        ? true
        : activeCategory === 'Sale'
        ? item.category === 'Sale' || Boolean(item.compareAtPrice)
        : item.category === activeCategory;
    const matchesSearch =
      normalizedQuery.length === 0 ||
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.subtitle.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      item.material.toLowerCase().includes(normalizedQuery);
    return matchesCategory && matchesSearch;
  });

  return (
    <section
      id="collection"
      className="mx-auto w-full max-w-[1380px] px-4 py-16 sm:px-6 sm:py-24 lg:px-10"
    >
      {/* Section header with clean interactive filter segmented bar */}
      <div className="flex flex-col gap-6 border-b border-[#f5d0e1] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#e11d74]">
            Curated Essentials
          </p>
          <h2 className="font-display mt-2 text-[clamp(1.9rem,3.4vw,2.9rem)] font-extrabold tracking-tight text-[#18181b] text-balance">
            Shop the Collection
          </h2>
        </div>

        <div
          className="flex flex-wrap items-center gap-1 rounded-xl bg-[#fceef4] p-1 border border-[#f5d0e1]/80"
          role="tablist"
          aria-label="Filter collection by category"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = activeCategory === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectCategory(tab)}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d74] whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white text-[#18181b] shadow-[0_4px_12px_-4px_rgba(225,29,116,0.2)]'
                    : 'text-[#52525b] hover:text-[#e11d74]'
                }`}
              >
                {tab === 'Home' ? 'All' : tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active search indicator */}
      {normalizedQuery && (
        <div className="mt-5 flex items-center gap-3 text-sm text-[#52525b]">
          <span>
            Showing <strong className="text-[#18181b] tabular-nums">{filtered.length}</strong>{' '}
            {filtered.length === 1 ? 'piece' : 'pieces'} for &ldquo;{searchQuery}&rdquo;
          </span>
          <button
            type="button"
            onClick={onClearSearch}
            className="font-semibold text-[#e11d74] hover:underline"
          >
            Clear search
          </button>
        </div>
      )}

      {/* Uniform 3-column desktop / 2-column tablet / 1-column mobile grid */}
      {filtered.length === 0 ? (
        <div className="mt-12 flex flex-col items-center justify-center rounded-2xl border border-[#f5d0e1] bg-white px-6 py-16 text-center">
          <ShoppingBag className="h-8 w-8 text-[#e11d74]/60" />
          <p className="mt-4 font-display text-lg font-bold text-[#18181b]">
            No matching pieces found
          </p>
          <p className="mt-1 text-sm text-[#71717a]">
            Try switching categories or clearing your search filter.
          </p>
          <button
            type="button"
            onClick={() => {
              onClearSearch();
              onSelectCategory('Home');
            }}
            className="btn-smooth mt-5 rounded-xl bg-[#18181b] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-white hover:bg-[#e11d74]"
          >
            View All Pieces
          </button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
          {filtered.map((product) => {
            const colorIndex = selectedColorMap[product.id] ?? 0;
            const isSaved = savedIds.includes(product.id);
            const defaultSize = product.sizes.includes('M') ? 'M' : product.sizes[0];

            return (
              <article
                key={product.id}
                className="group flex flex-col rounded-2xl bg-white p-3.5 border border-[#f5d0e1]/75 shadow-[0_6px_24px_-14px_rgba(24,24,27,0.08)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_18px_36px_-18px_rgba(225,29,116,0.22)]"
              >
                {/* Uniform 3:4 product studio image frame */}
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-[#faf3f6]">
                  <button
                    type="button"
                    onClick={() => onQuickView(product)}
                    className="h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d74]"
                    aria-label={`Quick view ${product.name}`}
                  >
                    <img
                      src={product.image}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      style={product.imageFilter ? { filter: product.imageFilter } : undefined}
                      className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                  </button>

                  {product.tag && (
                    <span className="pointer-events-none absolute left-3 top-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#e11d74]">
                      {product.tag}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleSave(product.id)}
                    aria-label={isSaved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
                    className={`btn-smooth absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d74] ${
                      isSaved
                        ? 'bg-[#e11d74] text-white'
                        : 'bg-white/90 text-[#18181b] hover:text-[#e11d74]'
                    }`}
                  >
                    <Heart className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onQuickAdd(product, colorIndex, defaultSize)}
                    className="btn-smooth absolute bottom-3 right-3 flex h-10 items-center gap-1.5 rounded-xl bg-[#18181b]/95 px-3.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white opacity-100 shadow-lg hover:bg-[#e11d74] sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d74] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add {defaultSize}</span>
                  </button>
                </div>

                {/* Clean unboxed card metadata */}
                <div className="mt-4 flex flex-1 flex-col justify-between px-1 pb-1">
                  <div>
                    <p className="text-[12px] font-medium text-[#71717a]">
                      <span>{product.category}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{product.subtitle}</span>
                    </p>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onQuickView(product)}
                        className="text-left text-[16px] font-semibold text-[#18181b] transition-colors hover:text-[#e11d74] focus:outline-none"
                      >
                        {product.name}
                      </button>
                      <div className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
                        <span className="text-[15px] font-bold text-[#18181b]">
                          ${product.price}
                        </span>
                        {product.compareAtPrice && (
                          <span className="text-xs text-[#a1a1aa] line-through">
                            ${product.compareAtPrice}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Color swatches */}
                  <div className="mt-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {product.colors.map((c, idx) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() =>
                            setSelectedColorMap((prev) => ({ ...prev, [product.id]: idx }))
                          }
                          title={c.name}
                          aria-label={`Choose ${c.name} for ${product.name}`}
                          className={`h-5 w-5 rounded-full border transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d74] ${
                            colorIndex === idx
                              ? 'scale-110 border-[#e11d74] ring-2 ring-[#e11d74]/25'
                              : 'border-[#d4d4d8] hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                      <span className="ml-1 text-[11px] font-medium text-[#71717a]">
                        {product.colors[colorIndex]?.name}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onQuickView(product)}
                      className="text-[12px] font-semibold text-[#e11d74] hover:underline whitespace-nowrap"
                    >
                      Quick View
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
