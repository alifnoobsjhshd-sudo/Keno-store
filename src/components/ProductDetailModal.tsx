import { useEffect, useMemo, useRef, useState } from 'react';
import { Film, ShoppingBag, X } from 'lucide-react';
import type { SizeOption } from '../data/catalog';
import type { StoreProduct } from '../types/store';

interface ProductDetailModalProps {
  product: StoreProduct | null;
  categoryName: string;
  onClose: () => void;
  onAddToBag: (
    product: StoreProduct,
    size: SizeOption,
    sourceEl: HTMLElement | null
  ) => void;
  onBuyNow: (product: StoreProduct, size: SizeOption) => void;
}

const SIZES: SizeOption[] = ['XS', 'S', 'M', 'L', 'XL'];

function formatPrice(value: number): string {
  return `$${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

export function ProductDetailModal({
  product,
  categoryName,
  onClose,
  onAddToBag,
  onBuyNow,
}: ProductDetailModalProps) {
  const [selectedSize, setSelectedSize] = useState<SizeOption>('M');
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveMediaIdx(0);
    setSelectedSize('M');
  }, [product?.id]);

  const mediaItems = useMemo(() => {
    if (!product) return [];
    const list: { kind: 'image' | 'video'; url: string }[] = [
      { kind: 'image', url: product.coverImage },
    ];
    for (const img of product.galleryImages) {
      if (img && img !== product.coverImage) {
        list.push({ kind: 'image', url: img });
      }
    }
    if (product.videoUrl) {
      list.push({ kind: 'video', url: product.videoUrl });
    }
    return list;
  }, [product]);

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
          className="glass-btn glass-btn-day absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-xl"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Cover + Gallery + Video Viewer */}
        <div className="flex flex-col gap-3 bg-[#fff5fa] p-5 md:col-span-7 md:p-6">
          <div
            ref={mediaContainerRef}
            className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[#fce7f3]/70"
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
                alt={product.name}
                className="h-full w-full object-cover"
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
                    aria-label={item.kind === 'video' ? 'Play product video' : `View photo ${idx + 1}`}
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
        <div className="flex flex-col justify-between gap-6 p-6 md:col-span-5 md:p-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#db2777]">
              {categoryName}
            </p>
            <h2 className="font-display mt-2 pr-8 text-2xl font-black italic leading-tight text-[#18181b] sm:text-3xl">
              {product.name}
            </h2>
            <p className="font-display mt-3 text-2xl font-extrabold text-[#1d4ed8] tabular-nums">
              {formatPrice(product.price)}
            </p>

            {product.description && (
              <p className="mt-5 text-sm leading-relaxed text-[#52525b]">
                {product.description}
              </p>
            )}

            <div className="mt-6">
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-[#334155]">
                Size
              </span>
              <div className="flex flex-wrap gap-2">
                {SIZES.map((sz) => {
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
              onClick={() => onAddToBag(product, selectedSize, mediaContainerRef.current)}
              className="glass-btn glass-btn-blue-liquid-active flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold uppercase tracking-[0.14em]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Add to Bag</span>
            </button>
            <button
              type="button"
              onClick={() => onBuyNow(product, selectedSize)}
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
