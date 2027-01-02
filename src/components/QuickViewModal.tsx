import { useState, useEffect } from 'react';
import { Heart, ShoppingBag, X } from 'lucide-react';
import type { ProductItem, SizeOption } from '../data/catalog';
import { formatTaka } from '../utils/currency';

interface QuickViewModalProps {
  product: ProductItem | null;
  onClose: () => void;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onAddToCart: (product: ProductItem, colorIndex: number, size: SizeOption) => void;
  onBuyNow: (product: ProductItem, colorIndex: number, size: SizeOption) => void;
}

export function QuickViewModal({
  product,
  onClose,
  isSaved,
  onToggleSave,
  onAddToCart,
  onBuyNow,
}: QuickViewModalProps) {
  const [colorIndex, setColorIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<SizeOption>('M');

  useEffect(() => {
    if (!product) return;
    setColorIndex(0);
    setSelectedSize(product.sizes.includes('M') ? 'M' : product.sizes[0]);
  }, [product]);

  if (!product) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181b]/45 p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        aria-label="Close product modal backdrop"
      />
      <div className="animate-scale-in relative z-10 grid max-h-[92vh] w-full max-w-[860px] grid-cols-1 overflow-y-auto rounded-3xl border border-[#f5d0e1] bg-[#fff9fb] shadow-2xl md:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          className="btn-smooth absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 text-[#18181b] shadow-sm hover:bg-[#e11d74] hover:text-white sm:right-4 sm:top-4"
          aria-label="Close quick view"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="aspect-square max-h-[42vh] bg-[#faf3f6] md:col-span-6 md:aspect-auto md:max-h-none">
          <img
            src={product.image}
            alt={product.name}
            referrerPolicy="no-referrer"
            style={product.imageFilter ? { filter: product.imageFilter } : undefined}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-6">
          <div>
            <p className="text-xs font-semibold text-[#71717a]">
              {product.category} · {product.subtitle}
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-extrabold text-[#18181b]">
              {product.name}
            </h2>
            <div className="mt-2 flex items-baseline gap-2 tabular-nums">
              <span className="font-display text-2xl font-extrabold text-[#e11d74]">
                {formatTaka(product.price)}
              </span>
              {product.compareAtPrice && (
                <span className="text-sm text-[#a1a1aa] line-through">
                  {formatTaka(product.compareAtPrice)}
                </span>
              )}
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#52525b]">
              {product.description}
            </p>

            {/* Color selector */}
            <div className="mt-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#18181b]">
                Color · <span className="text-[#e11d74]">{product.colors[colorIndex]?.name}</span>
              </p>
              <div className="mt-2 flex items-center gap-2.5">
                {product.colors.map((c, idx) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setColorIndex(idx)}
                    aria-label={c.name}
                    className={`h-7 w-7 rounded-full border transition-transform ${
                      colorIndex === idx
                        ? 'scale-110 border-[#e11d74] ring-2 ring-[#e11d74]/25'
                        : 'border-[#d4d4d8]'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Size selector */}
            <div className="mt-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#18181b]">
                Size · <span className="text-[#71717a]">{product.fit}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.sizes.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSize(sz)}
                    className={`btn-smooth h-10 min-w-[44px] rounded-xl px-3 text-xs font-bold ${
                      selectedSize === sz
                        ? 'bg-[#e11d74] text-white'
                        : 'border border-[#f5d0e1] bg-white text-[#18181b] hover:border-[#e11d74]'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-4 text-xs text-[#71717a]">Material: {product.material}</p>
          </div>

          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                onAddToCart(product, colorIndex, selectedSize);
                onClose();
              }}
              className="btn-smooth flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#18181b] text-xs font-bold uppercase tracking-[0.12em] text-white hover:bg-[#e11d74]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Add to Cart</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBuyNow(product, colorIndex, selectedSize);
                onClose();
              }}
              className="btn-smooth h-12 rounded-xl bg-[#e11d74] px-5 text-xs font-bold uppercase tracking-[0.12em] text-white hover:bg-[#c81866] whitespace-nowrap"
            >
              Buy Now
            </button>
            <button
              type="button"
              onClick={() => onToggleSave(product.id)}
              className={`btn-smooth flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                isSaved
                  ? 'border-[#e11d74] bg-[#e11d74] text-white'
                  : 'border-[#f5d0e1] bg-white text-[#18181b] hover:text-[#e11d74]'
              }`}
              aria-label={isSaved ? 'Remove from saved' : 'Save item'}
            >
              <Heart className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
