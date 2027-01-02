import { useEffect, useMemo, useRef, useState } from 'react';
import { Film, ShoppingBag, X } from 'lucide-react';
import { formatTaka } from '../utils/currency';
import type { ProductColorVariant, StoreProduct } from '../types/store';

interface ProductDetailModalProps {
  product: StoreProduct | null;
  categoryName: string;
  initialVariantId?: string | null;
  onClose: () => void;
  onAddToBag: (
    product: StoreProduct,
    size: string,
    sourceEl: HTMLElement | null,
    variant: ProductColorVariant | null
  ) => void;
  onBuyNow: (
    product: StoreProduct,
    size: string,
    variant: ProductColorVariant | null
  ) => void;
}

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL'];

export function ProductDetailModal({
  product,
  categoryName,
  initialVariantId = null,
  onClose,
  onAddToBag,
  onBuyNow,
}: ProductDetailModalProps) {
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

  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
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

  // Whenever the shopper selects a colour variant with an image, jump main viewer to it
  useEffect(() => {
    if (!selectedVariant?.imageUrl) return;
    const idx = mediaItems.findIndex(
      (item) => item.kind === 'image' && item.url === selectedVariant.imageUrl
    );
    if (idx !== -1) {
      setActiveMediaIdx(idx);
    }
  }, [selectedVariant, mediaItems]);

  if (!product) return null;

  const activeMedia = mediaItems[activeMediaIdx] ?? mediaItems[0];

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
        aria-label="Close product details"
      />

      <div className="animate-scale-in relative z-10 grid max-h-[92vh] w-full max-w-[920px] grid-cols-1 overflow-y-auto rounded-3xl border border-white/90 bg-white shadow-2xl md:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          className="glass-btn glass-btn-day absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 shadow-md sm:right-4 sm:top-4 sm:h-10 sm:w-10"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Cover + Variant + Gallery + Video Viewer */}
        <div className="flex flex-col gap-2.5 bg-[#fff5fa] p-4 sm:gap-3 sm:p-5 md:col-span-7 md:p-6">
          <div
            ref={mediaContainerRef}
            className="relative aspect-square max-h-[42vh] w-full overflow-hidden rounded-2xl bg-[#fce7f3]/70 md:aspect-[4/5] md:max-h-none"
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
                className="h-full w-full object-cover transition-opacity duration-200"
              />
            )}
          </div>

          {mediaItems.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {mediaItems.map((item, idx) => {
                const isActive = idx === activeMediaIdx;
                return (
                  <button
                    key={`${item.kind}-${item.url}-${idx}`}
                    type="button"
                    onClick={() => setActiveMediaIdx(idx)}
                    className={`relative h-16 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                      isActive
                        ? 'border-[#2563eb] shadow-md'
                        : 'border-transparent opacity-70 hover:opacity-100'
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
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Details & Actions */}
        <div className="flex flex-col justify-between gap-5 p-4 sm:gap-6 sm:p-6 md:col-span-5 md:p-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#db2777]">
              {categoryName}
            </p>
            <h2 className="font-display mt-2 pr-8 text-2xl font-black italic leading-tight text-[#18181b] sm:text-3xl">
              {product.name}
            </h2>
            <p className="font-display mt-3 text-2xl font-extrabold text-[#1d4ed8] tabular-nums">
              {formatTaka(product.price)}
            </p>

            {product.description && (
              <p className="mt-5 text-sm leading-relaxed text-[#52525b]">
                {product.description}
              </p>
            )}

            {/* Colour Variants */}
            {colorVariants.length > 0 && (
              <div className="mt-6">
                <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-[#334155]">
                  Colour ·{' '}
                  <span className="text-[#1d4ed8]">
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
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                          active
                            ? 'border-[#2563eb] bg-[#eff6ff] text-[#1e3a8a] ring-2 ring-[#2563eb]/20'
                            : 'border-slate-200 bg-white text-[#334155] hover:border-[#93c5fd]'
                        }`}
                      >
                        <span
                          className="h-4 w-4 rounded-full border border-black/15"
                          style={{ backgroundColor: variant.hex || '#2563eb' }}
                        />
                        <span>{variant.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size */}
            <div className="mt-6">
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-[#334155]">
                Size
              </span>
              <div className="flex flex-wrap gap-2">
                {availableSizes.map((sz) => {
                  const active = sz === selectedSize;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`glass-btn h-10 min-w-[48px] rounded-xl px-3 text-xs font-bold ${
                        active ? 'glass-btn-blue-liquid-active' : 'glass-btn-blue-liquid'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() =>
                onAddToBag(
                  product,
                  selectedSize,
                  mediaContainerRef.current,
                  selectedVariant
                )
              }
              className="glass-btn glass-btn-blue-liquid-active flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold uppercase tracking-[0.14em]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Add to Bag</span>
            </button>
            <button
              type="button"
              onClick={() => onBuyNow(product, selectedSize, selectedVariant)}
              className="glass-btn glass-btn-rose flex h-11 w-full items-center justify-center rounded-2xl text-xs font-bold uppercase tracking-[0.14em]"
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
