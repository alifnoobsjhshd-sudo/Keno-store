import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Film,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Truck,
} from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import { formatTaka } from '../utils/currency';
import type {
  ProductColorVariant,
  StoreCategory,
  StoreProduct,
} from '../types/store';

interface ProductCatalogPageProps {
  product: StoreProduct | null;
  categories: StoreCategory[];
  allProducts: StoreProduct[];
  loading: boolean;
  initialVariantId?: string | null;
  cartCount: number;
  cartBump?: boolean;
  onBackToStore: () => void;
  onOpenHome: () => void;
  onOpenCart: () => void;
  onSelectProduct: (
    product: StoreProduct,
    variant: ProductColorVariant | null
  ) => void;
  onAddToBag: (
    product: StoreProduct,
    size: string,
    sourceEl: HTMLElement | null,
    variant: ProductColorVariant | null,
    quantity?: number
  ) => void;
  onBuyNow: (
    product: StoreProduct,
    size: string,
    variant: ProductColorVariant | null,
    quantity?: number
  ) => void;
}

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL'];

export function ProductCatalogPage({
  product,
  categories,
  allProducts,
  loading,
  initialVariantId = null,
  cartCount,
  cartBump = false,
  onBackToStore,
  onOpenHome,
  onOpenCart,
  onSelectProduct,
  onAddToBag,
  onBuyNow,
}: ProductCatalogPageProps) {
  const availableSizes = useMemo(() => {
    if (product && Array.isArray(product.sizes) && product.sizes.length > 0) {
      return product.sizes;
    }
    return DEFAULT_SIZES;
  }, [product]);

  const colorVariants = useMemo(() => {
    if (product && Array.isArray(product.colorVariants)) {
      return product.colorVariants;
    }
    return [];
  }, [product]);

  const categoryName = useMemo(() => {
    if (!product?.categoryId) return 'Collection';
    return (
      categories.find((c) => c.id === product.categoryId)?.name ?? 'Collection'
    );
  }, [product, categories]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const others = allProducts.filter((p) => p.id !== product.id);
    const sameCategory = product.categoryId
      ? others.filter((p) => p.categoryId === product.categoryId)
      : [];
    const rest = product.categoryId
      ? others.filter((p) => p.categoryId !== product.categoryId)
      : others;
    return [...sameCategory, ...rest].slice(0, 8);
  }, [product, allProducts]);

  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!product) return;
    const defaultSize =
      Array.isArray(product.sizes) && product.sizes.length > 0
        ? product.sizes.includes('M')
          ? 'M'
          : product.sizes[0]
        : 'M';
    setSelectedSize(defaultSize);

    const variants = Array.isArray(product.colorVariants)
      ? product.colorVariants
      : [];
    const matched =
      initialVariantId && variants.some((v) => v.id === initialVariantId)
        ? initialVariantId
        : variants[0]?.id ?? null;
    setSelectedVariantId(matched);
    setActiveMediaIdx(0);
    setQuantity(1);
  }, [product, initialVariantId]);

  const selectedVariant = useMemo(() => {
    if (!selectedVariantId) return null;
    return colorVariants.find((v) => v.id === selectedVariantId) ?? null;
  }, [colorVariants, selectedVariantId]);

  const mediaItems = useMemo(() => {
    if (!product) return [];
    const list: { kind: 'image' | 'video'; url: string; label?: string }[] = [];
    const pushImage = (url: string, label?: string) => {
      if (!url) return;
      if (!list.some((item) => item.kind === 'image' && item.url === url)) {
        list.push({ kind: 'image', url, label });
      }
    };

    pushImage(product.coverImage, 'Cover');
    for (const v of colorVariants) {
      if (v.imageUrl) pushImage(v.imageUrl, v.name);
    }
    for (const img of product.galleryImages) {
      pushImage(img);
    }
    if (product.videoUrl) {
      list.push({ kind: 'video', url: product.videoUrl, label: 'Video' });
    }
    return list;
  }, [product, colorVariants]);

  // Jump main viewer to selected colour variant photo when available
  useEffect(() => {
    if (!selectedVariant?.imageUrl) return;
    const idx = mediaItems.findIndex(
      (item) => item.kind === 'image' && item.url === selectedVariant.imageUrl
    );
    if (idx !== -1) {
      setActiveMediaIdx(idx);
    }
  }, [selectedVariant, mediaItems]);

  const activeMedia = mediaItems[activeMediaIdx] ?? mediaItems[0];

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#08090e] via-[#0d1019] to-[#08090e] text-white">
      {/* Subtle atmospheric glow accents */}
      <div
        className="pointer-events-none fixed -left-40 top-16 h-[420px] w-[420px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(59,130,246,0.14) 0%, rgba(8,9,14,0) 72%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -right-40 bottom-10 h-[420px] w-[420px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(236,72,153,0.12) 0%, rgba(8,9,14,0) 72%)',
        }}
        aria-hidden="true"
      />

      {/* Sticky Liquid Glass Header */}
      <header className="sticky top-0 z-40 px-2.5 pt-2.5 sm:px-6 sm:pt-4 lg:px-8">
        <div className="liquid-glass-nav-night mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 rounded-2xl px-3 sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onBackToStore}
              className="group glass-btn glass-btn-night inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] sm:h-10 sm:px-4"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
              <span className="hidden sm:inline">Back to Store</span>
              <span className="sm:hidden">Back</span>
            </button>

            <button
              type="button"
              onClick={onOpenHome}
              className="group flex shrink-0 items-center gap-2 rounded-xl px-1 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899]"
              aria-label="Keno Store Home"
            >
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-xl bg-[#fdeaf2]/95">
                <img
                  src={KENO_LOGO_URL}
                  alt="Keno Store"
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 object-contain mix-blend-multiply"
                />
              </span>
              <span className="font-display hidden text-base font-extrabold tracking-tight text-white sm:inline">
                Keno<span className="text-[#ec4899]">.</span>
              </span>
            </button>
          </div>

          <button
            type="button"
            data-cart-target="true"
            onClick={onOpenCart}
            className={`group glass-btn glass-btn-rose relative flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-10 sm:gap-2 sm:px-4 ${
              cartBump ? 'cart-bump' : ''
            }`}
            aria-label={`Shopping bag with ${cartCount} items`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="tabular-nums">{cartCount}</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[1440px] px-3 pb-20 pt-6 sm:px-6 sm:pt-10 lg:px-10">
        {loading && !product && (
          <div className="flex min-h-[55vh] items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-[#60a5fa]" />
          </div>
        )}

        {!loading && !product && (
          <div className="mx-auto my-20 max-w-md rounded-3xl border border-white/10 bg-[#141722]/90 px-6 py-12 text-center backdrop-blur-xl">
            <p className="font-display text-2xl font-bold text-white">
              Product not found
            </p>
            <p className="mt-2 text-sm text-slate-400">
              This item may have been removed or is currently unavailable.
            </p>
            <button
              type="button"
              onClick={onBackToStore}
              className="glass-btn glass-btn-blue-liquid-active mt-6 inline-flex h-11 items-center gap-2 rounded-2xl px-6 text-xs font-bold uppercase tracking-[0.12em]"
            >
              <ArrowLeft className="h-4 w-4" />
              Browse Store
            </button>
          </div>
        )}

        {product && (
          <>
            {/* Breadcrumb */}
            <nav
              aria-label="Breadcrumb"
              className="mb-5 flex flex-wrap items-center gap-2 text-xs text-slate-400 sm:mb-7"
            >
              <button
                type="button"
                onClick={onOpenHome}
                className="transition-colors hover:text-white"
              >
                Home
              </button>
              <span className="text-slate-600">/</span>
              <button
                type="button"
                onClick={onBackToStore}
                className="transition-colors hover:text-white"
              >
                {categoryName}
              </button>
              <span className="text-slate-600">/</span>
              <span className="truncate font-medium text-slate-200">
                {product.name}
              </span>
            </nav>

            {/* Primary Product Catalog Split Layout */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
              {/* Left Column: High-res Media Gallery */}
              <div className="flex flex-col gap-3 lg:col-span-7">
                <div
                  ref={mediaContainerRef}
                  className="relative aspect-[4/5] max-h-[72vh] w-full overflow-hidden rounded-3xl border border-white/10 bg-[#141722] shadow-2xl"
                >
                  {activeMedia?.kind === 'video' ? (
                    <video
                      src={activeMedia.url}
                      controls
                      playsInline
                      autoPlay
                      className="h-full w-full bg-black object-contain"
                    />
                  ) : (
                    <img
                      src={activeMedia?.url}
                      alt={
                        selectedVariant
                          ? `${product.name} - ${selectedVariant.name}`
                          : product.name
                      }
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-opacity duration-300"
                    />
                  )}
                </div>

                {mediaItems.length > 1 && (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {mediaItems.map((item, idx) => {
                      const isActive = idx === activeMediaIdx;
                      return (
                        <button
                          key={`${item.kind}-${item.url}-${idx}`}
                          type="button"
                          onClick={() => setActiveMediaIdx(idx)}
                          className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-2xl border-2 transition-all sm:h-24 sm:w-20 ${
                            isActive
                              ? 'border-[#60a5fa] shadow-[0_0_20px_-4px_rgba(96,165,250,0.65)]'
                              : 'border-white/10 opacity-65 hover:opacity-100'
                          }`}
                          aria-label={
                            item.kind === 'video'
                              ? 'Play product video'
                              : item.label || `View photo ${idx + 1}`
                          }
                        >
                          {item.kind === 'video' ? (
                            <div className="flex h-full w-full items-center justify-center bg-[#1e3a8a] text-white">
                              <Film className="h-5 w-5" />
                            </div>
                          ) : (
                            <img
                              src={item.url}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Product Info, Variants & Purchase Panel */}
              <div className="lg:col-span-5">
                <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-[#141722]/90 p-5 shadow-2xl backdrop-blur-xl sm:p-7 lg:sticky lg:top-24">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#f472b6]">
                      {categoryName}
                    </p>
                    <h1 className="font-hero mt-2 text-[clamp(1.9rem,4vw,2.75rem)] font-bold italic leading-[1.08] tracking-[-0.02em] text-white">
                      {product.name}
                    </h1>
                    <p className="font-display mt-3 text-3xl font-extrabold text-[#60a5fa] tabular-nums">
                      {formatTaka(product.price)}
                    </p>

                    {product.description && (
                      <p className="mt-5 text-sm leading-relaxed text-slate-300 sm:text-[15px]">
                        {product.description}
                      </p>
                    )}
                  </div>

                  {/* Colour Variants */}
                  {colorVariants.length > 0 && (
                    <div>
                      <span className="mb-2.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                        Colour ·{' '}
                        <span className="text-white">
                          {selectedVariant?.name || 'Select'}
                        </span>
                      </span>
                      <div className="flex flex-wrap gap-2.5">
                        {colorVariants.map((variant) => {
                          const active = variant.id === selectedVariant?.id;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() => setSelectedVariantId(variant.id)}
                              aria-label={`Select colour ${variant.name}`}
                              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                                active
                                  ? 'border-[#60a5fa] bg-[#2563eb]/20 text-white ring-2 ring-[#60a5fa]/30'
                                  : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/30 hover:text-white'
                              }`}
                            >
                              <span
                                className="h-4 w-4 rounded-full border border-white/30"
                                style={{
                                  backgroundColor: variant.hex || '#2563eb',
                                }}
                              />
                              <span>{variant.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Size Selection */}
                  <div>
                    <span className="mb-2.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                      Size · <span className="text-white">{selectedSize}</span>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {availableSizes.map((sz) => {
                        const active = sz === selectedSize;
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setSelectedSize(sz)}
                            className={`glass-btn h-11 min-w-[52px] rounded-xl px-3.5 text-xs font-bold ${
                              active
                                ? 'glass-btn-blue-liquid-active'
                                : 'glass-btn-night'
                            }`}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quantity */}
                  <div>
                    <span className="mb-2.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                      Quantity
                    </span>
                    <div className="inline-flex items-center gap-1 rounded-2xl border border-white/12 bg-white/[0.04] p-1">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-10 text-center text-sm font-bold text-white tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                        aria-label="Increase quantity"
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onAddToBag(
                          product,
                          selectedSize,
                          mediaContainerRef.current,
                          selectedVariant,
                          quantity
                        )
                      }
                      className="glass-btn glass-btn-blue-liquid-active flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold uppercase tracking-[0.14em]"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>
                        Add to Bag · {formatTaka(product.price * quantity)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onBuyNow(
                          product,
                          selectedSize,
                          selectedVariant,
                          quantity
                        )
                      }
                      className="glass-btn glass-btn-rose flex h-12 w-full items-center justify-center rounded-2xl text-xs font-bold uppercase tracking-[0.14em]"
                    >
                      Buy Now
                    </button>
                  </div>

                  {/* Clean Order Reassurance */}
                  <div className="space-y-2 border-t border-white/10 pt-4 text-xs text-slate-400">
                    <div className="flex items-start gap-2.5">
                      <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#60a5fa]" />
                      <p>
                        Delivery charge depends on your location and is confirmed
                        by Keno Store during the verification call.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#f472b6]" />
                      <p>
                        Cash on delivery available — prices shown exclude
                        delivery fee.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Related Products Grid */}
            {relatedProducts.length > 0 && (
              <section
                className="mt-16 border-t border-white/10 pt-12 sm:mt-20"
                aria-label="More from the catalog"
              >
                <div className="mb-6 flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white sm:text-2xl">
                    More from the{' '}
                    <span className="bg-gradient-to-r from-[#f472b6] to-[#60a5fa] bg-clip-text text-transparent">
                      Catalog
                    </span>
                  </h2>
                  <button
                    type="button"
                    onClick={onBackToStore}
                    className="text-xs font-semibold text-[#93c5fd] transition-colors hover:text-white"
                  >
                    View all
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6 xl:grid-cols-8">
                  {relatedProducts.map((item) => {
                    const variants = Array.isArray(item.colorVariants)
                      ? item.colorVariants
                      : [];
                    const firstVar = variants[0] ?? null;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectProduct(item, firstVar)}
                        className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#141722] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#60a5fa]/45 hover:bg-[#191d2b]"
                      >
                        <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#1e2230]">
                          <img
                            src={firstVar?.imageUrl || item.coverImage}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
                          <span className="line-clamp-2 break-words font-display text-xs font-semibold leading-snug text-white group-hover:text-[#93c5fd]">
                            {item.name}
                          </span>
                          <span className="font-display text-xs font-bold leading-none text-slate-200 whitespace-nowrap tabular-nums">
                            {formatTaka(item.price)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
